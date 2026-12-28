const mongoose = require("mongoose");
const TypingTest = require("../models/TypingTest");
const { hasActivePremiumSubscription } = require("../utils/subscriptionAccess");

// Retained for compatibility. Paragraph content is omitted from this listing;
// candidates should launch an individual paragraph through /paragraphs/:id/typing-config.
const getPublicTypingTests = async (req, res) => {
  try {
    const filter = { status: "Published" };
    if (req.query.category) filter.category = req.query.category;

    const tests = await TypingTest.find(filter)
      .select("title category duration difficulty passageCount settings createdAt updatedAt")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({ success: true, tests });
  } catch (error) {
    console.error("Get public typing tests error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch typing tests.",
    });
  }
};

// Legacy route retained safely. It only returns paragraphs the caller is entitled to see.
const getPublicTypingTestById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid typing test ID." });
    }

    const test = await TypingTest.findOne({ _id: id, status: "Published" })
      .populate(
        "paragraphs",
        "title content language category difficulty wordCount pdfUrl status accessType"
      )
      .lean();

    if (!test) {
      return res.status(404).json({ success: false, message: "Typing test not found." });
    }

    const isPremium = await hasActivePremiumSubscription(req.user?._id);
    const paragraphs = (test.paragraphs || []).filter(
      (p) => p && p.status === "Published" &&
        (p.accessType !== "Premium" || isPremium)
    );

    if (!paragraphs.length) {
      return res.status(403).json({
        success: false,
        code: "NO_ACCESSIBLE_PARAGRAPHS",
        message: "No paragraphs in this test are available to your account.",
      });
    }

    return res.status(200).json({
      success: true,
      test: {
        id: test._id,
        title: test.title,
        category: test.category,
        duration: test.duration,
        difficulty: test.difficulty,
        passageCount: paragraphs.length,
        settings: test.settings,
        paragraphs,
      },
    });
  } catch (error) {
    console.error("Get public typing test error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch typing test.",
    });
  }
};

module.exports = { getPublicTypingTests, getPublicTypingTestById };
