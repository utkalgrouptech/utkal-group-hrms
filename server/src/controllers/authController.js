
import bcrypt from "bcryptjs";
import Admin from "../models/Admin.js";
import jwt from "jsonwebtoken";
import { HttpError, handle } from "../utils/http.js";
import { clearFailedLogins } from "../middleware/loginLimiter.js";

const createToken = (admin) =>
  jwt.sign(
    { id: admin._id, role: admin.role, v: admin.tokenVersion },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );

// Register first Super Admin
export const registerSuperAdmin = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // Validate required fields
    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters",
      });
    }

    // Only allow registration if no admin exists
    const adminExists = await Admin.countDocuments();

    if (adminExists > 0) {
      return res.status(403).json({
        success: false,
        message: "Super Admin is already registered",
      });
    }

    const existingAdmin = await Admin.findOne({
      email: email.toLowerCase(),
    });

    if (existingAdmin) {
      return res.status(409).json({
        success: false,
        message: "Email already registered",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const admin = await Admin.create({
      name,
      email,
      password: hashedPassword,
      role: "SUPER_ADMIN",
    });

    return res.status(201).json({
      success: true,
      message: "Utkal Group Super Admin created successfully",
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
      },
    });
  } catch (error) {
    console.error("Admin Registration Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const loginAdmin = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const admin = await Admin.findOne({
      email: email.toLowerCase().trim(),
    });

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const isPasswordValid = await bcrypt.compare(
      password,
      admin.password
    );

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    clearFailedLogins(req);

    if (!admin.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive. Please contact HQ.",
      });
    }

    const token = createToken(admin);
    // updatedAt keeps meaning "the account was changed"
    await Admin.updateOne({ _id: admin._id }, { lastLoginAt: new Date() }, { timestamps: false });

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
      },
    });
  } catch (error) {
    console.error("Admin Login Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// Change your own password. Other devices are signed out; this one gets a new token.
export const changeOwnPassword = handle(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
    throw new HttpError(400, "Please enter your current and new password");
  }
  if (newPassword.length < 8) {
    throw new HttpError(400, "The new password must be at least 8 characters");
  }

  const admin = await Admin.findById(req.admin._id);
  if (!(await bcrypt.compare(currentPassword, admin.password))) {
    throw new HttpError(400, "The current password is not correct");
  }
  if (currentPassword === newPassword) {
    throw new HttpError(400, "The new password must be different");
  }

  admin.password = await bcrypt.hash(newPassword, 12);
  admin.tokenVersion += 1;
  await admin.save();
  clearFailedLogins(req);

  res.json({ success: true, message: "Password changed", token: createToken(admin) });
});
