import { useId } from "react";

// A labelled input. Pass children (such as <option>s) to get a dropdown.
export default function FormField({ label, hint, children, rows, required, className = "", ...props }) {
  const id = useId();
  const Tag = children ? "select" : rows ? "textarea" : "input";

  return (
    <div className={className}>
      <label className="label" htmlFor={id}>
        {label}
        {required && " *"}
      </label>
      <Tag id={id} className="input" required={required} rows={rows} {...props}>
        {children}
      </Tag>
      {hint && <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">{hint}</p>}
    </div>
  );
}
