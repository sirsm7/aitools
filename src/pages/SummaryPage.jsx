import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, BarChart3, Copy, FileText, RotateCcw } from "lucide-react";
import EmptyState from "../components/EmptyState.jsx";
import PpdComparisonTable from "../components/PpdComparisonTable.jsx";
import { DashboardSkeleton } from "../components/Skeleton.jsx";
import SummaryScorecards from "../components/SummaryScorecards.jsx";
import { useToast } from "../components/ToastProvider.jsx";
import {
  SUMMARY_PAGE_SIZE,
  aggregateSchools,
  buildCompareRows,
  buildFilteredSchoolsText,
  buildPpdBreakdown,
  buildSummaryMetaLabel,
  buildSummaryReportText,
  buildSummaryWarnings,
  filterAndSortSchools,
  getCompareBadge,
  getRecommendedSort,
  getSortContextMeta,
  getToneClasses,
  normalizeSummaryPayload,
  summarizeGroup
} from "../lib/summary-engine.js";
import { clampPercent, formatNumber, formatPercent, formatSignedPercent, writeToClipboard } from "../lib/utils.js";

const FIELD_CLS = "min-h-[44px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";
const LABEL_CLS = "mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300";
const PAGE_BTN_CLS = "min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700";
const SUB_TAB_ACTIVE = "min-h-[44px] rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:bg-indigo-500";
const SUB_TAB_IDLE = "min-h-[44px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white";
const SUB_TABS = Object.freeze([
  { id: "murid", label: "Murid" },
  { id: "guru", label: "Guru" },
  { id: "compare", label: "Padanan Jurang" }
]);

function CompareMetricCell({ entry }) {
  if (!entry || entry.total_pengguna <= 0) {
    return <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-slate-400 dark:text-slate-500">-</td>;
  }
  const tone = getToneClasses(entry.pct, true);
  return (
    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
      <div className={`text-xs font-bold ${tone.text}`}>{formatPercent(entry.pct)}</div>
      <div className="text-[11px] text-slate-600 dark:text-slate-300">{formatNumber(entry.pengguna_aktif)}/{formatNumber(entry.total_pengguna)}</div>
    </td>
  );
}

function CompareRowCells({ row }) {
  const badge = getCompareBadge(row);
  const diffCls = row.diff === null
    ? "text-slate-400 dark:text-slate-500"
    : (row.diff >= 30 ? "text-amber-700 dark:text-amber-400" : "text-slate-700 dark:text-slate-200");
  return (
    <>
      <CompareMetricCell entry={row.murid} />
      <CompareMetricCell entry={row.guru} />
      <td className={`whitespace-nowrap px-4 py-3 text-right text-xs font-bold tabular-nums ${diffCls}`}>{row.diff !== null ? formatSignedPercent(row.diff) : "-"}</td>
      <td className="whitespace-nowrap px-4 py-3 text-center"><span className={badge.className}>{badge.label}</span></td>
    </>
  );
}

function SingleRowCells({ row }) {
  const hasData = row.total_pengguna > 0;
  const tone = getToneClasses(row.pct, hasData);
  const barPct = hasData ? clampPercent(row.pct) : 0;
  const gapCls = !hasData
    ? "text-slate-500 dark:text-slate-400"
    : (row.belum_aktif > 0 ? "text-rose-700 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400");
  return (
    <>
      <td className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold text-slate-800 tabular-nums dark:text-slate-100">{formatNumber(row.pengguna_aktif)}</td>
      <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-slate-600 tabular-nums dark:text-slate-300">{formatNumber(row.total_pengguna)}</td>
      <td className={`whitespace-nowrap px-4 py-3 text-right text-xs font-semibold tabular-nums ${gapCls}`}>{formatNumber(row.belum_aktif)}</td>
      <td className="whitespace-nowrap px-4 py-3 align-middle">
        <div className="flex items-center justify-end gap-2">
          <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-bold tabular-nums ${tone.bg} ${tone.text} ${tone.border}`}>{hasData ? formatPercent(row.pct) : "Tiada Data"}</span>
        </div>
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <svg className="block h-full w-full" viewBox="0 0 100 6" preserveAspectRatio="none" role="progressbar" aria-label={`Peratusan ${row.nama_sekolah}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(barPct.toFixed(2))} aria-valuetext={hasData ? formatPercent(barPct) : "Tiada Data"}>
            {barPct > 0 ? <rect x="0" y="0" width={barPct} height="6" className={tone.bar} /> : null}
          </svg>
        </div>
      </td>
    </>
  );
}

function SchoolRow({ row, index, isCompare }) {
  return (
    <tr className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60">
      <td className="px-4 py-3 text-center text-xs font-medium text-slate-600 tabular-nums dark:text-slate-300">{index}</td>
      <td className="whitespace-nowrap px-4 py-3"><span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">{row.kodsekolah}</span></td>
      <td className="min-w-[200px] px-4 py-3 text-xs font-medium text-slate-800 dark:text-slate-100 sm:text-sm">{row.nama_sekolah}</td>
      <td className="whitespace-nowrap px-4 py-3"><span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">{row.ppd}</span></td>
      {isCompare ? <CompareRowCells row={row} /> : <SingleRowCells row={row} />}
    </tr>
  );
}

export function SummaryPage({ summaryPayload = null, selectedPpd = "", onPpdChange, isLoading = false }) {
  const { showToast } = useToast();
  const [selectedRuang, setSelectedRuang] = useState("");
  const [selectedLevel, setSelectedLevel] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedRange, setSelectedRange] = useState("");
  const [activeMode, setActiveMode] = useState("murid");
  const [sortBy, setSortBy] = useState("pct_desc");
  const [currentPage, setCurrentPage] = useState(1);

  const normalized = useMemo(() => normalizeSummaryPayload(summaryPayload), [summaryPayload]);
  const { rawMurid, rawGuru, meta, allPpds, allRuang } = normalized;
  const hasAnyData = rawMurid.length > 0 || rawGuru.length > 0;
  const ppdUpper = String(selectedPpd || "").trim().toUpperCase();
  const effectivePpd = ppdUpper && allPpds.includes(ppdUpper) ? ppdUpper : "";
  const showRuangFilter = allRuang.length > 1;
  const effectiveRuang = showRuangFilter && allRuang.includes(selectedRuang) ? selectedRuang : "";

  useEffect(() => {
    if (searchInput === debouncedSearch) return undefined;
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setCurrentPage(1);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [searchInput, debouncedSearch]);

  useEffect(() => {
    setCurrentPage(1);
  }, [effectivePpd]);

  const muridRows = useMemo(() => aggregateSchools(rawMurid, effectiveRuang, selectedLevel), [rawMurid, effectiveRuang, selectedLevel]);
  const guruRows = useMemo(() => aggregateSchools(rawGuru, effectiveRuang, selectedLevel), [rawGuru, effectiveRuang, selectedLevel]);
  const compareRows = useMemo(() => buildCompareRows(muridRows, guruRows), [muridRows, guruRows]);
  const ppdBreakdown = useMemo(() => buildPpdBreakdown(muridRows, guruRows, allPpds), [muridRows, guruRows, allPpds]);
  const muridSummary = useMemo(() => summarizeGroup(effectivePpd ? muridRows.filter((r) => r.ppd === effectivePpd) : muridRows), [muridRows, effectivePpd]);
  const guruSummary = useMemo(() => summarizeGroup(effectivePpd ? guruRows.filter((r) => r.ppd === effectivePpd) : guruRows), [guruRows, effectivePpd]);
  const filteredRows = useMemo(() => filterAndSortSchools({
    activeMode,
    muridRows,
    guruRows,
    compareRows,
    selectedPpd: effectivePpd,
    searchQuery: debouncedSearch,
    selectedRange,
    sortBy
  }), [activeMode, muridRows, guruRows, compareRows, effectivePpd, debouncedSearch, selectedRange, sortBy]);

  const warnings = useMemo(() => buildSummaryWarnings(meta), [meta]);
  const metaLabel = useMemo(() => buildSummaryMetaLabel(allRuang, effectiveRuang, meta), [allRuang, effectiveRuang, meta]);
  const sortCtx = useMemo(() => getSortContextMeta(activeMode, selectedRange, sortBy), [activeMode, selectedRange, sortBy]);

  const isCompare = activeMode === "compare";
  const scopeLabel = effectivePpd || "JPN MELAKA";
  const modeLabel = isCompare ? "padanan sekolah" : (activeMode === "guru" ? "sekolah (Guru)" : "sekolah (Murid)");
  const totalRecords = filteredRows.length;
  const totalPages = totalRecords > 0 ? Math.ceil(totalRecords / SUMMARY_PAGE_SIZE) : 0;
  const safePage = totalRecords === 0 ? 0 : Math.min(Math.max(currentPage, 1), totalPages);
  const startIndex = safePage > 0 ? (safePage - 1) * SUMMARY_PAGE_SIZE : 0;
  const pageRows = totalRecords > 0 ? filteredRows.slice(startIndex, startIndex + SUMMARY_PAGE_SIZE) : [];

  const handlePpdSelect = (nextValue) => {
    const clean = String(nextValue || "").trim().toUpperCase();
    const valid = !clean || allPpds.includes(clean) ? clean : "";
    if (typeof onPpdChange === "function") onPpdChange(valid);
    setCurrentPage(1);
  };

  const handleSearchChange = (event) => {
    const el = event.target;
    const { selectionStart, selectionEnd } = el;
    setSearchInput(el.value.toUpperCase());
    window.requestAnimationFrame(() => {
      if (document.activeElement === el && selectionStart !== null && selectionEnd !== null) {
        el.setSelectionRange(selectionStart, selectionEnd);
      }
    });
  };

  const handleRangeChange = (nextRange) => {
    const nextMode = nextRange === "gap30" && activeMode !== "compare" ? "compare" : activeMode;
    setSelectedRange(nextRange);
    setActiveMode(nextMode);
    setSortBy(getRecommendedSort(nextMode, nextRange));
    setCurrentPage(1);
  };

  const handleModeChange = (nextMode) => {
    if (nextMode === activeMode) return;
    const nextRange = nextMode !== "compare" && selectedRange === "gap30" ? "" : selectedRange;
    setActiveMode(nextMode);
    setSelectedRange(nextRange);
    setSortBy(getRecommendedSort(nextMode, nextRange));
    setCurrentPage(1);
  };

  const handleReset = () => {
    setSelectedRuang("");
    setSelectedLevel("");
    setSearchInput("");
    setDebouncedSearch("");
    setSelectedRange("");
    setSortBy(getRecommendedSort(activeMode, ""));
    handlePpdSelect("");
  };

  const copyText = async (text, successMsg, errorMsg) => {
    try {
      await writeToClipboard(text);
      showToast(successMsg, "success");
    } catch {
      showToast(errorMsg, "error");
    }
  };

  const handleCopyReport = async () => {
    if (muridRows.length === 0 && guruRows.length === 0) return showToast("Tiada data rumusan untuk disalin.", "info");
    const text = buildSummaryReportText({
      selectedPpd: effectivePpd,
      selectedLevel,
      selectedRuang: effectiveRuang,
      allRuang,
      activeMode,
      selectedRange,
      searchQuery: debouncedSearch,
      sortBy,
      meta,
      muridRows,
      guruRows,
      ppdBreakdown,
      filteredRows
    });
    await copyText(text, `Rumusan ${scopeLabel} bersama ${formatNumber(totalRecords)} sekolah berjaya disalin.`, "Gagal menyalin rumusan ke papan keratan.");
  };

  const handleCopySchools = async () => {
    if (totalRecords === 0) return showToast("Tiada senarai sekolah untuk disalin.", "info");
    const text = buildFilteredSchoolsText({
      selectedPpd: effectivePpd,
      selectedLevel,
      activeMode,
      selectedRange,
      searchQuery: debouncedSearch,
      sortBy,
      filteredRows
    });
    await copyText(text, `Senarai ${formatNumber(totalRecords)} sekolah berjaya disalin.`, "Gagal menyalin senarai sekolah.");
  };

  if (isLoading && !hasAnyData) return <DashboardSkeleton variant="summary" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Rumusan Penggunaan AI Tools</h2>
            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">{scopeLabel}</span>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{metaLabel}</p>
        </div>
      </div>

      {warnings.length > 0 ? (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{warnings.join(" ")}</span>
        </div>
      ) : null}

      {!hasAnyData ? (
        <EmptyState icon={BarChart3} title="Tiada Data Rumusan Ditemui" description="Pastikan tab Murid dan Guru telah wujud dalam Google Sheet serta skrip GAS terkini telah di-deploy sebagai versi baharu, kemudian klik Muat Semula." tone="slate" />
      ) : (
        <div className="space-y-6">
          <SummaryScorecards muridSummary={muridSummary} guruSummary={guruSummary} />
          <PpdComparisonTable rows={ppdBreakdown} selectedPpd={effectivePpd} onSelectPpd={handlePpdSelect} />

          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-label="Penapis Rumusan AI Tools">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Tapisan &amp; Susunan Sekolah</span>
              <button type="button" onClick={handleReset} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-slate-600 underline decoration-slate-300 underline-offset-2 transition-colors hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-slate-300 dark:decoration-slate-600 dark:hover:text-white">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /><span>Set Semula</span>
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:flex xl:flex-row">
              <div className="min-w-0 xl:flex-[1.3]">
                <label htmlFor="summary-filter-ppd" className={LABEL_CLS}>Peringkat Negeri / PPD</label>
                <select id="summary-filter-ppd" value={effectivePpd} onChange={(e) => handlePpdSelect(e.target.value)} className={FIELD_CLS}>
                  <option value="">JPN MELAKA (Semua Daerah)</option>
                  {allPpds.map((ppd) => <option key={ppd} value={ppd}>{ppd}</option>)}
                </select>
              </div>
              {showRuangFilter ? (
                <div className="min-w-0 xl:flex-1">
                  <label htmlFor="summary-filter-ruang" className={LABEL_CLS}>Nama Ruang</label>
                  <select id="summary-filter-ruang" value={effectiveRuang} onChange={(e) => { setSelectedRuang(e.target.value); setCurrentPage(1); }} className={FIELD_CLS}>
                    <option value="">Semua Ruang</option>
                    {allRuang.map((ruang) => <option key={ruang} value={ruang}>{ruang}</option>)}
                  </select>
                </div>
              ) : null}
              <div className="min-w-0 xl:flex-1">
                <label htmlFor="summary-filter-level" className={LABEL_CLS}>Kategori Sekolah</label>
                <select id="summary-filter-level" value={selectedLevel} onChange={(e) => { setSelectedLevel(e.target.value); setCurrentPage(1); }} className={FIELD_CLS}>
                  <option value="">Semua Peringkat</option><option value="rendah">Sekolah Rendah</option><option value="menengah">Sekolah Menengah</option>
                </select>
              </div>
              <div className="min-w-0 xl:flex-[1.3]">
                <label htmlFor="summary-search" className={LABEL_CLS}>Carian Sekolah / Kod</label>
                <input id="summary-search" type="text" autoComplete="off" value={searchInput} onChange={handleSearchChange} placeholder="NAMA SEKOLAH ATAU KOD..." className={`${FIELD_CLS} uppercase`} />
              </div>
              <div className="min-w-0 xl:flex-1">
                <label htmlFor="summary-filter-range" className={LABEL_CLS}>Julat Peratus</label>
                <select id="summary-filter-range" value={selectedRange} onChange={(e) => handleRangeChange(e.target.value)} className={FIELD_CLS}>
                  <option value="">Semua Julat</option><option value="100">Capai 100%</option><option value="80plus">80% ke atas</option><option value="50to79">50% – 79.99%</option><option value="below50">Bawah 50%</option><option value="gap30">Jurang G - M &ge; 30%</option>
                </select>
              </div>
              <div className="min-w-0 xl:flex-[1.2]">
                <label htmlFor="summary-sort" className={LABEL_CLS}>Susunan</label>
                <select id="summary-sort" value={sortBy} onChange={(e) => { setSortBy(e.target.value); setCurrentPage(1); }} className={FIELD_CLS}>
                  <option value="pct_desc">Tertinggi → Terendah (Pencapaian)</option><option value="pct_asc">Terendah → Tertinggi (Intervensi)</option><option value="gap_desc">Belum Aktif / Jurang Terbesar</option><option value="name_asc">Nama Sekolah (A–Z)</option>
                </select>
              </div>
            </div>
          </section>

          <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-label="Jadual Analisa Sekolah">
            <div className="flex flex-col items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60 lg:flex-row lg:items-center">
              <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Jenis Analisa Sekolah">
                {SUB_TABS.map((tab) => (
                  <button key={tab.id} id={`summary-tab-${tab.id}`} type="button" role="tab" aria-selected={activeMode === tab.id} aria-controls="summary-table-panel" onClick={() => handleModeChange(tab.id)} className={activeMode === tab.id ? SUB_TAB_ACTIVE : SUB_TAB_IDLE}>
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:gap-3 lg:w-auto lg:justify-end">
                <span className="text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-200">Menjumpai {formatNumber(totalRecords)} {modeLabel}</span>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={handleCopyReport} title="Salin rumusan lengkap bersama semua sekolah yang ditapis" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:bg-emerald-600 dark:hover:bg-emerald-500">
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" /><span>Salin Rumusan</span>
                  </button>
                  <button type="button" onClick={handleCopySchools} title="Salin semua senarai sekolah mengikut penapis dan susunan semasa" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700">
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" /><span>Salin Senarai Sekolah</span>
                  </button>
                </div>
              </div>
            </div>
            <div className={sortCtx.hintClass}>{sortCtx.hintText}</div>
            <div id="summary-table-panel" role="tabpanel" aria-labelledby={`summary-tab-${activeMode}`} className="w-full overflow-x-auto">
              <table className="w-full min-w-[820px] divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
                <thead className="bg-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
                  {isCompare ? (
                    <tr><th scope="col" className="w-14 px-4 py-3 text-center">Bil</th><th scope="col" className="w-28 px-4 py-3">Kod</th><th scope="col" className="px-4 py-3">Nama Sekolah</th><th scope="col" className="w-44 px-4 py-3">PPD</th><th scope="col" className="w-36 px-4 py-3 text-right">Murid %</th><th scope="col" className="w-36 px-4 py-3 text-right">Guru %</th><th scope="col" className="w-28 px-4 py-3 text-right">Beza (G - M)</th><th scope="col" className="w-40 px-4 py-3 text-center">Status</th></tr>
                  ) : (
                    <tr><th scope="col" className="w-14 px-4 py-3 text-center">Bil</th><th scope="col" className="w-28 px-4 py-3">Kod</th><th scope="col" className="px-4 py-3">Nama Sekolah</th><th scope="col" className="w-44 px-4 py-3">PPD</th><th scope="col" className="w-24 px-4 py-3 text-right">Aktif</th><th scope="col" className="w-24 px-4 py-3 text-right">Total</th><th scope="col" className="w-28 px-4 py-3 text-right">Belum Aktif</th><th scope="col" className="w-44 px-4 py-3 text-right">Peratus</th></tr>
                  )}
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
                  {pageRows.length === 0 ? (
                    <tr><td colSpan={8} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">Tiada padanan sekolah untuk kriteria tapisan semasa.</td></tr>
                  ) : (
                    pageRows.map((row, idx) => <SchoolRow key={row.key} row={row} index={startIndex + idx + 1} isCompare={isCompare} />)
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col items-center justify-between gap-4 border-t border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60 sm:flex-row">
              <div className="text-xs text-slate-600 tabular-nums dark:text-slate-300">{totalRecords === 0 ? "Tiada sekolah" : `Memaparkan ${startIndex + 1} - ${Math.min(startIndex + SUMMARY_PAGE_SIZE, totalRecords)} daripada ${formatNumber(totalRecords)} sekolah`}</div>
              <div className="flex items-center gap-2">
                <button type="button" disabled={safePage <= 1} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} className={PAGE_BTN_CLS}>Sebelumnya</button>
                <span className="px-2 text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-200">{safePage === 0 ? "0" : `${safePage} / ${totalPages}`}</span>
                <button type="button" disabled={safePage >= totalPages || totalPages === 0} onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} className={PAGE_BTN_CLS}>Seterusnya</button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default SummaryPage;