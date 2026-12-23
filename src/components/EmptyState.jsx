import { Search } from "lucide-react";

const TONE_STYLES = Object.freeze({
  indigo: "border-indigo-100 bg-indigo-50 text-indigo-600 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300",
  slate: "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
  amber: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
});

export function EmptyState({
  icon = Search,
  title = "Tiada Data Ditemui",
  description = "",
  tone = "indigo",
  action = null,
  className = ""
}) {
  const IconComponent = icon || Search;
  const iconToneCls = TONE_STYLES[tone] || TONE_STYLES.indigo;
  const containerCls = className
    ? `rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900 sm:p-10 ${className}`
    : "rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900 sm:p-10";

  return (
    <div className={containerCls}>
      <div
        className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border ${iconToneCls}`}
      >
        <IconComponent className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
        {title}
      </h3>
      {description ? (
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {description}
        </p>
      ) : null}
      {action ? (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {action}
        </div>
      ) : null}
    </div>
  );
}

export default EmptyState;