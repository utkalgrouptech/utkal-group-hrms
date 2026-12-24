import { getPolicy } from "../models/Policy.js";
import { HttpError, handle } from "../utils/http.js";

const view = ({ leavePerMonth, carryForward, weeklyOffDay }) => ({
  leavePerMonth,
  carryForward,
  weeklyOffDay,
});

export const readPolicy = handle(async (req, res) => {
  res.json({ success: true, policy: view(await getPolicy()) });
});

export const savePolicy = handle(async (req, res) => {
  const { leavePerMonth, carryForward, weeklyOffDay } = req.body;

  // Half days are allowed, so the total is always clear.
  if (typeof leavePerMonth !== "number" || !Number.isInteger(leavePerMonth * 2)) {
    throw new HttpError(400, "Leave a month must be a number such as 1 or 1.5");
  }
  if (typeof carryForward !== "boolean") {
    throw new HttpError(400, "Choose whether unused leave carries forward");
  }
  if (weeklyOffDay !== null && ![0, 1, 2, 3, 4, 5, 6].includes(weeklyOffDay)) {
    throw new HttpError(400, "Choose a valid weekly off day");
  }

  const policy = await getPolicy();
  policy.set({ leavePerMonth, carryForward, weeklyOffDay, updatedBy: req.admin._id });
  await policy.save();

  res.json({ success: true, message: "Company policy saved", policy: view(policy) });
});
