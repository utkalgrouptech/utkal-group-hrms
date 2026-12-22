// Navy heading with the short underline used for the brochure's page titles.
export default function PageHeader({ title, subtitle, children }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold tracking-tight text-brand-700 dark:text-white sm:text-[28px]">
          {title}
        </h1>
        <div className="mt-2 flex gap-1" aria-hidden="true">
          <span className="h-1 w-12 rounded-full bg-brand-gradient dark:bg-none dark:bg-brand-400" />
          <span className="h-1 w-3 rounded-full bg-accent-orange" />
        </div>
        {subtitle && (
          <p className="mt-3 max-w-2xl text-sm text-ink-500 dark:text-ink-300">
            {subtitle}
          </p>
        )}
      </div>
      {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
    </div>
  );
}
