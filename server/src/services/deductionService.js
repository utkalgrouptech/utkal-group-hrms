import Deduction, { DEDUCTION_KINDS } from "../models/Deduction.js";
import Payslip from "../models/Payslip.js";

const monthsFrom = (start, month) => {
  const [y1, m1] = start.split("-").map(Number);
  const [y2, m2] = month.split("-").map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
};

export const deductionLabel = ({ kind, reason }) =>
  `${DEDUCTION_KINDS[kind]}: ${reason.length > 60 ? `${reason.slice(0, 57)}...` : reason}`;

// What should be taken by the end of a month, less what other payslips took.
// Anything a payslip could not take is still due in the next one.
export const dueIn = (deduction, month, takenElsewhere = 0) => {
  const passed = monthsFrom(deduction.startMonth, month) + 1;
  if (passed < 1) return 0;
  const planned =
    passed >= deduction.months
      ? deduction.amount
      : Math.round((deduction.amount * passed) / deduction.months);
  return Math.max(0, planned - takenElsewhere);
};

// Amounts already on payslips: Map of deduction ID to rupees.
export const takenAmounts = async (ids, filter = {}) => {
  const rows = await Payslip.aggregate([
    { $match: { ...filter, "deductionItems.deduction": { $in: ids } } },
    { $unwind: "$deductionItems" },
    { $match: { "deductionItems.deduction": { $in: ids } } },
    { $group: { _id: "$deductionItems.deduction", total: { $sum: "$deductionItems.amount" } } },
  ]);
  return new Map(rows.map(({ _id, total }) => [String(_id), total]));
};

export const LOCKED_SLIPS = { status: { $in: ["FINALIZED", "PAID"] } };

// Approved amounts not yet taken from a finalized salary, for a final settlement.
export const stillOwed = async (employee) => {
  const list = await Deduction.find({ employee, status: "APPROVED" }).lean();
  const taken = await takenAmounts(list.map(({ _id }) => _id), LOCKED_SLIPS);
  return list
    .map((item) => ({
      _id: item._id,
      kind: item.kind,
      label: deductionLabel(item),
      balance: item.amount - (taken.get(String(item._id)) || 0),
    }))
    .filter((item) => item.balance > 0);
};

/**
 * Splits what can still be taken from a salary over the amounts due. The law
 * limits all deductions together to a share of the wages.
 * @param room  rupees that may still be taken
 */
export const shareOut = (due, room) => {
  let left = Math.max(0, Math.floor(room));
  return due
    .map(({ due: wanted, ...item }) => {
      const amount = Math.min(wanted, left);
      left -= amount;
      return { ...item, amount };
    })
    .filter((item) => item.amount > 0);
};
