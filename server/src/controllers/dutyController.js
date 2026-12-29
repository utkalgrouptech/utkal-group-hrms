// Shifts and the duty schedule. Site HR plans for their own site.
import mongoose from "mongoose";
import { WORK_MODES } from "../config/workOptions.js";
import Duty from "../models/Duty.js";
import Employee from "../models/Employee.js";
import Exit from "../models/Exit.js";
import Holiday from "../models/Holiday.js";
import Leave from "../models/Leave.js";
import Shift from "../models/Shift.js";
import { createRosterPdf } from "../services/rosterPdf.js";
import { leaveDates } from "../services/leaveDays.js";
import { HttpError, handle } from "../utils/http.js";
import { addDays, daysInclusive, isValidDate, joiningDate, todayIST } from "../utils/dates.js";
import { assertObjectId, employeeSnapshot, siteFilter, toEmployeeFilter } from "../utils/scope.js";

const MAX_DAYS = 62;

const text = (value, label, limit) => {
  if (typeof (value ?? "") !== "string") throw new HttpError(400, `${label} must be text`);
  const clean = (value ?? "").trim();
  if (clean.length > limit) throw new HttpError(400, `${label} is too long`);
  return clean;
};

// ---- Shifts ----

export const getShifts = handle(async (req, res) => {
  const shifts = await Shift.find({ isActive: true }).sort({ startTime: 1, name: 1 }).lean();
  res.json({ success: true, shifts });
});

export const saveShift = handle(async (req, res) => {
  const { startTime, endTime } = req.body;
  const name = text(req.body.name, "Name", 40);
  const time = /^([01]\d|2[0-3]):([0-5]\d)$/;
  if (!name) throw new HttpError(400, "Please enter a name for the shift");
  if (!time.test(startTime || "") || !time.test(endTime || "") || startTime === endTime) {
    throw new HttpError(400, "Please enter a start and an end time");
  }
  const breakMinutes = Number(req.body.breakMinutes || 0);
  if (!Number.isInteger(breakMinutes) || breakMinutes < 0 || breakMinutes > 240) {
    throw new HttpError(400, "The break must be 0 to 240 minutes");
  }

  const id = req.params.id;
  if (id) assertObjectId(id);
  const shifts = await Shift.find({ isActive: true, ...(id && { _id: { $ne: id } }) }).lean();
  if (shifts.some((shift) => shift.name.toLowerCase() === name.toLowerCase())) {
    throw new HttpError(409, "There is already a shift with this name");
  }

  const shift = id ? await Shift.findOne({ _id: id, isActive: true }) : new Shift();
  if (!shift) throw new HttpError(404, "Shift not found");
  shift.set({ name, startTime, endTime, breakMinutes, updatedBy: req.admin._id });
  await shift.save();

  // Days already planned follow the new times, past ones stay.
  const { modifiedCount } = await Duty.updateMany(
    { shift: shift._id, date: { $gt: todayIST() } },
    { shiftName: name, startTime, endTime, breakMinutes }
  );
  res.status(id ? 200 : 201).json({
    success: true,
    message: modifiedCount ? `Shift saved. ${modifiedCount} planned duties use the new times.` : "Shift saved",
    shift,
  });
});

export const removeShift = handle(async (req, res) => {
  assertObjectId(req.params.id);
  if ((await Shift.countDocuments({ isActive: true })) < 2) throw new HttpError(409, "Keep at least one shift");
  const shift = await Shift.findOneAndUpdate({ _id: req.params.id, isActive: true }, { isActive: false });
  if (!shift) throw new HttpError(404, "Shift not found");
  res.json({ success: true, message: "Shift removed. Duties already planned with it stay." });
});

// ---- Schedule ----

const activeStaff = (scope) =>
  Employee.find({ ...toEmployeeFilter(scope), isActive: true, status: "APPROVED" })
    .select("employeeId personalDetails.name personalDetails.dateOfJoining employmentDetails")
    .sort({ "personalDetails.name": 1 });

const approvedLeave = (employees, start, end) =>
  Leave.find({
    employee: { $in: employees },
    status: "APPROVED",
    startDate: { $lte: end },
    endDate: { $gte: start },
  }).lean();

const readSchedule = async (admin, query) => {
  const start = isValidDate(query.start) ? query.start : todayIST();
  const days = Math.min(31, Math.max(1, Number.parseInt(query.days, 10) || 7));
  const end = addDays(start, days - 1);
  const scope = siteFilter(admin, query);

  const staff = await activeStaff(scope);
  const ids = staff.map(({ _id }) => _id);
  const [duties, leaves, holidays, exits] = await Promise.all([
    Duty.find({ employee: { $in: ids }, date: { $gte: start, $lte: end } }).lean(),
    approvedLeave(ids, start, end),
    Holiday.find({ date: { $gte: start, $lte: end } }).lean(),
    Exit.find({ employee: { $in: ids }, status: { $in: ["OPEN", "SETTLED"] } }).select("employee lastWorkingDay").lean(),
  ]);

  return {
    start,
    end,
    dates: Array.from({ length: days }, (_, index) => addDays(start, index)),
    holidays: holidays.map(({ name, date, companies }) => ({ name, date, companies })),
    people: staff.map((person) => {
      const mine = (list) => list.filter((item) => item.employee.equals(person._id));
      return {
        ...employeeSnapshot(person),
        designation: person.employmentDetails.designation || "",
        joined: joiningDate(person),
        lastDay: mine(exits)[0]?.lastWorkingDay || "",
        duties: Object.fromEntries(
          mine(duties).map(({ _id, date, off, shift, shiftName, startTime, endTime, workMode = "ONSITE", post, note }) => [
            date,
            { _id, off, shift, shiftName, startTime, endTime, workMode, post, note },
          ])
        ),
        leave: Object.fromEntries(
          mine(leaves).flatMap((leave) =>
            leaveDates(leave)
              .filter((date) => date >= start && date <= end)
              .map((date) => [date, leave.halfDay ? "HALF" : "FULL"])
          )
        ),
      };
    }),
  };
};

export const getSchedule = handle(async (req, res) => {
  res.json({ success: true, today: todayIST(), ...(await readSchedule(req.admin, req.query)) });
});

export const downloadRoster = handle(async (req, res) => {
  const schedule = await readSchedule(req.admin, { ...req.query, days: 7 });
  if (!schedule.people.length) throw new HttpError(404, "There is nobody to show");
  const pdf = await createRosterPdf(schedule);
  res.type("pdf").attachment(`Duty-schedule-${schedule.start}.pdf`).send(pdf);
});

/**
 * Plans one duty for many people and days. `shift` is a shift's ID, "OFF" for a
 * day off or "CLEAR" to remove what is planned.
 */
export const assignDuties = handle(async (req, res) => {
  const { employees: ids, startDate, endDate, weekdays = [0, 1, 2, 3, 4, 5, 6], shift: shiftId } = req.body;
  if (!Array.isArray(ids) || !ids.length || ids.length > 500 || !ids.every((id) => typeof id === "string" && mongoose.isValidObjectId(id))) {
    throw new HttpError(400, "Please choose at least one employee");
  }
  if (!isValidDate(startDate) || !isValidDate(endDate) || endDate < startDate) {
    throw new HttpError(400, "Please choose the first and last day");
  }
  if (startDate < todayIST()) throw new HttpError(400, "The schedule of past days cannot be changed");
  if (daysInclusive(startDate, endDate) > MAX_DAYS) throw new HttpError(400, `Plan up to ${MAX_DAYS} days at a time`);
  if (!Array.isArray(weekdays) || !weekdays.length || !weekdays.every((day) => [0, 1, 2, 3, 4, 5, 6].includes(day))) {
    throw new HttpError(400, "Please choose at least one day of the week");
  }

  const clear = shiftId === "CLEAR";
  const off = shiftId === "OFF";
  let shift = null;
  if (!clear && !off) {
    if (typeof shiftId !== "string" || !mongoose.isValidObjectId(shiftId)) throw new HttpError(400, "Please choose a shift");
    shift = await Shift.findOne({ _id: shiftId, isActive: true }).lean();
    if (!shift) throw new HttpError(404, "This shift is no longer in the list");
  }
  const { workMode = "ONSITE" } = req.body;
  if (!Object.hasOwn(WORK_MODES, String(workMode))) throw new HttpError(400, "Please choose on-site, remote or hybrid");
  const post = off ? "" : text(req.body.post, "Duty place", 80);
  const note = text(req.body.note, "Note", 200);

  const staff = await activeStaff(siteFilter(req.admin)).where("_id").in(ids);
  if (staff.length !== new Set(ids).size) {
    throw new HttpError(404, "Some of these employees are not active or not in your site");
  }
  const dates = Array.from({ length: daysInclusive(startDate, endDate) }, (_, index) => addDays(startDate, index)).filter(
    (date) => weekdays.includes(new Date(`${date}T00:00:00Z`).getUTCDay())
  );
  if (!dates.length) throw new HttpError(400, "None of the chosen days of the week fall in these dates");

  if (clear) {
    const { deletedCount } = await Duty.deleteMany({ employee: { $in: ids }, date: { $in: dates } });
    return res.json({ success: true, message: `${deletedCount} planned ${deletedCount === 1 ? "duty" : "duties"} removed`, saved: 0, removed: deletedCount });
  }

  const [leaves, existing, exits] = await Promise.all([
    approvedLeave(ids, startDate, endDate),
    Duty.find({ employee: { $in: ids }, date: { $in: dates } }).select("employee date").lean(),
    Exit.find({ employee: { $in: ids }, status: { $in: ["OPEN", "SETTLED"] } }).select("employee lastWorkingDay").lean(),
  ]);
  const planned = new Set(existing.map((duty) => `${duty.employee}|${duty.date}`));
  const skipped = { leave: 0, planned: 0, notWorking: 0 };
  const operations = [];

  for (const person of staff) {
    const joined = joiningDate(person);
    const last = exits.find((exit) => exit.employee.equals(person._id))?.lastWorkingDay;
    const away = new Set(
      leaves.filter((leave) => leave.employee.equals(person._id) && !leave.halfDay).flatMap(leaveDates)
    );
    for (const date of dates) {
      if (date < joined || (last && date > last)) skipped.notWorking += 1;
      else if (away.has(date)) skipped.leave += 1;
      else if (planned.has(`${person._id}|${date}`) && req.body.replace !== true) skipped.planned += 1;
      else {
        operations.push({
          updateOne: {
            filter: { employee: person._id, date },
            update: {
              $set: {
                ...employeeSnapshot(person),
                off,
                shift: shift?._id || null,
                shiftName: shift?.name || "",
                startTime: shift?.startTime || "",
                endTime: shift?.endTime || "",
                breakMinutes: shift?.breakMinutes || 0,
                workMode: off ? "ONSITE" : workMode,
                post,
                note,
                assignedBy: req.admin._id,
              },
            },
            upsert: true,
          },
        });
      }
    }
  }
  if (operations.length) await Duty.bulkWrite(operations);

  const reasons = [
    skipped.leave && `${skipped.leave} on approved leave`,
    skipped.planned && `${skipped.planned} already planned`,
    skipped.notWorking && `${skipped.notWorking} before joining or after leaving`,
  ].filter(Boolean);
  res.json({
    success: true,
    message: `${operations.length} ${operations.length === 1 ? "duty" : "duties"} planned.${reasons.length ? ` Left as they were: ${reasons.join(", ")}.` : ""}`,
    saved: operations.length,
    skipped,
  });
});

// Repeats the seven days before `start`. Days already planned stay.
export const copyWeek = handle(async (req, res) => {
  const { start } = req.body;
  if (!isValidDate(start)) throw new HttpError(400, "Please choose a week");
  const end = addDays(start, 6);
  if (end < todayIST()) throw new HttpError(400, "The schedule of past days cannot be changed");

  const staff = await activeStaff(siteFilter(req.admin, req.body));
  const ids = staff.map(({ _id }) => _id);
  const [before, now, leaves, exits, shifts] = await Promise.all([
    Duty.find({ employee: { $in: ids }, date: { $gte: addDays(start, -7), $lt: start } }).lean(),
    Duty.find({ employee: { $in: ids }, date: { $gte: start, $lte: end } }).select("employee date").lean(),
    approvedLeave(ids, start, end),
    Exit.find({ employee: { $in: ids }, status: { $in: ["OPEN", "SETTLED"] } }).select("employee lastWorkingDay").lean(),
    Shift.find({ isActive: true }).lean(),
  ]);
  if (!before.length) throw new HttpError(404, "Nothing was planned in the week before");

  const taken = new Set(now.map((duty) => `${duty.employee}|${duty.date}`));
  const copies = before.flatMap(({ _id, createdAt, updatedAt, __v, ...duty }) => {
    const date = addDays(duty.date, 7);
    const person = staff.find((item) => item._id.equals(duty.employee));
    const last = exits.find((exit) => exit.employee.equals(duty.employee))?.lastWorkingDay;
    const away = leaves.some(
      (leave) => leave.employee.equals(duty.employee) && !leave.halfDay && leaveDates(leave).includes(date)
    );
    const shift = shifts.find((item) => item._id.equals(duty.shift));
    // A shift removed since then is not planned again.
    if (date < todayIST() || taken.has(`${duty.employee}|${date}`) || away || (last && date > last) || (!duty.off && !shift)) {
      return [];
    }
    return [{
      ...duty,
      ...employeeSnapshot(person),
      ...(shift && { shiftName: shift.name, startTime: shift.startTime, endTime: shift.endTime, breakMinutes: shift.breakMinutes }),
      date,
      assignedBy: req.admin._id,
    }];
  });
  if (copies.length) await Duty.insertMany(copies, { ordered: false });
  res.json({
    success: true,
    message: copies.length ? `${copies.length} duties copied from the week before` : "Everything from the week before is already planned",
    saved: copies.length,
  });
});
