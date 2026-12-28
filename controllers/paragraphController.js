const mongoose = require("mongoose");
const Paragraph = require("../models/Paragraph");
const TypingTest = require("../models/TypingTest");
const { hasActivePremiumSubscription } = require("../utils/subscriptionAccess");

const getPublishedParagraphs = async (req, res) => {
  try {
    const query = { status: "Published" };
    if (req.query.category) query.category = req.query.category;

    const isPremium = await hasActivePremiumSubscription(req.user?._id);

    const paragraphs = await Paragraph.find(query)
      .select("title language category difficulty status accessType wordCount pdfUrl createdAt")
      .sort({ createdAt: -1 })
      .lean();

    // Never send locked Premium content in the library listing.
    const safeParagraphs = paragraphs.map((paragraph) => ({
      ...paragraph,
      isLocked: paragraph.accessType === "Premium" && !isPremium,
    }));

    return res.status(200).json({
      success: true,
      isPremium,
      paragraphs: safeParagraphs,
    });
  } catch (error) {
    console.error("Get published paragraphs error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch published paragraphs.",
    });
  }
};

const getPublishedParagraphById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid paragraph ID." });
    }

    const paragraph = await Paragraph.findOne({
      _id: req.params.id,
      status: "Published",
    }).select("-__v").lean();

    if (!paragraph) {
      return res.status(404).json({
        success: false,
        message: "Passage not found or no longer available.",
      });
    }

    const isPremium = await hasActivePremiumSubscription(req.user?._id);
    if (paragraph.accessType === "Premium" && !isPremium) {
      return res.status(403).json({
        success: false,
        code: "PREMIUM_REQUIRED",
        message: "This paragraph requires an active Premium subscription.",
        paragraph: {
          _id: paragraph._id,
          title: paragraph.title,
          category: paragraph.category,
          difficulty: paragraph.difficulty,
          language: paragraph.language,
          accessType: paragraph.accessType,
          wordCount: paragraph.wordCount,
        },
      });
    }

    return res.status(200).json({ success: true, paragraph });
  } catch (error) {
    console.error("Get published paragraph error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch passage.",
    });
  }
};

// Launch one selected paragraph using the newest matching published settings template.
const getParagraphTypingConfig = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid paragraph ID." });
    }

    const paragraph = await Paragraph.findOne({
      _id: id,
      status: "Published",
    }).lean();

    if (!paragraph) {
      return res.status(404).json({ success: false, message: "Paragraph not found." });
    }

    const isPremium = await hasActivePremiumSubscription(req.user?._id);
    if (paragraph.accessType === "Premium" && !isPremium) {
      return res.status(403).json({
        success: false,
        code: "PREMIUM_REQUIRED",
        message: "An active Premium subscription is required to start this paragraph.",
      });
    }

    const template = await TypingTest.findOne({
      category: paragraph.category,
      difficulty: paragraph.difficulty,
      status: "Published",
    })
      .sort({ updatedAt: -1, createdAt: -1 })
      .select("title category difficulty duration settings")
      .lean();

    if (!template) {
      return res.status(404).json({
        success: false,
        code: "TYPING_CONFIG_NOT_FOUND",
        message: `No published typing configuration exists for ${paragraph.category} - ${paragraph.difficulty}.`,
      });
    }

    return res.status(200).json({
      success: true,
      test: {
        id: String(template._id),
        title: template.title,
        category: template.category,
        difficulty: template.difficulty,
        duration: template.duration,
        settings: template.settings,
        passageCount: 1,
        paragraphs: [paragraph],
      },
    });
  } catch (error) {
    console.error("Get paragraph typing config error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to prepare typing test.",
    });
  }
};

module.exports = {
  getPublishedParagraphs,
  getPublishedParagraphById,
  getParagraphTypingConfig,
};
