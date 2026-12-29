import fs from "fs/promises";
import path from "path";
import Task, { ATTACHMENT_KINDS } from "../models/Task.js";
import { HttpError, handle } from "../utils/http.js";
import { isValidDate, todayIST } from "../utils/dates.js";
import {
  assertObjectId,
  employeeSnapshot,
  findScopedEmployee,
  siteFilter,
} from "../utils/scope.js";

const EDITABLE = ["title", "description", "priority", "status", "startDate", "dueDate"];
const MAX_ATTACHMENTS = 10;

const pickFields = (body) => {
  const fields = Object.fromEntries(
    EDITABLE.filter((key) => body[key] !== undefined).map((key) => [key, body[key]])
  );
  // A task from before start dates existed may be edited without one.
  if (fields.startDate && !isValidDate(fields.startDate)) {
    throw new HttpError(400, "Please choose a valid start date");
  }
  if (fields.dueDate !== undefined && !isValidDate(fields.dueDate)) {
    throw new HttpError(400, "Please choose a valid end date");
  }
  return fields;
};

const assertOrder = ({ startDate, dueDate }) => {
  if (startDate && dueDate < startDate) {
    throw new HttpError(400, "The end date cannot be before the start date");
  }
};

const findTask = async (req) => {
  assertObjectId(req.params.id);
  const task = await Task.findOne({ ...siteFilter(req.admin), _id: req.params.id });
  if (!task) throw new HttpError(404, "Task not found");
  return task;
};

// Where a file lies on the server stays on the server.
const show = (task) => {
  const plain = task.toObject?.() ?? task;
  return {
    ...plain,
    attachments: (plain.attachments || []).map(({ path: file, ...rest }) => ({ ...rest, isFile: Boolean(file) })),
  };
};
const removeFile = (file) => (file ? fs.unlink(file).catch(() => {}) : null);

export const getTasks = handle(async (req, res) => {
  const filter = siteFilter(req.admin, req.query);
  if (req.query.status) filter.status = String(req.query.status);

  const tasks = await Task.find(filter)
    .populate("assignedBy", "name role")
    .sort({ dueDate: 1, createdAt: -1 })
    .lean();

  res.json({ success: true, count: tasks.length, tasks: tasks.map(show) });
});

export const createTask = handle(async (req, res) => {
  const employee = await findScopedEmployee(req.admin, req.body.employee);
  const fields = pickFields(req.body);
  if (!fields.startDate) throw new HttpError(400, "Please choose a start date");
  if (!fields.dueDate) throw new HttpError(400, "Please choose an end date");
  assertOrder(fields);
  if (fields.dueDate < todayIST()) throw new HttpError(400, "The end date is already over");

  const task = await Task.create({
    ...fields,
    ...employeeSnapshot(employee),
    assignedBy: req.admin._id,
  });
  res.status(201).json({ success: true, message: "Task created", task: show(task) });
});

export const updateTask = handle(async (req, res) => {
  const task = await findTask(req);
  const fields = pickFields(req.body);
  if (task.startDate && fields.startDate === "") throw new HttpError(400, "Please choose a start date");
  task.set(fields);
  // Moving a task on the board sends no dates.
  if (fields.startDate !== undefined || fields.dueDate !== undefined) assertOrder(task);

  if (req.body.employee && req.body.employee !== String(task.employee)) {
    task.set(employeeSnapshot(await findScopedEmployee(req.admin, req.body.employee)));
  }

  await task.save();
  res.json({ success: true, message: "Task updated", task: show(task) });
});

// Hands a task to someone else, with their own end date, and keeps who had it.
export const delegateTask = handle(async (req, res) => {
  const task = await findTask(req);
  if (task.status === "DONE") throw new HttpError(409, "This task is already done");

  const employee = await findScopedEmployee(req.admin, req.body.employee);
  if (employee._id.equals(task.employee)) throw new HttpError(400, "This person already has the task");

  const { dueDate, note = "" } = req.body;
  if (typeof note !== "string" || note.length > 500) throw new HttpError(400, "The note is too long");
  if (!isValidDate(dueDate)) throw new HttpError(400, "Please choose a valid end date");
  if (dueDate < todayIST()) throw new HttpError(400, "The end date is already over");
  assertOrder({ startDate: task.startDate, dueDate });
  // Work that is already late needs a new date.
  if (dueDate > task.dueDate && task.dueDate >= todayIST()) {
    throw new HttpError(400, "It must be finished by the end date of the task. Change the task first to give more time");
  }

  const next = employeeSnapshot(employee);
  task.delegations.push({
    from: task.employee,
    fromName: task.employeeName,
    to: next.employee,
    toName: next.employeeName,
    note,
    previousDueDate: task.dueDate,
    dueDate,
    by: req.admin._id,
    byName: req.admin.name,
  });
  task.set({ ...next, dueDate });
  await task.save();
  res.json({ success: true, message: `Task handed to ${task.employeeName}`, task: show(task) });
});

export const deleteTask = handle(async (req, res) => {
  const task = await findTask(req);
  await task.deleteOne();
  await Promise.all(task.attachments.map((item) => removeFile(item.path)));
  res.json({ success: true, message: "Task deleted" });
});

// ---- Attachments ----

export const addAttachment = handle(async (req, res) => {
  try {
    const task = await findTask(req);
    const { kind } = req.body;
    const text = String(req.body.text || "").trim();
    if (!ATTACHMENT_KINDS.includes(kind)) throw new HttpError(400, "Please choose what you are adding");
    if (["IMAGE", "FLOW_CHART"].includes(kind) && !req.file) throw new HttpError(400, "Please choose a file");
    if (!req.file && !text) throw new HttpError(400, "Please write something or choose a file");
    if (text.length > 2000) throw new HttpError(400, "The text is too long");
    if (kind === "IMAGE" && !/\.(jpe?g|png)$/i.test(req.file?.originalname || "")) {
      throw new HttpError(400, "Please choose a JPG or PNG picture");
    }

    const item = {
      kind,
      text,
      ...(req.file && { path: req.file.path, name: req.file.originalname.slice(-200) }),
      addedBy: req.admin._id,
      addedByName: req.admin.name,
    };
    // Counted in the same step, so files sent together cannot pass the limit.
    const saved = await Task.findOneAndUpdate(
      { _id: task._id, [`attachments.${MAX_ATTACHMENTS - 1}`]: { $exists: false } },
      { $push: { attachments: item } },
      { returnDocument: "after", runValidators: true }
    );
    if (!saved) throw new HttpError(409, `A task can hold ${MAX_ATTACHMENTS} attachments`);
    res.status(201).json({ success: true, message: "Attachment added", task: show(saved) });
  } catch (error) {
    await removeFile(req.file?.path);
    throw error;
  }
});

const findAttachment = async (req) => {
  assertObjectId(req.params.attachmentId);
  const task = await findTask(req);
  const item = task.attachments.id(req.params.attachmentId);
  if (!item) throw new HttpError(404, "Attachment not found");
  return { task, item };
};

export const downloadAttachment = handle(async (req, res) => {
  const { item } = await findAttachment(req);
  const file = item.path && path.resolve(item.path);
  if (!file || !(await fs.stat(file).catch(() => null))) throw new HttpError(404, "The file is missing on the server");
  res.type(path.extname(file)).attachment(item.name).sendFile(file);
});

export const removeAttachment = handle(async (req, res) => {
  const { task, item } = await findAttachment(req);
  const file = item.path;
  item.deleteOne();
  await task.save();
  await removeFile(file);
  res.json({ success: true, message: "Attachment removed", task: show(task) });
});
