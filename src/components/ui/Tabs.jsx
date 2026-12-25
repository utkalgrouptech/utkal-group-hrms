export default function Tabs({ tabs, value, onChange }) {
  return (
    <div role="tablist" className="inline-flex flex-wrap gap-0.5 rounded-xl border border-ink-200 bg-white p-[3px] dark:border-ink-700 dark:bg-ink-900">
      {tabs.map(([key, label]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={value === key}
          onClick={() => onChange(key)}
          className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
            value === key
              ? "bg-brand-700 text-white dark:bg-brand-500"
              : "text-ink-600 hover:bg-brand-50 dark:text-ink-300 dark:hover:bg-ink-800"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
