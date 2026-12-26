// Face and fingerprint machines. The first part answers the machines
// themselves, in the "ADMS" or "Cloud Server" way of eSSL and ZKTeco machines.
import { COMPANY_CODES } from "../config/companies.js";
import Machine from "../models/Machine.js";
import Punch from "../models/Punch.js";
import { assignNumber, readPunches, savePunches } from "../services/punchService.js";
import { HttpError, handle } from "../utils/http.js";
import { assertObjectId, findScopedEmployee, siteFilter } from "../utils/scope.js";

// Machines that called but are not added yet, so HQ can see the serial number.
// Kept in memory only: anyone on the internet can call this address.
const strangers = new Map();

const remember = (serial) => {
  strangers.delete(serial);
  strangers.set(serial, new Date());
  if (strangers.size > 20) strangers.delete(strangers.keys().next().value);
};

export const greetMachine = async (req, res, next) => {
  try {
    const serial = typeof req.query.SN === "string" ? req.query.SN.trim().toUpperCase() : "";
    if (!/^[A-Z0-9_-]{4,40}$/.test(serial)) return res.status(400).type("text").send("ERROR");

    const machine = await Machine.findOneAndUpdate({ serial, isActive: true }, { lastSeenAt: new Date() }, { returnDocument: "after", timestamps: false });
    if (!machine) {
      remember(serial);
      // Not "OK": the machine keeps its punches and sends them again later.
      return res.status(403).type("text").send("ERROR: this machine is not added in the HRMS");
    }
    req.machine = machine;
    next();
  } catch (error) {
    next(error);
  }
};

// The machine asks what to send. Only punches: no faces, fingerprints or photos.
export const machineOptions = (req, res) => {
  const { serial, stamp } = req.machine;
  res.type("text").send(
    [
      `GET OPTION FROM: ${serial}`,
      `Stamp=${stamp}`,
      `ATTLOGStamp=${stamp}`,
      "OPERLOGStamp=9999",
      "ATTPHOTOStamp=9999",
      "ErrorDelay=60",
      "Delay=30",
      "TransTimes=00:00;14:05",
      "TransInterval=1",
      "TransFlag=TransData AttLog",
      "Realtime=1",
      "Encrypt=None",
      "",
    ].join("\n")
  );
};

export const receivePunches = async (req, res, next) => {
  try {
    // Anything else a machine sends is not wanted and not kept.
    if (String(req.query.table).toUpperCase() !== "ATTLOG") return res.type("text").send("OK");
    const punches = readPunches(req.body);
    const stamp = String(req.query.Stamp || "");
    if (/^\d{1,20}$/.test(stamp)) req.machine.stamp = stamp;
    await savePunches(req.machine, punches);
    if (req.machine.isModified()) await req.machine.save();
    res.type("text").send(`OK: ${punches.length}`);
  } catch (error) {
    next(error);
  }
};

export const nothingToDo = (req, res) => res.type("text").send("OK");

// ---- The Punch Machines page ----

export const getMachines = handle(async (req, res) => {
  const machines = await Machine.find({ ...siteFilter(req.admin, req.query), isActive: true })
    .populate("people.employee", "employeeId personalDetails.name")
    .sort({ clientSite: 1, name: 1 })
    .lean();
  const ids = machines.map(({ _id }) => _id);
  const [unknown, recent] = await Promise.all([
    Punch.aggregate([
      { $match: { machine: { $in: ids }, employee: null } },
      { $group: { _id: { machine: "$machine", pin: "$pin" }, punches: { $sum: 1 }, last: { $max: "$at" } } },
      { $sort: { last: -1 } },
      { $limit: 200 },
    ]),
    Punch.find({ machine: { $in: ids } })
      .populate("employee", "employeeId personalDetails.name")
      .sort({ at: -1 })
      .limit(50)
      .lean(),
  ]);
  const all = await Machine.find({}).select("serial").lean();
  const known = new Set(all.map(({ serial }) => serial));

  res.json({
    success: true,
    address: `${req.protocol}://${req.get("host")}`,
    machines: machines.map(({ people, ...machine }) => ({
      ...machine,
      people: people.filter((item) => item.employee).map(({ pin, employee }) => ({ pin, name: employee.personalDetails?.name, employeeId: employee.employeeId })),
    })),
    unknown: unknown.map(({ _id, punches, last }) => ({ ..._id, punches, last })),
    recent: recent.map(({ _id, machine, pin, at, way, employee }) => ({
      _id, machine, pin, at, way, name: employee?.personalDetails?.name || "", employeeId: employee?.employeeId || "",
    })),
    waiting: ["SUPER_ADMIN", "ADMIN"].includes(req.admin.role)
      ? [...strangers].filter(([serial]) => !known.has(serial)).map(([serial, at]) => ({ serial, at })).reverse()
      : [],
  });
});

export const saveMachine = handle(async (req, res) => {
  const { serial, name, company, clientSite } = req.body;
  if (![serial, name, clientSite].every((value) => typeof value === "string" && value.trim())) {
    throw new HttpError(400, "Please fill in the serial number, name and site");
  }
  if (!COMPANY_CODES.includes(company)) throw new HttpError(400, "Please choose a company");
  const clean = serial.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{4,40}$/.test(clean)) throw new HttpError(400, "The serial number is printed on the back of the machine");

  const id = req.params.id;
  if (id) assertObjectId(id);
  const same = await Machine.findOne({ serial: clean, ...(id && { _id: { $ne: id } }) });
  if (same?.isActive) throw new HttpError(409, `This machine is already added as ${same.name}`);

  // A machine that was removed comes back with its punches.
  const machine = id ? await Machine.findOne({ _id: id, isActive: true }) : same || new Machine({ createdBy: req.admin._id });
  if (!machine) throw new HttpError(404, "Machine not found");
  if (id && same) throw new HttpError(409, "This serial number belongs to a machine that was removed. Add it again instead.");
  // Numbers belong to the people of the old site.
  if (machine.company !== company || machine.clientSite !== clientSite.trim()) machine.people = [];
  machine.set({ serial: clean, name, company, clientSite, isActive: true });
  await machine.save();
  strangers.delete(clean);
  res.status(id ? 200 : 201).json({ success: true, message: id ? "Machine saved" : "Machine added. It connects within a minute or two.", machine });
});

export const removeMachine = handle(async (req, res) => {
  assertObjectId(req.params.id);
  const machine = await Machine.findOneAndUpdate({ _id: req.params.id, isActive: true }, { isActive: false });
  if (!machine) throw new HttpError(404, "Machine not found");
  res.json({ success: true, message: "Machine removed. Its attendance stays." });
});

const findMachine = async (req) => {
  assertObjectId(req.params.id);
  const machine = await Machine.findOne({ ...siteFilter(req.admin), _id: req.params.id, isActive: true });
  if (!machine) throw new HttpError(404, "Machine not found");
  return machine;
};

export const setNumber = handle(async (req, res) => {
  const machine = await findMachine(req);
  const pin = String(req.body.pin || "").trim().replace(/^0+(?=\w)/, "");
  if (!/^\w{1,24}$/.test(pin)) throw new HttpError(400, "Please enter the number on the machine");
  const employee = await findScopedEmployee(req.admin, req.body.employee);
  const days = await assignNumber(machine, pin, employee._id);
  res.json({
    success: true,
    message: `Number ${pin} is ${employee.personalDetails.name}.${days ? ` Attendance of ${days} ${days === 1 ? "day" : "days"} was filled in.` : ""}`,
  });
});

// The file saved from a machine on a USB stick, for sites without internet.
export const importPunches = handle(async (req, res) => {
  const machine = await findMachine(req);
  const punches = readPunches(req.body);
  if (!punches.length) throw new HttpError(400, "No punches were found in this file. Choose the attendance log (attlog.dat) from the machine.");
  const { added, unknown, days } = await savePunches(machine, punches);
  res.json({
    success: true,
    message: `${added} new ${added === 1 ? "punch" : "punches"} read, ${days} ${days === 1 ? "day" : "days"} of attendance updated.${unknown ? ` ${unknown} ${unknown === 1 ? "number is" : "numbers are"} not known yet.` : ""}`,
    added, unknown, days,
  });
});
