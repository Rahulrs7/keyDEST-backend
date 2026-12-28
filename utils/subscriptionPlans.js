const SUBSCRIPTION_PLANS = Object.freeze({
  "1-month": Object.freeze({
    id: "1-month",
    name: "1 Month",
    durationDays: 30,
    amount: 4900, // INR paise
    currency: "INR",
  }),

  "3-months": Object.freeze({
    id: "3-months",
    name: "3 Months",
    durationDays: 90,
    amount: 9900,
    currency: "INR",
  }),

  "6-months": Object.freeze({
    id: "6-months",
    name: "6 Months",
    durationDays: 180,
    amount: 14900,
    currency: "INR",
  }),

  "12-months": Object.freeze({
    id: "12-months",
    name: "12 Months",
    durationDays: 365,
    amount: 24900,
    currency: "INR",
  }),
});

const getSubscriptionPlan = (planId) =>
  SUBSCRIPTION_PLANS[planId] || null;

module.exports = {
  SUBSCRIPTION_PLANS,
  getSubscriptionPlan,
};
