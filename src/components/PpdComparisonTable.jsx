import {
  clampPercent,
  formatNumber,
  formatPercent,
  formatSignedPercent
} from "../lib/utils.js";

const EMPTY_SUMMARY = Object.freeze({
  schools: 0,
  active: 0,
  total: 0,
  gap: 0,
  pct: 0,
  fullCount: 0,
  lowCount: 0
});

function ProgressCell({ summary, barClassName, textClassName, label }) {
  const safe = summary && typeof summary === "object" ? summary : EMPTY_SUMMARY;
  const safePct = clampPercent(safe.pct);

  return (
    <td className="px-4 py-3 align-middle">
      <div className="flex items-baseline justify-between gap-2">
        <span className={`text-sm font-extrabold tabular-nums ${textClassName}`}>
          {formatPercent(safePct)}
        </span>
        <span className="whitespace-nowrap text-[11px] font-medium text-slate-600 tabular-nums dark:text-slate-300">
          {formatNumber(safe.active)} / {formatNumber(safe.total)}
        </span>
      </div>

      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <svg
          className="block h-full w-full"
          viewBox="0 0 100 8"
          preserveAspectRatio="none"
          role="progressbar"
          aria-label={label}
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
              height="8"
              className={barClassName}
            />
          ) : null}
        </svg>
      </div>

      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-600 tabular-nums dark:text-slate-300">
        <span>Belum: {formatNumber(safe.gap)}</span>
        <span>
          100%: {formatNumber(safe.fullCount)}/{formatNumber(safe.schools)}
        </span>
      </div>
    </td>
  );
}

export function PpdComparisonTable({
  rows = [],
  selectedPpd = "",
  onSelectPpd
}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const normalizedSelected = String(selectedPpd || "").trim().toUpperCase();

  const handleSelectRow = (row) => {
    if (typeof onSelectPpd !== "function") return;
    const isActive = normalizedSelected === row.value;
    const nextValue = !row.isStateTotal && isActive ? "" : row.value;
    onSelectPpd(nextValue);
  };

  return (
    <section
      aria-label="Perbandingan Daerah dan Negeri"
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-col items-start justify-between gap-2 border-b border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Perbandingan Daerah &amp; Negeri (JPN MELAKA)
          </h3>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            Klik mana-mana baris daerah untuk menapis jadual sekolah dan tab Pemakluman.
          </p>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[680px] divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
          <thead className="bg-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
            <tr>
              <th scope="col" className="w-56 px-4 py-3">
                Daerah / Negeri
              </th>
              <th scope="col" className="px-4 py-3">
                Murid (Berwajaran)
              </th>
              <th scope="col" className="px-4 py-3">
                Guru (Berwajaran)
              </th>
              <th scope="col" className="w-28 px-4 py-3 text-right">
                Beza (G - M)
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-900">
            {safeRows.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-8 text-center text-xs text-slate-600 dark:text-slate-300"
                >
                  Tiada data perbandingan daerah untuk pilihan penapis semasa.
                </td>
              </tr>
            ) : (
              safeRows.map((row) => {
                const murid = row.murid && typeof row.murid === "object"
                  ? row.murid
                  : EMPTY_SUMMARY;
                const guru = row.guru && typeof row.guru === "object"
                  ? row.guru
                  : EMPTY_SUMMARY;
                const isActive = normalizedSelected === row.value;
                const schoolTotal = Math.max(
                  Number(murid.schools) || 0,
                  Number(guru.schools) || 0
                );
                const diff = (Number(guru.pct) || 0) - (Number(murid.pct) || 0);
                const rowKey = row.isStateTotal ? "__JPN_MELAKA__" : row.value;

                const rowClassName = row.isStateTotal
                  ? isActive
                    ? "cursor-pointer border-t-2 border-indigo-400 bg-indigo-50/90 transition-colors dark:border-indigo-600 dark:bg-indigo-950/60"
                    : "cursor-pointer border-t-2 border-slate-300 bg-slate-50 transition-colors hover:bg-indigo-50/60 dark:border-slate-700 dark:bg-slate-800/50 dark:hover:bg-indigo-950/40"
                  : isActive
                    ? "cursor-pointer bg-indigo-50/80 transition-colors dark:bg-indigo-950/50"
                    : "cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70";

                const diffBadgeClass = diff >= 25
                  ? "inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 tabular-nums dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  : "inline-flex rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200";

                return (
                  <tr
                    key={rowKey}
                    onClick={() => handleSelectRow(row)}
                    className={rowClassName}
                  >
                    <td className="px-4 py-2 align-middle">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          handleSelectRow(row);
                        }}
                        aria-pressed={isActive}
                        aria-label={`Tapis rumusan ke ${row.label}`}
                        className="flex min-h-[44px] w-full flex-col items-start justify-center rounded-lg px-1 py-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <span className="flex flex-wrap items-center gap-2">
                          <span
                            className={
                              row.isStateTotal
                                ? "text-sm font-extrabold text-slate-900 dark:text-slate-100"
                                : "text-sm font-semibold text-slate-800 dark:text-slate-100"
                            }
                          >
                            {row.label}
                          </span>
                          {isActive ? (
                            <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white dark:bg-indigo-500">
                              Dipilih
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 text-[11px] text-slate-600 tabular-nums dark:text-slate-300">
                          {formatNumber(schoolTotal)} sekolah • &lt;50% (M: {formatNumber(murid.lowCount)} | G: {formatNumber(guru.lowCount)})
                        </span>
                      </button>
                    </td>

                    <ProgressCell
                      summary={murid}
                      barClassName={
                        row.isStateTotal
                          ? "fill-indigo-600 transition-all duration-300 dark:fill-indigo-400"
                          : "fill-indigo-500 transition-all duration-300 dark:fill-indigo-400"
                      }
                      textClassName="text-indigo-700 dark:text-indigo-300"
                      label={`Peratusan murid ${row.label}`}
                    />

                    <ProgressCell
                      summary={guru}
                      barClassName={
                        row.isStateTotal
                          ? "fill-emerald-600 transition-all duration-300 dark:fill-emerald-400"
                          : "fill-emerald-500 transition-all duration-300 dark:fill-emerald-400"
                      }
                      textClassName="text-emerald-700 dark:text-emerald-300"
                      label={`Peratusan guru ${row.label}`}
                    />

                    <td className="whitespace-nowrap px-4 py-3 text-right align-middle">
                      <span className={diffBadgeClass}>
                        {formatSignedPercent(diff)}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default PpdComparisonTable;