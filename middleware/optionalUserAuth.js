const jwt = require("jsonwebtoken");
const User = require("../models/User");

// Allows public routes to identify a logged-in user without requiring login.
const optionalUserAuth = async (req, res, next) => {
  try {
    const token = req.cookies?.userToken;

    if (!token) return next();

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);

    if (user && user.isActive) {
      req.user = user;
    }

    return next();
  } catch (error) {
    // An invalid/expired optional cookie must not block public browsing.
    return next();
  }
};

module.exports = optionalUserAuth;
