const mongoose = require("mongoose");
const TypingResult = require("../models/TypingResult");
const TypingTest = require("../models/TypingTest");

const tokenize = (text) => text.match(/\S+|\s+/g) || [];
const words = (text) => text.match(/\S+/g) || [];
const isSpace = (value) => /^\s+$/.test(value);

const norm = (value) =>
  value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

const kind = (a, b) =>
  a === b
    ? "correct"
    : norm(a) && norm(a) === norm(b)
      ? "half"
      : "full";

// Compare typed text without penalizing the untyped ending.
const compare = (originalText = "", typedText = "") => {
  const a = tokenize(originalText).filter((token) => !isSpace(token));
  const b = tokenize(typedText).filter((token) => !isSpace(token));

  const n = a.length;
  const m = b.length;

  const dp = Array.from({ length: n + 1 }, () =>
    Array(m + 1).fill(0)
  );

  const back = Array.from({ length: n + 1 }, () =>
    Array(m + 1).fill(null)
  );

  for (let i = 1; i <= n; i++) {
    dp[i][0] = i;
    back[i][0] = "delete";
  }

  for (let j = 1; j <= m; j++) {
    dp[0][j] = j;
    back[0][j] = "insert";
  }

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const pair = kind(a[i - 1], b[j - 1]);

      const cost =
        pair === "correct" ? 0 :
        pair === "half" ? 0.5 : 1;

      const options = [
        {
          value: dp[i - 1][j - 1] + cost,
          operation: "pair",
          rank: 0,
        },
        {
          value: dp[i - 1][j] + 1,
          operation: "delete",
          rank: 1,
        },
        {
          value: dp[i][j - 1] + 1,
          operation: "insert",
          rank: 2,
        },
      ].sort((x, y) => x.value - y.value || x.rank - y.rank);

      dp[i][j] = options[0].value;
      back[i][j] = options[0].operation;
    }
  }

  // Find the best matching endpoint.
  let endI = 0;
  let bestCost = dp[0][m];

  for (let i = 1; i <= n; i++) {
    if (
      dp[i][m] < bestCost ||
      (dp[i][m] === bestCost && i > endI)
    ) {
      bestCost = dp[i][m];
      endI = i;
    }
  }

  let i = endI;
  let j = m;

  let halfErrors = 0;
  let fullErrors = 0;
  let correctWords = 0;

  while (i || j) {
    const operation = back[i][j];

    if (operation === "pair") {
      const pair = kind(a[i - 1], b[j - 1]);

      if (pair === "half") halfErrors++;
      else if (pair === "full") fullErrors++;
      else correctWords++;

      i--;
      j--;
    } else if (operation === "delete") {
      fullErrors++;
      i--;
    } else {
      fullErrors++;
      j--;
    }
  }

  return {
    halfErrors,
    fullErrors,
    correctWords,
    errorPenalty: fullErrors + halfErrors * 0.5,
  };
};

// Calculate typing performance.
const calculateMetrics = (
  originalText,
  typedText,
  duration,
  timeLeft
) => {
  const elapsedSeconds = Math.max(0, duration - timeLeft);
  const minutes = elapsedSeconds / 60;

  const comparison = compare(originalText, typedText);

  const typedChars = [...typedText].length;
  const originalChars = [...originalText].length;

  const grossWPM =
    minutes > 0
      ? Number((typedChars / 5 / minutes).toFixed(2))
      : 0;

  const netWPM =
    minutes > 0
      ? Math.max(
          0,
          Number(
            (
              (typedChars / 5 - comparison.errorPenalty) /
              minutes
            ).toFixed(2)
          )
        )
      : 0;

  const total =
    comparison.correctWords +
    comparison.halfErrors +
    comparison.fullErrors;

  return {
    grossWPM,
    netWPM,

    accuracy: total
      ? Math.max(
          0,
          Math.round(
            (
              (
                comparison.correctWords +
                comparison.halfErrors * 0.5
              ) / total
            ) * 100
          )
        )
      : 100,

    errors: comparison.errorPenalty,
    errorCount: comparison.errorPenalty,

    ...comparison,

    wordsTyped: words(typedText).length,
    totalWords: words(originalText).length,

    attemptedWords: total,

    completion: originalChars
      ? Math.min(
          100,
          Math.round((typedChars / originalChars) * 100)
        )
      : 0,

    untypedChars: Math.max(0, originalChars - typedChars),
    typedChars,
    correctChars: comparison.correctWords,
    elapsedSeconds,
  };
};

// SAVE TYPING RESULT
const saveTypingResult = async (req, res) => {
  try {
    const {
      passageTitle,
      category,
      difficulty,
      originalText,
      typedText,
      duration,
      timeLeft,
      backspaceCount,
      testType,
      paragraph,
      typingTestId,
      candidateCategory = "UR",
    } = req.body;

    if (
      typeof originalText !== "string" ||
      typeof typedText !== "string" ||
      !originalText.trim() ||
      !passageTitle?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid typing result data.",
      });
    }

    const d = Number(duration);
    const left = Number(timeLeft);

    if (
      !Number.isFinite(d) ||
      d < 1 ||
      d > 3600 ||
      !Number.isFinite(left) ||
      left < 0 ||
      left > d
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid test duration.",
      });
    }

    if (
      testType &&
      !["competitive", "normal"].includes(testType)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid test type.",
      });
    }

    const metrics = calculateMetrics(originalText, typedText, d, left);
    const typingTest = mongoose.Types.ObjectId.isValid(typingTestId)
      ? await TypingTest.findById(typingTestId).select("settings").lean()
      : null;
    const evaluation = typingTest?.settings?.evaluation || {};
    const fullPenalty = Math.max(0, Number(evaluation.fullErrorPenalty ?? 5));
    const halfPenalty = Math.max(0, Number(evaluation.halfErrorPenalty ?? 2.5));
    const weightedPenalty = metrics.fullErrors * fullPenalty + metrics.halfErrors * halfPenalty;
    const attempted = Math.max(1, metrics.attemptedWords);
    const errorPercentage = Number(((metrics.errorPenalty / attempted) * 100).toFixed(2));
    const limit = candidateCategory === "UR"
      ? Number(evaluation.maximumErrorPercentageUR ?? 5)
      : Number(evaluation.maximumErrorPercentageOther ?? 10);
    const minNetWpm = Number(evaluation.minimumNetWpm ?? 0);
    const criteria = typingTest?.settings?.passingCriteria || {};
    const checks = [];
    if (criteria.requireMaximumErrorPercentage ?? true) checks.push(errorPercentage <= limit);
    if (criteria.requireMinimumNetWpm) checks.push(metrics.netWPM >= minNetWpm);
    if (criteria.requireMaximumErrors) checks.push(weightedPenalty <= Number(evaluation.maximumErrors ?? 0));
    const passed = checks.length === 0 ? true : (criteria.requireAllConditions ?? true) ? checks.every(Boolean) : checks.some(Boolean);
    metrics.errorPenalty = weightedPenalty;
    metrics.errors = weightedPenalty;
    metrics.errorCount = weightedPenalty;
    metrics.netWPM = metrics.elapsedSeconds > 0
      ? Math.max(0, Number(((metrics.typedChars / 5 - weightedPenalty) / (metrics.elapsedSeconds / 60)).toFixed(2)))
      : 0;
    metrics.errorPercentageUR = errorPercentage;
    metrics.errorPercentageOther = errorPercentage;
    metrics.candidateCategory = candidateCategory === "OTHER" ? "OTHER" : "UR";
    metrics.passed = passed;

    const result = await TypingResult.create({
      user: req.user._id,

      paragraph: mongoose.Types.ObjectId.isValid(paragraph)
        ? paragraph
        : null,

      testType: testType || "competitive",
      typingTest: mongoose.Types.ObjectId.isValid(typingTestId) ? typingTestId : null,
      candidateCategory: candidateCategory === "OTHER" ? "OTHER" : "UR",
      errorPercentageUR: metrics.errorPercentageUR,
      errorPercentageOther: metrics.errorPercentageOther,
      passed: metrics.passed,

      passageTitle: passageTitle.trim(),
      category: category || "",
      difficulty: difficulty || "Easy",

      originalText,
      typedText,

      duration: d,
      timeLeft: left,

      backspaceCount: Math.max(
        0,
        Number(backspaceCount) || 0
      ),

      ...metrics,
    });

    return res.status(201).json({
      success: true,
      message: "Typing result saved successfully.",
      result: {
        id: result._id,
        passageTitle: result.passageTitle,
        metrics,
        completedAt: result.completedAt,
      },
    });

  } catch (error) {
    console.error("Save typing result error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to save typing result.",
    });
  }
};

// GET CANDIDATE TYPING HISTORY
const getTypingHistory = async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);

    const limit = Math.min(
      50,
      Math.max(1, Number(req.query.limit) || 10)
    );

    const skip = (page - 1) * limit;

    const filter = {
      user: req.user._id,
    };

    const [results, total] = await Promise.all([
      TypingResult.find(filter)
        .select("-originalText -typedText")
        .sort({ completedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      TypingResult.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      results,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });

  } catch (error) {
    console.error("Typing history error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch typing history.",
    });
  }
};

// GET ONE RESULT
const getTypingResultById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid result ID.",
      });
    }

    const result = await TypingResult.findOne({
      _id: id,
      user: req.user._id,
    }).lean();

    if (!result) {
      return res.status(404).json({
        success: false,
        message: "Typing result not found.",
      });
    }

    return res.status(200).json({
      success: true,
      result,
    });

  } catch (error) {
    console.error("Typing result details error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch typing result.",
    });
  }
};

// GET CANDIDATE DASHBOARD ANALYTICS
const getDashboardAnalytics = async (req, res) => {
  try {
    const filter = {
      user: req.user._id,
    };

    const [statistics, recentActivity] = await Promise.all([
      TypingResult.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            totalTests: { $sum: 1 },
            averageWPM: { $avg: "$netWPM" },
            averageAccuracy: { $avg: "$accuracy" },
            totalPracticeSeconds: {
              $sum: "$elapsedSeconds",
            },
          },
        },
      ]),

      TypingResult.find(filter)
        .select(
          "passageTitle category difficulty testType netWPM accuracy elapsedSeconds completedAt"
        )
        .sort({ completedAt: -1 })
        .limit(5)
        .lean(),
    ]);

    const stats = statistics[0] || {
      totalTests: 0,
      averageWPM: 0,
      averageAccuracy: 0,
      totalPracticeSeconds: 0,
    };

    return res.status(200).json({
      success: true,

      analytics: {
        totalTests: stats.totalTests,
        averageWPM: Number(
          (stats.averageWPM || 0).toFixed(2)
        ),
        averageAccuracy: Math.round(
          stats.averageAccuracy || 0
        ),
        totalPracticeSeconds:
          stats.totalPracticeSeconds || 0,
      },

      recentActivity,
    });

  } catch (error) {
    console.error("Dashboard analytics error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch dashboard analytics.",
    });
  }
};

module.exports = {
  saveTypingResult,
  getTypingHistory,
  getDashboardAnalytics,
  getTypingResultById,
};