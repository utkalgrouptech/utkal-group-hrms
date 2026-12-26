
import bcrypt from "bcryptjs";
import Admin from "../models/Admin.js";
import mongoose from "mongoose";
import { COMPANY_CODES } from "../config/companies.js";
export const createAdmin = async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role,
      assignedCompany,
      assignedSite,
    } = req.body;

    // Validate common fields
    if (!name || !email || !password || !role) {
      return res.status(400).json({
        success: false,
        message: "Name, email, password and role are required",
      });
    }

    const normalizedRole = role.toUpperCase();

// Only HQ Admin and Super Admin can create accounts
if (!["SUPER_ADMIN", "ADMIN"].includes(req.admin?.role)) {
  return res.status(403).json({
    success: false,
    message: "You are not authorized to create accounts",
  });
}

// Only Super Admin can create ADMIN and ACCOUNTS accounts
if (
  ["ADMIN", "ACCOUNTS"].includes(normalizedRole) &&
  req.admin.role !== "SUPER_ADMIN"
) {
  return res.status(403).json({
    success: false,
    message: "Only Super Admin can create HQ Admin and Accounts logins",
  });
}


    // SUPER_ADMIN cannot be created through this API
    if (!["ADMIN", "HR", "ACCOUNTS"].includes(normalizedRole)) {
      return res.status(400).json({
        success: false,
        message: "Only HQ Admin, Site HR or Accounts logins can be created",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters",
      });
    }

    // HR must have a company and site assignment
    if (normalizedRole === "HR") {
      if (!assignedCompany || !assignedSite?.trim()) {
        return res.status(400).json({
          success: false,
          message: "Site HR must have an assigned company and site",
        });
      }

      if (!COMPANY_CODES.includes(assignedCompany)) {
        return res.status(400).json({
          success: false,
          message: "Invalid assigned company",
        });
      }
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check duplicate email
    const existingAdmin = await Admin.findOne({
      email: normalizedEmail,
    });

    if (existingAdmin) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    // Encrypt password
    const hashedPassword = await bcrypt.hash(password, 12);

    const newAdmin = await Admin.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: normalizedRole,
      assignedCompany:
        normalizedRole === "HR" ? assignedCompany : null,
      assignedSite:
        normalizedRole === "HR" ? assignedSite.trim() : "",
    });

    return res.status(201).json({
      success: true,
      message: `${normalizedRole} account created successfully`,
      admin: {
        id: newAdmin._id,
        name: newAdmin.name,
        email: newAdmin.email,
        role: newAdmin.role,
        assignedCompany: newAdmin.assignedCompany,
        assignedSite: newAdmin.assignedSite,
        isActive: newAdmin.isActive,
      },
    });
  } catch (error) {
    console.error("Create admin error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to create account",
    });
  }
};


export const getAllAdmins = async (req, res) => {
  try {
    const currentRole = req.admin?.role;

    // Only SUPER_ADMIN and ADMIN can view accounts
    if (!["SUPER_ADMIN", "ADMIN"].includes(currentRole)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view accounts",
      });
    }

    // SUPER_ADMIN can view every other account.
    // ADMIN can view only Site HR accounts.
    const query =
      currentRole === "SUPER_ADMIN"
        ? { role: { $in: ["ADMIN", "HR", "ACCOUNTS"] } }
        : { role: "HR" };

    const admins = await Admin.find(query)
      .select("-password")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: admins.length,
      admins,
    });
  } catch (error) {
    console.error("Get admins error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve accounts",
    });
  }
};


export const updateAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, password, isActive, assignedCompany, assignedSite } =
      req.body;

    const currentRole = req.admin?.role;

    // Only SUPER_ADMIN and ADMIN can edit accounts
    if (!["SUPER_ADMIN", "ADMIN"].includes(currentRole)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to edit accounts",
      });
    }

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid account ID",
      });
    }

    const targetAdmin = await Admin.findById(id);

    if (!targetAdmin) {
      return res.status(404).json({
        success: false,
        message: "Account not found",
      });
    }

    // Never allow editing a SUPER_ADMIN account through this API
    if (targetAdmin.role === "SUPER_ADMIN") {
      return res.status(403).json({
        success: false,
        message: "Super Admin account cannot be edited here",
      });
    }

    // ADMIN can edit only Site HR accounts
    if (currentRole === "ADMIN" && targetAdmin.role !== "HR") {
      return res.status(403).json({
        success: false,
        message: "HQ Admin can edit Site HR accounts only",
      });
    }

    // At least one field must be provided
    if (
      [name, email, password, isActive, assignedCompany, assignedSite].every(
        (value) => value === undefined
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide the details to change",
      });
    }

    if (email !== undefined) {
      const newEmail = String(email).trim().toLowerCase();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
        return res.status(400).json({
          success: false,
          message: "Please enter a valid email address",
        });
      }

      if (await Admin.exists({ email: newEmail, _id: { $ne: id } })) {
        return res.status(409).json({
          success: false,
          message: "An account with this email already exists",
        });
      }

      targetAdmin.email = newEmail;
    }

    if (assignedCompany !== undefined || assignedSite !== undefined) {
      if (targetAdmin.role !== "HR") {
        return res.status(400).json({
          success: false,
          message: "Only Site HR accounts have a company and site",
        });
      }

      const newCompany = assignedCompany ?? targetAdmin.assignedCompany;
      const newSite = String(assignedSite ?? targetAdmin.assignedSite).trim();

      if (!COMPANY_CODES.includes(newCompany) || !newSite) {
        return res.status(400).json({
          success: false,
          message: "Site HR must have an assigned company and site",
        });
      }

      targetAdmin.assignedCompany = newCompany;
      targetAdmin.assignedSite = newSite;
    }

    if (isActive !== undefined) {
      if (typeof isActive !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "isActive must be true or false",
        });
      }

      // Enabling the account later must not bring old logins back.
      if (targetAdmin.isActive && !isActive) targetAdmin.tokenVersion += 1;
      targetAdmin.isActive = isActive;
    }

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Name cannot be empty",
        });
      }

      targetAdmin.name = name.trim();
    }

    if (password !== undefined) {
      if (typeof password !== "string" || password.length < 8) {
        return res.status(400).json({
          success: false,
          message: "Password must be at least 8 characters",
        });
      }

      targetAdmin.password = await bcrypt.hash(password, 12);
      targetAdmin.tokenVersion += 1;
    }

    await targetAdmin.save();

    return res.status(200).json({
      success: true,
      message: "Account updated successfully",
      admin: {
        id: targetAdmin._id,
        name: targetAdmin.name,
        email: targetAdmin.email,
        role: targetAdmin.role,
        assignedCompany: targetAdmin.assignedCompany,
        assignedSite: targetAdmin.assignedSite,
        isActive: targetAdmin.isActive,
      },
    });
  } catch (error) {
    console.error("Update admin error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to update account",
    });
  }
};
