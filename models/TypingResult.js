const mongoose = require("mongoose");

const typingResultSchema = new mongoose.Schema(
    {
        // Candidate who completed the test
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },

        // Test and paragraph references
        typingTest: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TypingTest",
            default: null,
        },

        paragraph: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Paragraph",
            default: null,
        },
        candidateCategory: { type: String, enum: ["UR", "OTHER"], default: "UR" },
        errorPercentageUR: { type: Number, default: 0 },
        errorPercentageOther: { type: Number, default: 0 },
        passed: { type: Boolean, default: null },

        // Test information snapshot
        testType: {
            type: String,
            enum: ["competitive", "normal"],
            default: "competitive",
            required: true,
        },

        passageTitle: {
            type: String,
            required: true,
            trim: true,
        },

        category: {
            type: String,
            default: "",
        },

        difficulty: {
            type: String,
            enum: ["Easy", "Medium", "Hard"],
            default: "Easy",
        },

        // Text comparison
        originalText: {
            type: String,
            required: true,
        },

        typedText: {
            type: String,
            default: "",
        },

        // Test duration in seconds
        duration: {
            type: Number,
            required: true,
            min: 1,
        },

        timeLeft: {
            type: Number,
            default: 0,
            min: 0,
        },

        // Performance metrics
        grossWPM: {
            type: Number,
            default: 0,
        },

        netWPM: {
            type: Number,
            default: 0,
        },

        accuracy: {
            type: Number,
            default: 100,
            min: 0,
            max: 100,
        },

        errorCount: {
            type: Number,
            default: 0,
        },
        halfErrors: {
            type: Number,
            default: 0,
        },

        fullErrors: {
            type: Number,
            default: 0,
        },
        correctChars: {
            type: Number,
            default: 0,
        },

        wordsTyped: {
            type: Number,
            default: 0,
        },

        totalWords: {
            type: Number,
            default: 0,
        },

        completion: {
            type: Number,
            default: 0,
            min: 0,
            max: 100,
        },

        untypedChars: {
            type: Number,
            default: 0,
        },

        typedChars: {
            type: Number,
            default: 0,
        },

        elapsedSeconds: {
            type: Number,
            default: 0,
        },

        backspaceCount: {
            type: Number,
            default: 0,
        },

        completedAt: {
            type: Date,
            default: Date.now,
            index: true,
        },
    },
    {
        timestamps: true,
    }
);

// Efficient candidate history queries
typingResultSchema.index({
    user: 1,
    completedAt: -1,
});

module.exports = mongoose.model(
    "TypingResult",
    typingResultSchema
);