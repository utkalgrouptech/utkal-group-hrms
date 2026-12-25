import { useState } from "react";

// A chart with its title and the same numbers as a table.
export default function ChartCard({ title, subtitle, columns, rows, empty, className = "", children }) {
  const [asTable, setAsTable] = useState(false);
  const hasRows = rows.length > 0;

  return (
    <section className={`card min-w-0 p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="card-title">{title}</h2>
          <p className="mt-0.5 text-[13px] text-ink-500 dark:text-ink-300">{subtitle}</p>
        </div>
        {hasRows && (
          <button
            type="button"
            className="btn-ghost shrink-0 !min-h-8 !px-2 !py-1 text-xs"
            aria-pressed={asTable}
            aria-label={`${title}: show as ${asTable ? "chart" : "table"}`}
            onClick={() => setAsTable(!asTable)}
          >
            {asTable ? "Chart" : "Table"}
          </button>
        )}
      </div>

      {!hasRows ? (
        <p className="flex h-40 items-center justify-center rounded-lg bg-brand-50/60 px-6 text-center text-sm text-ink-500 dark:bg-ink-800/40 dark:text-ink-300">
          {empty}
        </p>
      ) : asTable ? (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-ink-200 text-xs text-ink-500 dark:border-ink-700 dark:text-ink-300">
                {columns.map((column, index) => (
                  <th key={column} className={`py-2 font-medium ${index ? "pl-3 text-right" : "text-left"}`}>{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index} className="border-b border-ink-100 text-ink-700 last:border-0 dark:border-ink-800 dark:text-ink-200">
                  {row.map((value, column) => (
                    <td key={columns[column]} className={`py-2 ${column ? "pl-3 text-right tabular-nums" : ""}`}>{value}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}
