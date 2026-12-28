const Admin = require("../models/Admin");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const mongoose = require("mongoose");
const Paragraph = require("../models/Paragraph");
const fs = require("fs");
const path = require("path");
const TypingTest = require("../models/TypingTest");
const ExamCategory = require("../models/ExamCategory");
const Payment = require("../models/Payment");
const Subscription = require("../models/Subscription");
const TypingResult = require("../models/TypingResult");

const generateToken = (adminId) => {
  return jwt.sign(
    { id: adminId },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );
};

// ADMIN LOGIN
const loginAdmin = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    const admin = await Admin.findOne({
      email: email.toLowerCase().trim(),
    }).select("+password");

    if (!admin || !admin.isActive) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const isMatch = await bcrypt.compare(password, admin.password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const token = generateToken(admin._id);

    res.cookie("adminToken", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000,
    });

    res.status(200).json({
      success: true,
      message: "Login successful.",
      admin: {
        id: admin._id,
        email: admin.email,
      },
    });
  } catch (error) {
    console.error("Admin login error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error during login.",
    });
  }
};

// ADMIN LOGOUT
const logoutAdmin = (req, res) => {
  res.clearCookie("adminToken", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
  });

  res.status(200).json({
    success: true,
    message: "Logged out successfully.",
  });
};

// CHECK ADMIN AUTHENTICATION
const getAdminProfile = async (req, res) => {
  res.status(200).json({
    success: true,
    admin: {
      id: req.admin._id,
      email: req.admin.email,
    },
  });
};

// GET ALL USERS
const getAllUsers = async (req, res) => {
  try {
    const {
      search = "",
      status = "All",
      page = 1,
      limit = 10,
    } = req.query;

    const pageNumber = Math.max(1, parseInt(page) || 1);
    const limitNumber = Math.min(
      100,
      Math.max(1, parseInt(limit) || 10)
    );

    const query = {};

    // Search by name or email
    if (search.trim()) {
      const searchRegex = new RegExp(
        search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i"
      );

      query.$or = [
        { name: searchRegex },
        { email: searchRegex },
      ];
    }

    // Filter by account status
    if (status === "Active") {
      query.isActive = true;
    } else if (status === "Inactive") {
      query.isActive = false;
    }

    const totalUsers = await User.countDocuments(query);

    const users = await User.find(query)
      .select("-password")
      .sort({ createdAt: -1 })
      .skip((pageNumber - 1) * limitNumber)
      .limit(limitNumber);

    res.status(200).json({
      success: true,
      users,
      pagination: {
        totalUsers,
        currentPage: pageNumber,
        totalPages: Math.ceil(totalUsers / limitNumber),
        limit: limitNumber,
      },
    });

  } catch (error) {
    console.error("Get users error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error while fetching users.",
    });
  }
};

// GET USER BY ID
const getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    const user = await User.findById(id).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    res.status(200).json({
      success: true,
      user,
    });

  } catch (error) {
    console.error("Get user error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error while fetching user.",
    });
  }
};

// UPDATE USER STATUS
const updateUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Valid account status is required.",
      });
    }

    const user = await User.findByIdAndUpdate(
      id,
      { isActive },
      { new: true, runValidators: true }
    ).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: `User ${isActive ? "activated" : "deactivated"} successfully.`,
      user,
    });

  } catch (error) {
    console.error("Update user status error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error while updating user status.",
    });
  }
};

// DELETE USER
const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    const user = await User.findByIdAndDelete(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: "User deleted successfully.",
    });

  } catch (error) {
    console.error("Delete user error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error while deleting user.",
    });
  }
};

// GET USER STATISTICS
const getUserStats = async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();

    const activeUsers = await User.countDocuments({
      isActive: true,
    });

    const inactiveUsers = await User.countDocuments({
      isActive: false,
    });

    res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        activeUsers,
        inactiveUsers,
      },
    });

  } catch (error) {
    console.error("User statistics error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error while fetching statistics.",
    });
  }
};

// HELPER: Calculate word count
const calculateWordCount = (content) => {
  const trimmed = content.trim();

  return trimmed ? trimmed.split(/\s+/u).length : 0;
};
// CHECK FREE PARAGRAPH LIMIT
const checkFreeParagraphLimit = async (
  category,
  paragraphId = null
) => {
  const query = {
    category,
    status: "Published",
    accessType: "Free",
  };

  if (paragraphId) {
    query._id = { $ne: paragraphId };
  }

  const count = await Paragraph.countDocuments(query);

  return count < 3;
};

// GET ALL PARAGRAPHS
const getAllParagraphs = async (req, res) => {
  try {
    const {
      search = "",
      language = "All",
      category = "All",
      difficulty = "All",
      status = "All",
    } = req.query;

    const query = {};

    if (search.trim()) {
      const searchRegex = new RegExp(
        search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i"
      );

      query.$or = [
        { title: searchRegex },
        { content: searchRegex },
      ];
    }

    if (language !== "All") query.language = language;
    if (category !== "All") query.category = category;
    if (difficulty !== "All") query.difficulty = difficulty;
    if (status !== "All") query.status = status;

    const paragraphs = await Paragraph.find(query)
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      paragraphs,
    });
  } catch (error) {
    console.error("Get paragraphs error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error while fetching paragraphs.",
    });
  }
};


// GET PARAGRAPH STATISTICS
const getParagraphStats = async (req, res) => {
  try {
    const totalParagraphs = await Paragraph.countDocuments();

    const englishParagraphs = await Paragraph.countDocuments({
      language: "English",
    });

    const hindiParagraphs = await Paragraph.countDocuments({
      language: "Hindi",
    });

    const uploadedPDFs = await Paragraph.countDocuments({
      pdfUrl: { $ne: "" },
    });

    res.status(200).json({
      success: true,
      stats: {
        totalParagraphs,
        englishParagraphs,
        hindiParagraphs,
        uploadedPDFs,
      },
    });
  } catch (error) {
    console.error("Paragraph stats error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error while fetching paragraph statistics.",
    });
  }
};


// CREATE PARAGRAPH
const createParagraph = async (req, res) => {
  try {
    const {
      title,
      language,
      category,
      difficulty,
      status,
      content,
      accessType,
    } = req.body;

    if (
      !title?.trim() ||
      !language ||
      !category ||
      !content?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required paragraph details.",
      });
    }

    const selectedAccessType = accessType || "Premium";

if (!["Free", "Premium"].includes(selectedAccessType)) {
  return res.status(400).json({
    success: false,
    message: "Invalid paragraph access type.",
  });
}

if (status === "Published" && selectedAccessType === "Free") {
  const canAddFree = await checkFreeParagraphLimit(category);

  if (!canAddFree) {
    return res.status(400).json({
      success: false,
      message: "Maximum 3 free published paragraphs are allowed per category.",
    });
  }
}

    const paragraph = await Paragraph.create({
      title,
      language,
      category,
      difficulty: difficulty || "Easy",
      status: status || "Draft",
      accessType: selectedAccessType,
      content,
      wordCount: calculateWordCount(content),
      pdfName: req.file?.originalname || "",
      pdfUrl: req.file
        ? `/uploads/paragraphs/${req.file.filename}`
        : "",
    });

    res.status(201).json({
      success: true,
      message: "Paragraph created successfully.",
      paragraph,
    });
  } catch (error) {
    if (req.file) {
      fs.unlink(req.file.path, () => {});
    }

    console.error("Create paragraph error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error while creating paragraph.",
    });
  }
};


// UPDATE PARAGRAPH
const updateParagraph = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid paragraph ID.",
      });
    }

    const paragraph = await Paragraph.findById(id);

    if (!paragraph) {
      if (req.file) fs.unlink(req.file.path, () => {});

      return res.status(404).json({
        success: false,
        message: "Paragraph not found.",
      });
    }

    const {
      title,
      language,
      category,
      difficulty,
      status,
      content,
      accessType,
    } = req.body;

    if (
      !title?.trim() ||
      !language ||
      !category ||
      !content?.trim()
    ) {
      if (req.file) fs.unlink(req.file.path, () => {});

      return res.status(400).json({
        success: false,
        message: "Please provide all required paragraph details.",
      });
    }

    const selectedAccessType =
      accessType || paragraph.accessType || "Premium";
    const selectedStatus = status || paragraph.status || "Draft";

    if (!["Free", "Premium"].includes(selectedAccessType)) {
      if (req.file) fs.unlink(req.file.path, () => {});

      return res.status(400).json({
        success: false,
        message: "Invalid paragraph access type.",
      });
    }

    if (!["Draft", "Published"].includes(selectedStatus)) {
      if (req.file) fs.unlink(req.file.path, () => {});

      return res.status(400).json({
        success: false,
        message: "Invalid publication status.",
      });
    }

    if (
      selectedStatus === "Published" &&
      selectedAccessType === "Free"
    ) {
      const canAddFree = await checkFreeParagraphLimit(
        category,
        paragraph._id
      );

      if (!canAddFree) {
        if (req.file) fs.unlink(req.file.path, () => {});

        return res.status(400).json({
          success: false,
          message:
            "Maximum 3 free published paragraphs are allowed per category.",
        });
      }
    }

    const oldPdfUrl = paragraph.pdfUrl;

    paragraph.title = title;
    paragraph.language = language;
    paragraph.category = category;
    paragraph.difficulty = difficulty || "Easy";
    paragraph.status = selectedStatus;
    paragraph.content = content;
    paragraph.wordCount = calculateWordCount(content);
    paragraph.accessType = selectedAccessType;

    if (req.file) {
      paragraph.pdfName = req.file.originalname;
      paragraph.pdfUrl = `/uploads/paragraphs/${req.file.filename}`;
    }

    await paragraph.save();

    // Remove old PDF after successful database update
    if (req.file && oldPdfUrl) {
      const oldPath = path.join(
        __dirname,
        "..",
        oldPdfUrl.replace(/^\/uploads\//, "uploads/")
      );

      fs.unlink(oldPath, () => {});
    }

    res.status(200).json({
      success: true,
      message: "Paragraph updated successfully.",
      paragraph,
    });
  } catch (error) {
    if (req.file) {
      fs.unlink(req.file.path, () => {});
    }

    console.error("Update paragraph error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error while updating paragraph.",
    });
  }
};


// DELETE PARAGRAPH
const deleteParagraph = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid paragraph ID.",
      });
    }

    const paragraph = await Paragraph.findByIdAndDelete(id);

    if (!paragraph) {
      return res.status(404).json({
        success: false,
        message: "Paragraph not found.",
      });
    }

    if (paragraph.pdfUrl) {
      const pdfPath = path.join(
        __dirname,
        "..",
        paragraph.pdfUrl.replace(/^\/uploads\//, "uploads/")
      );

      fs.unlink(pdfPath, () => {});
    }

    res.status(200).json({
      success: true,
      message: "Paragraph deleted successfully.",
    });
  } catch (error) {
    console.error("Delete paragraph error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error while deleting paragraph.",
    });
  }
};


// TOGGLE PARAGRAPH STATUS
const updateParagraphStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid paragraph ID.",
      });
    }

    if (!["Draft", "Published"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid publication status.",
      });
    }

    const paragraph = await Paragraph.findById(id);

    if (!paragraph) {
      return res.status(404).json({
        success: false,
        message: "Paragraph not found.",
      });
    }

    if (
      status === "Published" &&
      paragraph.accessType === "Free"
    ) {
      const canPublish = await checkFreeParagraphLimit(
        paragraph.category,
        paragraph._id
      );

      if (!canPublish) {
        return res.status(400).json({
          success: false,
          message:
            "Maximum 3 free published paragraphs are allowed per category.",
        });
      }
    }

    paragraph.status = status;
    await paragraph.save();

    res.status(200).json({
      success: true,
      message: "Paragraph status updated successfully.",
      paragraph,
    });
  } catch (error) {
    console.error("Paragraph status error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error while updating paragraph status.",
    });
  }
};

// Normalize optional per-test settings. Defaults preserve the current behaviour.
const normalizeTypingTestSettings = (input = {}) => {
  const evaluation = input.evaluation || {};
  const behaviour = input.behaviour || {};
  const passingCriteria = input.passingCriteria || {};

  const numberOrDefault = (value, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  };

  return {
    evaluation: {
      minimumAccuracy: numberOrDefault(evaluation.minimumAccuracy, 90),
      minimumNetWpm: numberOrDefault(evaluation.minimumNetWpm, 0),
      fullErrorPenalty: numberOrDefault(evaluation.fullErrorPenalty, 5),
      halfErrorPenalty: numberOrDefault(evaluation.halfErrorPenalty, 2.5),
      maximumErrors: numberOrDefault(evaluation.maximumErrors, 0),
    },
    behaviour: {
      hideParagraph: Boolean(behaviour.hideParagraph ?? false),
      disableBackspace: Boolean(behaviour.disableBackspace ?? false),
      disableScrolling: Boolean(behaviour.disableScrolling ?? false),
      requireFullscreen: Boolean(behaviour.requireFullscreen ?? false),
      allowCopyPaste: Boolean(behaviour.allowCopyPaste ?? false),
    },
    passingCriteria: {
      requireMinimumAccuracy: Boolean(passingCriteria.requireMinimumAccuracy ?? true),
      requireMinimumNetWpm: Boolean(passingCriteria.requireMinimumNetWpm ?? false),
      requireMaximumErrors: Boolean(passingCriteria.requireMaximumErrors ?? false),
      requireAllConditions: Boolean(passingCriteria.requireAllConditions ?? true),
    },
  };
};

const validateTypingTestSettings = (settings) => {
  const { evaluation } = settings;

  if (
    evaluation.minimumAccuracy < 0 ||
    evaluation.minimumAccuracy > 100 ||
    evaluation.minimumNetWpm < 0 ||
    evaluation.fullErrorPenalty < 0 ||
    evaluation.halfErrorPenalty < 0 ||
    evaluation.maximumErrors < 0
  ) {
    return "Evaluation settings contain invalid values.";
  }

  if (
    !Number.isFinite(evaluation.minimumAccuracy) ||
    !Number.isFinite(evaluation.minimumNetWpm) ||
    !Number.isFinite(evaluation.fullErrorPenalty) ||
    !Number.isFinite(evaluation.halfErrorPenalty) ||
    !Number.isInteger(evaluation.maximumErrors)
  ) {
    return "Evaluation settings must contain valid numbers.";
  }

  return null;
};

// ========================================
// TYPING TEST MANAGEMENT
// ========================================


// GET ALL TYPING TESTS
const getAllTypingTests = async (req, res) => {
  try {
    const {
      search = "",
      category = "All",
      difficulty = "All",
      status = "All",
    } = req.query;

    const query = {};

    if (search.trim()) {
      const searchRegex = new RegExp(
        search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i"
      );

      query.title = searchRegex;
    }

    if (category !== "All") {
      query.category = category;
    }

    if (difficulty !== "All") {
      query.difficulty = difficulty;
    }

    if (status !== "All") {
      query.status = status;
    }

    const tests = await TypingTest.find(query)
      .populate("paragraphs", "title language category difficulty wordCount")
      .sort({ createdAt: -1 });

    const formattedTests = tests.map((test) => ({
      id: test._id,
      _id: test._id,
      title: test.title,
      category: test.category,
      duration: test.duration,
      difficulty: test.difficulty,
      passages: test.passageCount,
      settings: test.settings,
      status: test.status,
      createdAt: test.createdAt,
      paragraphs: test.paragraphs,
    }));

    res.status(200).json({
      success: true,
      tests: formattedTests,
    });

  } catch (error) {
    console.error("Get typing tests error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error while fetching typing tests.",
    });
  }
};


// GET TYPING TEST STATISTICS
const getTypingTestStats = async (req, res) => {
  try {
    const totalTests = await TypingTest.countDocuments();

    const publishedTests = await TypingTest.countDocuments({
      status: "Published",
    });

    const draftTests = await TypingTest.countDocuments({
      status: "Draft",
    });

    res.status(200).json({
      success: true,
      stats: {
        totalTests,
        publishedTests,
        draftTests,
      },
    });

  } catch (error) {
    console.error("Typing test stats error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error while fetching typing test statistics.",
    });
  }
};


// CREATE TYPING TEST
const createTypingTest = async (req, res) => {
  try {
    const {
      title,
      category,
      duration,
      difficulty,
      passages,
      status,
      settings: submittedSettings,
    } = req.body;

    const passageCount = Number(passages);
    const testDuration = Number(duration);
    const settings = normalizeTypingTestSettings(submittedSettings);
    const settingsError = validateTypingTestSettings(settings);

    if (
      !title?.trim() ||
      !category ||
      !difficulty ||
      !Number.isInteger(passageCount) ||
      !Number.isInteger(testDuration)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid typing test details.",
      });
    }

    if (!["Easy", "Medium", "Hard"].includes(difficulty)) {
      return res.status(400).json({
        success: false,
        message: "Invalid typing test difficulty.",
      });
    }

    if (settingsError) {
      return res.status(400).json({
        success: false,
        message: settingsError,
      });
    }

    if (passageCount < 1 || passageCount > 1000) {
      return res.status(400).json({
        success: false,
        message: "Passages must be between 1 and 1000.",
      });
    }

    if (testDuration < 1 || testDuration > 60) {
      return res.status(400).json({
        success: false,
        message: "Duration must be between 1 and 60 minutes.",
      });
    }

    const requestedStatus = status || "Draft";
    if (!["Draft", "Published"].includes(requestedStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid publication status.",
      });
    }

    // Find matching published paragraphs.
    const matchingParagraphs = await Paragraph.aggregate([
      {
        $match: {
          category,
          difficulty,
          status: "Published",
        },
      },
      {
        $sample: {
          size: passageCount,
        },
      },
    ]);

    if (matchingParagraphs.length < passageCount) {
      return res.status(400).json({
        success: false,
        message: `Only ${matchingParagraphs.length} matching published paragraphs are available. You requested ${passageCount}.`,
      });
    }

    const paragraphIds = matchingParagraphs.map(
      (paragraph) => paragraph._id
    );

    const test = await TypingTest.create({
      title: title.trim(),
      category,
      duration: testDuration,
      difficulty,
      passageCount,
      paragraphs: paragraphIds,
      settings,
      status: requestedStatus,
    });

    const populatedTest = await TypingTest.findById(test._id)
      .populate("paragraphs", "title language category difficulty wordCount");

    res.status(201).json({
      success: true,
      message: "Typing test created successfully.",
      test: {
        ...populatedTest.toObject(),
        id: populatedTest._id,
        passages: populatedTest.passageCount,
      },
    });
  } catch (error) {
    console.error("Create typing test error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error while creating typing test.",
    });
  }
};


// UPDATE TYPING TEST
const updateTypingTest = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid typing test ID.",
      });
    }

    const test = await TypingTest.findById(id);

    if (!test) {
      return res.status(404).json({
        success: false,
        message: "Typing test not found.",
      });
    }

    const {
      title,
      category,
      duration,
      difficulty,
      passages,
      status,
      settings: submittedSettings,
    } = req.body;

    const passageCount = Number(passages);
    const testDuration = Number(duration);
    const settings = normalizeTypingTestSettings(
      submittedSettings ?? test.settings?.toObject?.() ?? test.settings ?? {}
    );
    const settingsError = validateTypingTestSettings(settings);

    if (
      !title?.trim() ||
      !category ||
      !difficulty ||
      !Number.isInteger(passageCount) ||
      !Number.isInteger(testDuration)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid typing test details.",
      });
    }

    if (!["Easy", "Medium", "Hard"].includes(difficulty)) {
      return res.status(400).json({
        success: false,
        message: "Invalid typing test difficulty.",
      });
    }

    if (settingsError) {
      return res.status(400).json({
        success: false,
        message: settingsError,
      });
    }

    if (passageCount < 1 || passageCount > 1000) {
      return res.status(400).json({
        success: false,
        message: "Passages must be between 1 and 1000.",
      });
    }

    if (testDuration < 1 || testDuration > 60) {
      return res.status(400).json({
        success: false,
        message: "Duration must be between 1 and 60 minutes.",
      });
    }

    if (status && !["Draft", "Published"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid publication status.",
      });
    }

    // Keep existing assigned paragraphs that still match.
    const existingParagraphs = await Paragraph.find({
      _id: { $in: test.paragraphs },
      category,
      difficulty,
      status: "Published",
    }).select("_id");

    let paragraphIds = existingParagraphs
      .slice(0, passageCount)
      .map((paragraph) => paragraph._id);

    // Find additional paragraphs if needed.
    const remainingCount = passageCount - paragraphIds.length;

    if (remainingCount > 0) {
      const additionalParagraphs = await Paragraph.aggregate([
        {
          $match: {
            category,
            difficulty,
            status: "Published",
            _id: {
              $nin: paragraphIds,
            },
          },
        },
        {
          $sample: {
            size: remainingCount,
          },
        },
      ]);

      paragraphIds = [
        ...paragraphIds,
        ...additionalParagraphs.map((paragraph) => paragraph._id),
      ];
    }

    if (paragraphIds.length < passageCount) {
      return res.status(400).json({
        success: false,
        message: `Only ${paragraphIds.length} matching published paragraphs are available. You requested ${passageCount}.`,
      });
    }

    test.title = title.trim();
    test.category = category;
    test.duration = testDuration;
    test.difficulty = difficulty;
    test.passageCount = passageCount;
    test.paragraphs = paragraphIds;
    test.settings = settings;

    if (status) {
      test.status = status;
    }

    await test.save();

    const updatedTest = await TypingTest.findById(test._id)
      .populate("paragraphs", "title language category difficulty wordCount");

    res.status(200).json({
      success: true,
      message: "Typing test updated successfully.",
      test: {
        ...updatedTest.toObject(),
        id: updatedTest._id,
        passages: updatedTest.passageCount,
      },
    });
  } catch (error) {
    console.error("Update typing test error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error while updating typing test.",
    });
  }
};


// UPDATE TYPING TEST STATUS
const updateTypingTestStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid typing test ID.",
      });
    }

    if (!["Draft", "Published"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid publication status.",
      });
    }

    const test = await TypingTest.findById(id);

    if (!test) {
      return res.status(404).json({
        success: false,
        message: "Typing test not found.",
      });
    }

    // Verify that all assigned paragraphs are still published
    if (status === "Published") {
      const availableCount = await Paragraph.countDocuments({
        _id: { $in: test.paragraphs },
        status: "Published",
      });

      if (availableCount !== test.passageCount) {
        return res.status(400).json({
          success: false,
          message: "Some assigned paragraphs are no longer published. Edit the test before publishing.",
        });
      }
    }

    test.status = status;
    await test.save();

    res.status(200).json({
      success: true,
      message: `Typing test ${status.toLowerCase()} successfully.`,
      test,
    });

  } catch (error) {
    console.error("Typing test status error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error while updating typing test status.",
    });
  }
};


// DELETE TYPING TEST
const deleteTypingTest = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid typing test ID.",
      });
    }

    const test = await TypingTest.findByIdAndDelete(id);

    if (!test) {
      return res.status(404).json({
        success: false,
        message: "Typing test not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Typing test deleted successfully.",
    });

  } catch (error) {
    console.error("Delete typing test error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error while deleting typing test.",
    });
  }
};

const getExamCategories = async (req, res) => {
  try {
    const categories = await ExamCategory.find().sort({ name: 1 });

    res.status(200).json({
      success: true,
      categories,
    });
  } catch (error) {
    console.error("Get exam categories:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to fetch exam categories.",
    });
  }
};

const createExamCategory = async (req, res) => {
  try {
    const { name, description } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Category name is required.",
      });
    }

    const cleanName = name.trim();

    const existing = await ExamCategory.findOne({
      name: { $regex: `^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "This exam category already exists.",
      });
    }

    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    const category = await ExamCategory.create({
      name: cleanName,
      slug,
      description: description || "",
    });

    res.status(201).json({
      success: true,
      message: "Exam category created successfully.",
      category,
    });
  } catch (error) {
    console.error("Create exam category:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to create exam category.",
    });
  }
};

const updateExamCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID.",
      });
    }

    if (!name?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Category name is required.",
      });
    }

    const cleanName = name.trim();

    const duplicate = await ExamCategory.findOne({
      _id: { $ne: id },
      name: { $regex: `^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
    });

    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: "Another category already uses this name.",
      });
    }

    const category = await ExamCategory.findById(id);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found.",
      });
    }

    const oldName = category.name;

    category.name = cleanName;
    category.slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    category.description = description || "";

    await category.save();

    // Keep existing records synchronized with the renamed category.
    await Promise.all([
      Paragraph.updateMany(
        { category: oldName },
        { $set: { category: cleanName } }
      ),
      TypingTest.updateMany(
        { category: oldName },
        { $set: { category: cleanName } }
      ),
    ]);

    res.status(200).json({
      success: true,
      message: "Exam category updated successfully.",
      category,
    });
  } catch (error) {
    console.error("Update exam category:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to update exam category.",
    });
  }
};

const updateExamCategoryStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID.",
      });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Valid category status is required.",
      });
    }

    const category = await ExamCategory.findByIdAndUpdate(
      id,
      { isActive },
      { new: true, runValidators: true }
    );

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: `Category ${isActive ? "activated" : "deactivated"} successfully.`,
      category,
    });
  } catch (error) {
    console.error("Update category status:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to update category status.",
    });
  }
};

const deleteExamCategory = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID.",
      });
    }

    const category = await ExamCategory.findById(id);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found.",
      });
    }

    const [paragraphCount, testCount] = await Promise.all([
      Paragraph.countDocuments({ category: category.name }),
      TypingTest.countDocuments({ category: category.name }),
    ]);

    if (paragraphCount > 0 || testCount > 0) {
      return res.status(400).json({
        success: false,
        message: "This category is in use. Deactivate it instead of deleting it.",
        paragraphCount,
        testCount,
      });
    }

    await category.deleteOne();

    res.status(200).json({
      success: true,
      message: "Exam category deleted successfully.",
    });
  } catch (error) {
    console.error("Delete exam category:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to delete exam category.",
    });
  }
};




// ========================================
// ADMIN DASHBOARD ANALYTICS
// All metrics are calculated from MongoDB.
// ========================================
const getDashboardStats = async (req, res) => {
  try {
    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    const eightMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 7, 1);

    const [
      totalUsers,
      activeUsers,
      totalTypingTests,
      averageResult,
      userGrowthRaw,
      typingActivityRaw,
      latestUsersRaw,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isActive: true }),
      TypingResult.countDocuments(),
      TypingResult.aggregate([
        { $group: { _id: null, averageWPM: { $avg: "$netWPM" } } },
      ]),
      User.aggregate([
        { $match: { createdAt: { $gte: eightMonthsAgo } } },
        {
          $group: {
            _id: {
              year: { $year: "$createdAt" },
              month: { $month: "$createdAt" },
            },
            users: { $sum: 1 },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } },
      ]),
      TypingResult.aggregate([
        { $match: { completedAt: { $gte: startOfToday } } },
        {
          $group: {
            _id: { $dayOfWeek: "$completedAt" },
            tests: { $sum: 1 },
          },
        },
      ]),
      User.find()
        .select("name email isActive createdAt")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
    ]);

    const monthLabels = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const growthMap = new Map(
      userGrowthRaw.map((item) => [
        `${item._id.year}-${item._id.month}`,
        item.users,
      ])
    );
    const userGrowth = Array.from({ length: 8 }, (_, index) => {
      const date = new Date(eightMonthsAgo.getFullYear(), eightMonthsAgo.getMonth() + index, 1);
      return {
        month: monthLabels[date.getMonth()],
        users: growthMap.get(`${date.getFullYear()}-${date.getMonth() + 1}`) || 0,
      };
    });

    // MongoDB $dayOfWeek: Sunday=1 ... Saturday=7. Display Monday first.
    const activityMap = new Map(typingActivityRaw.map((item) => [item._id, item.tests]));
    const typingActivity = [
      { day: "Mon", dayNumber: 2 },
      { day: "Tue", dayNumber: 3 },
      { day: "Wed", dayNumber: 4 },
      { day: "Thu", dayNumber: 5 },
      { day: "Fri", dayNumber: 6 },
      { day: "Sat", dayNumber: 7 },
      { day: "Sun", dayNumber: 1 },
    ].map(({ day, dayNumber }) => ({
      day,
      tests: activityMap.get(dayNumber) || 0,
    }));

    const recentUserIds = latestUsersRaw.map((user) => user._id);
    const testCounts = await TypingResult.aggregate([
      { $match: { user: { $in: recentUserIds } } },
      { $group: { _id: "$user", tests: { $sum: 1 } } },
    ]);
    const testCountMap = new Map(
      testCounts.map((item) => [String(item._id), item.tests])
    );

    const recentUsers = latestUsersRaw.map((user) => ({
      _id: user._id,
      name: user.name,
      email: user.email,
      initials: (user.name || "?")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase(),
      tests: testCountMap.get(String(user._id)) || 0,
      status: user.isActive ? "Active" : "Inactive",
      createdAt: user.createdAt,
    }));

    return res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        activeUsers,
        totalTypingTests,
        averageWPM: Number((averageResult[0]?.averageWPM || 0).toFixed(1)),
      },
      userGrowth,
      typingActivity,
      recentUsers,
      generatedAt: now,
    });
  } catch (error) {
    console.error("Admin dashboard analytics error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load dashboard analytics.",
    });
  }
};

// ========================================
// SUBSCRIPTION & PAYMENT MONITORING
// Read-only admin endpoints. Payment records are the source of truth
// for transactions; subscriptions show the resulting access period.
// ========================================

const getAllSubscriptions = async (req, res) => {
  try {
    const {
      search = "",
      status = "All",
      page = 1,
      limit = 10,
    } = req.query;

    const pageNumber = Math.max(1, parseInt(page, 10) || 1);
    const limitNumber = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
    const now = new Date();
    const query = {};

    if (["active", "expired", "cancelled"].includes(status.toLowerCase())) {
      query.status = status.toLowerCase();
    } else if (status !== "All") {
      return res.status(400).json({ success: false, message: "Invalid subscription status." });
    }

    if (search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      const matchingUsers = await User.find({ $or: [{ name: regex }, { email: regex }] }).select("_id").lean();
      query.$or = [
        { planName: regex },
        { planId: regex },
        { user: { $in: matchingUsers.map((user) => user._id) } },
      ];
    }

    // Keep the persisted status accurate for subscriptions whose expiry passed.
    await Subscription.updateMany(
      { status: "active", expiresAt: { $lte: now } },
      { $set: { status: "expired" } }
    );

    const [totalSubscriptions, subscriptions] = await Promise.all([
      Subscription.countDocuments(query),
      Subscription.find(query)
        .populate("user", "name email")
        .populate("payment", "status razorpayOrderId razorpayPaymentId paidAt amount currency")
        .sort({ createdAt: -1 })
        .skip((pageNumber - 1) * limitNumber)
        .limit(limitNumber)
        .lean(),
    ]);

    return res.status(200).json({
      success: true,
      subscriptions,
      pagination: {
        totalItems: totalSubscriptions,
        currentPage: pageNumber,
        totalPages: Math.ceil(totalSubscriptions / limitNumber),
        limit: limitNumber,
      },
    });
  } catch (error) {
    console.error("Admin get subscriptions error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to fetch subscriptions." });
  }
};

const getAllPayments = async (req, res) => {
  try {
    const {
      search = "",
      status = "All",
      page = 1,
      limit = 10,
    } = req.query;

    const pageNumber = Math.max(1, parseInt(page, 10) || 1);
    const limitNumber = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
    const query = {};

    if (["created", "paid", "failed", "refunded"].includes(status.toLowerCase())) {
      query.status = status.toLowerCase();
    } else if (status !== "All") {
      return res.status(400).json({ success: false, message: "Invalid payment status." });
    }

    if (search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      const matchingUsers = await User.find({ $or: [{ name: regex }, { email: regex }] }).select("_id").lean();
      query.$or = [
        { planName: regex },
        { planId: regex },
        { razorpayOrderId: regex },
        { razorpayPaymentId: regex },
        { user: { $in: matchingUsers.map((user) => user._id) } },
      ];
    }

    const [totalPayments, payments] = await Promise.all([
      Payment.countDocuments(query),
      Payment.find(query)
        .populate("user", "name email")
        .populate("subscription", "planName startsAt expiresAt status")
        .select("-razorpaySignature")
        .sort({ createdAt: -1 })
        .skip((pageNumber - 1) * limitNumber)
        .limit(limitNumber)
        .lean(),
    ]);

    return res.status(200).json({
      success: true,
      payments,
      pagination: {
        totalItems: totalPayments,
        currentPage: pageNumber,
        totalPages: Math.ceil(totalPayments / limitNumber),
        limit: limitNumber,
      },
    });
  } catch (error) {
    console.error("Admin get payments error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to fetch payments." });
  }
};

module.exports = {
  // Admin authentication
  loginAdmin,
  logoutAdmin,
  getAdminProfile,

  // User management
  getAllUsers,
  getUserById,
  updateUserStatus,
  deleteUser,
  getUserStats,

  // Paragraph management
  getAllParagraphs,
  getParagraphStats,
  createParagraph,
  updateParagraph,
  deleteParagraph,
  updateParagraphStatus,

  // Typing test management
  getAllTypingTests,
  getTypingTestStats,
  createTypingTest,
  updateTypingTest,
  updateTypingTestStatus,
  deleteTypingTest,

  // Exam category management
  getExamCategories,
  createExamCategory,
  updateExamCategory,
  updateExamCategoryStatus,
  deleteExamCategory,

  // Dashboard analytics
  getDashboardStats,

  // Subscription and payment management
  getAllSubscriptions,
  getAllPayments,
};