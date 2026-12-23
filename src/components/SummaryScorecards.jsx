import { clampPercent, formatNumber, formatPercent } from "../lib/utils.js";

const EMPTY_SUMMARY = Object.freeze({
  schools: 0,
  withTotalCount: 0,
  active: 0,
  total: 0,
  gap: 0,
  pct: 0,
  fullCount: 0,
  lowCount: 0
});

const ACCENT_STYLES = Object.freeze({
  indigo: {
    title: "text-indigo-700 dark:text-indigo-300",
    pct: "text-indigo-700 dark:text-indigo-300",
    bar: "fill-indigo-600 transition-all duration-300 dark:fill-indigo-500"
  },
  emerald: {
    title: "text-emerald-700 dark:text-emerald-300",
    pct: "text-emerald-700 dark:text-emerald-300",
    bar: "fill-emerald-600 transition-all duration-300 dark:fill-emerald-500"
  }
});

function SummaryCard({ title, subtitle, summary, accent }) {
  const data = summary && typeof summary === "object" ? summary : EMPTY_SUMMARY;
  const safePct = clampPercent(data.pct);
  const styles = ACCENT_STYLES[accent] || ACCENT_STYLES.indigo;

  return (
    <article className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className={`text-xs font-bold uppercase tracking-wider ${styles.title}`}>
            {title}
          </h3>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            {subtitle}
          </p>
        </div>
        <span className={`shrink-0 text-3xl font-extrabold tracking-tight tabular-nums ${styles.pct}`}>
          {formatPercent(safePct)}
        </span>
      </div>

      <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <svg
          className="block h-full w-full"
          viewBox="0 0 100 12"
          preserveAspectRatio="none"
          role="progressbar"
          aria-label={`Peratusan aktif ${title}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Number(safePct.toFixed(2))}
          aria-valuetext={formatPercent(safePct)}
        >
          {safePct > 0 ? (
            <rect
              x="0"
              y="0"
              width={safePct}
              height="12"
              className={styles.bar}
            />
          ) : null}
        </svg>
      </div>

      <div className="grid grid-cols-3 gap-2 pt-1 text-center">
        <div className="min-w-0 rounded-lg border border-slate-100 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/60">
          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
            Aktif
          </div>
          <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100 sm:text-base">
            {formatNumber(data.active)}
          </div>
        </div>
        <div className="min-w-0 rounded-lg border border-slate-100 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/60">
          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
            Total
          </div>
          <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100 sm:text-base">
            {formatNumber(data.total)}
          </div>
        </div>
        <div className="min-w-0 rounded-lg border border-rose-100 bg-rose-50 p-2.5 dark:border-rose-900/60 dark:bg-rose-950/40">
          <div className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
            Belum Aktif
          </div>
          <div className="mt-0.5 text-sm font-bold text-rose-700 tabular-nums dark:text-rose-300 sm:text-base">
            {formatNumber(data.gap)}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
        <span>
          Sekolah:{" "}
          <strong className="font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {formatNumber(data.schools)}
          </strong>
        </span>
        <span>
          Capai 100%:{" "}
          <strong className="font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
            {formatNumber(data.fullCount)}
          </strong>
        </span>
        <span>
          Bawah 50%:{" "}
          <strong className="font-bold text-rose-700 tabular-nums dark:text-rose-400">
            {formatNumber(data.lowCount)}
          </strong>
        </span>
      </div>
    </article>
  );
}

export function SummaryScorecards({ muridSummary, guruSummary }) {
  return (
    <section
      aria-label="Kad Skor Rumusan Murid dan Guru"
      className="grid grid-cols-1 gap-4 lg:grid-cols-2"
    >
      <SummaryCard
        title="Rumusan Murid"
        subtitle="Peratusan berwajaran (Aktif / Total)"
        summary={muridSummary}
        accent="indigo"
      />
      <SummaryCard
        title="Rumusan Guru"
        subtitle="Peratusan berwajaran (Aktif / Total)"
        summary={guruSummary}
        accent="emerald"
      />
    </section>
  );
}

export default SummaryScorecards;