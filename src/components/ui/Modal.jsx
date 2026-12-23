import { useEffect } from "react";
import Icon from "./Icon";

export default function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  wide = false,
}) {
  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") onClose();
    }
    if (open) document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 !m-0 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-ink-950/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`card relative flex max-h-[90vh] w-full flex-col overflow-hidden ${
          wide === "extra" ? "max-w-5xl" : wide ? "max-w-2xl" : "max-w-lg"
        }`}
      >
        <div className="relative flex shrink-0 items-center justify-between gap-4 bg-brand-700 bg-brand-gradient px-6 py-4 text-white">
          <span aria-hidden="true" className="absolute right-20 top-0 h-2 w-9 bg-accent-orange" />
          <div className="min-w-0">
            <h3 className="font-display text-lg font-semibold">{title}</h3>
            {subtitle && <p className="text-xs text-white/80">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 rounded-lg p-2 text-white/80 transition hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label="Close"
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-6">{children}</div>
        {footer && (
          <div className="flex shrink-0 justify-end gap-3 border-t border-ink-100 bg-ink-50 px-6 py-4 dark:border-ink-800 dark:bg-ink-950/40">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
