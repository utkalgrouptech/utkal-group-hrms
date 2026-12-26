import useApi from "../hooks/useApi";
import { formatDay, inr } from "../utils/format";
import Notice from "./ui/Notice";
import Panel from "./ui/Panel";

const rate = (value) => `${+(value * 100).toFixed(2)}%`;

// Set in server/src/config/payrollRules.js, because they change by law.
export default function PayrollRules() {
  const { data, error } = useApi("/policy");
  const rules = data?.payrollRules;
  const [now, earlier] = rules?.pfWageLimits || [];

  const groups = rules && [
    ["Provident Fund (PF)", [
      ["Employee share", rate(rules.pfRate)],
      ["Employer share going to pension", rate(rules.epsRate)],
      [`Highest monthly basic counted, from ${formatDay(now.from)}`, inr(now.limit)],
      ["Highest monthly basic counted, before that", inr(earlier.limit)],
    ]],
    ["ESI", [
      ["Employee share", rate(rules.esiRate)],
      ["Employer share", rate(rules.esiEmployerRate)],
      ["Only for a monthly gross up to", inr(rules.esiGrossLimit)],
      ["Taken from overtime pay too", rules.esiOnOvertime ? "Yes" : "No, ask your accountant"],
    ]],
    ["Limits on deductions", [
      ["All deductions together, of the wages of a month", rate(rules.deductionLimit)],
      ["Fines, of the wages of a month", rate(rules.fineLimit)],
    ]],
  ];

  return (
    <>
      <Notice>{error}</Notice>
      <Notice type="warning">
        These rates are set by law. Ask your accountant to confirm them before you file. To change one, ask the person who looks after this app.
      </Notice>
      {groups?.map(([title, rows]) => (
        <Panel key={title} title={title} subtitle={title === "Limits on deductions" ? "Fines, advances and losses beyond the first limit wait for the next payslip. A fine above the second one shows a warning." : "Used when payslips are made. PF and ESI are switched on for each person in Salary setup."}>
          <dl className="divide-y divide-ink-100 border-t border-ink-100 text-sm dark:divide-ink-800 dark:border-ink-800">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-3">
                <dt className="text-ink-600 dark:text-ink-300">{label}</dt>
                <dd className="font-semibold text-ink-900 dark:text-white">{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      ))}
    </>
  );
}
