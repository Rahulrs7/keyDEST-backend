const ExamCategory = require("../models/ExamCategory");

// GET ACTIVE EXAM CATEGORIES - PUBLIC
const getPublicExamCategories = async (req, res) => {
  try {
    const categories = await ExamCategory.find({
      isActive: true,
    })
      .select("name slug description isActive")
      .sort({ name: 1 })
      .lean();

    res.status(200).json({
      success: true,
      categories,
    });

  } catch (error) {
    console.error("Get public exam categories error:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to fetch exam categories.",
    });
  }
};

module.exports = {
  getPublicExamCategories,
};