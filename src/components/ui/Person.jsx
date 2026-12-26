const initials = (name = "") =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join("").toUpperCase();

export function Avatar({ name, className = "h-9 w-9 text-xs" }) {
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full bg-brand-50 font-semibold text-brand-700 dark:bg-ink-800 dark:text-brand-200 ${className}`}>
      {initials(name)}
    </span>
  );
}

// A person with a line or two about them, as shown in every table and list.
export default function Person({ name, detail, more }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={name} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-ink-900 dark:text-white">{name || "—"}</span>
        {detail && <span className="block truncate text-xs text-ink-500 dark:text-ink-300">{detail}</span>}
        {more && <span className="block truncate text-xs text-ink-500 dark:text-ink-300">{more}</span>}
      </span>
    </span>
  );
}
