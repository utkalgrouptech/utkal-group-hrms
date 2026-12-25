import Icon from "./Icon";

// "Showing 1 to 20 of 68" with arrows.
export default function Pager({ page, limit, total, onChange, disabled }) {
  if (!total) return null;
  const last = Math.ceil(total / limit);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 px-5 py-3 text-[13px] text-ink-600 dark:border-ink-800 dark:text-ink-300">
      <span>
        Showing {(page - 1) * limit + 1} to {Math.min(total, page * limit)} of {total}
      </span>
      {last > 1 && (
        <span className="flex items-center gap-2">
          <button type="button" className="btn-outline !px-2.5" aria-label="Previous page" disabled={disabled || page <= 1} onClick={() => onChange(page - 1)}>
            <Icon name="left" size={16} />
          </button>
          <span>Page {page} of {last}</span>
          <button type="button" className="btn-outline !px-2.5" aria-label="Next page" disabled={disabled || page >= last} onClick={() => onChange(page + 1)}>
            <Icon name="right" size={16} />
          </button>
        </span>
      )}
    </div>
  );
}
