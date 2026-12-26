import { HttpError } from "./http.js";
import { isValidDate, todayIST } from "./dates.js";

export const PAYMENT_MODES = ["BANK", "UPI", "CHEQUE", "CASH"];

// How and when a salary or settlement was paid. Everything is optional, except
// that a cheque or transfer number needs to be text.
export const readPayment = ({ body, admin }) => {
  const { mode = "", reference = "", paidOn } = body;
  if (mode && !PAYMENT_MODES.includes(mode)) throw new HttpError(400, "Please choose how it was paid");
  if (typeof reference !== "string" || reference.length > 80) throw new HttpError(400, "The reference is too long");
  if (paidOn !== undefined && (!isValidDate(paidOn) || paidOn > todayIST())) {
    throw new HttpError(400, "Please choose a payment date up to today");
  }
  return {
    paidAt: paidOn && paidOn !== todayIST() ? new Date(`${paidOn}T12:00:00+05:30`) : new Date(),
    paidBy: admin._id,
    paymentMode: mode,
    paymentReference: reference.trim(),
  };
};
