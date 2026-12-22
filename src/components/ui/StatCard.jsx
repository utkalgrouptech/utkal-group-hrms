import Icon from "./Icon";

const ACCENTS = {
  blue: { tab: "bg-royal dark:bg-brand-400", icon: "bg-brand-gradient" },
  orange: { tab: "bg-accent-orange", icon: "bg-accent-orange" },
  green: { tab: "bg-accent-green", icon: "bg-accent-green" },
  red: { tab: "bg-red-600", icon: "bg-red-600" },
};

// `onClick` turns the card into a button.
export default function StatCard({
  label,
  value,
  icon,
  description,
  accent = "blue",
  onClick,
}) {
  const colors = ACCENTS[accent] || ACCENTS.blue;
  const Tag = onClick ? "button" : "div";

  return (
    <Tag
      {...(onClick ? { type: "button", onClick } : {})}
      className={`card relative block w-full overflow-hidden p-5 text-left ${
        onClick
          ? "transition duration-200 hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          : ""
      }`}
    >
      {/* Coloured tab hanging from the top edge, as on the leadership page */}
      <span aria-hidden="true" className={`absolute left-5 top-0 h-1.5 w-9 ${colors.tab}`} />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink-600 dark:text-ink-300">{label}</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-brand-700 dark:text-white">
            {value ?? "—"}
          </p>
        </div>

        {icon && (
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white ${colors.icon}`}
          >
            <Icon name={icon} size={20} />
          </span>
        )}
      </div>

      {description && (
        <p className="mt-2 text-xs text-ink-500 dark:text-ink-300">{description}</p>
      )}
    </Tag>
  );
}
