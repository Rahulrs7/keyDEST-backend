const Subscription = require("../models/Subscription");

const hasActivePremiumSubscription = async (userId) => {
  if (!userId) return false;

  const now = new Date();
  const subscription = await Subscription.findOne({
    user: userId,
    status: "active",
    startsAt: { $lte: now },
    expiresAt: { $gt: now },
  })
    .sort({ expiresAt: -1 })
    .select("_id")
    .lean();

  return Boolean(subscription);
};

module.exports = { hasActivePremiumSubscription };
