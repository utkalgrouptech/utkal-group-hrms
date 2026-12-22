import Task from "../models/Task.js";
import { HttpError, handle } from "../utils/http.js";
import { isValidDate } from "../utils/dates.js";
import {
  assertObjectId,
  employeeSnapshot,
  findScopedEmployee,
  siteFilter,
} from "../utils/scope.js";

const EDITABLE = ["title", "description", "priority", "status", "dueDate"];

const pickFields = (body) => {
  const fields = Object.fromEntries(
    EDITABLE.filter((key) => body[key] !== undefined).map((key) => [key, body[key]])
  );
  if (fields.dueDate !== undefined && !isValidDate(fields.dueDate)) {
    throw new HttpError(400, "Please choose a valid due date");
  }
  return fields;
};

const findTask = async (req) => {
  assertObjectId(req.params.id);
  const task = await Task.findOne({ ...siteFilter(req.admin), _id: req.params.id });
  if (!task) throw new HttpError(404, "Task not found");
  return task;
};

export const getTasks = handle(async (req, res) => {
  const filter = siteFilter(req.admin, req.query);
  if (req.query.status) filter.status = String(req.query.status);

  const tasks = await Task.find(filter)
    .populate("assignedBy", "name role")
    .sort({ dueDate: 1, createdAt: -1 });

  res.json({ success: true, count: tasks.length, tasks });
});

export const createTask = handle(async (req, res) => {
  const employee = await findScopedEmployee(req.admin, req.body.employee);
  const task = await Task.create({
    ...pickFields(req.body),
    ...employeeSnapshot(employee),
    assignedBy: req.admin._id,
  });
  res.status(201).json({ success: true, message: "Task created", task });
});

export const updateTask = handle(async (req, res) => {
  const task = await findTask(req);
  task.set(pickFields(req.body));

  if (req.body.employee && req.body.employee !== String(task.employee)) {
    task.set(employeeSnapshot(await findScopedEmployee(req.admin, req.body.employee)));
  }

  await task.save();
  res.json({ success: true, message: "Task updated", task });
});

export const deleteTask = handle(async (req, res) => {
  const task = await findTask(req);
  await task.deleteOne();
  res.json({ success: true, message: "Task deleted" });
});
