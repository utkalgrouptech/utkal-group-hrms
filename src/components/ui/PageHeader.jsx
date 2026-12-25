export default function PageHeader({ title, subtitle, children }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold tracking-tight text-brand-700 dark:text-white sm:text-[26px]">
          {title}
        </h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-ink-600 dark:text-ink-300">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-end gap-2.5">{children}</div>}
    </header>
  );
}
