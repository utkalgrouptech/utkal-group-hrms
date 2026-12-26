import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import useApi from "../../hooks/useApi";
import Icon from "../ui/Icon";

const ICONS = {
  applications: "clipboard-check",
  leaveRequests: "calendar",
  attendanceAlerts: "clock",
  payrollReminders: "wallet",
  payRequests: "overtime",
};

// Work that is waiting. The list is checked again on every page change and
// every five minutes, and an entry goes away once the work is done.
export default function NotificationBell() {
  const { data, reload } = useApi("/notifications");
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const items = data?.notifications || [];

  useEffect(() => {
    setOpen(false);
    reload();
  }, [pathname, reload]);

  useEffect(() => {
    const timer = setInterval(reload, 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, [reload]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => event.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="relative">
      <button
        type="button"
        className="btn-ghost relative !px-2"
        aria-label={`Notifications: ${items.length}`}
        aria-expanded={open}
        title="Notifications"
        onClick={() => setOpen(!open)}
      >
        <Icon name="bell" />
        {items.length > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
            {items.length}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="card fixed inset-x-4 top-16 z-20 max-h-[70vh] overflow-y-auto p-2 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96">
            <p className="px-3 pb-2 pt-1 font-display text-sm font-semibold text-brand-700 dark:text-white">
              Needs attention
            </p>
            {items.map((item) => (
              <Link
                key={item.text}
                to={item.link}
                onClick={() => setOpen(false)}
                className="flex items-start gap-3 rounded-lg px-3 py-2.5 text-sm text-ink-700 hover:bg-brand-50 dark:text-ink-200 dark:hover:bg-ink-800"
              >
                <Icon name={ICONS[item.type]} className="mt-0.5 shrink-0 text-brand-600 dark:text-brand-300" />
                {item.text}
              </Link>
            ))}
            {items.length === 0 && (
              <p className="px-3 py-6 text-center text-sm text-ink-500">Nothing is waiting for you.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
