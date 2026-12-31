const express = require("express");

const {
  registerUser,
  loginUser,
  googleLogin,
  logoutUser,
  getUserProfile,
  forgotPassword,
  resetPassword,
  updateUserProfile,
  changeUserPassword,
} = require("../controllers/userController");

const {
  saveTypingResult,
  getTypingHistory,
  getTypingResultById,
  getDashboardAnalytics,
} = require("../controllers/typingResultController");

const {
  getPublishedParagraphs,
  getPublishedParagraphById,
  getParagraphTypingConfig,
} = require("../controllers/paragraphController");

const { getPublicExamCategories } = require("../controllers/examCategoryController");

const {
  getPublicTypingTests,
  getPublicTypingTestById,
} = require("../controllers/publicTypingTestController");

const {
  getSubscriptionPlans,
  getMySubscription,
} = require("../controllers/subscriptionController");

const {
  createPaymentOrder,
  verifyPayment,
} = require("../controllers/paymentController");

const { previewCoupon } = require("../controllers/couponController");
const protectUser = require("../middleware/userAuth");
const optionalUserAuth = require("../middleware/optionalUserAuth");

const router = express.Router();

// Authentication
router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/google", googleLogin);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password/:token", resetPassword);

// Subscription information
router.get("/subscription/plans", getSubscriptionPlans);
router.get("/subscription/me", protectUser, getMySubscription);

// Coupon validation and payment lifecycle
router.post("/coupons/validate", protectUser, previewCoupon);
router.post("/payments/create-order", protectUser, createPaymentOrder);
router.post("/payments/verify", protectUser, verifyPayment);

// Paragraph library routes
router.get("/paragraphs", optionalUserAuth, getPublishedParagraphs);
router.get("/paragraphs/:id/typing-config", optionalUserAuth, getParagraphTypingConfig);
router.get("/paragraphs/:id", optionalUserAuth, getPublishedParagraphById);
router.get("/exam-categories", getPublicExamCategories);

// Legacy typing-test routes retained for compatibility
router.get("/typing-tests", optionalUserAuth, getPublicTypingTests);
router.get("/typing-tests/:id", optionalUserAuth, getPublicTypingTestById);

// Protected account routes
router.post("/logout", protectUser, logoutUser);
router.get("/profile", protectUser, getUserProfile);
router.put("/profile", protectUser, updateUserProfile);
router.put("/change-password", protectUser, changeUserPassword);

// Candidate typing results
router.post("/typing-results", protectUser, saveTypingResult);
router.get("/typing-results", protectUser, getTypingHistory);
router.get("/typing-results/dashboard", protectUser, getDashboardAnalytics);
router.get("/typing-results/:id", protectUser, getTypingResultById);

module.exports = router;
