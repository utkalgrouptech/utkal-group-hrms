import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";

/**
 * The three-dot menu at the end of a row.
 * @param label  what the menu is for, read out by screen readers
 * @param items  [{ label, icon, onClick, danger, disabled }], empty values are skipped
 */
export default function ActionMenu({ label, items }) {
  const [place, setPlace] = useState(null);
  const button = useRef(null);
  const menu = useRef(null);
  const shown = items.filter(Boolean);

  useEffect(() => {
    if (!place) return undefined;
    menu.current?.querySelector("button:not(:disabled)")?.focus();
    const close = (event) => {
      if (event.type === "keydown") {
        if (["ArrowDown", "ArrowUp"].includes(event.key)) {
          event.preventDefault();
          const options = [...menu.current.querySelectorAll("button:not(:disabled)")];
          const step = event.key === "ArrowDown" ? 1 : -1;
          options[(options.indexOf(document.activeElement) + step + options.length) % options.length]?.focus();
        }
        if (event.key !== "Escape") return;
        button.current?.focus();
      }
      if (event.type === "mousedown" && (menu.current?.contains(event.target) || button.current?.contains(event.target))) return;
      setPlace(null);
    };
    const events = ["mousedown", "keydown", "resize"];
    events.forEach((name) => window.addEventListener(name, close));
    window.addEventListener("scroll", close, true);
    return () => {
      events.forEach((name) => window.removeEventListener(name, close));
      window.removeEventListener("scroll", close, true);
    };
  }, [place]);

  if (!shown.length) return null;

  // Placed on the window, so a table that scrolls sideways does not cut it off.
  const toggle = () => {
    if (place) return setPlace(null);
    const box = button.current.getBoundingClientRect();
    const height = shown.length * 40 + 12;
    const below = box.bottom + height + 8 < window.innerHeight;
    return setPlace({
      right: window.innerWidth - box.right,
      top: below ? box.bottom + 4 : Math.max(8, box.top - height - 4),
    });
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className="btn-ghost shrink-0 !px-2"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={Boolean(place)}
        onClick={toggle}
      >
        <Icon name="more" />
      </button>
      {place && (
        <div ref={menu} role="menu" className="card fixed z-40 min-w-[190px] p-1.5 shadow-lift" style={place}>
          {shown.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setPlace(null);
                item.onClick();
              }}
              className={`flex h-10 w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 text-left text-sm focus-visible:outline-none disabled:opacity-40 ${
                item.danger
                  ? "text-red-700 hover:bg-red-50 focus:bg-red-50 dark:text-red-300 dark:hover:bg-red-950 dark:focus:bg-red-950"
                  : "text-ink-700 hover:bg-brand-50 focus:bg-brand-50 dark:text-ink-100 dark:hover:bg-ink-800 dark:focus:bg-ink-800"
              }`}
            >
              {item.icon && <Icon name={item.icon} size={16} />}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
