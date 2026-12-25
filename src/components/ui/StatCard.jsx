import { useNavigate } from "react-router-dom";
import Sparkline from "../charts/Sparkline";
import Icon from "./Icon";

const TONES = {
  good: "text-[#1F6B1C] dark:text-green-300",
  bad: "text-[#A81F1E] dark:text-red-300",
  warn: "text-[#9A4300] dark:text-amber-300",
};

/**
 * One number with a line that explains it.
 * @param note   the small line under the number
 * @param tone   "good", "bad" or "warn" colours that line
 * @param spark  last few values, drawn as a small line
 * @param to     makes the card a link to that page
 */
export default function StatCard({ label, value, note, tone, spark, icon, to }) {
  const navigate = useNavigate();
  const Tag = to ? "button" : "div";
  const hasLine = spark?.filter((item) => item !== null && item !== undefined).length > 1;

  return (
    <Tag
      {...(to ? { type: "button", onClick: () => navigate(to) } : {})}
      className={`card flex w-full min-w-0 items-center justify-between gap-3 px-4 py-4 text-left ${
        to
          ? "transition duration-200 hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          : ""
      }`}
    >
      <span className="block min-w-0">
        <span className="block text-[13px] font-medium text-ink-600 dark:text-ink-300">{label}</span>
        <span className="mt-0.5 block font-display text-[26px] font-bold leading-tight text-brand-700 dark:text-white">
          {value ?? "—"}
        </span>
        {note && (
          <span className={`mt-1 block text-xs font-medium ${TONES[tone] || "text-ink-500 dark:text-ink-300"}`}>{note}</span>
        )}
      </span>
      {hasLine ? (
        <span className="hidden sm:block"><Sparkline values={spark} /></span>
      ) : (
        icon && (
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 sm:flex text-brand-700 dark:bg-ink-800 dark:text-brand-300">
            <Icon name={icon} size={20} />
          </span>
        )
      )}
    </Tag>
  );
}
