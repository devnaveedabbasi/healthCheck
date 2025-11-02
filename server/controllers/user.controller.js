const User = require("../models/user.model");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { ApiError } = require("../utils/apiError");
const { ApiResponse } = require("../utils/apiResponse");

// Generate JWT Token
// Make sure you're generating tokens consistently
const generateToken = (userId) => {
  return jwt.sign(
    { userId: userId }, // Use consistent field name
    process.env.JWT_TOKEN_SECRET,
    { expiresIn: "7d" }
  );
};

// In signup/signin controllers

// SIGNUP
const signup = async (req, res, next) => {
  try {
    const { fullName, email, password } = req.body;

    // Validation
    if (!fullName || !email || !password) {
      throw new ApiError(400, "All fields are required");
    }

    if (password.length < 6) {
      throw new ApiError(400, "Password must be at least 6 characters long");
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      throw new ApiError(400, "Invalid email format");
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      throw new ApiError(400, "User already exists with this email");
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const user = await User.create({
      fullName,
      email: email.toLowerCase().trim(),
      password: hashedPassword,
      isVerified: true, // Simple auth - no email verification
    });

    // Generate token
    const token = generateToken(user._id);

    // Remove password from response
    const userResponse = {
      _id: user._id,
      fullName: user.fullName,
      email: user.email,
      isVerified: user.isVerified,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };

    return res
      .status(201)
      .json(
        new ApiResponse(
          201,
          { user: userResponse, token },
          "User registered successfully"
        )
      );
  } catch (error) {
    next(error);
  }
};

// SIGNIN
const signin = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Validation
    if (!email || !password) {
      throw new ApiError(400, "Email and password are required");
    }

    // Find user
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      throw new ApiError(404, "Invalid email or password");
    }

    // Check password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      throw new ApiError(400, "Invalid email or password");
    }

    // Generate token
    const token = generateToken(user._id);

    // Remove password from response
    const userResponse = {
      _id: user._id,
      fullName: user.fullName,
      email: user.email,
      isVerified: user.isVerified,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };

    return res
      .status(200)
      .json(
        new ApiResponse(200, { user: userResponse, token }, "Login successful")
      );
  } catch (error) {
    next(error);
  }
};

// CHECK AUTH
const checkAuth = async (req, res, next) => {
  try {
    const user = req.user;

    if (!user) {
      return next(new ApiError(401, "User not authenticated"));
    }

    const userResponse = {
      _id: user._id,
      fullName: user.fullName,
      email: user.email,
    };

    return res
      .status(200)
      .json(new ApiResponse(200, userResponse, "Authenticated user"));
  } catch (error) {
    next(error);
  }
};

const GetUserDetails = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const user = await User.findById(userId);
    if (!user) {
      return next(new ApiError(404, "User not found"));
    }

    const userResponse = {
      _id: user._id,
      fullName: user.fullName,
      email: user.email,
    };

    return res
      .status(200)
      .json(
        new ApiResponse(200, userResponse, "User details fetched successfully")
      );
  } catch (error) {
    next(error);
  }
};

// LOGOUT
const signout = async (req, res, next) => {
  try {
    // For JWT, we don't need to store token in DB for simple auth
    // Client will remove token from storage

    return res
      .status(200)
      .json(new ApiResponse(200, {}, "Logged out successfully"));
  } catch (error) {
    next(error);
  }
};

module.exports = {
  signup,
  signin,
  signout,
  checkAuth,
  GetUserDetails,
};
