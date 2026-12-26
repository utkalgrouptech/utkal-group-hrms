// Site HR (own site) and HQ give employees their login.
import bcrypt from "bcryptjs";
import crypto from "crypto";
import EmployeeLogin from "../models/EmployeeLogin.js";
import { handle } from "../utils/http.js";
import { findScopedEmployee } from "../utils/scope.js";

const TEMPORARY_DAYS = 7;
const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789"; // without look-alikes such as 0 and o

const temporaryPassword = () => {
  const text = Array.from({ length: 10 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join("");
  return `${text.slice(0, 5)}-${text.slice(5)}`;
};

const show = async (employee) => {
  const login = await EmployeeLogin.findOne({ employee: employee._id }).populate("givenBy", "name").lean();
  return {
    employeeId: employee.employeeId,
    on: Boolean(login?.isActive),
    temporary: Boolean(login?.temporary),
    temporaryUntil: login?.temporaryUntil || null,
    lastLoginAt: login?.lastLoginAt || null,
    givenBy: login?.givenBy?.name || "",
    givenAt: login?.givenAt || null,
  };
};

export const getLogin = handle(async (req, res) => {
  const employee = await findScopedEmployee(req.admin, req.params.employee);
  res.json({ success: true, login: await show(employee) });
});

// A new login, or a new temporary password for someone who forgot theirs. It is
// shown once, here; only its hash is stored.
export const giveLogin = handle(async (req, res) => {
  const employee = await findScopedEmployee(req.admin, req.params.employee);
  const password = temporaryPassword();
  await EmployeeLogin.updateOne(
    { employee: employee._id },
    {
      $set: {
        password: await bcrypt.hash(password, 12),
        temporary: true,
        temporaryUntil: new Date(Date.now() + TEMPORARY_DAYS * 86400000),
        isActive: true,
        givenBy: req.admin._id,
        givenAt: new Date(),
      },
      $inc: { tokenVersion: 1 },
    },
    { upsert: true }
  );
  res.status(201).json({ success: true, password, login: await show(employee) });
});

export const closeLogin = handle(async (req, res) => {
  const employee = await findScopedEmployee(req.admin, req.params.employee);
  await EmployeeLogin.updateOne({ employee: employee._id }, { $set: { isActive: false }, $inc: { tokenVersion: 1 } });
  res.json({ success: true, message: "The login is closed", login: await show(employee) });
});
