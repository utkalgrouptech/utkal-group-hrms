// Overtime: found in attendance or entered by hand, approved by HQ, paid with
// the salary of that month.
import mongoose from "mongoose";
import Attendance from "../models/Attendance.js";
import Employee from "../models/Employee.js";
import Overtime from "../models/Overtime.js";
import { getPolicy } from "../models/Policy.js";
import Salary from "../models/Salary.js";
import { createOvertimePdf } from "../services/overtimePdf.js";
import { findOvertime, overtimeRate, readAttendance } from "../services/overtimeService.js";
import { PAYSLIP_LOCKED, findPayslipLocks } from "../services/payrollLock.js";
import { HttpError, handle } from "../utils/http.js";
import { daysInMonth, isValidDate, isValidMonth, todayIST } from "../utils/dates.js";
import { assertObjectId, employeeSnapshot, isHQ, seesPay, siteFilter, toEmployeeFilter } from "../utils/scope.js";

const showDate = (day) => day.split("-").reverse().join("-");

const requireMonth = (month) => {
  if (!isValidMonth(month)) throw new HttpError(400, "Month must be in YYYY-MM format");
  return month;
};

const readOvertime = async (admin, query) => {
  const month = requireMonth(query.month);
  const scope = siteFilter(admin, query);
  const range = [`${month}-01`, `${month}-${daysInMonth(month)}`];
  const hq = isHQ(admin);
  const pay = seesPay(admin);
  const policy = await getPolicy();

  const records = await Overtime.find({
    ...scope,
    date: { $gte: range[0], $lte: range[1] },
    // Accounts only needs what will be paid
    ...(pay && !hq && { status: "APPROVED" }),
  })
    .populate("requestedBy", "name")
    .populate("reviewedBy", "name")
    .sort({ date: 1, employeeName: 1 })
    .lean();

  const people = records.map((record) => record.employee);
  const [salaries, attendance, locks] = await Promise.all([
    pay ? Salary.find({ employee: { $in: people } }).lean() : [],
    Attendance.find({ employee: { $in: people }, attendanceDate: { $gte: range[0], $lte: range[1] } })
      .select("employee company attendanceDate status checkIn checkOut")
      .lean(),
    findPayslipLocks(people, month),
  ]);
  const wanted = new Set(records.map((record) => `${record.employee}|${record.date}`));
  const facts = await readAttendance(
    attendance.filter((record) => wanted.has(`${record.employee}|${record.attendanceDate}`)),
    policy
  );
  const factOf = new Map(facts.map((fact) => [`${fact.record.employee}|${fact.record.attendanceDate}`, fact]));
  const salaryOf = new Map(salaries.map((salary) => [String(salary.employee), salary]));

  return {
    month,
    policy,
    pay,
    range,
    scope,
    records: records.map((record) => {
      const now = factOf.get(`${record.employee}|${record.date}`)?.record;
      const rate = pay ? overtimeRate(salaryOf.get(String(record.employee)), month, policy) : null;
      return {
        ...record,
        locked: locks.has(String(record.employee)),
        // The times were corrected, or the person is no longer marked at work
        changed:
          !now ||
          !["PRESENT", "HALF_DAY"].includes(now.status) ||
          (Boolean(record.checkIn || record.checkOut) &&
            (now.checkIn !== record.checkIn || now.checkOut !== record.checkOut)),
        ...(pay && { rate: Math.round(rate * 100) / 100, amount: Math.round(record.hours * rate) }),
      };
    }),
  };
};

export const getOvertime = handle(async (req, res) => {
  const { records, policy, pay, range, scope, month } = await readOvertime(req.admin, req.query);
  const today = todayIST();
  const found =
    pay && !isHQ(req.admin) ? [] : await findOvertime(scope, range[0], range[1] < today ? range[1] : today, policy);
  const locks = await findPayslipLocks(found.map((item) => item.employee), month);

  res.json({
    success: true,
    month,
    showsPay: pay,
    found: found
      .filter((item) => !locks.has(String(item.employee)))
      .sort((a, b) => a.date.localeCompare(b.date) || a.employeeName.localeCompare(b.employeeName)),
    records,
    rules: {
      normalHours: policy.normalHours,
      breakMinutes: policy.breakMinutes,
      from: policy.overtimeFrom,
      rate: policy.overtimeRate,
      base: policy.overtimeBase,
      days: policy.overtimeDays,
    },
  });
});

// The sheet to print and sign. HQ and Accounts get the amounts on it.
export const downloadSheet = handle(async (req, res) => {
  const { records, month, pay } = await readOvertime(req.admin, req.query);
  const wanted = records.filter((record) => record.status === "APPROVED" || (!pay && record.status === "PENDING"));
  if (!wanted.length) throw new HttpError(404, "There is no overtime for this month yet");
  const pdf = await createOvertimePdf({ month, records: wanted, pay });
  res.type("pdf").attachment(`Overtime-sheet-${month}.pdf`).send(pdf);
});

/** Enters overtime for one or more people: { records: [{ employee, date, hours, reason }] } */
export const addOvertime = handle(async (req, res) => {
  const list = req.body.records;
  if (!Array.isArray(list) || !list.length || list.length > 500) {
    throw new HttpError(400, "Please choose at least one entry");
  }
  for (const item of list) {
    if (typeof item?.employee !== "string" || !mongoose.isValidObjectId(item.employee)) throw new HttpError(400, "Please select an employee");
    if (!isValidDate(item.date)) throw new HttpError(400, "Please choose a valid date");
    if (item.date > todayIST()) throw new HttpError(400, "Overtime cannot be entered for a future date");
    if (typeof item.hours !== "number" || item.hours < 0.5 || item.hours > 16 || !Number.isInteger(item.hours * 2)) {
      throw new HttpError(400, "Hours must be between 0.5 and 16, in half hours");
    }
    if (item.reason !== undefined && (typeof item.reason !== "string" || item.reason.length > 300)) {
      throw new HttpError(400, "The reason is too long");
    }
  }

  const ids = [...new Set(list.map((item) => item.employee))];
  const dates = [...new Set(list.map((item) => item.date))];
  const [people, attendance, existing, policy] = await Promise.all([
    Employee.find({ _id: { $in: ids }, status: "APPROVED", ...toEmployeeFilter(siteFilter(req.admin)) }),
    Attendance.find({ employee: { $in: ids }, attendanceDate: { $in: dates } }).lean(),
    Overtime.find({ employee: { $in: ids }, date: { $in: dates } }).select("employee date").lean(),
    getPolicy(),
  ]);
  const facts = new Map(
    (await readAttendance(attendance, policy)).map((fact) => [`${fact.record.employee}|${fact.record.attendanceDate}`, fact])
  );
  const known = new Set(existing.map((item) => `${item.employee}|${item.date}`));
  const locks = new Map();
  for (const month of new Set(dates.map((date) => date.slice(0, 7)))) locks.set(month, await findPayslipLocks(ids, month));

  const hq = isHQ(req.admin);
  const failed = [];
  const ready = [];
  for (const item of list) {
    const person = people.find((employee) => String(employee._id) === item.employee);
    const key = `${item.employee}|${item.date}`;
    const fact = facts.get(key);
    const reason = !person
      ? "Employee not found in your site"
      : locks.get(item.date.slice(0, 7)).has(item.employee)
        ? PAYSLIP_LOCKED
        : known.has(key)
          ? "Overtime is already entered for this day"
          : !fact || !["PRESENT", "HALF_DAY"].includes(fact.record.status)
            ? "Not marked at work on this day"
            : "";
    if (reason) {
      failed.push({ name: person?.personalDetails?.name || "Employee", date: item.date, reason });
      continue;
    }
    known.add(key);
    ready.push({
      ...employeeSnapshot(person),
      // Where they worked that day, which may be before a transfer
      company: fact.record.company,
      clientSite: fact.record.clientSite,
      designation: person.employmentDetails.designation || "",
      date: item.date,
      hours: item.hours,
      reason: item.reason || "",
      dayOff: fact.extra.dayOff,
      normalHours: fact.extra.normalHours,
      checkIn: fact.record.checkIn,
      checkOut: fact.record.checkOut,
      dutyName: fact.duty?.shiftName || "",
      requestedBy: req.admin._id,
      status: hq ? "APPROVED" : "PENDING",
      ...(hq && { reviewedBy: req.admin._id, reviewedAt: new Date() }),
    });
  }
  if (ready.length) await Overtime.insertMany(ready);
  if (!ready.length) throw new HttpError(409, `${failed[0].name}, ${showDate(failed[0].date)}: ${failed[0].reason}`);

  res.status(201).json({
    success: true,
    message: `${ready.length} overtime ${ready.length === 1 ? "entry" : "entries"} ${hq ? "approved" : "sent to HQ"}`,
    saved: ready.length,
    failed,
  });
});

// HQ decides. A decision can be changed until the payslip is finalized.
export const reviewOvertime = handle(async (req, res) => {
  const { ids, status, remarks = "", hours } = req.body;
  if (!["APPROVED", "REJECTED"].includes(status)) throw new HttpError(400, "Status must be APPROVED or REJECTED");
  if (!Array.isArray(ids) || !ids.length || !ids.every((id) => typeof id === "string" && mongoose.isValidObjectId(id))) {
    throw new HttpError(400, "Please choose at least one entry");
  }
  if (typeof remarks !== "string" || remarks.length > 300) throw new HttpError(400, "The remarks are too long");
  if (status === "REJECTED" && !remarks.trim()) throw new HttpError(400, "Please give a reason for rejecting");
  if (hours !== undefined && (ids.length > 1 || typeof hours !== "number" || hours < 0.5 || hours > 16 || !Number.isInteger(hours * 2))) {
    throw new HttpError(400, "Hours must be between 0.5 and 16, in half hours");
  }

  const records = await Overtime.find({ _id: { $in: ids } });
  let locked = 0;
  for (const month of new Set(records.map((record) => record.date.slice(0, 7)))) {
    const locks = await findPayslipLocks(records.map((record) => record.employee), month);
    for (const record of records.filter((item) => item.date.startsWith(month))) {
      // Rejecting a waiting entry changes no payslip
      if (locks.has(String(record.employee)) && !(status === "REJECTED" && record.status === "PENDING")) {
        locked += 1;
        continue;
      }
      record.set({
        status,
        reviewRemarks: remarks,
        reviewedBy: req.admin._id,
        reviewedAt: new Date(),
        ...(hours !== undefined && { hours }),
      });
      await record.save();
    }
  }
  const done = records.length - locked;
  if (!done) throw new HttpError(409, records.length ? PAYSLIP_LOCKED : "These entries no longer exist");
  res.json({
    success: true,
    message: `${done} ${done === 1 ? "entry" : "entries"} ${status.toLowerCase()}${locked ? `. ${locked} already on a finalized payslip.` : ""}`,
  });
});

export const removeOvertime = handle(async (req, res) => {
  assertObjectId(req.params.id);
  const record = await Overtime.findOne({
    _id: req.params.id,
    ...siteFilter(req.admin),
    ...(!isHQ(req.admin) && { status: "PENDING" }),
  });
  if (!record) throw new HttpError(404, "This entry cannot be removed");
  const locks = await findPayslipLocks([record.employee], record.date.slice(0, 7));
  if (locks.size) throw new HttpError(409, PAYSLIP_LOCKED);
  await record.deleteOne();
  res.json({ success: true, message: "Overtime entry removed" });
});
