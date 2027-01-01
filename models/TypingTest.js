const mongoose = require("mongoose");

const typingTestSettingsSchema = new mongoose.Schema(
  {
    evaluation: {
      maximumErrorPercentageUR: { type: Number, min: 0, max: 100, default: 5 },
      maximumErrorPercentageOther: { type: Number, min: 0, max: 100, default: 10 },
      minimumNetWpm: { type: Number, min: 0, default: 0 },
      fullErrorPenalty: { type: Number, min: 0, default: 5 },
      halfErrorPenalty: { type: Number, min: 0, default: 2.5 },
      maximumErrors: { type: Number, min: 0, default: 0 },
    },
    behaviour: {
      hideParagraph: { type: Boolean, default: false },
      disableBackspace: { type: Boolean, default: false },
      disableScrolling: { type: Boolean, default: false },
      requireFullscreen: { type: Boolean, default: false },
      allowCopyPaste: { type: Boolean, default: false },
    },
    passingCriteria: {
      requireMaximumErrorPercentage: { type: Boolean, default: true },
      requireMinimumNetWpm: { type: Boolean, default: false },
      requireMaximumErrors: { type: Boolean, default: false },
      requireAllConditions: { type: Boolean, default: true },
    },
  },
  { _id: false }
);

const typingTestSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    duration: {
      type: Number,
      required: true,
      min: 1,
      max: 60,
    },
    difficulty: {
      type: String,
      enum: ["Easy", "Medium", "Hard"],
      required: true,
    },
    passageCount: {
      type: Number,
      required: true,
      min: 1,
      max: 1000,
    },
    paragraphs: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Paragraph",
      },
    ],
    settings: {
      type: typingTestSettingsSchema,
      default: () => ({}),
    },
    status: {
      type: String,
      enum: ["Draft", "Published"],
      default: "Draft",
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("TypingTest", typingTestSchema);
