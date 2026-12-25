const TONES = {
  blue: "bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-200",
  green: "bg-[#E6F4E4] text-[#1F6B1C] dark:bg-green-950 dark:text-green-300",
  red: "bg-[#FCE8E7] text-[#A81F1E] dark:bg-red-950 dark:text-red-300",
  orange: "bg-[#FEEEDF] text-[#9A4300] dark:bg-amber-950 dark:text-amber-300",
  gray: "bg-[#ECEFF7] text-ink-600 dark:bg-ink-800 dark:text-ink-300",
};

export default function Pill({ tone = "gray", title, children }) {
  return (
    <span title={title} className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONES[tone]}`}>
      {children}
    </span>
  );
}
