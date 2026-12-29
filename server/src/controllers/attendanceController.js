
import mongoose from "mongoose";
import Attendance from "../models/Attendance.js";
import Employee from "../models/Employee.js";
import { isValidDate, joiningDate, todayIST } from "../utils/dates.js";
import { HALF_DAY_TYPES, releaseHalfDay, settleHalfDay } from "../services/halfDay.js";
import { PAYSLIP_LOCKED, findPayslipLocks } from "../services/payrollLock.js";

const ATTENDANCE_STATUSES = [
  "PRESENT",
  "ABSENT",
  "HALF_DAY",
  "LEAVE",
  "WEEKLY_OFF",
];

const isValidTime = (time) => {
  return (
    typeof time === "string" &&
    (time === "" || /^([01]\d|2[0-3]):([0-5]\d)$/.test(time))
  );
};

const HALF_DAY_TYPE = "Choose LP or PL for a half day";
const isHalfDayType = (type) => type === "" || HALF_DAY_TYPES.includes(type);

const FUTURE_DATE = "Attendance cannot be marked for a future date";
const SAME_TIMES = "Check-in and check-out cannot be the same time";
// A check-out earlier than the check-in is a night shift ending the next day.
const sameTimes = (checkIn, checkOut) => Boolean(checkIn) && checkIn === checkOut;

const beforeJoining = (employee, date) => {
  const joined = joiningDate(employee);
  return joined && date < joined
    ? `Attendance cannot be marked before the joining date (${joined.split("-").reverse().join("-")})`
    : "";
};

const canAccessSite = (admin, company, clientSite) => {
  if (["SUPER_ADMIN", "ADMIN"].includes(admin.role)) {
    return true;
  }

  return (
    admin.role === "HR" &&
    admin.assignedCompany === company &&
    admin.assignedSite?.trim() === clientSite?.trim()
  );
};

const applyAttendanceScope = (admin, query) => {
  if (admin.role === "HR") {
    query.company = admin.assignedCompany;
    query.clientSite = admin.assignedSite;
  }

  return query;
};

// MARK ATTENDANCE
export const markAttendance = async (req, res) => {
  try {
    const {
      employee,
      attendanceDate,
      status,
      checkIn = "",
      checkOut = "",
      remarks = "",
      halfDayType = "",
    } = req.body;

    if (!employee || !mongoose.isValidObjectId(employee)) {
      return res.status(400).json({
        success: false,
        message: "A valid employee ID is required",
      });
    }

    if (!isValidDate(attendanceDate)) {
      return res.status(400).json({
        success: false,
        message: "Attendance date must be a valid YYYY-MM-DD date",
      });
    }

    if (!ATTENDANCE_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid attendance status",
      });
    }

    if (!isHalfDayType(halfDayType)) {
      return res.status(400).json({ success: false, message: HALF_DAY_TYPE });
    }

if (!isValidTime(checkIn) || !isValidTime(checkOut)) {
  return res.status(400).json({
    success: false,
    message: "Check-in and check-out times must be in HH:mm format (24-hour)",
  });
}

    if (attendanceDate > todayIST()) {
      return res.status(400).json({ success: false, message: FUTURE_DATE });
    }

    if (sameTimes(checkIn, checkOut)) {
      return res.status(400).json({ success: false, message: SAME_TIMES });
    }

    const employeeRecord = await Employee.findById(employee);

    if (!employeeRecord) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    if (!employeeRecord.isActive || employeeRecord.status !== "APPROVED") {
      return res.status(400).json({
        success: false,
        message: "Attendance can only be marked for active, approved employees",
      });
    }

    const company = employeeRecord.employmentDetails?.company;
    const clientSite = employeeRecord.employmentDetails?.clientSite;

    if (!company || !clientSite) {
      return res.status(400).json({
        success: false,
        message: "Employee company or site assignment is missing",
      });
    }

    if (!canAccessSite(req.admin, company, clientSite)) {
      return res.status(403).json({
        success: false,
        message: "You cannot mark attendance for this employee's site",
      });
    }

    const joiningError = beforeJoining(employeeRecord, attendanceDate);
    if (joiningError) {
      return res.status(400).json({ success: false, message: joiningError });
    }

    const locks = await findPayslipLocks([employeeRecord._id], attendanceDate.slice(0, 7));
    if (locks.size) {
      return res.status(409).json({ success: false, message: PAYSLIP_LOCKED });
    }

    const marked = await Attendance.exists({ employee: employeeRecord._id, attendanceDate });
    const attendance = await Attendance.create({
      employee: employeeRecord._id,
      employeeId: employeeRecord.employeeId,
      employeeName: employeeRecord.personalDetails?.name || "Unknown",
      company,
      clientSite,
      attendanceDate,
      status,
      halfDayType:
        status === "HALF_DAY" && !marked
          ? await settleHalfDay({ employee: employeeRecord, date: attendanceDate, type: halfDayType, admin: req.admin })
          : "",
      checkIn,
      checkOut,
      remarks,
      markedBy: req.admin._id,
    });

    return res.status(201).json({
      success: true,
      message: "Attendance marked successfully",
      attendance,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Attendance has already been marked for this employee on this date",
      });
    }

    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    console.error("Mark Attendance Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to mark attendance",
    });
  }
};

export const markBulkAttendance = async (req, res) => {
  try {
    const { attendanceDate, records } = req.body;

    // Validate attendance date
    if (!isValidDate(attendanceDate)) {
      return res.status(400).json({
        success: false,
        message: "Attendance date must be a valid YYYY-MM-DD date",
      });
    }

    if (attendanceDate > todayIST()) {
      return res.status(400).json({ success: false, message: FUTURE_DATE });
    }

    // Validate records array
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one attendance record is required",
      });
    }

    if (records.length > 500) {
      return res.status(400).json({
        success: false,
        message: "Maximum 500 employees can be processed in one request",
      });
    }

    const failed = [];
    const validRecords = [];
    const seenEmployees = new Set();

    // Validate each submitted record
    for (let i = 0; i < records.length; i++) {
      const record = records[i];

      if (!record || typeof record !== "object" || Array.isArray(record)) {
        failed.push({
          index: i,
          reason: "Invalid attendance record",
        });
        continue;
      }

      const { employee, status, checkIn = "", checkOut = "", remarks = "", halfDayType = "" } = record;

      if (!employee || !mongoose.isValidObjectId(employee)) {
        failed.push({
          index: i,
          employee: employee || null,
          reason: "Valid employee ID is required",
        });
        continue;
      }

      const employeeKey = employee.toString();

      if (seenEmployees.has(employeeKey)) {
        failed.push({
          index: i,
          employee,
          reason: "Employee is duplicated in this request",
        });
        continue;
      }

      seenEmployees.add(employeeKey);

      if (!ATTENDANCE_STATUSES.includes(status)) {
        failed.push({
          index: i,
          employee,
          reason: "Invalid attendance status",
        });
        continue;
      }

      if (!isValidTime(checkIn) || !isValidTime(checkOut)) {
        failed.push({
          index: i,
          employee,
          reason: "Invalid check-in or check-out time",
        });
        continue;
      }

      if (sameTimes(checkIn, checkOut)) {
        failed.push({ index: i, employee, reason: SAME_TIMES });
        continue;
      }

      if (!isHalfDayType(halfDayType)) {
        failed.push({ index: i, employee, reason: HALF_DAY_TYPE });
        continue;
      }

      if (typeof remarks !== "string") {
        failed.push({
          index: i,
          employee,
          reason: "Remarks must be text",
        });
        continue;
      }

      validRecords.push({
        index: i,
        employee,
        status,
        halfDayType,
        checkIn,
        checkOut,
        remarks,
      });
    }

    // Fetch employees together instead of querying one by one
    const employeeIds = [
      ...new Set(validRecords.map((record) => record.employee.toString())),
    ];

    const employees = await Employee.find({
      _id: { $in: employeeIds },
    });

    const employeeMap = new Map(
      employees.map((employee) => [employee._id.toString(), employee])
    );

    // Find attendance already marked for this date
    const existingAttendance = await Attendance.find({
      employee: { $in: employeeIds },
      attendanceDate,
    }).select("employee");

    const existingEmployeeIds = new Set(
      existingAttendance.map((item) => item.employee.toString())
    );

    const locks = await findPayslipLocks(employeeIds, attendanceDate.slice(0, 7));
    const recordsToInsert = [];

    // Check employee status, site permissions and duplicates
    for (const record of validRecords) {
      const employeeRecord = employeeMap.get(record.employee.toString());

      if (!employeeRecord) {
        failed.push({
          index: record.index,
          employee: record.employee,
          reason: "Employee not found",
        });
        continue;
      }

      if (!employeeRecord.isActive || employeeRecord.status !== "APPROVED") {
        failed.push({
          index: record.index,
          employee: record.employee,
          reason: "Employee is not active and approved",
        });
        continue;
      }

      const company = employeeRecord.employmentDetails?.company;
      const clientSite = employeeRecord.employmentDetails?.clientSite;

      if (!company || !clientSite) {
        failed.push({
          index: record.index,
          employee: record.employee,
          reason: "Employee company or site assignment is missing",
        });
        continue;
      }

      if (!canAccessSite(req.admin, company, clientSite)) {
        failed.push({
          index: record.index,
          employee: record.employee,
          reason: "You cannot mark attendance for this employee's site",
        });
        continue;
      }

      const reason =
        beforeJoining(employeeRecord, attendanceDate) ||
        (locks.has(record.employee.toString()) ? PAYSLIP_LOCKED : "");
      if (reason) {
        failed.push({ index: record.index, employee: record.employee, reason });
        continue;
      }

      if (existingEmployeeIds.has(record.employee.toString())) {
        failed.push({
          index: record.index,
          employee: record.employee,
          reason: "Attendance already exists for this employee on this date",
        });
        continue;
      }

      let halfDayType = "";
      if (record.status === "HALF_DAY") {
        try {
          halfDayType = await settleHalfDay({
            employee: employeeRecord,
            date: attendanceDate,
            type: record.halfDayType,
            admin: req.admin,
          });
        } catch (error) {
          if (!error.status) throw error;
          failed.push({ index: record.index, employee: record.employee, reason: error.message });
          continue;
        }
      }

      recordsToInsert.push({
        employee: employeeRecord._id,
        employeeId: employeeRecord.employeeId,
        employeeName: employeeRecord.personalDetails?.name || "Unknown",
        company,
        clientSite,
        attendanceDate,
        status: record.status,
        halfDayType,
        checkIn: record.checkIn,
        checkOut: record.checkOut,
        remarks: record.remarks,
        markedBy: req.admin._id,
      });
    }

    // Insert all valid records together
    let createdRecords = [];

    if (recordsToInsert.length > 0) {
      createdRecords = await Attendance.insertMany(recordsToInsert, {
        ordered: false,
      });
    }

    // Show people, not record IDs, next to each problem
    failed.forEach((item) => {
      const person = employeeMap.get(String(item.employee));
      if (person && canAccessSite(
        req.admin,
        person.employmentDetails?.company,
        person.employmentDetails?.clientSite
      )) {
        item.employeeName = person.personalDetails?.name;
      }
    });

    return res.status(200).json({
      success: true,
      message: "Bulk attendance processing completed",
      attendanceDate,
      totalSubmitted: records.length,
      createdCount: createdRecords.length,
      failedCount: failed.length,
      createdRecords,
      failedRecords: failed,
    });
  } catch (error) {
    console.error("Bulk Attendance Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to process bulk attendance",
    });
  }
};


// GET ATTENDANCE RECORDS
export const getAttendance = async (req, res) => {
  try {
    const { attendanceDate, company, clientSite, employeeId, status } = req.query;

    const query = {};

    if (attendanceDate) {
      if (!isValidDate(attendanceDate)) {
        return res.status(400).json({
          success: false,
          message: "Invalid attendance date",
        });
      }

      query.attendanceDate = attendanceDate;
    }

    if (employeeId) query.employeeId = employeeId;

    if (status) {
      if (!ATTENDANCE_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid attendance status",
        });
      }

      query.status = status;
    }

    if (req.admin.role === "HR") {
      if (
        (company && company !== req.admin.assignedCompany) ||
        (clientSite && clientSite !== req.admin.assignedSite)
      ) {
        return res.status(403).json({
          success: false,
          message: "You can access only your assigned site",
        });
      }
    } else {
      if (company) query.company = company;
      if (clientSite) query.clientSite = clientSite;
    }

    applyAttendanceScope(req.admin, query);

    const records = await Attendance.find(query)
      .populate("employee", "employeeId personalDetails.name")
      .populate("markedBy", "name email role")
      .populate("lastUpdatedBy", "name email role")
      .sort({ attendanceDate: -1, employeeName: 1 });

    return res.status(200).json({
      success: true,
      totalRecords: records.length,
      attendance: records,
    });
  } catch (error) {
    console.error("Get Attendance Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch attendance records",
    });
  }
};

// EDIT ATTENDANCE

export const updateAttendance = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid attendance ID",
      });
    }

    const allowedFields = ["status", "halfDayType", "checkIn", "checkOut", "remarks", "reason"];
    const suppliedFields = Object.keys(req.body || {});

    if (
      suppliedFields.length === 0 ||
      suppliedFields.some((field) => !allowedFields.includes(field))
    ) {
      return res.status(400).json({
        success: false,
        message: "Only status, halfDayType, checkIn, checkOut, remarks and reason are allowed",
      });
    }

    const attendance = await Attendance.findById(id);

    if (!attendance) {
      return res.status(404).json({
        success: false,
        message: "Attendance record not found",
      });
    }

    if (!canAccessSite(req.admin, attendance.company, attendance.clientSite)) {
      return res.status(403).json({
        success: false,
        message: "You cannot edit attendance for this site",
      });
    }

    const { status, checkIn, checkOut, remarks, reason, halfDayType } = req.body;

    if (halfDayType !== undefined && !isHalfDayType(halfDayType)) {
      return res.status(400).json({ success: false, message: HALF_DAY_TYPE });
    }

    if (status !== undefined && !ATTENDANCE_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid attendance status",
      });
    }

    if (
      (checkIn !== undefined && !isValidTime(checkIn)) ||
      (checkOut !== undefined && !isValidTime(checkOut))
    ) {
      return res.status(400).json({
        success: false,
        message: "Check-in and check-out times must be in HH:mm format (24-hour)",
      });
    }

    if (sameTimes(checkIn ?? attendance.checkIn, checkOut ?? attendance.checkOut)) {
      return res.status(400).json({ success: false, message: SAME_TIMES });
    }

    if (typeof reason !== "string" || !reason.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please give a reason for the correction",
      });
    }

    const locks = await findPayslipLocks(
      [attendance.employee],
      attendance.attendanceDate.slice(0, 7)
    );
    if (locks.size) {
      return res.status(409).json({ success: false, message: PAYSLIP_LOCKED });
    }

    const isHalfDay = (status ?? attendance.status) === "HALF_DAY";
    const newType = isHalfDay ? halfDayType || attendance.halfDayType : "";

    const hasActualChange =
      newType !== attendance.halfDayType ||
      (status !== undefined && status !== attendance.status) ||
      (checkIn !== undefined && checkIn !== attendance.checkIn) ||
      (checkOut !== undefined && checkOut !== attendance.checkOut) ||
      (remarks !== undefined && remarks !== attendance.remarks);

    if (!hasActualChange) {
      return res.status(400).json({
        success: false,
        message: "No attendance changes detected",
      });
    }

    const day = { date: attendance.attendanceDate, admin: req.admin };
    if (attendance.halfDayType === "PL" && newType !== "PL") {
      await releaseHalfDay({ ...day, employee: attendance.employee });
    }
    const savedType = isHalfDay
      ? await settleHalfDay({ ...day, employee: await Employee.findById(attendance.employee), type: newType })
      : "";

    const previousStatus = attendance.status;
    const previousCheckIn = attendance.checkIn;
    const previousCheckOut = attendance.checkOut;

    const newStatus = status ?? attendance.status;
    const newCheckIn = checkIn ?? attendance.checkIn;
    const newCheckOut = checkOut ?? attendance.checkOut;

    attendance.editHistory.push({
      previousStatus,
      newStatus,
      previousHalfDayType: attendance.halfDayType,
      newHalfDayType: savedType,
      previousCheckIn,
      newCheckIn,
      previousCheckOut,
      newCheckOut,
      editedBy: req.admin._id,
      reason,
    });

    attendance.halfDayType = savedType;
    if (status !== undefined) attendance.status = status;
    if (checkIn !== undefined) attendance.checkIn = checkIn;
    if (checkOut !== undefined) attendance.checkOut = checkOut;
    if (remarks !== undefined) attendance.remarks = remarks;

    attendance.lastUpdatedBy = req.admin._id;
    attendance.source = "";
    attendance.markedBy ??= req.admin._id;

    await attendance.save();

    return res.status(200).json({
      success: true,
      message: "Attendance updated successfully",
      attendance,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    console.error("Update Attendance Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to update attendance",
    });
  }
};


// DAILY ATTENDANCE REPORT
export const getDailyAttendanceReport = async (req, res) => {
  try {
    const { date, company, clientSite } = req.query;

    if (!isValidDate(date)) {
      return res.status(400).json({
        success: false,
        message: "A valid date query is required in YYYY-MM-DD format",
      });
    }

    const query = { attendanceDate: date };

    if (req.admin.role === "HR") {
      if (
        (company && company !== req.admin.assignedCompany) ||
        (clientSite && clientSite !== req.admin.assignedSite)
      ) {
        return res.status(403).json({
          success: false,
          message: "You can access only your assigned site's report",
        });
      }
    } else {
      if (company) query.company = company;
      if (clientSite) query.clientSite = clientSite;
    }

    applyAttendanceScope(req.admin, query);

    const records = await Attendance.find(query).sort({ employeeName: 1 });

    const summary = {
      total: records.length,
      PRESENT: 0,
      ABSENT: 0,
      HALF_DAY: 0,
      LEAVE: 0,
      WEEKLY_OFF: 0,
    };

    records.forEach((record) => {
      summary[record.status] += 1;
    });

    return res.status(200).json({
      success: true,
      date,
      summary,
      attendance: records,
    });
  } catch (error) {
    console.error("Daily Attendance Report Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to generate daily attendance report",
    });
  }
};

// MONTHLY ATTENDANCE REPORT

export const getMonthlyAttendanceReport = async (req, res) => {
  try {
    const { month, company, clientSite, employeeId } = req.query;

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || "")) {
      return res.status(400).json({
        success: false,
        message: "Month must be in YYYY-MM format",
      });
    }

    // Build filters for active, approved employees
    const employeeQuery = {
      isActive: true,
      status: "APPROVED",
    };

    // Build filters for attendance records
    const attendanceQuery = {
      attendanceDate: {
        $regex: `^${month}-`,
      },
    };

    if (employeeId) {
      employeeQuery.employeeId = employeeId;
      attendanceQuery.employeeId = employeeId;
    }

    if (req.admin.role === "HR") {
      if (
        (company && company !== req.admin.assignedCompany) ||
        (clientSite && clientSite !== req.admin.assignedSite)
      ) {
        return res.status(403).json({
          success: false,
          message: "You can access only your assigned site's report",
        });
      }

      employeeQuery["employmentDetails.company"] =
        req.admin.assignedCompany;

      employeeQuery["employmentDetails.clientSite"] =
        req.admin.assignedSite;
    } else {
      if (company) {
        employeeQuery["employmentDetails.company"] = company;
        attendanceQuery.company = company;
      }

      if (clientSite) {
        employeeQuery["employmentDetails.clientSite"] = clientSite;
        attendanceQuery.clientSite = clientSite;
      }
    }

    applyAttendanceScope(req.admin, attendanceQuery);

    // Get all active and approved employees in the selected scope
    const employees = await Employee.find(employeeQuery)
      .select("employeeId personalDetails.name employmentDetails.company employmentDetails.clientSite")
      .lean();

    // Get attendance totals for the selected month
    const attendanceRows = await Attendance.aggregate([
      { $match: attendanceQuery },
      { $sort: { attendanceDate: 1 } },
      {
        $group: {
          _id: "$employee",
          employeeId: { $last: "$employeeId" },
          employeeName: { $last: "$employeeName" },
          company: { $last: "$company" },
          clientSite: { $last: "$clientSite" },
          totalDays: { $sum: 1 },
          PRESENT: {
            $sum: { $cond: [{ $eq: ["$status", "PRESENT"] }, 1, 0] },
          },
          ABSENT: {
            $sum: { $cond: [{ $eq: ["$status", "ABSENT"] }, 1, 0] },
          },
          HALF_DAY: {
            $sum: { $cond: [{ $eq: ["$status", "HALF_DAY"] }, 1, 0] },
          },
          LEAVE: {
            $sum: { $cond: [{ $eq: ["$status", "LEAVE"] }, 1, 0] },
          },
          WEEKLY_OFF: {
            $sum: { $cond: [{ $eq: ["$status", "WEEKLY_OFF"] }, 1, 0] },
          },
        },
      },
    ]);

    // Attendance per day, for the trend chart
    const count = (status) => ({
      $sum: { $cond: [{ $eq: ["$status", status] }, 1, 0] },
    });
    const daily = await Attendance.aggregate([
      { $match: attendanceQuery },
      {
        $group: {
          _id: "$attendanceDate",
          PRESENT: count("PRESENT"),
          ABSENT: count("ABSENT"),
          HALF_DAY: count("HALF_DAY"),
          LEAVE: count("LEAVE"),
          WEEKLY_OFF: count("WEEKLY_OFF"),
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, date: "$_id", PRESENT: 1, ABSENT: 1, HALF_DAY: 1, LEAVE: 1, WEEKLY_OFF: 1 } },
    ]);

    // One row for each person who worked here in the month, including those who
    // have since left or moved, and then everyone with no attendance yet.
    const worked = attendanceRows.map(
      ({ _id, employeeId: code, employeeName, company: unit, clientSite: site, ...days }) => ({
        _id: { employee: _id, employeeId: code, employeeName, company: unit, clientSite: site },
        ...days,
      })
    );
    const workedIds = new Set(worked.map((row) => String(row._id.employee)));

    const unmarked = employees
      .filter((employee) => !workedIds.has(String(employee._id)))
      .map((employee) => ({
        _id: {
          employee: employee._id,
          employeeId: employee.employeeId,
          employeeName: employee.personalDetails?.name || "Unknown",
          company: employee.employmentDetails?.company,
          clientSite: employee.employmentDetails?.clientSite,
        },
        totalDays: 0,
        PRESENT: 0,
        ABSENT: 0,
        HALF_DAY: 0,
        LEAVE: 0,
        WEEKLY_OFF: 0,
      }));
    const report = [...worked, ...unmarked];

    report.sort((a, b) =>
      (a._id.employeeName || "").localeCompare(b._id.employeeName || "")
    );

    return res.status(200).json({
      success: true,
      month,
      totalEmployees: report.length,
      report,
      daily,
    });
  } catch (error) {
    console.error("Monthly Attendance Report Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to generate monthly attendance report",
    });
  }
};

