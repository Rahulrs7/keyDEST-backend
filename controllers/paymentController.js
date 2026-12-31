const crypto = require("crypto");
const Razorpay = require("razorpay");

const Payment = require("../models/Payment");
const Subscription = require("../models/Subscription");
const { getSubscriptionPlan } = require("../utils/subscriptionPlans");
const { validateCouponForPlan } = require("./couponController");
const Coupon = require("../models/Coupon");

const createRazorpayInstance = () => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error("Razorpay keys are not configured.");
  }

  return {
    keyId,
    keySecret,
    client: new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    }),
  };
};

// POST /api/user/payments/create-order
const createPaymentOrder = async (req, res) => {
  try {
    const { planId, couponCode } = req.body || {};

    if (typeof planId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Please select a valid subscription plan.",
      });
    }

    const plan = getSubscriptionPlan(planId);

    if (!plan) {
      return res.status(400).json({
        success: false,
        message: "Invalid subscription plan.",
      });
    }

    let coupon = null;
    let discountAmount = 0;
    let finalAmount = plan.amount;
    if (couponCode) {
      const couponResult = await validateCouponForPlan(couponCode, plan.id);
      if (couponResult.error) return res.status(400).json({ success: false, message: couponResult.error });
      coupon = couponResult.coupon;
      discountAmount = couponResult.discount;
      finalAmount = couponResult.finalAmount;
    }

    const { keyId, client } = createRazorpayInstance();

    const order = await client.orders.create({
      amount: finalAmount,
      currency: plan.currency,
      receipt: `ta_${Date.now()}_${String(req.user._id).slice(-8)}`.slice(0, 40),
      notes: {
        userId: String(req.user._id),
        planId: plan.id,
        couponCode: coupon?.code || "",
      },
    });

    await Payment.create({
      user: req.user._id,
      planId: plan.id,
      planName: plan.name,
      amount: finalAmount,
      originalAmount: plan.amount,
      discountAmount,
      couponCode: coupon?.code,
      coupon: coupon?._id,
      currency: plan.currency,
      status: "created",
      provider: "razorpay",
      razorpayOrderId: order.id,
    });

    return res.status(201).json({
      success: true,
      keyId,
      order: {
        id: order.id,
        amount: order.amount,
        currency: order.currency,
        originalAmount: plan.amount,
        discountAmount,
        couponCode: coupon?.code || null,
      },
      plan: {
        id: plan.id,
        name: plan.name,
        durationDays: plan.durationDays,
        amount: plan.amount / 100,
        currency: plan.currency,
      },
    });
  } catch (error) {
    console.error("Create payment order error:", error.message);

    return res.status(500).json({
      success: false,
      message:
        error.message === "Razorpay keys are not configured."
          ? "Payment gateway is not configured."
          : "Unable to create payment order. Please try again.",
    });
  }
};

// POST /api/user/payments/verify
// Verify the Checkout signature AND independently confirm the captured payment
// with Razorpay before activating Premium.
const verifyPayment = async (req, res) => {
  try {
    const {
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature,
    } = req.body || {};

    if (
      typeof orderId !== "string" ||
      typeof paymentId !== "string" ||
      typeof signature !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment verification details are incomplete.",
      });
    }

    const { keySecret, client } = createRazorpayInstance();

    const paymentRecord = await Payment.findOne({
      razorpayOrderId: orderId,
      user: req.user._id,
    });

    if (!paymentRecord) {
      return res.status(404).json({
        success: false,
        message: "Payment order was not found for this account.",
      });
    }

    // Idempotent response for a payment that has already been processed.
    if (paymentRecord.status === "paid" && paymentRecord.subscription) {
      const existingSubscription = await Subscription.findById(
        paymentRecord.subscription
      );

      return res.status(200).json({
        success: true,
        message: "Payment was already verified.",
        isPremium: true,
        subscription: existingSubscription,
      });
    }

    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    const received = Buffer.from(signature, "utf8");
    const expected = Buffer.from(expectedSignature, "utf8");

    if (
      received.length !== expected.length ||
      !crypto.timingSafeEqual(received, expected)
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment signature verification failed.",
      });
    }

    // Do not trust the browser callback alone. Fetch the payment from Razorpay.
    const razorpayPayment = await client.payments.fetch(paymentId);

    if (
      razorpayPayment.order_id !== orderId ||
      Number(razorpayPayment.amount) !== Number(paymentRecord.amount) ||
      razorpayPayment.currency !== paymentRecord.currency ||
      razorpayPayment.status !== "captured"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Payment is not captured or its details do not match this order.",
      });
    }

    const plan = getSubscriptionPlan(paymentRecord.planId);

    if (!plan || (paymentRecord.originalAmount || paymentRecord.amount) !== plan.amount || paymentRecord.amount > plan.amount || paymentRecord.amount < 1) {
      return res.status(400).json({
        success: false,
        message: "The subscription plan associated with this payment is invalid.",
      });
    }

    // If another request already created a subscription for this payment,
    // return it rather than granting the same purchase twice.
    let subscription = await Subscription.findOne({
      payment: paymentRecord._id,
    });

    if (!subscription) {
      const now = new Date();

      // Extend from the latest unexpired subscription, otherwise start now.
      const currentSubscription = await Subscription.findOne({
        user: req.user._id,
        status: "active",
        expiresAt: { $gt: now },
      }).sort({ expiresAt: -1 });

      const startsAt =
        currentSubscription && currentSubscription.expiresAt > now
          ? currentSubscription.expiresAt
          : now;

      const expiresAt = new Date(
        startsAt.getTime() + plan.durationDays * 24 * 60 * 60 * 1000
      );

      subscription = await Subscription.create({
        user: req.user._id,
        planId: plan.id,
        planName: plan.name,
        amount: paymentRecord.amount,
        currency: plan.currency,
        startsAt,
        expiresAt,
        status: "active",
        payment: paymentRecord._id,
      });
    }

    paymentRecord.status = "paid";
    paymentRecord.razorpayPaymentId = paymentId;
    paymentRecord.razorpaySignature = signature;
    paymentRecord.paidAt = new Date();
    paymentRecord.subscription = subscription._id;
    await paymentRecord.save();

    if (paymentRecord.coupon) {
      const usageFilter = { _id: paymentRecord.coupon, isActive: true };
      const couponDoc = await Coupon.findById(paymentRecord.coupon).select("usageLimit usedCount");
      if (couponDoc && (couponDoc.usageLimit === null || couponDoc.usedCount < couponDoc.usageLimit)) {
        await Coupon.updateOne({ ...usageFilter, ...(couponDoc.usageLimit === null ? {} : { usedCount: { $lt: couponDoc.usageLimit } }) }, { $inc: { usedCount: 1 } });
      }
    }

    return res.status(200).json({
      success: true,
      message: "Payment verified. Premium access is now active.",
      isPremium: true,
      subscription: {
        id: subscription._id,
        planId: subscription.planId,
        planName: subscription.planName,
        startsAt: subscription.startsAt,
        expiresAt: subscription.expiresAt,
        status: subscription.status,
      },
    });
  } catch (error) {
    console.error("Verify payment error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to verify payment. Please contact support if money was deducted.",
    });
  }
};

module.exports = {
  createPaymentOrder,
  verifyPayment,
};
