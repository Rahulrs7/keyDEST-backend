const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: { 
      type: String, 
      required: true, 
      trim: true },

    email: { 
      type: String, 
      required: true, 
      unique: true, 
      lowercase: true, 
      trim: true },

    // Optional for accounts created through Google Sign-In.
    password: { 
      type: String, 
      required: false, 
      select: false },

    googleId: { 
      type: String, 
      unique: true, 
      sparse: true, 
      select: false },
      
    authProvider: { 
      type: String, 
      enum: ["local", "google"], 
      default: "local" },

    isActive: { 
      type: Boolean, 
      default: true },

    resetPasswordToken: { 
      type: String, 
      select: false },

    resetPasswordExpires: { 
      type: Date, 
      select: false },
  },
  
  { timestamps: true }
);

const User = mongoose.model("User", userSchema);
module.exports = User;
