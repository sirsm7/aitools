const DEFAULT_PPDS = ["PPD ALOR GAJAH", "PPD JASIN", "PPD MELAKA TENGAH"];
const DEFAULT_PAGE_SIZE = 30;
const EVENT_DATA = "aitools:summary-data";
const EVENT_PPD_CHANGE = "aitools:ppd-change";

const state = {
  initialized: false,
  rawMurid: [],
  rawGuru: [],
  meta: null,
  muridRows: [],
  guruRows: [],
  compareRows: [],
  ppdBreakdown: [],
  filteredRows: [],
  allPpds: [],
  allRuang: [],
  activeMode: "murid",
  selectedPpd: "",
  selectedRuang: "",
  selectedLevel: "",
  searchQuery: "",
  selectedRange: "",
  sortBy: "pct_desc",
  currentPage: 1,
  pageSize: DEFAULT_PAGE_SIZE,
  searchTimer: null
};

const els = {};

function bindElements() {
  els.section = document.getElementById("section-summary");
  els.warningBanner = document.getElementById("summary-warning-banner");
  els.metaLabel = document.getElementById("summary-meta-label");
  els.emptyState = document.getElementById("summary-empty-state");
  els.content = document.getElementById("summary-content");
  els.scopeBadge = document.getElementById("summary-scope-badge");

  els.sumMuridPct = document.getElementById("sum-murid-pct");
  els.sumMuridBar = document.getElementById("sum-murid-bar");
  els.sumMuridActive = document.getElementById("sum-murid-active");
  els.sumMuridTotal = document.getElementById("sum-murid-total");
  els.sumMuridGap = document.getElementById("sum-murid-gap");
  els.sumMuridSchools = document.getElementById("sum-murid-schools");
  els.sumMuridFull = document.getElementById("sum-murid-full");
  els.sumMuridLow = document.getElementById("sum-murid-low");

  els.sumGuruPct = document.getElementById("sum-guru-pct");
  els.sumGuruBar = document.getElementById("sum-guru-bar");
  els.sumGuruActive = document.getElementById("sum-guru-active");
  els.sumGuruTotal = document.getElementById("sum-guru-total");
  els.sumGuruGap = document.getElementById("sum-guru-gap");
  els.sumGuruSchools = document.getElementById("sum-guru-schools");
  els.sumGuruFull = document.getElementById("sum-guru-full");
  els.sumGuruLow = document.getElementById("sum-guru-low");

  els.ppdTbody = document.getElementById("summary-ppd-tbody");

  els.filterPpd = document.getElementById("summary-filter-ppd");
  els.ruangWrap = document.getElementById("summary-ruang-wrap");
  els.filterRuang = document.getElementById("summary-filter-ruang");
  els.filterLevel = document.getElementById("summary-filter-level");
  els.searchInput = document.getElementById("summary-search");
  els.filterRange = document.getElementById("summary-filter-range");
  els.sortSelect = document.getElementById("summary-sort");
  els.btnReset = document.getElementById("summary-btn-reset");
  els.btnCopyReport = document.getElementById("summary-btn-copy-report");
  els.btnCopySchools = document.getElementById("summary-btn-copy-schools");

  els.tabMurid = document.getElementById("summary-tab-murid");
  els.tabGuru = document.getElementById("summary-tab-guru");
  els.tabCompare = document.getElementById("summary-tab-compare");

  els.tableCount = document.getElementById("summary-table-count");
  els.sortHint = document.getElementById("summary-sort-hint");
  els.tableHeadRow = document.getElementById("summary-table-head-row");
  els.tableBody = document.getElementById("summary-table-body");
  els.paginationInfo = document.getElementById("summary-pagination-info");
  els.btnPrev = document.getElementById("summary-btn-prev");
  els.pageIndicator = document.getElementById("summary-page-indicator");
  els.btnNext = document.getElementById("summary-btn-next");
  els.toastContainer = document.getElementById("toast-container");
}

function clearElement(node) {
  if (!node) return;
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

function showToast(message, type = "success") {
  const container = els.toastContainer || document.getElementById("toast-container");
  if (!container) return;
  const toast = document.createElement("div");
  toast.className = "pointer-events-auto flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg text-xs font-semibold text-white transition-opacity duration-300";
  if (type === "error") {
    toast.classList.add("bg-rose-600");
  } else if (type === "info") {
    toast.classList.add("bg-slate-700");
  } else {
    toast.classList.add("bg-emerald-600");
  }
  toast.textContent = message;
  container.appendChild(toast);
  window.setTimeout(() => {
    toast.style.opacity = "0";
    window.setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 300);
  }, 3000);
}

async function writeToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "0";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}

function toSafeNumber(value) {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? value : 0;
  }
  const cleaned = String(value ?? "").replace(/,/g, "").replace(/%/g, "").trim();
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function formatNumber(value) {
  return Math.round(toSafeNumber(value)).toLocaleString("ms-MY");
}

function formatPercent(pct) {
  const safe = Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0;
  return `${safe.toFixed(2)}%`;
}

function calcWeightedPct(active, total) {
  if (!total || total <= 0) return 0;
  return Math.max(0, Math.min(100, (active / total) * 100));
}

function formatUpdatedAt(isoString) {
  if (!isoString) return "";
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleString("ms-MY", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function isSecondarySchool(code, name) {
  const c = String(code || "").trim().toUpperCase();
  const n = String(name || "").trim().toUpperCase();
  if (c.length >= 2) {
    const second = c.charAt(1);
    const pair = c.slice(1, 3);
    if (second === "E" || second === "F" || pair === "RA" || pair === "HA" || pair === "KB" || pair === "KA") {
      return true;
    }
    if (pair === "BA" || pair === "BB" || pair === "BC" || pair === "BD" || pair === "BE" || pair === "CT") {
      return false;
    }
  }
  return (
    n.startsWith("SMK") ||
    n.startsWith("SMA") ||
    n.startsWith("SM ") ||
    n.startsWith("SMJK") ||
    n.includes("SEKOLAH MENENGAH") ||
    n.includes("KOLEJ") ||
    n.includes("IMTIAZ") ||
    n.includes("VOKASIONAL") ||
    n.includes("TEKNIK") ||
    n.includes("ASRAMA PENUH") ||
    n.includes("TAHFIZ")
  );
}

function normalizeRecord(raw) {
  if (!raw || typeof raw !== "object") return null;
  const negeri = String(raw.negeri ?? raw.NEGERI ?? "").trim().toUpperCase();
  const ppd = String(raw.ppd ?? raw.PPD ?? "").trim().toUpperCase();
  const namaSekolah = String(
    raw.nama_sekolah ?? raw.NAMASEKOLAH ?? raw.nama_institusi ?? raw["NAMA SEKOLAH"] ?? ""
  ).trim();
  const kodSekolah = String(
    raw.kodsekolah ?? raw.KODSEKOLAH ?? raw["KOD SEKOLAH"] ?? ""
  ).trim().toUpperCase();
  const namaRuang = String(
    raw.nama_ruang ?? raw.NAMA_RUANG ?? raw["NAMA RUANG"] ?? ""
  ).trim();
  const penggunaAktif = toSafeNumber(raw.pengguna_aktif ?? raw["PENGGUNA AKTIF"] ?? raw.PENGGUNA_AKTIF ?? 0);
  const totalPengguna = toSafeNumber(raw.total_pengguna ?? raw["TOTAL PENGGUNA"] ?? raw.TOTAL_PENGGUNA ?? 0);

  if (!kodSekolah && !namaSekolah && penggunaAktif === 0 && totalPengguna === 0) {
    return null;
  }

  return {
    negeri: negeri || "MELAKA",
    ppd: ppd || "TIADA PPD",
    nama_sekolah: namaSekolah || "-",
    kodsekolah: kodSekolah || "-",
    nama_ruang: namaRuang,
    pengguna_aktif: penggunaAktif,
    total_pengguna: totalPengguna
  };
}

function aggregateSchools(records, ruangFilter, levelFilter) {
  const map = new Map();
  const ruangTarget = String(ruangFilter || "").trim().toLowerCase();

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    if (ruangTarget && rec.nama_ruang.toLowerCase() !== ruangTarget) {
      continue;
    }
    const secondary = isSecondarySchool(rec.kodsekolah, rec.nama_sekolah);
    if (levelFilter === "menengah" && !secondary) continue;
    if (levelFilter === "rendah" && secondary) continue;

    const key = rec.kodsekolah !== "-" ? rec.kodsekolah : rec.nama_sekolah.toUpperCase();
    if (!map.has(key)) {
      map.set(key, {
        key: key,
        negeri: rec.negeri,
        ppd: rec.ppd,
        kodsekolah: rec.kodsekolah,
        nama_sekolah: rec.nama_sekolah,
        isSecondary: secondary,
        pengguna_aktif: 0,
        total_pengguna: 0,
        ruangSet: new Set()
      });
    }

    const bucket = map.get(key);
    bucket.pengguna_aktif += rec.pengguna_aktif;
    bucket.total_pengguna += rec.total_pengguna;
    if (rec.nama_ruang) {
      bucket.ruangSet.add(rec.nama_ruang);
    }
  }

  const results = [];
  for (const item of map.values()) {
    const gap = Math.max(0, item.total_pengguna - item.pengguna_aktif);
    const pct = calcWeightedPct(item.pengguna_aktif, item.total_pengguna);
    results.push({
      key: item.key,
      negeri: item.negeri,
      ppd: item.ppd,
      kodsekolah: item.kodsekolah,
      nama_sekolah: item.nama_sekolah,
      isSecondary: item.isSecondary,
      pengguna_aktif: item.pengguna_aktif,
      total_pengguna: item.total_pengguna,
      belum_aktif: gap,
      pct: pct,
      nama_ruang: Array.from(item.ruangSet).join(", ")
    });
  }
  return results;
}

function buildCompareRows(muridRows, guruRows) {
  const map = new Map();

  for (let i = 0; i < muridRows.length; i++) {
    const m = muridRows[i];
    map.set(m.key, {
      key: m.key,
      ppd: m.ppd,
      kodsekolah: m.kodsekolah,
      nama_sekolah: m.nama_sekolah,
      isSecondary: m.isSecondary,
      murid: m,
      guru: null
    });
  }

  for (let i = 0; i < guruRows.length; i++) {
    const g = guruRows[i];
    if (!map.has(g.key)) {
      map.set(g.key, {
        key: g.key,
        ppd: g.ppd,
        kodsekolah: g.kodsekolah,
        nama_sekolah: g.nama_sekolah,
        isSecondary: g.isSecondary,
        murid: null,
        guru: g
      });
    } else {
      map.get(g.key).guru = g;
    }
  }

  const rows = [];
  for (const entry of map.values()) {
    const muridPct = entry.murid && entry.murid.total_pengguna > 0 ? entry.murid.pct : null;
    const guruPct = entry.guru && entry.guru.total_pengguna > 0 ? entry.guru.pct : null;
    const diff = muridPct !== null && guruPct !== null ? guruPct - muridPct : null;
    rows.push({
      key: entry.key,
      ppd: entry.ppd,
      kodsekolah: entry.kodsekolah,
      nama_sekolah: entry.nama_sekolah,
      isSecondary: entry.isSecondary,
      murid: entry.murid,
      guru: entry.guru,
      muridPct: muridPct,
      guruPct: guruPct,
      diff: diff,
      muridGap: entry.murid ? entry.murid.belum_aktif : 0,
      guruGap: entry.guru ? entry.guru.belum_aktif : 0
    });
  }
  return rows;
}

function summarizeGroup(rows) {
  let active = 0;
  let total = 0;
  let fullCount = 0;
  let lowCount = 0;
  let withTotalCount = 0;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    active += r.pengguna_aktif;
    total += r.total_pengguna;
    if (r.total_pengguna > 0) {
      withTotalCount++;
      if (r.pengguna_aktif >= r.total_pengguna) {
        fullCount++;
      } else if (r.pct < 50) {
        lowCount++;
      }
    }
  }

  return {
    schools: rows.length,
    withTotalCount: withTotalCount,
    active: active,
    total: total,
    gap: Math.max(0, total - active),
    pct: calcWeightedPct(active, total),
    fullCount: fullCount,
    lowCount: lowCount
  };
}

function buildPpdBreakdown(muridRows, guruRows) {
  const ppdSet = new Set(state.allPpds);
  const muridByPpd = new Map();
  const guruByPpd = new Map();

  for (let i = 0; i < muridRows.length; i++) {
    const r = muridRows[i];
    ppdSet.add(r.ppd);
    if (!muridByPpd.has(r.ppd)) muridByPpd.set(r.ppd, []);
    muridByPpd.get(r.ppd).push(r);
  }

  for (let i = 0; i < guruRows.length; i++) {
    const r = guruRows[i];
    ppdSet.add(r.ppd);
    if (!guruByPpd.has(r.ppd)) guruByPpd.set(r.ppd, []);
    guruByPpd.get(r.ppd).push(r);
  }

  const orderedPpds = Array.from(ppdSet).filter(Boolean).sort((a, b) => a.localeCompare(b));
  const list = [];

  for (let i = 0; i < orderedPpds.length; i++) {
    const ppd = orderedPpds[i];
    const mRows = muridByPpd.get(ppd) || [];
    const gRows = guruByPpd.get(ppd) || [];
    if (mRows.length === 0 && gRows.length === 0) continue;
    list.push({
      label: ppd,
      value: ppd,
      isStateTotal: false,
      murid: summarizeGroup(mRows),
      guru: summarizeGroup(gRows)
    });
  }

  list.sort((a, b) => {
    const aHas = a.murid.total > 0;
    const bHas = b.murid.total > 0;
    if (aHas !== bHas) return aHas ? -1 : 1;
    if (b.murid.pct !== a.murid.pct) return b.murid.pct - a.murid.pct;
    const aGHas = a.guru.total > 0;
    const bGHas = b.guru.total > 0;
    if (aGHas !== bGHas) return aGHas ? -1 : 1;
    if (b.guru.pct !== a.guru.pct) return b.guru.pct - a.guru.pct;
    return a.label.localeCompare(b.label);
  });

  list.push({
    label: "JPN MELAKA",
    value: "",
    isStateTotal: true,
    murid: summarizeGroup(muridRows),
    guru: summarizeGroup(guruRows)
  });

  return list;
}

function getToneClasses(pct) {
  if (pct >= 100) {
    return {
      text: "text-emerald-700",
      bg: "bg-emerald-50",
      border: "border-emerald-200",
      bar: "bg-emerald-500"
    };
  }
  if (pct >= 80) {
    return {
      text: "text-indigo-700",
      bg: "bg-indigo-50",
      border: "border-indigo-200",
      bar: "bg-indigo-500"
    };
  }
  if (pct >= 50) {
    return {
      text: "text-amber-700",
      bg: "bg-amber-50",
      border: "border-amber-200",
      bar: "bg-amber-500"
    };
  }
  return {
    text: "text-rose-700",
    bg: "bg-rose-50",
    border: "border-rose-200",
    bar: "bg-rose-500"
  };
}

function populateDropdowns() {
  const ppdSet = new Set(DEFAULT_PPDS);
  const ruangSet = new Set();

  const collect = (arr) => {
    for (let i = 0; i < arr.length; i++) {
      if (arr[i].ppd) ppdSet.add(arr[i].ppd);
      if (arr[i].nama_ruang) ruangSet.add(arr[i].nama_ruang);
    }
  };

  collect(state.rawMurid);
  collect(state.rawGuru);

  state.allPpds = Array.from(ppdSet).sort((a, b) => a.localeCompare(b));
  state.allRuang = Array.from(ruangSet).sort((a, b) => a.localeCompare(b));

  if (els.filterPpd) {
    const current = state.selectedPpd;
    clearElement(els.filterPpd);
    const optAll = document.createElement("option");
    optAll.value = "";
    optAll.textContent = "JPN MELAKA (Semua Daerah)";
    els.filterPpd.appendChild(optAll);

    for (let i = 0; i < state.allPpds.length; i++) {
      const opt = document.createElement("option");
      opt.value = state.allPpds[i];
      opt.textContent = state.allPpds[i];
      els.filterPpd.appendChild(opt);
    }
    els.filterPpd.value = state.allPpds.includes(current) ? current : "";
    state.selectedPpd = els.filterPpd.value;
  }

  if (els.filterRuang && els.ruangWrap) {
    const currentRuang = state.selectedRuang;
    clearElement(els.filterRuang);
    const optAllRuang = document.createElement("option");
    optAllRuang.value = "";
    optAllRuang.textContent = "Semua Ruang";
    els.filterRuang.appendChild(optAllRuang);

    for (let i = 0; i < state.allRuang.length; i++) {
      const opt = document.createElement("option");
      opt.value = state.allRuang[i];
      opt.textContent = state.allRuang[i];
      els.filterRuang.appendChild(opt);
    }

    if (state.allRuang.length > 1) {
      els.ruangWrap.classList.remove("hidden");
      els.filterRuang.value = state.allRuang.includes(currentRuang) ? currentRuang : "";
      state.selectedRuang = els.filterRuang.value;
    } else {
      els.ruangWrap.classList.add("hidden");
      state.selectedRuang = "";
    }
  }
}

function updateMetaAndWarnings() {
  if (els.warningBanner) {
    const messages = [];
    if (state.meta) {
      if (state.meta.murid_found === false) {
        messages.push("Tab 'Murid' tidak ditemui dalam Google Sheet.");
      }
      if (state.meta.guru_found === false) {
        messages.push("Tab 'Guru' tidak ditemui dalam Google Sheet.");
      }
    }
    if (messages.length > 0) {
      els.warningBanner.textContent = messages.join(" ");
      els.warningBanner.classList.remove("hidden");
    } else {
      els.warningBanner.textContent = "";
      els.warningBanner.classList.add("hidden");
    }
  }

  if (els.metaLabel) {
    const parts = [];
    if (state.allRuang.length > 0) {
      parts.push(`Ruang: ${state.selectedRuang || state.allRuang.join(", ")}`);
    }
    const ts = state.meta ? formatUpdatedAt(state.meta.updated_at) : "";
    if (ts) {
      parts.push(`Kemaskini: ${ts}`);
    }
    els.metaLabel.textContent = parts.length > 0 ? parts.join(" • ") : "Sumber: Tab Murid & Guru";
  }
}

function renderScorecards() {
  const scopeLabel = state.selectedPpd || "JPN MELAKA";
  if (els.scopeBadge) {
    els.scopeBadge.textContent = scopeLabel;
  }

  const filterByPpd = (rows) => {
    if (!state.selectedPpd) return rows;
    return rows.filter((r) => r.ppd === state.selectedPpd);
  };

  const muridSummary = summarizeGroup(filterByPpd(state.muridRows));
  const guruSummary = summarizeGroup(filterByPpd(state.guruRows));

  const applyCard = (summary, pctEl, barEl, actEl, totEl, gapEl, schEl, fullEl, lowEl) => {
    if (pctEl) pctEl.textContent = formatPercent(summary.pct);
    if (barEl) {
      barEl.style.width = `${Math.max(0, Math.min(100, summary.pct)).toFixed(2)}%`;
    }
    if (actEl) actEl.textContent = formatNumber(summary.active);
    if (totEl) totEl.textContent = formatNumber(summary.total);
    if (gapEl) gapEl.textContent = formatNumber(summary.gap);
    if (schEl) schEl.textContent = formatNumber(summary.schools);
    if (fullEl) fullEl.textContent = formatNumber(summary.fullCount);
    if (lowEl) lowEl.textContent = formatNumber(summary.lowCount);
  };

  applyCard(
    muridSummary,
    els.sumMuridPct,
    els.sumMuridBar,
    els.sumMuridActive,
    els.sumMuridTotal,
    els.sumMuridGap,
    els.sumMuridSchools,
    els.sumMuridFull,
    els.sumMuridLow
  );

  applyCard(
    guruSummary,
    els.sumGuruPct,
    els.sumGuruBar,
    els.sumGuruActive,
    els.sumGuruTotal,
    els.sumGuruGap,
    els.sumGuruSchools,
    els.sumGuruFull,
    els.sumGuruLow
  );
}

function createProgressCell(summary, toneColorBar, toneColorText) {
  const td = document.createElement("td");
  td.className = "py-3 px-4 align-middle";

  const top = document.createElement("div");
  top.className = "flex items-baseline justify-between gap-2";

  const pctSpan = document.createElement("span");
  pctSpan.className = `text-sm font-extrabold ${toneColorText}`;
  pctSpan.textContent = formatPercent(summary.pct);

  const countSpan = document.createElement("span");
  countSpan.className = "text-[11px] font-medium text-slate-500 whitespace-nowrap";
  countSpan.textContent = `${formatNumber(summary.active)} / ${formatNumber(summary.total)}`;

  top.appendChild(pctSpan);
  top.appendChild(countSpan);

  const track = document.createElement("div");
  track.className = "mt-1.5 w-full h-2 rounded-full bg-slate-100 overflow-hidden";

  const fill = document.createElement("div");
  fill.className = `h-full rounded-full transition-all duration-300 ${toneColorBar}`;
  fill.style.width = `${Math.max(0, Math.min(100, summary.pct)).toFixed(2)}%`;

  track.appendChild(fill);

  const sub = document.createElement("div");
  sub.className = "mt-1 text-[11px] text-slate-500 flex items-center justify-between gap-2";

  const gapSpan = document.createElement("span");
  gapSpan.textContent = `Belum: ${formatNumber(summary.gap)}`;

  const fullSpan = document.createElement("span");
  fullSpan.textContent = `100%: ${formatNumber(summary.fullCount)}/${formatNumber(summary.schools)}`;

  sub.appendChild(gapSpan);
  sub.appendChild(fullSpan);

  td.appendChild(top);
  td.appendChild(track);
  td.appendChild(sub);
  return td;
}

function renderPpdBreakdown() {
  if (!els.ppdTbody) return;
  clearElement(els.ppdTbody);

  if (state.ppdBreakdown.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.setAttribute("colspan", "4");
    td.className = "py-8 text-center text-xs text-slate-400";
    td.textContent = "Tiada data perbandingan daerah untuk pilihan penapis semasa.";
    tr.appendChild(td);
    els.ppdTbody.appendChild(tr);
    return;
  }

  const fragment = document.createDocumentFragment();

  for (let i = 0; i < state.ppdBreakdown.length; i++) {
    const row = state.ppdBreakdown[i];
    const isActive = state.selectedPpd === row.value;
    const tr = document.createElement("tr");

    if (row.isStateTotal) {
      tr.className = isActive
        ? "bg-indigo-50/90 border-t-2 border-indigo-300 cursor-pointer transition-colors"
        : "bg-slate-50 border-t-2 border-slate-200 hover:bg-indigo-50/60 cursor-pointer transition-colors";
    } else {
      tr.className = isActive
        ? "bg-indigo-50/80 border-b border-indigo-200 cursor-pointer transition-colors"
        : "hover:bg-slate-50 border-b border-slate-100 cursor-pointer transition-colors";
    }

    tr.setAttribute("role", "button");
    tr.setAttribute("tabindex", "0");
    tr.setAttribute("aria-label", `Tapis rumusan ke ${row.label}`);

    const handleSelect = () => {
      const next = !row.isStateTotal && state.selectedPpd === row.value ? "" : row.value;
      applyPpdSelection(next, true);
    };

    tr.addEventListener("click", handleSelect);
    tr.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        handleSelect();
      }
    });

    const tdLabel = document.createElement("td");
    tdLabel.className = "py-3 px-4 align-middle";

    const labelWrap = document.createElement("div");
    labelWrap.className = "flex items-center gap-2";

    const title = document.createElement("span");
    title.className = row.isStateTotal
      ? "text-sm font-extrabold text-slate-900"
      : "text-sm font-semibold text-slate-800";
    title.textContent = row.label;
    labelWrap.appendChild(title);

    if (isActive) {
      const chip = document.createElement("span");
      chip.className = "px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white";
      chip.textContent = "Dipilih";
      labelWrap.appendChild(chip);
    }

    const subLabel = document.createElement("div");
    subLabel.className = "text-[11px] text-slate-500 mt-0.5";
    const schoolTotal = Math.max(row.murid.schools, row.guru.schools);
    subLabel.textContent = `${formatNumber(schoolTotal)} sekolah • <50% (M: ${formatNumber(row.murid.lowCount)} | G: ${formatNumber(row.guru.lowCount)})`;

    tdLabel.appendChild(labelWrap);
    tdLabel.appendChild(subLabel);

    const muridCell = createProgressCell(
      row.murid,
      row.isStateTotal ? "bg-indigo-600" : "bg-indigo-500",
      "text-indigo-700"
    );

    const guruCell = createProgressCell(
      row.guru,
      row.isStateTotal ? "bg-emerald-600" : "bg-emerald-500",
      "text-emerald-700"
    );

    const tdDiff = document.createElement("td");
    tdDiff.className = "py-3 px-4 align-middle text-right whitespace-nowrap";
    const diff = row.guru.pct - row.murid.pct;
    const diffBadge = document.createElement("span");
    diffBadge.className = diff >= 25
      ? "px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200"
      : "px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200";
    diffBadge.textContent = `${diff >= 0 ? "+" : ""}${diff.toFixed(2)}%`;
    tdDiff.appendChild(diffBadge);

    tr.appendChild(tdLabel);
    tr.appendChild(muridCell);
    tr.appendChild(guruCell);
    tr.appendChild(tdDiff);
    fragment.appendChild(tr);
  }

  els.ppdTbody.appendChild(fragment);
}

function updateSubTabButtons() {
  const buttons = [
    { el: els.tabMurid, mode: "murid" },
    { el: els.tabGuru, mode: "guru" },
    { el: els.tabCompare, mode: "compare" }
  ];

  for (let i = 0; i < buttons.length; i++) {
    const btn = buttons[i].el;
    if (!btn) continue;
    const active = state.activeMode === buttons[i].mode;
    btn.setAttribute("aria-selected", active ? "true" : "false");
    btn.className = active
      ? "min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 text-white shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500"
      : "min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500";
  }
}

function renderSchoolTableHeader() {
  if (!els.tableHeadRow) return;
  clearElement(els.tableHeadRow);

  let headers = [];
  if (state.activeMode === "compare") {
    headers = [
      { label: "Bil", className: "py-3 px-4 w-14 text-center" },
      { label: "Kod", className: "py-3 px-4 w-28" },
      { label: "Nama Sekolah", className: "py-3 px-4" },
      { label: "PPD", className: "py-3 px-4 w-44" },
      { label: "Murid %", className: "py-3 px-4 w-36 text-right" },
      { label: "Guru %", className: "py-3 px-4 w-36 text-right" },
      { label: "Beza (G - M)", className: "py-3 px-4 w-28 text-right" },
      { label: "Status", className: "py-3 px-4 w-40 text-center" }
    ];
  } else {
    headers = [
      { label: "Bil", className: "py-3 px-4 w-14 text-center" },
      { label: "Kod", className: "py-3 px-4 w-28" },
      { label: "Nama Sekolah", className: "py-3 px-4" },
      { label: "PPD", className: "py-3 px-4 w-44" },
      { label: "Aktif", className: "py-3 px-4 w-24 text-right" },
      { label: "Total", className: "py-3 px-4 w-24 text-right" },
      { label: "Belum Aktif", className: "py-3 px-4 w-28 text-right" },
      { label: "Peratus", className: "py-3 px-4 w-44 text-right" }
    ];
  }

  const fragment = document.createDocumentFragment();
  for (let i = 0; i < headers.length; i++) {
    const th = document.createElement("th");
    th.setAttribute("scope", "col");
    th.className = headers[i].className;
    th.textContent = headers[i].label;
    fragment.appendChild(th);
  }
  els.tableHeadRow.appendChild(fragment);
}

function matchesRangeSingle(row, range) {
  if (!range) return true;
  if (row.total_pengguna <= 0) return false;
  if (range === "100") return row.pengguna_aktif >= row.total_pengguna;
  if (range === "80plus") return row.pct >= 80;
  if (range === "50to79") return row.pct >= 50 && row.pct < 80;
  if (range === "below50") return row.pct < 50;
  return true;
}

function getRangeLabel(range) {
  if (range === "100") return "Capai 100%";
  if (range === "80plus") return "80% ke atas";
  if (range === "50to79") return "50% – 79.99%";
  if (range === "below50") return "Bawah 50%";
  if (range === "gap30") return "Jurang G - M ≥ 30%";
  return "Semua Julat";
}

function getRecommendedSort(mode, range) {
  if (range === "gap30") return "gap_desc";
  if (range === "50to79" || range === "below50") return "pct_asc";
  if (range === "100" || range === "80plus") return "pct_desc";
  if (mode === "compare") return "gap_desc";
  return "pct_desc";
}

function applyRecommendedSort() {
  state.sortBy = getRecommendedSort(state.activeMode, state.selectedRange);
  if (els.sortSelect) {
    els.sortSelect.value = state.sortBy;
  }
}

function getSortContextMeta() {
  const baseCls = "px-4 py-2 border-b text-xs font-medium";
  const isHighAchievement = state.selectedRange === "100" || state.selectedRange === "80plus";

  if (state.activeMode === "compare") {
    if (state.sortBy === "gap_desc") {
      const title = state.selectedRange === "gap30"
        ? "⚠️ PADANAN JURANG GURU & MURID (≥ 30%) — KEUTAMAAN PENYELARASAN"
        : (state.selectedRange === "below50"
          ? "⚠️ PADANAN GURU & MURID (MURID < 50%) — KEUTAMAAN PENYELARASAN"
          : "📊 PADANAN GURU & MURID (Jurang Terbesar → Terkecil)");
      return {
        hintText: "Susunan: Jurang Terbesar (Guru − Murid) dahulu — keutamaan penyelarasan penggunaan murid • Data sebahagian diletakkan di bawah",
        hintClass: `${baseCls} border-amber-200 bg-amber-50 text-amber-800`,
        orderLabel: "Jurang Terbesar (G − M) → Terkecil",
        reportSectionTitle: title,
        reportSectionNote: "Nota: Disusun daripada jurang tertinggi bagi mengenal pasti sekolah yang memerlukan penyelarasan segera, bukan kedudukan pencapaian."
      };
    }
    if (state.sortBy === "pct_desc") {
      const title = state.selectedRange === "100"
        ? "🏆 PADANAN SEKOLAH CAPAI 100% (GURU & MURID)"
        : (state.selectedRange === "80plus"
          ? "🌟 PADANAN GURU & MURID (MURID ≥ 80%)"
          : (state.selectedRange === "below50"
            ? "⚠️ PADANAN GURU & MURID (MURID < 50%) — KEUTAMAAN INTERVENSI"
            : "📊 PADANAN GURU & MURID (Peratus Murid Tertinggi → Terendah)"));
      return {
        hintText: "Susunan: Peratus Murid Tertinggi ke Terendah (Pencapaian) • Data sebahagian diletakkan di bawah",
        hintClass: isHighAchievement
          ? `${baseCls} border-emerald-200 bg-emerald-50 text-emerald-800`
          : `${baseCls} border-slate-200 bg-indigo-50/50 text-indigo-800`,
        orderLabel: "Peratus Murid Tertinggi → Terendah",
        reportSectionTitle: title,
        reportSectionNote: state.selectedRange === "below50"
          ? "Nota: Semua sekolah dalam senarai ini mempunyai peratus murid di bawah 50% bagi tindakan susulan."
          : ""
      };
    }
    if (state.sortBy === "name_asc") {
      return {
        hintText: "Susunan: Abjad Nama Sekolah (A–Z)",
        hintClass: `${baseCls} border-slate-200 bg-slate-100 text-slate-700`,
        orderLabel: "Abjad Nama Sekolah (A–Z)",
        reportSectionTitle: "📋 PADANAN GURU & MURID (Susunan Nama Sekolah A–Z)",
        reportSectionNote: ""
      };
    }
    if (isHighAchievement) {
      return {
        hintText: "Susunan: Peratus Murid Terendah ke Tertinggi dalam julat pencapaian terpilih • Data sebahagian diletakkan di bawah",
        hintClass: `${baseCls} border-emerald-200 bg-emerald-50 text-emerald-800`,
        orderLabel: "Dalam Julat Pencapaian: Terendah → Tertinggi",
        reportSectionTitle: state.selectedRange === "100"
          ? "🏆 PADANAN SEKOLAH CAPAI 100% (GURU & MURID)"
          : "🌟 PADANAN GURU & MURID (MURID ≥ 80%)",
        reportSectionNote: ""
      };
    }
    return {
      hintText: "Susunan: Peratus Murid Terendah ke Tertinggi — Keutamaan Intervensi (bukan kedudukan pencapaian) • Data sebahagian diletakkan di bawah",
      hintClass: `${baseCls} border-rose-200 bg-rose-50 text-rose-800`,
      orderLabel: "Keutamaan Intervensi: Peratus Murid Terendah → Tertinggi",
      reportSectionTitle: state.selectedRange === "below50"
        ? "⚠️ PADANAN GURU & MURID (MURID < 50%) — KEUTAMAAN INTERVENSI"
        : "⚠️ PADANAN GURU & MURID — KEUTAMAAN INTERVENSI",
      reportSectionNote: "Nota: Disusun daripada peratus murid terendah dahulu bagi keutamaan tindakan susulan / intervensi, bukan kedudukan pencapaian."
    };
  }

  const roleLabel = state.activeMode === "guru" ? "GURU" : "MURID";
  let title = `📋 SENARAI SEKOLAH ${roleLabel}`;
  if (state.selectedRange === "100") {
    title = `🏆 SEKOLAH ${roleLabel} CAPAI 100%`;
  } else if (state.selectedRange === "80plus") {
    title = `🌟 SEKOLAH ${roleLabel} ≥ 80%`;
  } else if (state.selectedRange === "50to79") {
    title = `📌 SEKOLAH ${roleLabel} 50% – 79.99%`;
  } else if (state.selectedRange === "below50") {
    title = `⚠️ SEKOLAH ${roleLabel} < 50% — KEUTAMAAN INTERVENSI`;
  } else if (state.sortBy === "pct_asc") {
    title = `⚠️ SENARAI SEKOLAH ${roleLabel} — KEUTAMAAN INTERVENSI`;
  } else if (state.sortBy === "gap_desc") {
    title = `⚠️ SENARAI SEKOLAH ${roleLabel} — FOKUS BELUM AKTIF TERBESAR`;
  }

  if (state.sortBy === "pct_desc") {
    return {
      hintText: "Susunan: Peratus Tertinggi ke Terendah (Pencapaian) • Sekolah tiada data diletakkan di bawah",
      hintClass: isHighAchievement
        ? `${baseCls} border-emerald-200 bg-emerald-50 text-emerald-800`
        : `${baseCls} border-slate-200 bg-indigo-50/50 text-indigo-800`,
      orderLabel: "Peratus Tertinggi → Terendah",
      reportSectionTitle: title,
      reportSectionNote: state.selectedRange === "below50"
        ? "Nota: Semua sekolah dalam senarai ini berada di bawah 50% untuk tindakan susulan (dipaparkan tertinggi ke terendah dalam julat)."
        : ""
    };
  }
  if (state.sortBy === "gap_desc") {
    return {
      hintText: "Susunan: Bilangan Belum Aktif Terbesar dahulu — Keutamaan Intervensi Impak Tinggi • Sekolah tiada data diletakkan di bawah",
      hintClass: `${baseCls} border-amber-200 bg-amber-50 text-amber-800`,
      orderLabel: "Belum Aktif Terbesar → Terkecil",
      reportSectionTitle: title,
      reportSectionNote: "Nota: Disusun mengikut bilangan pengguna belum aktif tertinggi dahulu bagi memfokuskan tindakan susulan berimpak besar."
    };
  }
  if (state.sortBy === "name_asc") {
    return {
      hintText: "Susunan: Abjad Nama Sekolah (A–Z)",
      hintClass: `${baseCls} border-slate-200 bg-slate-100 text-slate-700`,
      orderLabel: "Abjad Nama Sekolah (A–Z)",
      reportSectionTitle: `${title} (A–Z)`,
      reportSectionNote: ""
    };
  }
  if (isHighAchievement) {
    return {
      hintText: "Susunan: Peratus Terendah ke Tertinggi dalam julat pencapaian terpilih • Sekolah tiada data diletakkan di bawah",
      hintClass: `${baseCls} border-emerald-200 bg-emerald-50 text-emerald-800`,
      orderLabel: "Dalam Julat Pencapaian: Terendah → Tertinggi",
      reportSectionTitle: title,
      reportSectionNote: ""
    };
  }
  return {
    hintText: "Susunan: Peratus Terendah ke Tertinggi — Keutamaan Intervensi (bukan kedudukan pencapaian) • Sekolah tiada data diletakkan di bawah",
    hintClass: `${baseCls} border-rose-200 bg-rose-50 text-rose-800`,
    orderLabel: "Keutamaan Intervensi: Terendah → Tertinggi",
    reportSectionTitle: title,
    reportSectionNote: "Nota: Disusun daripada peratus terendah dahulu bagi keutamaan tindakan susulan / intervensi, bukan kedudukan pencapaian."
  };
}

function renderSortHint() {
  if (!els.sortHint) return;
  const ctx = getSortContextMeta();
  els.sortHint.className = ctx.hintClass;
  els.sortHint.textContent = ctx.hintText;
}

function matchesRangeCompare(row, range) {
  if (!range) return true;
  if (range === "gap30") {
    return row.diff !== null && row.diff >= 30;
  }
  if (row.muridPct === null) return false;
  if (range === "100") return row.guruPct !== null && row.muridPct >= 100 && row.guruPct >= 100;
  if (range === "80plus") return row.muridPct >= 80;
  if (range === "50to79") return row.muridPct >= 50 && row.muridPct < 80;
  if (range === "below50") return row.muridPct < 50;
  return true;
}

function filterAndSortSchools() {
  const q = state.searchQuery.trim().toLowerCase();
  const source = state.activeMode === "compare"
    ? state.compareRows
    : (state.activeMode === "guru" ? state.guruRows : state.muridRows);

  const filtered = source.filter((row) => {
    if (state.selectedPpd && row.ppd !== state.selectedPpd) return false;
    if (q) {
      const mKod = row.kodsekolah.toLowerCase().includes(q);
      const mName = row.nama_sekolah.toLowerCase().includes(q);
      if (!mKod && !mName) return false;
    }
    if (state.activeMode === "compare") {
      return matchesRangeCompare(row, state.selectedRange);
    }
    return matchesRangeSingle(row, state.selectedRange);
  });

  if (state.activeMode === "compare") {
    filtered.sort((a, b) => {
      if (state.sortBy === "pct_desc") {
        const aHas = a.muridPct !== null;
        const bHas = b.muridPct !== null;
        if (aHas !== bHas) return aHas ? -1 : 1;
        if (aHas && b.muridPct !== a.muridPct) return b.muridPct - a.muridPct;
        return a.nama_sekolah.localeCompare(b.nama_sekolah);
      }
      if (state.sortBy === "gap_desc") {
        const aHas = a.diff !== null;
        const bHas = b.diff !== null;
        if (aHas !== bHas) return aHas ? -1 : 1;
        if (aHas && b.diff !== a.diff) return b.diff - a.diff;
        if (b.muridGap !== a.muridGap) return b.muridGap - a.muridGap;
        return a.nama_sekolah.localeCompare(b.nama_sekolah);
      }
      if (state.sortBy === "name_asc") {
        return a.nama_sekolah.localeCompare(b.nama_sekolah);
      }
      const aHas = a.muridPct !== null;
      const bHas = b.muridPct !== null;
      if (aHas !== bHas) return aHas ? -1 : 1;
      if (aHas && a.muridPct !== b.muridPct) return a.muridPct - b.muridPct;
      if (b.muridGap !== a.muridGap) return b.muridGap - a.muridGap;
      return a.nama_sekolah.localeCompare(b.nama_sekolah);
    });
  } else {
    filtered.sort((a, b) => {
      if (state.sortBy === "name_asc") {
        return a.nama_sekolah.localeCompare(b.nama_sekolah);
      }
      const aHasData = a.total_pengguna > 0;
      const bHasData = b.total_pengguna > 0;
      if (aHasData !== bHasData) return aHasData ? -1 : 1;
      if (state.sortBy === "pct_desc") {
        if (b.pct !== a.pct) return b.pct - a.pct;
        if (b.total_pengguna !== a.total_pengguna) return b.total_pengguna - a.total_pengguna;
        return a.nama_sekolah.localeCompare(b.nama_sekolah);
      }
      if (state.sortBy === "gap_desc") {
        if (b.belum_aktif !== a.belum_aktif) return b.belum_aktif - a.belum_aktif;
        if (a.pct !== b.pct) return a.pct - b.pct;
        return a.nama_sekolah.localeCompare(b.nama_sekolah);
      }
      if (a.pct !== b.pct) return a.pct - b.pct;
      if (b.belum_aktif !== a.belum_aktif) return b.belum_aktif - a.belum_aktif;
      return a.nama_sekolah.localeCompare(b.nama_sekolah);
    });
  }

  state.filteredRows = filtered;
}

function getCompareBadge(row) {
  if (row.muridPct === null || row.guruPct === null) {
    return {
      label: "Data Sebahagian",
      className: "px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200"
    };
  }
  if (row.muridPct >= 100 && row.guruPct >= 100) {
    return {
      label: "Kedua-dua 100%",
      className: "px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"
    };
  }
  if (row.guruPct >= 80 && row.muridPct < 50) {
    return {
      label: "Murid Perlu Fokus",
      className: "px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200"
    };
  }
  if (row.diff !== null && row.diff >= 30) {
    return {
      label: "Jurang Besar",
      className: "px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200"
    };
  }
  return {
    label: "Seimbang / Baik",
    className: "px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200"
  };
}

function renderPagination(totalRecords) {
  if (!els.paginationInfo || !els.btnPrev || !els.btnNext || !els.pageIndicator) return;
  if (totalRecords === 0) {
    els.paginationInfo.textContent = "Tiada sekolah";
    els.pageIndicator.textContent = "0";
    els.btnPrev.disabled = true;
    els.btnNext.disabled = true;
    return;
  }

  const totalPages = Math.ceil(totalRecords / state.pageSize);
  const start = (state.currentPage - 1) * state.pageSize + 1;
  const end = Math.min(state.currentPage * state.pageSize, totalRecords);

  els.paginationInfo.textContent = `Memaparkan ${start} - ${end} daripada ${formatNumber(totalRecords)} sekolah`;
  els.pageIndicator.textContent = `${state.currentPage} / ${totalPages}`;
  els.btnPrev.disabled = state.currentPage <= 1;
  els.btnNext.disabled = state.currentPage >= totalPages;
}

function renderSchoolsTable() {
  if (!els.tableBody || !els.tableCount) return;
  renderSchoolTableHeader();
  clearElement(els.tableBody);

  const totalRecords = state.filteredRows.length;
  const modeLabel = state.activeMode === "compare"
    ? "padanan sekolah"
    : (state.activeMode === "guru" ? "sekolah (Guru)" : "sekolah (Murid)");
  els.tableCount.textContent = `Menjumpai ${formatNumber(totalRecords)} ${modeLabel}`;

  if (totalRecords === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.setAttribute("colspan", "8");
    td.className = "py-10 text-center text-sm text-slate-400";
    td.textContent = "Tiada padanan sekolah untuk kriteria tapisan semasa.";
    tr.appendChild(td);
    els.tableBody.appendChild(tr);
    renderPagination(0);
    return;
  }

  const totalPages = Math.ceil(totalRecords / state.pageSize);
  if (state.currentPage > totalPages) state.currentPage = totalPages;
  if (state.currentPage < 1) state.currentPage = 1;

  const startIdx = (state.currentPage - 1) * state.pageSize;
  const endIdx = Math.min(startIdx + state.pageSize, totalRecords);
  const pageRows = state.filteredRows.slice(startIdx, endIdx);
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < pageRows.length; i++) {
    const row = pageRows[i];
    const tr = document.createElement("tr");
    tr.className = "hover:bg-slate-50 transition-colors border-b border-slate-100";

    const tdBil = document.createElement("td");
    tdBil.className = "py-3 px-4 text-center text-xs font-medium text-slate-500";
    tdBil.textContent = String(startIdx + i + 1);

    const tdKod = document.createElement("td");
    tdKod.className = "py-3 px-4 whitespace-nowrap";
    const kodBadge = document.createElement("span");
    kodBadge.className = "px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200";
    kodBadge.textContent = row.kodsekolah;
    tdKod.appendChild(kodBadge);

    const tdName = document.createElement("td");
    tdName.className = "py-3 px-4 text-xs sm:text-sm font-medium text-slate-800 min-w-[200px]";
    tdName.textContent = row.nama_sekolah;

    const tdPpd = document.createElement("td");
    tdPpd.className = "py-3 px-4 whitespace-nowrap";
    const ppdBadge = document.createElement("span");
    ppdBadge.className = "px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-100";
    ppdBadge.textContent = row.ppd;
    tdPpd.appendChild(ppdBadge);

    tr.appendChild(tdBil);
    tr.appendChild(tdKod);
    tr.appendChild(tdName);
    tr.appendChild(tdPpd);

    if (state.activeMode === "compare") {
      const tdMurid = document.createElement("td");
      tdMurid.className = "py-3 px-4 text-right whitespace-nowrap";
      if (row.murid && row.murid.total_pengguna > 0) {
        const mTone = getToneClasses(row.murid.pct);
        const mPct = document.createElement("div");
        mPct.className = `text-xs font-bold ${mTone.text}`;
        mPct.textContent = formatPercent(row.murid.pct);
        const mSub = document.createElement("div");
        mSub.className = "text-[11px] text-slate-500";
        mSub.textContent = `${formatNumber(row.murid.pengguna_aktif)}/${formatNumber(row.murid.total_pengguna)}`;
        tdMurid.appendChild(mPct);
        tdMurid.appendChild(mSub);
      } else {
        tdMurid.className = "py-3 px-4 text-right text-xs text-slate-400";
        tdMurid.textContent = "-";
      }

      const tdGuru = document.createElement("td");
      tdGuru.className = "py-3 px-4 text-right whitespace-nowrap";
      if (row.guru && row.guru.total_pengguna > 0) {
        const gTone = getToneClasses(row.guru.pct);
        const gPct = document.createElement("div");
        gPct.className = `text-xs font-bold ${gTone.text}`;
        gPct.textContent = formatPercent(row.guru.pct);
        const gSub = document.createElement("div");
        gSub.className = "text-[11px] text-slate-500";
        gSub.textContent = `${formatNumber(row.guru.pengguna_aktif)}/${formatNumber(row.guru.total_pengguna)}`;
        tdGuru.appendChild(gPct);
        tdGuru.appendChild(gSub);
      } else {
        tdGuru.className = "py-3 px-4 text-right text-xs text-slate-400";
        tdGuru.textContent = "-";
      }

      const tdDiff = document.createElement("td");
      tdDiff.className = "py-3 px-4 text-right text-xs font-bold whitespace-nowrap";
      if (row.diff !== null) {
        tdDiff.classList.add(row.diff >= 30 ? "text-amber-700" : "text-slate-700");
        tdDiff.textContent = `${row.diff >= 0 ? "+" : ""}${row.diff.toFixed(2)}%`;
      } else {
        tdDiff.classList.add("text-slate-400");
        tdDiff.textContent = "-";
      }

      const tdStatus = document.createElement("td");
      tdStatus.className = "py-3 px-4 text-center whitespace-nowrap";
      const badgeInfo = getCompareBadge(row);
      const badgeEl = document.createElement("span");
      badgeEl.className = badgeInfo.className;
      badgeEl.textContent = badgeInfo.label;
      tdStatus.appendChild(badgeEl);

      tr.appendChild(tdMurid);
      tr.appendChild(tdGuru);
      tr.appendChild(tdDiff);
      tr.appendChild(tdStatus);
    } else {
      const hasData = row.total_pengguna > 0;
      const tone = hasData
        ? getToneClasses(row.pct)
        : {
          text: "text-slate-600",
          bg: "bg-slate-100",
          border: "border-slate-200",
          bar: "bg-slate-300"
        };

      const tdAct = document.createElement("td");
      tdAct.className = "py-3 px-4 text-right text-xs font-semibold text-slate-800 whitespace-nowrap";
      tdAct.textContent = formatNumber(row.pengguna_aktif);

      const tdTot = document.createElement("td");
      tdTot.className = "py-3 px-4 text-right text-xs text-slate-600 whitespace-nowrap";
      tdTot.textContent = formatNumber(row.total_pengguna);

      const tdGap = document.createElement("td");
      tdGap.className = !hasData
        ? "py-3 px-4 text-right text-xs font-medium text-slate-400 whitespace-nowrap"
        : (row.belum_aktif > 0
          ? "py-3 px-4 text-right text-xs font-semibold text-rose-600 whitespace-nowrap"
          : "py-3 px-4 text-right text-xs font-semibold text-emerald-600 whitespace-nowrap");
      tdGap.textContent = formatNumber(row.belum_aktif);

      const tdPct = document.createElement("td");
      tdPct.className = "py-3 px-4 align-middle whitespace-nowrap";

      const pctRow = document.createElement("div");
      pctRow.className = "flex items-center justify-end gap-2";

      const pctChip = document.createElement("span");
      pctChip.className = `px-2 py-0.5 rounded-full text-xs font-bold border ${tone.bg} ${tone.text} ${tone.border}`;
      pctChip.textContent = hasData ? formatPercent(row.pct) : "Tiada Data";
      pctRow.appendChild(pctChip);

      const track = document.createElement("div");
      track.className = "mt-1 w-full h-1.5 rounded-full bg-slate-100 overflow-hidden";
      const fill = document.createElement("div");
      fill.className = `h-full rounded-full ${tone.bar}`;
      fill.style.width = hasData ? `${Math.max(0, Math.min(100, row.pct)).toFixed(2)}%` : "0%";
      track.appendChild(fill);

      tdPct.appendChild(pctRow);
      tdPct.appendChild(track);

      tr.appendChild(tdAct);
      tr.appendChild(tdTot);
      tr.appendChild(tdGap);
      tr.appendChild(tdPct);
    }

    fragment.appendChild(tr);
  }

  els.tableBody.appendChild(fragment);
  renderPagination(totalRecords);
}

function recomputeAndRender() {
  const hasAnyData = state.rawMurid.length > 0 || state.rawGuru.length > 0;

  if (els.emptyState && els.content) {
    if (hasAnyData) {
      els.emptyState.classList.add("hidden");
      els.content.classList.remove("hidden");
    } else {
      els.emptyState.classList.remove("hidden");
      els.content.classList.add("hidden");
    }
  }

  updateMetaAndWarnings();
  if (!hasAnyData) return;

  state.muridRows = aggregateSchools(state.rawMurid, state.selectedRuang, state.selectedLevel);
  state.guruRows = aggregateSchools(state.rawGuru, state.selectedRuang, state.selectedLevel);
  state.compareRows = buildCompareRows(state.muridRows, state.guruRows);
  state.ppdBreakdown = buildPpdBreakdown(state.muridRows, state.guruRows);

  updateSubTabButtons();
  renderScorecards();
  renderPpdBreakdown();
  filterAndSortSchools();
  renderSortHint();
  renderSchoolsTable();
}

function applyPpdSelection(ppd, dispatchExternal) {
  const normalized = String(ppd || "").trim().toUpperCase();
  const valid = !normalized || state.allPpds.includes(normalized) ? normalized : "";
  state.selectedPpd = valid;
  if (els.filterPpd && els.filterPpd.value !== valid) {
    els.filterPpd.value = valid;
  }
  state.currentPage = 1;
  recomputeAndRender();

  if (dispatchExternal) {
    window.dispatchEvent(new CustomEvent(EVENT_PPD_CHANGE, {
      detail: { ppd: valid }
    }));
  }
}

function formatSchoolLine(row, index, includePpd) {
  const ppdTag = includePpd ? ` [${row.ppd}]` : "";
  if (state.activeMode === "compare") {
    const mTxt = row.muridPct !== null ? formatPercent(row.muridPct) : "Tiada Data";
    const gTxt = row.guruPct !== null ? formatPercent(row.guruPct) : "Tiada Data";
    const diffTxt = row.diff !== null ? `${row.diff >= 0 ? "+" : ""}${row.diff.toFixed(2)}%` : "-";
    const statusLabel = getCompareBadge(row).label;
    return `${index + 1}. ${row.kodsekolah} – ${row.nama_sekolah}${ppdTag} | M: ${mTxt} | G: ${gTxt} | Beza: ${diffTxt} (${statusLabel})`;
  }
  if (row.total_pengguna > 0) {
    return `${index + 1}. ${row.kodsekolah} – ${row.nama_sekolah}${ppdTag} | ${formatPercent(row.pct)} (${formatNumber(row.pengguna_aktif)}/${formatNumber(row.total_pengguna)}, belum: ${formatNumber(row.belum_aktif)})`;
  }
  return `${index + 1}. ${row.kodsekolah} – ${row.nama_sekolah}${ppdTag} | Tiada Data (0/0)`;
}

async function copySummaryReport() {
  if (state.muridRows.length === 0 && state.guruRows.length === 0) {
    showToast("Tiada data rumusan untuk disalin.", "info");
    return;
  }

  const scope = state.selectedPpd || "JPN MELAKA";
  const includePpd = !state.selectedPpd;
  const levelLabel = state.selectedLevel === "rendah"
    ? "Sekolah Rendah"
    : (state.selectedLevel === "menengah" ? "Sekolah Menengah" : "Semua Sekolah");
  const modeLabel = state.activeMode === "compare"
    ? "Padanan Jurang (Guru & Murid)"
    : (state.activeMode === "guru" ? "Guru" : "Murid");
  const ctx = getSortContextMeta();

  const inScope = (rows) => (state.selectedPpd ? rows.filter((r) => r.ppd === state.selectedPpd) : rows);
  const mSum = summarizeGroup(inScope(state.muridRows));
  const gSum = summarizeGroup(inScope(state.guruRows));

  const lines = [];
  lines.push(`📊 RUMUSAN PENGGUNAAN AI TOOLS — ${scope}`);
  lines.push(`🏫 Peringkat: ${levelLabel}`);
  if (state.selectedRuang || state.allRuang.length > 0) {
    lines.push(`🧩 Ruang: ${state.selectedRuang || state.allRuang.join(", ")}`);
  }
  lines.push(`📑 Paparan Jadual: ${modeLabel} | Julat: ${getRangeLabel(state.selectedRange)}`);
  if (state.searchQuery.trim()) {
    lines.push(`🔎 Carian: ${state.searchQuery.trim()}`);
  }
  lines.push(`↕️ Susunan: ${ctx.orderLabel}`);
  const ts = state.meta ? formatUpdatedAt(state.meta.updated_at) : "";
  if (ts) {
    lines.push(`🕒 Kemaskini: ${ts}`);
  }
  lines.push("━━━━━━━━━━━━━━━━━━");
  lines.push(`👨‍🎓 MURID: ${formatPercent(mSum.pct)} (${formatNumber(mSum.active)} / ${formatNumber(mSum.total)})`);
  lines.push(`• Belum Aktif: ${formatNumber(mSum.gap)} | Capai 100%: ${formatNumber(mSum.fullCount)}/${formatNumber(mSum.schools)} | <50%: ${formatNumber(mSum.lowCount)}`);
  lines.push(`👩‍🏫 GURU: ${formatPercent(gSum.pct)} (${formatNumber(gSum.active)} / ${formatNumber(gSum.total)})`);
  lines.push(`• Belum Aktif: ${formatNumber(gSum.gap)} | Capai 100%: ${formatNumber(gSum.fullCount)}/${formatNumber(gSum.schools)} | <50%: ${formatNumber(gSum.lowCount)}`);

  if (includePpd && state.ppdBreakdown.length > 1) {
    lines.push("━━━━━━━━━━━━━━━━━━");
    lines.push("📍 PECAHAN MENGIKUT DAERAH (Tertinggi → Terendah Murid %):");
    for (let i = 0; i < state.ppdBreakdown.length; i++) {
      const b = state.ppdBreakdown[i];
      if (b.isStateTotal) continue;
      lines.push(`• ${b.label}: Murid ${formatPercent(b.murid.pct)} (${formatNumber(b.murid.active)}/${formatNumber(b.murid.total)}) | Guru ${formatPercent(b.guru.pct)} (${formatNumber(b.guru.active)}/${formatNumber(b.guru.total)})`);
    }
  }

  lines.push("━━━━━━━━━━━━━━━━━━");
  lines.push(ctx.reportSectionTitle);
  lines.push(`📌 Jumlah Dipaparkan: ${formatNumber(state.filteredRows.length)} buah sekolah`);
  if (ctx.reportSectionNote) {
    lines.push(ctx.reportSectionNote);
  }
  if (state.filteredRows.length === 0) {
    lines.push("Tiada padanan sekolah bagi kriteria tapisan semasa.");
  } else {
    for (let i = 0; i < state.filteredRows.length; i++) {
      lines.push(formatSchoolLine(state.filteredRows[i], i, includePpd));
    }
  }

  lines.push("━━━━━━━━━━━━━━━━━━");
  lines.push(`Terima kasih. ${scope}`);

  try {
    await writeToClipboard(lines.join("\n"));
    showToast(`Rumusan ${scope} bersama ${formatNumber(state.filteredRows.length)} sekolah berjaya disalin.`, "success");
  } catch (_) {
    showToast("Gagal menyalin rumusan ke papan keratan.", "error");
  }
}

async function copyFilteredSchools() {
  if (state.filteredRows.length === 0) {
    showToast("Tiada senarai sekolah untuk disalin.", "info");
    return;
  }

  const scope = state.selectedPpd || "JPN MELAKA";
  const includePpd = !state.selectedPpd;
  const ctx = getSortContextMeta();
  const levelLabel = state.selectedLevel === "rendah"
    ? "Sekolah Rendah"
    : (state.selectedLevel === "menengah" ? "Sekolah Menengah" : "Semua Sekolah");

  const lines = [];
  lines.push(`${ctx.reportSectionTitle} — ${scope}`);
  lines.push(`🏫 Peringkat: ${levelLabel} | Julat: ${getRangeLabel(state.selectedRange)}`);
  if (state.searchQuery.trim()) {
    lines.push(`🔎 Carian: ${state.searchQuery.trim()}`);
  }
  lines.push(`↕️ Susunan: ${ctx.orderLabel}`);
  lines.push(`📌 Jumlah: ${formatNumber(state.filteredRows.length)} buah sekolah`);
  if (ctx.reportSectionNote) {
    lines.push(ctx.reportSectionNote);
  }
  lines.push("━━━━━━━━━━━━━━━━━━");

  for (let i = 0; i < state.filteredRows.length; i++) {
    lines.push(formatSchoolLine(state.filteredRows[i], i, includePpd));
  }

  try {
    await writeToClipboard(lines.join("\n"));
    showToast(`Senarai ${formatNumber(state.filteredRows.length)} sekolah berjaya disalin.`, "success");
  } catch (_) {
    showToast("Gagal menyalin senarai sekolah.", "error");
  }
}

function bindEvents() {
  if (els.filterPpd) {
    els.filterPpd.addEventListener("change", () => {
      applyPpdSelection(els.filterPpd.value, true);
    });
  }

  if (els.filterRuang) {
    els.filterRuang.addEventListener("change", () => {
      state.selectedRuang = els.filterRuang.value;
      state.currentPage = 1;
      recomputeAndRender();
    });
  }

  if (els.filterLevel) {
    els.filterLevel.addEventListener("change", () => {
      state.selectedLevel = els.filterLevel.value;
      state.currentPage = 1;
      recomputeAndRender();
    });
  }

  if (els.searchInput) {
    els.searchInput.addEventListener("input", (event) => {
      const target = event.target;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      target.value = target.value.toUpperCase();
      if (start !== null && end !== null) {
        target.setSelectionRange(start, end);
      }
      window.clearTimeout(state.searchTimer);
      state.searchTimer = window.setTimeout(() => {
        state.searchQuery = target.value;
        state.currentPage = 1;
        filterAndSortSchools();
        renderSchoolsTable();
      }, 150);
    });
  }

  if (els.filterRange) {
    els.filterRange.addEventListener("change", () => {
      state.selectedRange = els.filterRange.value;
      if (state.selectedRange === "gap30" && state.activeMode !== "compare") {
        state.activeMode = "compare";
        updateSubTabButtons();
      }
      applyRecommendedSort();
      state.currentPage = 1;
      filterAndSortSchools();
      renderSortHint();
      renderSchoolsTable();
    });
  }

  if (els.sortSelect) {
    els.sortSelect.addEventListener("change", () => {
      state.sortBy = els.sortSelect.value;
      state.currentPage = 1;
      filterAndSortSchools();
      renderSortHint();
      renderSchoolsTable();
    });
  }

  const bindTab = (el, mode) => {
    if (!el) return;
    el.addEventListener("click", () => {
      if (state.activeMode === mode) return;
      state.activeMode = mode;
      if (mode !== "compare" && state.selectedRange === "gap30") {
        state.selectedRange = "";
        if (els.filterRange) els.filterRange.value = "";
      }
      applyRecommendedSort();
      state.currentPage = 1;
      updateSubTabButtons();
      filterAndSortSchools();
      renderSortHint();
      renderSchoolsTable();
    });
  };

  bindTab(els.tabMurid, "murid");
  bindTab(els.tabGuru, "guru");
  bindTab(els.tabCompare, "compare");

  if (els.btnReset) {
    els.btnReset.addEventListener("click", () => {
      state.selectedRuang = "";
      state.selectedLevel = "";
      state.searchQuery = "";
      state.selectedRange = "";
      if (els.filterRuang) els.filterRuang.value = "";
      if (els.filterLevel) els.filterLevel.value = "";
      if (els.searchInput) els.searchInput.value = "";
      if (els.filterRange) els.filterRange.value = "";
      applyRecommendedSort();
      applyPpdSelection("", true);
    });
  }

  if (els.btnCopyReport) {
    els.btnCopyReport.addEventListener("click", copySummaryReport);
  }

  if (els.btnCopySchools) {
    els.btnCopySchools.addEventListener("click", copyFilteredSchools);
  }

  if (els.btnPrev) {
    els.btnPrev.addEventListener("click", () => {
      if (state.currentPage > 1) {
        state.currentPage--;
        renderSchoolsTable();
      }
    });
  }

  if (els.btnNext) {
    els.btnNext.addEventListener("click", () => {
      const totalPages = Math.ceil(state.filteredRows.length / state.pageSize);
      if (state.currentPage < totalPages) {
        state.currentPage++;
        renderSchoolsTable();
      }
    });
  }

  window.addEventListener(EVENT_DATA, (event) => {
    if (event && event.detail) {
      setSummaryData(event.detail);
    }
  });
}

export function setSummaryData(payload) {
  const safePayload = payload && typeof payload === "object" ? payload : {};
  const rawMurid = Array.isArray(safePayload.murid) ? safePayload.murid : [];
  const rawGuru = Array.isArray(safePayload.guru) ? safePayload.guru : [];

  state.rawMurid = rawMurid.map(normalizeRecord).filter(Boolean);
  state.rawGuru = rawGuru.map(normalizeRecord).filter(Boolean);
  state.meta = safePayload.meta && typeof safePayload.meta === "object" ? safePayload.meta : null;

  populateDropdowns();
  recomputeAndRender();
}

export function setSummaryPpdFilter(ppd) {
  applyPpdSelection(ppd, false);
}

export function getSummaryState() {
  return {
    hasData: state.rawMurid.length > 0 || state.rawGuru.length > 0,
    selectedPpd: state.selectedPpd,
    selectedRuang: state.selectedRuang,
    selectedLevel: state.selectedLevel,
    activeMode: state.activeMode,
    totalMuridSchools: state.muridRows.length,
    totalGuruSchools: state.guruRows.length
  };
}

export function refreshSummaryLayout() {
  recomputeAndRender();
}

export function initAiToolsSummary() {
  if (state.initialized) return;
  bindElements();
  if (!els.section) return;
  bindEvents();
  state.initialized = true;

  if (window.__AITOOLS_PENDING_SUMMARY__) {
    const pending = window.__AITOOLS_PENDING_SUMMARY__;
    delete window.__AITOOLS_PENDING_SUMMARY__;
    setSummaryData(pending);
  } else {
    recomputeAndRender();
  }
}

window.AiToolsSummary = Object.freeze({
  setData: setSummaryData,
  setPpdFilter: setSummaryPpdFilter,
  getState: getSummaryState,
  refreshLayout: refreshSummaryLayout
});

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initAiToolsSummary, { once: true });
} else {
  initAiToolsSummary();
}