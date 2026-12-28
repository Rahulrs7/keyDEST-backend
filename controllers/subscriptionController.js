const Subscription = require("../models/Subscription");
const {
  SUBSCRIPTION_PLANS,
} = require("../utils/subscriptionPlans");

// Public: return server-defined subscription plans.
const getSubscriptionPlans = async (req, res) => {
  try {
    const plans = Object.values(SUBSCRIPTION_PLANS).map((plan) => ({
      id: plan.id,
      name: plan.name,
      durationDays: plan.durationDays,
      amount: plan.amount / 100,
      currency: plan.currency,
    }));

    return res.status(200).json({
      success: true,
      plans,
    });
  } catch (error) {
    console.error("Get subscription plans error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch subscription plans.",
    });
  }
};

// Protected: return the logged-in user's current subscription.
const getMySubscription = async (req, res) => {
  try {
    const now = new Date();

    // Mark any elapsed active subscriptions as expired.
    await Subscription.updateMany(
      {
        user: req.user._id,
        status: "active",
        expiresAt: { $lte: now },
      },
      {
        $set: { status: "expired" },
      }
    );

    const subscription = await Subscription.findOne({
      user: req.user._id,
      status: "active",
      startsAt: { $lte: now },
      expiresAt: { $gt: now },
    })
      .sort({ expiresAt: -1 })
      .select("-__v")
      .lean();

    return res.status(200).json({
      success: true,
      isPremium: Boolean(subscription),
      subscription: subscription || null,
    });
  } catch (error) {
    console.error("Get current subscription error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch subscription status.",
    });
  }
};

module.exports = {
  getSubscriptionPlans,
  getMySubscription,
};
