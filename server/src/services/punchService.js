// Turns punches from face and fingerprint machines into attendance.
import Attendance from "../models/Attendance.js";
import Duty from "../models/Duty.js";
import Employee from "../models/Employee.js";
import { getPolicy } from "../models/Policy.js";
import Punch from "../models/Punch.js";
import { addDays, isValidDate, joiningDate, todayIST } from "../utils/dates.js";
import { employeeSnapshot, toEmployeeFilter } from "../utils/scope.js";
import { minutesBetween } from "./overtimeService.js";
import { settleHalfDay } from "./halfDay.js";
import { findPayslipLocks } from "./payrollLock.js";

// Older punches are kept, but do not change attendance by themselves.
const DAYS_BACK = 31;
// Two checks within a few minutes are one arrival.
const SAME_PUNCH = 5;
const NIGHT_STARTS = 17 * 60; // a check-in after this may end the next morning

const WAYS = { 0: "PASSWORD", 1: "FINGER", 2: "CARD", 4: "CARD", 15: "FACE" };

/**
 * Reads the lines of a machine or of its USB file:
 * "1234 <tab> 2026-12-26 09:02:11 <tab> 0 <tab> 15 ...".
 */
export const readPunches = (text) =>
  String(text)
    .split(/\r?\n/)
    .flatMap((line) => {
      const match = /^\s*(\w{1,24})\s+(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::\d{2})?(?:\s+\S+\s+(\d+))?/.exec(line);
      if (!match || !isValidDate(match[2]) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(match[3])) return [];
      const [, pin, date, time, way] = match;
      return [{ pin: pin.replace(/^0+(?=\w)/, ""), at: `${date} ${time}`, way: WAYS[way] || "OTHER" }];
    });

// The machine number is the number in the employee ID (UG-1234 is 1234), unless
// HR chose someone else for it on this machine.
const findPeople = async (machine) => {
  const known = new Map(machine.people.map(({ pin, employee }) => [pin, String(employee)]));
  const staff = await Employee.find({
    status: "APPROVED",
    isActive: true,
    ...toEmployeeFilter(machine),
  }).select("employeeId").lean();
  const byNumber = new Map();
  staff.forEach(({ _id, employeeId }) => {
    const number = String(employeeId || "").replace(/^.*\D/, "").replace(/^0+(?=\d)/, "");
    // Two people with the same number cannot be told apart.
    if (number) byNumber.set(number, byNumber.has(number) ? "" : String(_id));
  });
  return (pin) => known.get(pin) || byNumber.get(pin) || null;
};

const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
// Minutes of a punch counted from midnight of `date`
const fromDay = (date, at) => (at.slice(0, 10) === date ? 0 : at.slice(0, 10) > date ? 1440 : -1440) + minutes(at.slice(11));

// The working day a punch belongs to. A punch in the morning may be the end of
// a night duty that started the day before.
const workday = (at, dutyOf, punches) => {
  const date = at.slice(0, 10);
  const before = addDays(date, -1);
  const time = minutes(at.slice(11));
  const duty = (day) => {
    const found = dutyOf(day);
    return found && !found.off ? { start: minutes(found.startTime), end: minutes(found.startTime) + minutesBetween(found.startTime, found.endTime) } : null;
  };

  const last = duty(before);
  if (last) {
    if (last.end <= 1440) return date;
    const late = time + 1440 - last.end; // after yesterday's duty ended
    const next = duty(date);
    if (late <= 0) return before;
    // Between two duties: the nearer one
    return late <= 360 && (!next || late < Math.abs(next.start - time)) ? before : date;
  }
  if (duty(date) || time >= 12 * 60) return date;
  // Nothing planned: yesterday's first punch was in the evening
  const first = punches.filter((punch) => punch.at.startsWith(before)).map((punch) => minutes(punch.at.slice(11)));
  const started = first.length ? Math.min(...first) : null;
  return started !== null && started >= NIGHT_STARTS ? before : date;
};

// First and last punch of one working day.
export const timesOf = (date, punches, dutyOf) => {
  const mine = punches
    .filter((punch) => workday(punch.at, dutyOf, punches) === date)
    .map((punch) => ({ at: punch.at, minute: fromDay(date, punch.at) }))
    .sort((a, b) => a.minute - b.minute);
  if (!mine.length) return null;
  const [first, last] = [mine[0], mine.at(-1)];
  const left = last.minute - first.minute >= SAME_PUNCH && last.minute - first.minute < 1440;
  return { checkIn: first.at.slice(11), checkOut: left ? last.at.slice(11) : "", worked: left ? last.minute - first.minute : null };
};

/** Writes the attendance of these people and days again from all their punches. */
export const applyPunches = async (pairs) => {
  const today = todayIST();
  const oldest = addDays(today, -DAYS_BACK);
  const daysOf = new Map(); // employee -> working days to look at
  for (const { employee, date } of pairs) {
    for (const day of [addDays(date, -1), date]) {
      if (day < oldest || day > today) continue;
      daysOf.set(employee, (daysOf.get(employee) || new Set()).add(day));
    }
  }
  if (!daysOf.size) return 0;

  const ids = [...daysOf.keys()];
  const all = [...daysOf.values()].flatMap((days) => [...days]).sort();
  const range = { $gte: addDays(all[0], -1), $lte: addDays(all.at(-1), 1) };
  const [people, punches, duties, policy] = await Promise.all([
    Employee.find({ _id: { $in: ids }, status: "APPROVED", isActive: true }),
    Punch.find({ employee: { $in: ids }, at: { $gte: range.$gte, $lt: addDays(range.$lte, 1) } }).select("employee at").lean(),
    Duty.find({ employee: { $in: ids }, date: range }).lean(),
    getPolicy(),
  ]);
  const locks = new Map();
  for (const month of new Set(all.map((day) => day.slice(0, 7)))) locks.set(month, await findPayslipLocks(ids, month));

  let written = 0;
  for (const person of people) {
    const id = String(person._id);
    const mine = punches.filter((punch) => punch.employee.equals(person._id));
    const plan = new Map(duties.filter((duty) => duty.employee.equals(person._id)).map((duty) => [duty.date, duty]));
    const dutyOf = (day) => plan.get(day);

    for (const day of daysOf.get(id)) {
      const times = timesOf(day, mine, dutyOf);
      const joined = joiningDate(person);
      if ((joined && day < joined) || locks.get(day.slice(0, 7)).has(id)) continue;
      const record = await Attendance.findOne({ employee: person._id, attendanceDate: day });

      if (!times) {
        // The only punches of this day turned out to belong to the night before.
        if (record?.source === "MACHINE") await record.deleteOne();
        continue;
      }
      const duty = dutyOf(day);
      const normal = duty && !duty.off
        ? minutesBetween(duty.startTime, duty.endTime) - duty.breakMinutes
        : policy.normalHours * 60;
      const status = times.worked !== null && times.worked < normal / 2 && day < today ? "HALF_DAY" : "PRESENT";
      const { checkIn, checkOut } = times;
      const halfDayType =
        status !== "HALF_DAY" ? "" : record?.halfDayType || (await settleHalfDay({ employee: person, date: day }));

      if (!record) {
        await Attendance.create({ ...employeeSnapshot(person), attendanceDate: day, status, halfDayType, checkIn, checkOut, source: "MACHINE" })
          // Marked by hand at the same moment: that one stays.
          .catch((error) => { if (error.code !== 11000) throw error; });
        written += 1;
      } else if (record.source === "MACHINE") {
        record.set({ status, halfDayType, checkIn, checkOut });
        if (record.isModified()) {
          await record.save();
          written += 1;
        }
      } else if (["PRESENT", "HALF_DAY"].includes(record.status) && !record.editHistory.length && (!record.checkIn || !record.checkOut)) {
        // Marked by HR without times: only the missing times are added.
        const next = { checkIn: record.checkIn || checkIn, checkOut: record.checkOut || checkOut };
        if (next.checkIn === next.checkOut) next.checkOut = "";
        record.set(next);
        if (record.isModified()) {
          await record.save();
          written += 1;
        }
      }
    }
  }
  return written;
};

/** Keeps new punches of a machine and updates attendance. */
export const savePunches = async (machine, list) => {
  const tomorrow = addDays(todayIST(), 1);
  // A machine with a wrong clock must not write into the future.
  const punches = list.filter((punch) => punch.at.slice(0, 10) <= tomorrow);
  if (!punches.length) return { added: 0, unknown: 0, days: 0 };

  const personOf = await findPeople(machine);
  const rows = punches.map((punch) => ({ ...punch, machine: machine._id, employee: personOf(punch.pin) }));
  let added = 0;
  for (let from = 0; from < rows.length; from += 1000) {
    const result = await Punch.bulkWrite(
      rows.slice(from, from + 1000).map(({ machine: id, pin, at, ...rest }) => ({
        updateOne: { filter: { machine: id, pin, at }, update: { $setOnInsert: rest }, upsert: true },
      })),
      { ordered: false }
    );
    added += result.upsertedCount;
  }

  const latest = punches.map((punch) => punch.at).sort().at(-1);
  if (latest > machine.lastPunch) machine.lastPunch = latest;
  await machine.save();

  const days = await applyPunches(
    rows.filter((row) => row.employee).map((row) => ({ employee: row.employee, date: row.at.slice(0, 10) }))
  );
  return { added, unknown: new Set(rows.filter((row) => !row.employee).map((row) => row.pin)).size, days };
};

// After HR says who a number is, the punches kept so far count too.
export const assignNumber = async (machine, pin, employee) => {
  machine.people = [...machine.people.filter((item) => item.pin !== pin), { pin, employee }];
  await machine.save();
  await Punch.updateMany({ machine: machine._id, pin }, { employee });
  const punches = await Punch.find({ machine: machine._id, pin }).select("at").lean();
  return applyPunches(punches.map((punch) => ({ employee: String(employee), date: punch.at.slice(0, 10) })));
};
