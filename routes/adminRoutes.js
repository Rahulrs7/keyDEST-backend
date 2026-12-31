const express = require("express");

const {
  loginAdmin,
  logoutAdmin,
  getAdminProfile,

  getAllUsers,
  getUserById,
  updateUserStatus,
  deleteUser,
  getUserStats,

  getAllParagraphs,
getParagraphStats,
createParagraph,
updateParagraph,
deleteParagraph,
updateParagraphStatus,

getAllTypingTests,
getTypingTestStats,
createTypingTest,
updateTypingTest,
updateTypingTestStatus,
deleteTypingTest,

getExamCategories,
  createExamCategory,
  updateExamCategory,
  updateExamCategoryStatus,
  deleteExamCategory,
  getAllSubscriptions,
  getAllPayments,
  getDashboardStats,
} = require("../controllers/adminController");

const protectAdmin = require("../middleware/adminAuth");
const uploadParagraphPDF = require("../middleware/paragraphUpload");

const couponController = require("../controllers/couponController");

const router = express.Router();

// COUPON MANAGEMENT
router.get("/coupons", protectAdmin, couponController.listCoupons);
router.post("/coupons", protectAdmin, couponController.createCoupon);
router.put("/coupons/:id", protectAdmin, couponController.updateCoupon);
router.patch("/coupons/:id/status", protectAdmin, couponController.updateCouponStatus);
router.delete("/coupons/:id", protectAdmin, couponController.deleteCoupon);

// ADMIN AUTHENTICATION
router.post("/login", loginAdmin);
router.post("/logout", protectAdmin, logoutAdmin);
router.get("/profile", protectAdmin, getAdminProfile);

// DASHBOARD ANALYTICS
router.get("/dashboard", protectAdmin, getDashboardStats);

// USER MANAGEMENT
router.get("/users", protectAdmin, getAllUsers);

router.get("/users/stats", protectAdmin, getUserStats);

router.get("/users/:id", protectAdmin, getUserById);
// PARAGRAPH MANAGEMENT

router.get(
  "/paragraphs",
  protectAdmin,
  getAllParagraphs
);

router.get(
  "/paragraphs/stats",
  protectAdmin,
  getParagraphStats
);

router.post(
  "/paragraphs",
  protectAdmin,
  uploadParagraphPDF.single("pdf"),
  createParagraph
);

router.put(
  "/paragraphs/:id",
  protectAdmin,
  uploadParagraphPDF.single("pdf"),
  updateParagraph
);

router.patch(
  "/paragraphs/:id/status",
  protectAdmin,
  updateParagraphStatus
);

router.delete(
  "/paragraphs/:id",
  protectAdmin,
  deleteParagraph
);
router.patch(
  "/users/:id/status",
  protectAdmin,
  updateUserStatus
);

router.delete(
  "/users/:id",
  protectAdmin,
  deleteUser
);

// ========================================
// TYPING TEST MANAGEMENT
// ========================================

router.get(
  "/typing-tests",
  protectAdmin,
  getAllTypingTests
);

router.get(
  "/typing-tests/stats",
  protectAdmin,
  getTypingTestStats
);

router.post(
  "/typing-tests",
  protectAdmin,
  createTypingTest
);

router.put(
  "/typing-tests/:id",
  protectAdmin,
  updateTypingTest
);

router.patch(
  "/typing-tests/:id/status",
  protectAdmin,
  updateTypingTestStatus
);

router.delete(
  "/typing-tests/:id",
  protectAdmin,
  deleteTypingTest
);

// EXAM CATEGORY MANAGEMENT

router.get(
  "/exam-categories",
  protectAdmin,
  getExamCategories
);

router.post(
  "/exam-categories",
  protectAdmin,
  createExamCategory
);

router.put(
  "/exam-categories/:id",
  protectAdmin,
  updateExamCategory
);

router.patch(
  "/exam-categories/:id/status",
  protectAdmin,
  updateExamCategoryStatus
);

router.delete(
  "/exam-categories/:id",
  protectAdmin,
  deleteExamCategory
);
// SUBSCRIPTION & PAYMENT MONITORING
router.get("/subscriptions", protectAdmin, getAllSubscriptions);
router.get("/payments", protectAdmin, getAllPayments);

module.exports = router;