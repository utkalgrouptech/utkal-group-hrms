import { useState } from "react";
import api from "../api/axios";
import { errorMessage } from "../utils/format";
import { saveXlsx } from "../utils/xlsx";
import Icon from "./ui/Icon";
import Modal from "./ui/Modal";
import Notice from "./ui/Notice";

const SHEETS = [
  ["bank", "Bank payment sheet", "Finalized salaries that are not paid yet, with account numbers and IFSC."],
  ["register", "Salary register", "Every earning and deduction for the month."],
  ["pf", "PF sheet", "PF wages, employee and employer shares, and UAN."],
  ["esi", "ESI sheet", "ESI wages, both shares, and ESI number."],
];

export default function PayrollExport({ month, company, onClose }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null); // { text, missing }

  const download = async ([type, name]) => {
    try {
      setBusy(type);
      setError("");
      setResult(null);
      const { data } = await api.get("/payroll/export", {
        params: { type, month, company: company || undefined },
      });
      if (data.rows.length) {
        saveXlsx([data.columns, ...data.rows], `${name} ${month}.xlsx`, name);
      }
      setResult({
        type: data.rows.length ? "success" : "warning",
        text: data.rows.length
          ? `${name}: ${data.rows.length} employee${data.rows.length === 1 ? "" : "s"} downloaded.`
          : data.finalized === 0
            ? "There are no finalized payslips for this month yet."
            : `${name}: there is nothing to download.`,
        missing: data.missing,
        included: type !== "bank",
      });
    } catch (err) {
      setError(errorMessage(err, "Could not make this sheet."));
    } finally {
      setBusy("");
    }
  };

  return (
    <Modal
      open
      wide
      title="Download sheets"
      subtitle={new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
      onClose={onClose}
    >
      <div className="space-y-4">
        <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100 dark:divide-ink-800 dark:border-ink-800">
          {SHEETS.map((sheet) => (
            <li key={sheet[0]} className="flex items-center justify-between gap-4 p-4">
              <div>
                <p className="text-sm font-medium text-ink-800 dark:text-ink-100">{sheet[1]}</p>
                <p className="mt-0.5 text-xs text-ink-500 dark:text-ink-400">{sheet[2]}</p>
              </div>
              <button className="btn-outline shrink-0" disabled={Boolean(busy)} aria-label={`Download ${sheet[1]}`} onClick={() => download(sheet)}>
                <Icon name="download" size={16} /> {busy === sheet[0] ? "Wait..." : "Excel"}
              </button>
            </li>
          ))}
        </ul>
        <Notice>{error}</Notice>
        {result && <Notice type={result.type}>{result.text}</Notice>}
        {result?.missing.length > 0 && (
          <Notice type="warning">
            {result.included ? "Number missing for" : "Left out, no bank account"}: {result.missing.join(", ")}.
            Add it in Bank, PF and ESI.
          </Notice>
        )}
        <p className="text-xs text-ink-500 dark:text-ink-400">
          Only finalized and paid payslips are used. Ask your accountant to check the PF and ESI
          rates before the first real filing.
        </p>
      </div>
    </Modal>
  );
}
