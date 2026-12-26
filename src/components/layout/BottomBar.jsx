import { NavLink } from "react-router-dom";
import { ROLES } from "../../context/AuthContext";
import Icon from "../ui/Icon";

const LINKS = [
  ["/", "home", "Home"],
  ["/attendance", "clock", "Attendance"],
  ["/employees", "users", "People"],
  ["/leaves", "calendar", "Leaves"],
];
const ACCOUNTS_LINKS = [
  ["/", "bank", "To pay"],
  ["/payroll", "wallet", "Payroll"],
  ["/overtime", "overtime", "Overtime"],
  ["/deductions", "minus", "Deductions"],
];

const item = "flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500";

// The pages used most, within reach of the thumb on a phone.
export default function BottomBar({ role, onMenuClick }) {
  return (
    <nav aria-label="Main pages" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-ink-100 bg-white pb-[env(safe-area-inset-bottom)] dark:border-ink-800 dark:bg-ink-900 lg:hidden">
      {(role === ROLES.ACCOUNTS ? ACCOUNTS_LINKS : LINKS).map(([to, icon, label]) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/"}
          className={({ isActive }) => `${item} ${isActive ? "font-semibold text-brand-700 dark:text-white" : "text-ink-500 dark:text-ink-300"}`}
        >
          <Icon name={icon} size={20} /> {label}
        </NavLink>
      ))}
      <button type="button" className={`${item} text-ink-500 dark:text-ink-300`} onClick={onMenuClick}>
        <Icon name="menu" size={20} /> Menu
      </button>
    </nav>
  );
}
