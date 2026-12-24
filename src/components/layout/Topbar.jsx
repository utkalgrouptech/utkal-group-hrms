import { useState } from "react";
import { useAuth, ROLE_LABEL } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import Icon from "../ui/Icon";
import Leaf from "../ui/Leaf";
import Logo from "../ui/Logo";
import NotificationBell from "./NotificationBell";

export default function Topbar({ onMenuClick, title }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-ink-100 bg-white/90 px-4 backdrop-blur dark:border-ink-800 dark:bg-ink-900/90 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button className="btn-ghost !px-2 lg:hidden" onClick={onMenuClick} aria-label="Open menu">
          <Icon name="menu" size={20} />
        </button>
        <div className="lg:hidden">
          <Logo className="h-5 w-auto" />
        </div>
        <p className="hidden truncate text-sm text-ink-500 dark:text-ink-300 lg:block">
          HRMS
          <span className="mx-2 text-ink-300 dark:text-ink-600">/</span>
          <span className="font-medium text-brand-700 dark:text-white">{title}</span>
        </p>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <NotificationBell />
        <button
          onClick={toggleTheme}
          className="btn-ghost !px-2"
          aria-label="Toggle dark mode"
          title="Toggle dark mode"
        >
          <Icon name={theme === "dark" ? "sun" : "moon"} />
        </button>

        <div className="relative">
          <button
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-label="Account menu"
            className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:hover:bg-ink-800"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-gradient text-sm font-semibold text-white">
              {user?.name?.[0] ?? "U"}
            </span>
            <span className="hidden text-left sm:block">
              <span className="block text-sm font-medium text-ink-800 dark:text-ink-100">
                {user?.name}
              </span>
              <span className="block text-xs text-ink-400">{ROLE_LABEL[user?.role]}</span>
            </span>
          </button>

          {menuOpen && (
            <div className="card absolute right-0 mt-2 w-44 p-1.5">
              <button
                onClick={logout}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-ink-600 hover:bg-brand-50 hover:text-brand-700 dark:text-ink-200 dark:hover:bg-ink-800"
              >
                <Icon name="logout" size={16} />
                Log out
              </button>
            </div>
          )}
        </div>

        <Leaf className="hidden h-8 w-auto md:block" />
      </div>
    </header>
  );
}
