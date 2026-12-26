// How much of an amount is done, with the numbers written beside it.
export default function ProgressBar({ value, total, label }) {
  const share = total ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <span className="mt-1 block h-1.5 w-full max-w-[140px] overflow-hidden rounded-full bg-ink-100 dark:bg-ink-700" role="img" aria-label={label}>
      <span className="block h-full rounded-full bg-brand-500 dark:bg-brand-400" style={{ width: `${share}%` }} />
    </span>
  );
}
