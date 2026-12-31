const mongoose = require("mongoose");

const couponSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true, trim: true, uppercase: true, maxlength: 40 },
    discountPercent: { type: Number, required: true, min: 1, max: 100 },
    applicablePlans: [{ type: String, enum: ["1-month", "3-months", "6-months", "12-months"] }],
    minimumOrderAmount: { type: Number, min: 0, default: 0 }, // paise
    maximumDiscount: { type: Number, min: 0, default: null }, // paise
    usageLimit: { type: Number, min: 1, default: null },
    usedCount: { type: Number, min: 0, default: 0 },
    isActive: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model("Coupon", couponSchema);
