import jwt from "jsonwebtoken";
import Employee from "../models/Employee.js";
import EmployeeLogin from "../models/EmployeeLogin.js";
import { HttpError } from "../utils/http.js";

export const createEmployeeToken = (login) =>
  jwt.sign({ kind: "employee", login: login._id, v: login.tokenVersion }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });

// Lets only an employee's own login through and puts that employee on the
// request. The pages behind it never take an employee ID from the browser.
const employeeAuth = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    const { kind, login: id, v } = jwt.verify(token || "", process.env.JWT_SECRET);
    if (kind !== "employee") throw new HttpError(401, "Please sign in with your employee ID");

    const login = await EmployeeLogin.findById(id);
    if (!login?.isActive || login.tokenVersion !== v) {
      throw new HttpError(401, "You have been signed out. Please sign in again.");
    }
    const employee = await Employee.findOne({ _id: login.employee, isActive: true, status: "APPROVED" })
      .select("employeeId personalDetails.name personalDetails.dateOfJoining employmentDetails isActive status");
    if (!employee) throw new HttpError(401, "Your login is closed. Please contact your Site HR.");

    req.login = login;
    req.employee = employee;
    next();
  } catch (error) {
    res.status(401).json({
      success: false,
      message: error instanceof HttpError ? error.message : "Your session has ended. Please sign in again.",
    });
  }
};

export default employeeAuth;
