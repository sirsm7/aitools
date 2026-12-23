import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Copy, Mail, RotateCcw, Search } from "lucide-react";
import EmptyState from "../components/EmptyState.jsx";
import { DashboardSkeleton } from "../components/Skeleton.jsx";
import { useToast } from "../components/ToastProvider.jsx";
import { DEFAULT_PPDS } from "../lib/summary-engine.js";
import { formatNumber, isSecondarySchool, writeToClipboard } from "../lib/utils.js";

const PAGE_SIZE = 30;
const FIELD_CLS = "min-h-[44px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";
const LABEL_CLS = "mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300";
const PAGE_BTN_CLS = "min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700";
const CARD_CLS = "flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900";
const CARD_BTN_CLS = `${CARD_CLS} group min-h-[44px] cursor-pointer text-left transition-all hover:shadow-md focus:outline-none focus-visible:ring-2`;

function buildPendingMessage(pendingSchools, rawSelectedPpd) {
  const sorted = [...pendingSchools].sort((a, b) => (!rawSelectedPpd ? a.ppd.localeCompare(b.ppd) : 0) || a.order - b.order);
  const primary = [];
  const secondary = [];
  sorted.forEach((s) => (isSecondarySchool(s.kodsekolah, s.nama_institusi) ? secondary : primary).push(s));
  const ppdSet = new Set(sorted.map((s) => (s.ppd || "").trim().toUpperCase()).filter((p) => p && p !== "-"));
  const authority = rawSelectedPpd ? rawSelectedPpd.toUpperCase() : (ppdSet.size === 1 ? Array.from(ppdSet)[0] : "JPN MELAKA");
  const lines = ["📋 SENARAI SEKOLAH BELUM SELESAI PEMAKLUMAN SEMAKAN AI TOOLS", `📌 JUMLAH KESELURUHAN: ${sorted.length} BUAH SEKOLAH`];
  if (primary.length > 0) {
    lines.push("━━━━━━━━━━━━━━━━━━", `1. 🏫 SEKOLAH RENDAH: ${primary.length} buah sekolah`, "━━━━━━━━━━━━━━━━━━");
    primary.forEach((s) => lines.push(`${s.kodsekolah || "-"} – ${s.nama_institusi}`));
  }
  if (secondary.length > 0) {
    lines.push("━━━━━━━━━━━━━━━━━━", `🏢 2. SEKOLAH MENENGAH: ${secondary.length} buah sekolah`, "━━━━━━━━━━━━━━━━━━");
    secondary.forEach((s) => lines.push(`${s.kodsekolah || "-"} – ${s.nama_institusi}`));
  }
  lines.push("━━━━━━━━━━━━━━━━━━", "Terima kasih atas kerjasama semua.", authority);
  return lines.join("\n");
}

function matchesSchoolQuery(kod, nama, query) {
  if (!query) return true;
  const k = (kod || "").toLowerCase();
  const n = (nama || "").toLowerCase();
  return n.includes(query) || k.includes(query) || `${k} - ${n}`.includes(query);
}

function buildTeachersCopyText(rows) {
  const lines = rows.map((r, i) => `${i + 1}. ${r.name ? r.name.trim() : "TIADA NAMA"}${r.email ? ` <${r.email.trim()}>` : ""}${r.nama_institusi ? ` - ${r.nama_institusi.trim()}` : ""}`);
  return `SENARAI GURU CARIAN AI-TOOLS\nJumlah: ${rows.length} orang\n\n${lines.join("\n")}`;
}

export function PemaklumanPage({ teachersData = [], ppdOptions = [], selectedPpd = "", onPpdChange, onToggleStatus, isLoading = false }) {
  const { showToast } = useToast();
  const tableSectionRef = useRef(null);
  const [schoolInput, setSchoolInput] = useState("");
  const [teacherInput, setTeacherInput] = useState("");
  const [debouncedSchool, setDebouncedSchool] = useState("");
  const [debouncedTeacher, setDebouncedTeacher] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [viewMode, setViewMode] = useState("teachers");
  const [currentPage, setCurrentPage] = useState(1);
  const [busyEmails, setBusyEmails] = useState(() => new Set());
  const safeData = useMemo(() => (Array.isArray(teachersData) ? teachersData : []), [teachersData]);
  const rawPpd = String(selectedPpd || "").trim();
  const ppdUpper = rawPpd.toUpperCase();
  const ppdLower = rawPpd.toLowerCase();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSchool(schoolInput);
      setDebouncedTeacher(teacherInput);
      setCurrentPage(1);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [schoolInput, teacherInput]);

  useEffect(() => { setCurrentPage(1); }, [ppdLower, statusFilter, viewMode]);

  const ppdList = useMemo(() => {
    const set = new Set(DEFAULT_PPDS);
    ppdOptions.forEach((p) => { const v = String(p || "").trim().toUpperCase(); if (v) set.add(v); });
    safeData.forEach((item) => { const v = String(item.ppd || "").trim().toUpperCase(); if (v) set.add(v); });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [ppdOptions, safeData]);

  const schoolOptions = useMemo(() => {
    const unique = new Map();
    safeData.forEach((item) => {
      if (ppdLower && (item.ppd || "").trim().toLowerCase() !== ppdLower) return;
      if (item.nama_institusi && !unique.has(item.nama_institusi)) unique.set(item.nama_institusi, item.kodsekolah || "");
    });
    return Array.from(unique.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [safeData, ppdLower]);

  const aggregation = useMemo(() => {
    const map = new Map();
    let totalTeachers = 0;
    safeData.forEach((item, i) => {
      if (ppdLower && (item.ppd || "").trim().toLowerCase() !== ppdLower) return;
      totalTeachers++;
      const key = (item.kodsekolah || item.nama_institusi || "").trim().toUpperCase();
      if (!key) return;
      if (!map.has(key)) map.set(key, { kodsekolah: item.kodsekolah ? item.kodsekolah.trim() : "-", nama_institusi: item.nama_institusi ? item.nama_institusi.trim() : "-", ppd: item.ppd ? item.ppd.trim() : "-", totalTeachers: 0, confirmedTeachers: 0, order: i });
      const b = map.get(key);
      b.totalTeachers++;
      if (Boolean(item.status_pemakluman)) b.confirmedTeachers++;
    });
    const confirmedSchools = [];
    const pendingSchools = [];
    map.forEach((s) => (s.totalTeachers > 0 && s.confirmedTeachers === s.totalTeachers ? confirmedSchools : pendingSchools).push(s));
    return { totalSchools: map.size, totalTeachers, confirmedSchools, pendingSchools };
  }, [safeData, ppdLower]);

  const schoolQueryLower = debouncedSchool.trim().toLowerCase();
  const teacherQueryLower = debouncedTeacher.trim().toLowerCase();

  const filteredTeachers = useMemo(() => safeData.filter((item) => {
    if (ppdLower && (item.ppd || "").trim().toLowerCase() !== ppdLower) return false;
    if (!matchesSchoolQuery(item.kodsekolah, item.nama_institusi, schoolQueryLower)) return false;
    if (teacherQueryLower && !(item.name || "").toLowerCase().includes(teacherQueryLower) && !(item.email || "").toLowerCase().includes(teacherQueryLower)) return false;
    if (statusFilter === "done" && !item.status_pemakluman) return false;
    if (statusFilter === "pending" && item.status_pemakluman) return false;
    return true;
  }), [safeData, ppdLower, schoolQueryLower, teacherQueryLower, statusFilter]);

  const confirmedSchoolRows = useMemo(() => aggregation.confirmedSchools
    .filter((s) => matchesSchoolQuery(s.kodsekolah, s.nama_institusi, schoolQueryLower))
    .sort((a, b) => a.ppd.localeCompare(b.ppd) || a.nama_institusi.localeCompare(b.nama_institusi)),
  [aggregation.confirmedSchools, schoolQueryLower]);

  const isSchoolsView = viewMode === "schools";
  const shouldDisplayTable = isSchoolsView || schoolQueryLower.length > 0 || teacherQueryLower.length > 0 || statusFilter.length > 0;
  const activeRows = isSchoolsView ? confirmedSchoolRows : filteredTeachers;
  const totalRecords = activeRows.length;
  const totalPages = totalRecords > 0 ? Math.ceil(totalRecords / PAGE_SIZE) : 0;
  const safePage = totalRecords === 0 ? 0 : Math.min(Math.max(currentPage, 1), totalPages);
  const startIndex = safePage > 0 ? (safePage - 1) * PAGE_SIZE : 0;
  const pageRows = totalRecords > 0 ? activeRows.slice(startIndex, startIndex + PAGE_SIZE) : [];
  const percentConfirmed = aggregation.totalSchools > 0 ? Math.round((aggregation.confirmedSchools.length / aggregation.totalSchools) * 100) : 0;

  const openConfirmedSchools = () => {
    setViewMode("schools");
    setCurrentPage(1);
    window.requestAnimationFrame(() => tableSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const handleUppercase = (event, setter, forceTeachers = false) => {
    const el = event.target;
    const { selectionStart, selectionEnd } = el;
    setter(el.value.toUpperCase());
    if (forceTeachers && isSchoolsView) setViewMode("teachers");
    window.requestAnimationFrame(() => {
      if (document.activeElement === el && selectionStart !== null && selectionEnd !== null) el.setSelectionRange(selectionStart, selectionEnd);
    });
  };

  const handleReset = () => {
    if (typeof onPpdChange === "function") onPpdChange("");
    setSchoolInput(""); setTeacherInput(""); setDebouncedSchool(""); setDebouncedTeacher("");
    setStatusFilter(""); setViewMode("teachers"); setCurrentPage(1);
  };

  const copyText = async (text, successMsg, errorMsg) => {
    try { await writeToClipboard(text); showToast(successMsg, "success"); } catch { showToast(errorMsg, "error"); }
  };

  const handleCopyEmails = async () => {
    if (filteredTeachers.length === 0) return showToast("Tiada data guru dalam senarai carian.", "info");
    const seen = new Set();
    const emails = [];
    filteredTeachers.forEach((r) => { const em = (r.email || "").trim(); const k = em.toLowerCase(); if (em && !seen.has(k)) { seen.add(k); emails.push(em); } });
    if (emails.length === 0) return showToast("Tiada alamat e-mel yang sah ditemui.", "info");
    await copyText(emails.join(", "), `${emails.length} alamat e-mel berjaya disalin.`, "Gagal menyalin senarai e-mel ke papan keratan.");
  };

  const handleCopyList = async () => {
    if (filteredTeachers.length === 0) return showToast("Tiada data guru dalam senarai carian.", "info");
    await copyText(buildTeachersCopyText(filteredTeachers), `Senarai ${filteredTeachers.length} rekod guru berjaya disalin.`, "Gagal menyalin senarai nama dan e-mel guru ke papan keratan.");
  };

  const handleCopyPending = async () => {
    if (aggregation.pendingSchools.length === 0) return showToast("Tiada sekolah yang belum selesai pemakluman.", "info");
    await copyText(buildPendingMessage(aggregation.pendingSchools, rawPpd), `Senarai ${aggregation.pendingSchools.length} sekolah belum selesai berjaya disalin.`, "Gagal menyalin senarai sekolah ke papan keratan.");
  };

  const handleToggle = async (email, nextChecked) => {
    const cleanEmail = (email || "").trim();
    const key = cleanEmail.toLowerCase();
    if (!key || typeof onToggleStatus !== "function") return;
    setBusyEmails((prev) => new Set(prev).add(key));
    try { await onToggleStatus(cleanEmail, nextChecked); } finally {
      setBusyEmails((prev) => { const next = new Set(prev); next.delete(key); return next; });
    }
  };

  if (isLoading && safeData.length === 0) return <DashboardSkeleton variant="pemakluman" />;

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Kad Skor Ringkasan">
        <article className={CARD_CLS}>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Jumlah Sekolah</span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900 tabular-nums dark:text-slate-100">{formatNumber(aggregation.totalSchools)}</span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">institusi</span>
          </div>
        </article>
        <article className={CARD_CLS}>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Jumlah Guru Terlibat</span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-indigo-700 tabular-nums dark:text-indigo-400">{formatNumber(aggregation.totalTeachers)}</span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">rekod</span>
          </div>
        </article>
        <button type="button" onClick={openConfirmedSchools} aria-label="Papar senarai sekolah selesai pemakluman" className={`${CARD_BTN_CLS} hover:border-emerald-300 focus-visible:ring-emerald-500 dark:hover:border-emerald-700`}>
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 transition-colors group-hover:text-emerald-700 dark:text-slate-300 dark:group-hover:text-emerald-400">Sekolah Selesai Pemakluman</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">{formatNumber(aggregation.confirmedSchools.length)}</span>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 tabular-nums dark:bg-emerald-950/60 dark:text-emerald-300">{percentConfirmed}%</span>
          </div>
        </button>
        <button type="button" onClick={handleCopyPending} aria-label="Salin senarai sekolah belum selesai ke papan keratan" className={`${CARD_BTN_CLS} hover:border-amber-300 focus-visible:ring-amber-500 dark:hover:border-amber-700`}>
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 transition-colors group-hover:text-amber-700 dark:text-slate-300 dark:group-hover:text-amber-400">Sekolah Belum Selesai</span>
            <Copy className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-amber-600 dark:group-hover:text-amber-400" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-amber-700 tabular-nums dark:text-amber-400">{formatNumber(aggregation.pendingSchools.length)}</span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">sekolah (klik salin)</span>
          </div>
        </button>
      </section>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-label="Penapis dan Carian">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Tapisan &amp; Carian Rekod</span>
          <button type="button" onClick={handleReset} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-slate-600 underline decoration-slate-300 underline-offset-2 transition-colors hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-slate-300 dark:decoration-slate-600 dark:hover:text-white">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /><span>Set Semula</span>
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="min-w-0 md:col-span-3">
            <label htmlFor="filter-ppd" className={LABEL_CLS}>Peringkat PPD</label>
            <select id="filter-ppd" value={ppdUpper} onChange={(e) => { if (typeof onPpdChange === "function") onPpdChange(e.target.value); }} className={FIELD_CLS}>
              <option value="">Semua PPD (Keseluruhan)</option>
              {ppdList.map((ppd) => <option key={ppd} value={ppd}>{ppd}</option>)}
            </select>
          </div>
          <div className="min-w-0 md:col-span-4">
            <label htmlFor="input-search" className={LABEL_CLS}>Carian Sekolah / Kod</label>
            <input id="input-search" type="text" list="pemakluman-school-list" autoComplete="off" value={schoolInput} onChange={(e) => handleUppercase(e, setSchoolInput)} placeholder="NAMA SEKOLAH ATAU KOD..." className={`${FIELD_CLS} uppercase`} />
            <datalist id="pemakluman-school-list">{schoolOptions.map(([name, kod]) => <option key={`${kod}-${name}`} value={name} label={kod ? `${kod} - ${name}` : name} />)}</datalist>
          </div>
          <div className="min-w-0 md:col-span-3">
            <label htmlFor="input-teacher-search" className={LABEL_CLS}>Carian Guru / E-mel</label>
            <input id="input-teacher-search" type="text" autoComplete="off" value={teacherInput} onChange={(e) => handleUppercase(e, setTeacherInput, true)} placeholder="NAMA ATAU E-MEL GURU..." className={`${FIELD_CLS} uppercase`} />
          </div>
          <div className="min-w-0 md:col-span-2">
            <label htmlFor="filter-status" className={LABEL_CLS}>Status Tindakan</label>
            <select id="filter-status" value={statusFilter} onChange={(e) => { const v = e.target.value; setStatusFilter(v); if (v === "done") openConfirmedSchools(); else setViewMode("teachers"); }} className={FIELD_CLS}>
              <option value="">Semua Status</option><option value="done">Selesai</option><option value="pending">Belum Selesai</option>
            </select>
          </div>
        </div>
      </section>

      {!shouldDisplayTable ? (
        <EmptyState icon={Search} title="Sedia Untuk Carian" description="Sila masukkan kata kunci carian pada kotak carian di atas atau klik mana-mana kad status untuk memaparkan senarai rekod institusi atau guru." tone="indigo" />
      ) : (
        <section ref={tableSectionRef} className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-label="Jadual Maklumat Guru dan Sekolah">
          <div className="flex flex-col items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-200">Menjumpai {formatNumber(totalRecords)} {isSchoolsView ? "sekolah" : "rekod"}</span>
              {isSchoolsView ? <span className="rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">Senarai Sekolah Selesai</span> : null}
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {!isSchoolsView && filteredTeachers.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={handleCopyEmails} title="Salin senarai e-mel sahaja (format dipisahkan koma)" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60"><Mail className="h-3.5 w-3.5" aria-hidden="true" /><span>Salin E-mel</span></button>
                  <button type="button" onClick={handleCopyList} title="Salin senarai nama dan e-mel guru berformat" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"><Copy className="h-3.5 w-3.5" aria-hidden="true" /><span>Salin Nama &amp; E-mel</span></button>
                </div>
              ) : null}
              <span className="text-xs text-slate-500 dark:text-slate-400">{isSchoolsView ? "Senarai sekolah dengan pengesahan semua guru selesai (100%)" : "Tanda kotak untuk kemas kini langsung ke Google Sheets"}</span>
            </div>
          </div>
          <div className="w-full overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
              <thead className="bg-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
                {isSchoolsView ? (
                  <tr><th scope="col" className="w-16 px-4 py-3.5 text-center">Bil</th><th scope="col" className="w-32 px-4 py-3.5">Kod Sekolah</th><th scope="col" className="px-4 py-3.5">Nama Sekolah / Institusi</th><th scope="col" className="w-44 px-4 py-3.5">PPD</th></tr>
                ) : (
                  <tr><th scope="col" className="w-20 px-4 py-3.5 text-center">Tindakan</th><th scope="col" className="px-4 py-3.5">Nama Guru</th><th scope="col" className="px-4 py-3.5">E-mel Delima</th><th scope="col" className="px-4 py-3.5">Kod Sekolah</th><th scope="col" className="px-4 py-3.5">Nama Sekolah / Institusi</th><th scope="col" className="px-4 py-3.5">PPD</th></tr>
                )}
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
                {pageRows.length === 0 ? (
                  <tr><td colSpan={isSchoolsView ? 4 : 6} className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">{isSchoolsView ? "Tiada padanan sekolah dijumpai." : "Tiada padanan data dijumpai."}</td></tr>
                ) : isSchoolsView ? (
                  pageRows.map((sch, idx) => (
                    <tr key={`${sch.kodsekolah}-${sch.nama_institusi}-${idx}`} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60">
                      <td className="px-4 py-3.5 text-center text-xs font-medium text-slate-600 tabular-nums dark:text-slate-300">{startIndex + idx + 1}</td>
                      <td className="whitespace-nowrap px-4 py-3.5"><span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">{sch.kodsekolah}</span></td>
                      <td className="px-4 py-3.5 text-xs font-medium text-slate-800 dark:text-slate-100 sm:text-sm">{sch.nama_institusi}</td>
                      <td className="whitespace-nowrap px-4 py-3.5"><span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">{sch.ppd}</span></td>
                    </tr>
                  ))
                ) : (
                  pageRows.map((item, idx) => {
                    const emailKey = (item.email || "").trim().toLowerCase();
                    const isBusy = busyEmails.has(emailKey);
                    return (
                      <tr key={`${item.id ?? ""}-${emailKey}-${idx}`} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60">
                        <td className="px-2 py-1 text-center">
                          <label className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg ${isBusy || !emailKey ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"}`}>
                            <input type="checkbox" checked={Boolean(item.status_pemakluman)} disabled={isBusy || !emailKey} onChange={(e) => handleToggle(item.email, e.target.checked)} aria-label={`Status pemakluman untuk ${item.name || item.email || "guru"}`} className="h-5 w-5 cursor-pointer rounded border-slate-300 accent-indigo-600 focus:ring-indigo-500 disabled:cursor-not-allowed dark:border-slate-600 dark:bg-slate-800 dark:accent-indigo-500" />
                          </label>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{item.name}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">{item.email}</td>
                        <td className="whitespace-nowrap px-4 py-3"><span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">{item.kodsekolah}</span></td>
                        <td className="px-4 py-3 text-xs text-slate-800 dark:text-slate-100 sm:text-sm">{item.nama_institusi}</td>
                        <td className="whitespace-nowrap px-4 py-3"><span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">{item.ppd}</span></td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col items-center justify-between gap-4 border-t border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60 sm:flex-row">
            <div className="text-xs text-slate-600 tabular-nums dark:text-slate-300">{totalRecords === 0 ? "Tiada rekod" : `Memaparkan ${startIndex + 1} - ${Math.min(startIndex + PAGE_SIZE, totalRecords)} daripada ${formatNumber(totalRecords)} ${isSchoolsView ? "sekolah" : "rekod"}`}</div>
            <div className="flex items-center gap-2">
              <button type="button" disabled={safePage <= 1} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} className={PAGE_BTN_CLS}>Sebelumnya</button>
              <span className="px-2 text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-200">{safePage === 0 ? "0" : `${safePage} / ${totalPages}`}</span>
              <button type="button" disabled={safePage >= totalPages || totalPages === 0} onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} className={PAGE_BTN_CLS}>Seterusnya</button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export default PemaklumanPage;