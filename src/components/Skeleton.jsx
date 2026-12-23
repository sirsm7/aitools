const DEFAULT_ROW_COUNT = 6;
const DEFAULT_COLUMN_COUNT = 6;

function normalizeCount(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export function ScorecardSkeleton({ count = 4, variant = "compact" }) {
  const safeCount = normalizeCount(count, variant === "summary" ? 2 : 4);
  const items = Array.from({ length: safeCount }, (_, index) => index);

  if (variant === "summary") {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Memuatkan kad skor rumusan"
        className="grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        <span className="sr-only">Memuatkan kad skor rumusan...</span>
        {items.map((item) => (
          <div
            key={item}
            className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <div className="h-3.5 w-28 rounded bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />
                <div className="h-3 w-44 rounded bg-slate-100 motion-safe:animate-pulse dark:bg-slate-800" />
              </div>
              <div className="h-9 w-24 rounded-md bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />
            </div>
            <div className="h-3 w-full rounded-full bg-slate-200 motion-safe:animate-pulse dark:bg-slate-800" />
            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/60">
                <div className="mx-auto h-3 w-12 rounded bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />
                <div className="mx-auto mt-2 h-5 w-14 rounded bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/60">
                <div className="mx-auto h-3 w-12 rounded bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />
                <div className="mx-auto mt-2 h-5 w-14 rounded bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/60">
                <div className="mx-auto h-3 w-16 rounded bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />
                <div className="mx-auto mt-2 h-5 w-14 rounded bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className="h-3.5 w-20 rounded bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />
              <div className="h-3.5 w-24 rounded bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />
              <div className="h-3.5 w-24 rounded bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuatkan kad skor ringkasan"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      <span className="sr-only">Memuatkan kad skor ringkasan...</span>
      {items.map((item) => (
        <div
          key={item}
          className="flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="h-3 w-32 rounded bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />
            <div className="h-4 w-4 rounded bg-slate-100 motion-safe:animate-pulse dark:bg-slate-800" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <div className="h-8 w-16 rounded-md bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />
            <div className="h-4 w-16 rounded-full bg-slate-100 motion-safe:animate-pulse dark:bg-slate-800" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({
  rows = DEFAULT_ROW_COUNT,
  columns = DEFAULT_COLUMN_COUNT
}) {
  const safeRows = normalizeCount(rows, DEFAULT_ROW_COUNT);
  const safeCols = normalizeCount(columns, DEFAULT_COLUMN_COUNT);
  const rowItems = Array.from({ length: safeRows }, (_, index) => index);
  const colItems = Array.from({ length: safeCols }, (_, index) => index);

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuatkan jadual data"
      className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <span className="sr-only">Memuatkan jadual data...</span>
      <div className="flex flex-col items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/50 sm:flex-row sm:items-center">
        <div className="h-4 w-40 rounded bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />
        <div className="flex flex-wrap items-center gap-2">
          <div className="h-9 w-28 rounded-lg bg-slate-200 motion-safe:animate-pulse dark:bg-slate-800" />
          <div className="h-9 w-32 rounded-lg bg-slate-200 motion-safe:animate-pulse dark:bg-slate-800" />
        </div>
      </div>
      <div className="w-full overflow-x-auto">
        <div className="min-w-[640px] divide-y divide-slate-200 dark:divide-slate-800">
          <div className="flex items-center gap-4 bg-slate-100 px-4 py-3.5 dark:bg-slate-800/80">
            {colItems.map((col) => (
              <div
                key={col}
                className="h-3 flex-1 rounded bg-slate-300/80 motion-safe:animate-pulse dark:bg-slate-600"
              />
            ))}
          </div>
          {rowItems.map((row) => (
            <div key={row} className="flex items-center gap-4 px-4 py-3.5">
              {colItems.map((col) => (
                <div
                  key={col}
                  className="h-4 flex-1 rounded bg-slate-200 motion-safe:animate-pulse dark:bg-slate-800"
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/50 sm:flex-row">
        <div className="h-3.5 w-44 rounded bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />
        <div className="flex items-center gap-2">
          <div className="h-9 w-24 rounded-lg bg-slate-200 motion-safe:animate-pulse dark:bg-slate-800" />
          <div className="h-4 w-10 rounded bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />
          <div className="h-9 w-24 rounded-lg bg-slate-200 motion-safe:animate-pulse dark:bg-slate-800" />
        </div>
      </div>
    </div>
  );
}

export function DashboardSkeleton({ variant = "pemakluman" }) {
  if (variant === "summary") {
    return (
      <div className="space-y-6" aria-label="Memuatkan paparan rumusan AI Tools">
        <ScorecardSkeleton count={2} variant="summary" />
        <TableSkeleton rows={4} columns={4} />
        <TableSkeleton rows={6} columns={8} />
      </div>
    );
  }

  return (
    <div className="space-y-6" aria-label="Memuatkan paparan pemakluman guru">
      <ScorecardSkeleton count={4} variant="compact" />
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="h-11 rounded-lg bg-slate-200 motion-safe:animate-pulse dark:bg-slate-800 md:col-span-3" />
          <div className="h-11 rounded-lg bg-slate-200 motion-safe:animate-pulse dark:bg-slate-800 md:col-span-4" />
          <div className="h-11 rounded-lg bg-slate-200 motion-safe:animate-pulse dark:bg-slate-800 md:col-span-3" />
          <div className="h-11 rounded-lg bg-slate-200 motion-safe:animate-pulse dark:bg-slate-800 md:col-span-2" />
        </div>
      </div>
      <TableSkeleton rows={6} columns={6} />
    </div>
  );
}

export default DashboardSkeleton;