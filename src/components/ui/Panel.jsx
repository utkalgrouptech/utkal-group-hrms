// A white card with a title. `flush` lets a table or list touch the edges.
export default function Panel({ title, subtitle, action, flush = false, className = "", children }) {
  return (
    <section className={`card min-w-0 ${flush ? "" : "p-5"} ${className}`}>
      <div className={`flex flex-wrap items-end justify-between gap-3 ${flush ? "px-5 py-4" : "mb-4"}`}>
        <div className="min-w-0">
          <h2 className="card-title">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[13px] text-ink-500 dark:text-ink-300">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
