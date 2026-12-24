export default function Tabs({ tabs, value, onChange }) {
  return (
    <div role="tablist" className="flex flex-wrap rounded-lg border border-ink-200 bg-white p-1 dark:border-ink-700 dark:bg-ink-900">
      {tabs.map(([key, label]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={value === key}
          onClick={() => onChange(key)}
          className={`rounded-md px-4 py-1.5 text-sm font-medium ${
            value === key ? "bg-brand-gradient text-white" : "text-ink-500 dark:text-ink-300"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
