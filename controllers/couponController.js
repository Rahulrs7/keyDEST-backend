const mongoose = require("mongoose");
const Coupon = require("../models/Coupon.js");
const { getSubscriptionPlan } = require("../utils/subscriptionPlans");

const normalizeCode = (code) =>
    String(code || "")
        .trim()
        .toUpperCase();

const validateCouponForPlan = async (code, planId) => {
    const coupon = await Coupon.findOne({
        code: normalizeCode(code),
        isActive: true,
    });
    if (!coupon) return { error: "This coupon is invalid or unavailable." };
    if (!coupon.applicablePlans.includes(planId))
        return {
            error:
                "This coupon is not applicable to your selected subscription plan.",
        };
    const plan = getSubscriptionPlan(planId);
    if (!plan) return { error: "Please select a valid subscription plan." };
    if (plan.amount < coupon.minimumOrderAmount)
        return {
            error: `This coupon requires a minimum order of ₹${(coupon.minimumOrderAmount / 100).toFixed(2)}.`,
        };
    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit)
        return { error: "This coupon has reached its usage limit." };
    let discount = Math.round((plan.amount * coupon.discountPercent) / 100);
    if (coupon.maximumDiscount !== null)
        discount = Math.min(discount, coupon.maximumDiscount);
    discount = Math.min(discount, plan.amount - 100);
    return { coupon, discount, finalAmount: plan.amount - discount };
};

const listCoupons = async (req, res) => {
    const coupons = await Coupon.find().sort({ createdAt: -1 }).lean();
    res.json({ success: true, coupons });
};

const createCoupon = async (req, res) => {
    try {
        const {
            code,
            discountPercent,
            applicablePlans,
            minimumOrderAmount = 0,
            maximumDiscount = null,
            usageLimit = null,
        } = req.body || {};
        const cleanCode = normalizeCode(code);
        const allowed = ["1-month", "3-months", "6-months", "12-months"];
        if (!/^[A-Z0-9_-]{3,40}$/.test(cleanCode))
            return res
                .status(400)
                .json({
                    success: false,
                    message:
                        "Coupon code must be 3–40 letters, numbers, hyphens or underscores.",
                });
        if (
            !Number.isFinite(Number(discountPercent)) ||
            Number(discountPercent) < 1 ||
            Number(discountPercent) > 100
        )
            return res
                .status(400)
                .json({
                    success: false,
                    message: "Discount must be between 1% and 100%.",
                });
        if (
            !Array.isArray(applicablePlans) ||
            !applicablePlans.length ||
            applicablePlans.some((p) => !allowed.includes(p))
        )
            return res
                .status(400)
                .json({
                    success: false,
                    message: "Select at least one valid subscription plan.",
                });
        if (
            minimumOrderAmount !== null &&
            (!Number.isFinite(Number(minimumOrderAmount)) ||
                Number(minimumOrderAmount) < 0)
        )
            return res
                .status(400)
                .json({ success: false, message: "Minimum order amount is invalid." });
        if (
            maximumDiscount !== null &&
            maximumDiscount !== "" &&
            (!Number.isFinite(Number(maximumDiscount)) ||
                Number(maximumDiscount) <= 0)
        )
            return res
                .status(400)
                .json({ success: false, message: "Maximum discount is invalid." });
        if (
            usageLimit !== null &&
            usageLimit !== "" &&
            (!Number.isInteger(Number(usageLimit)) || Number(usageLimit) < 1)
        )
            return res
                .status(400)
                .json({
                    success: false,
                    message: "Usage limit must be a positive whole number.",
                });
        const coupon = await Coupon.create({
            code: cleanCode,
            discountPercent: Number(discountPercent),
            applicablePlans: [...new Set(applicablePlans)],
            minimumOrderAmount: Math.round(Number(minimumOrderAmount || 0) * 100),
            maximumDiscount:
                maximumDiscount === null || maximumDiscount === ""
                    ? null
                    : Math.round(Number(maximumDiscount) * 100),
            usageLimit:
                usageLimit === null || usageLimit === "" ? null : Number(usageLimit),
        });
        res
            .status(201)
            .json({ success: true, coupon, message: "Coupon created successfully." });
    } catch (error) {
        res
            .status(error.code === 11000 ? 409 : 500)
            .json({
                success: false,
                message:
                    error.code === 11000
                        ? "A coupon with this code already exists."
                        : "Unable to create coupon.",
            });
    }
};

const updateCoupon = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id))
            return res
                .status(400)
                .json({ success: false, message: "Invalid coupon ID." });
        const {
            discountPercent,
            applicablePlans,
            minimumOrderAmount = 0,
            maximumDiscount = null,
            usageLimit = null,
        } = req.body || {};
        if (
            !Number.isFinite(Number(discountPercent)) ||
            Number(discountPercent) < 1 ||
            Number(discountPercent) > 100
        )
            return res
                .status(400)
                .json({
                    success: false,
                    message: "Discount must be between 1% and 100%.",
                });
        const allowed = ["1-month", "3-months", "6-months", "12-months"];
        if (
            !Array.isArray(applicablePlans) ||
            !applicablePlans.length ||
            applicablePlans.some((p) => !allowed.includes(p))
        )
            return res
                .status(400)
                .json({
                    success: false,
                    message: "Select at least one valid subscription plan.",
                });
        const coupon = await Coupon.findByIdAndUpdate(
            id,
            {
                discountPercent: Number(discountPercent),
                applicablePlans: [...new Set(applicablePlans)],
                minimumOrderAmount: Math.round(Number(minimumOrderAmount || 0) * 100),
                maximumDiscount:
                    maximumDiscount === null || maximumDiscount === ""
                        ? null
                        : Math.round(Number(maximumDiscount) * 100),
                usageLimit:
                    usageLimit === null || usageLimit === "" ? null : Number(usageLimit),
            },
            { new: true, runValidators: true },
        );
        if (!coupon)
            return res
                .status(404)
                .json({ success: false, message: "Coupon not found." });
        res.json({
            success: true,
            coupon,
            message: "Coupon updated successfully.",
        });
    } catch (error) {
        res
            .status(500)
            .json({ success: false, message: "Unable to update coupon." });
    }
};

const updateCouponStatus = async (req, res) => {
    const coupon = await Coupon.findByIdAndUpdate(
        req.params.id,
        { isActive: Boolean(req.body.isActive) },
        { new: true },
    );
    if (!coupon)
        return res
            .status(404)
            .json({ success: false, message: "Coupon not found." });
    res.json({ success: true, coupon });
};

const deleteCoupon = async (req, res) => {
    const coupon = await Coupon.findByIdAndDelete(req.params.id);
    if (!coupon)
        return res
            .status(404)
            .json({ success: false, message: "Coupon not found." });
    res.json({ success: true, message: "Coupon deleted successfully." });
};

const previewCoupon = async (req, res) => {
    try {
        const { code, planId } = req.body || {};
        const result = await validateCouponForPlan(code, planId);
        if (result.error)
            return res.status(400).json({ success: false, message: result.error });
        return res.json({
            success: true,
            coupon: {
                code: result.coupon.code,
                discountPercent: result.coupon.discountPercent,
            },
            discountAmount: result.discount / 100,
            finalAmount: result.finalAmount / 100,
        });
    } catch (error) {
        return res
            .status(500)
            .json({ success: false, message: "Unable to validate coupon." });
    }
};

module.exports = {
    listCoupons,
    createCoupon,
    updateCoupon,
    updateCouponStatus,
    deleteCoupon,
    previewCoupon,
    validateCouponForPlan,
};
