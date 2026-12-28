import { plural } from "../utils/format";
import Icon from "./ui/Icon";

// The five steps of a month's payroll, with the next action at the end.
export default function PayrollSteps({ payslips, insights, children }) {
  // Salaries in a final settlement follow the exit, not this list
  const own = payslips.filter((slip) => !slip.exit);
  const count = (test) => own.filter(test).length;
  const drafts = count((slip) => slip.status === "DRAFT");
  const paid = count((slip) => slip.status === "PAID");
  const locked = own.length - drafts;
  // A salary paid without a bank sheet needs no sheet any more
  const inSheet = count((slip) => slip.status !== "DRAFT" && (slip.bankSheetAt || slip.status === "PAID"));
  const { unmarkedDays, monthFinished, expected, withoutPayslip } = insights;

  const steps = [
    {
      name: "Attendance complete",
      text: unmarkedDays ? `${plural(unmarkedDays, "day")} not marked` : monthFinished ? "Every day marked" : "Month not over yet",
      done: monthFinished && !unmarkedDays,
      warn: unmarkedDays > 0,
    },
    {
      name: "Payslips made",
      text: payslips.length && withoutPayslip ? `${withoutPayslip} missing` : `${payslips.length} of ${Math.max(payslips.length, expected)}`,
      done: payslips.length > 0 && !withoutPayslip && payslips.length >= expected,
    },
    { name: "Amounts checked", text: drafts ? `${drafts} to finalize` : own.length ? "All finalized" : "No payslips yet", done: own.length > 0 && !drafts },
    { name: "Bank sheet", text: inSheet ? `${inSheet} of ${own.length} included` : "Not downloaded", done: locked > 0 && !drafts && inSheet === own.length },
    { name: "Marked paid", text: `${paid} of ${own.length}`, done: own.length > 0 && paid === own.length },
  ];
  const next = steps.findIndex((step) => !step.done && !step.warn);

  return (
    <section aria-label="Steps of this payroll" className="card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
      <ol className="flex flex-wrap gap-x-7 gap-y-3.5">
        {steps.map((step, index) => (
          <li key={step.name} className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                step.done
                  ? "bg-[#2F8A2B] text-white"
                  : step.warn
                    ? "border border-[#EB6A0A] bg-[#FEEEDF] text-[#9A4300] dark:bg-amber-950 dark:text-amber-300"
                    : index === next
                      ? "bg-brand-700 text-white dark:bg-brand-500"
                      : "bg-ink-100 text-ink-600 dark:bg-ink-800 dark:text-ink-300"
              }`}
            >
              {step.done ? <Icon name="tick" size={16} /> : step.warn ? "!" : index + 1}
            </span>
            <span>
              <span className="block text-sm font-semibold text-ink-900 dark:text-white">
                {step.name}{step.done && <span className="sr-only">, done</span>}
              </span>
              <span className="block text-xs text-ink-500 dark:text-ink-300">{step.text}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="ml-auto flex flex-wrap justify-end gap-2">{children}</div>
    </section>
  );
}
