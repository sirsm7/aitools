import {
  toSafeNumber,
  formatNumber,
  formatPercent,
  formatSignedPercent,
  calcWeightedPct,
  formatUpdatedAt,
  isSecondarySchool
} from "./utils.js";

export const DEFAULT_PPDS = Object.freeze([
  "PPD ALOR GAJAH",
  "PPD JASIN",
  "PPD MELAKA TENGAH"
]);

export const SUMMARY_PAGE_SIZE = 30;

export function normalizeRecord(raw) {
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
  const penggunaAktif = toSafeNumber(
    raw.pengguna_aktif ?? raw["PENGGUNA AKTIF"] ?? raw.PENGGUNA_AKTIF ?? 0
  );
  const totalPengguna = toSafeNumber(
    raw.total_pengguna ?? raw["TOTAL PENGGUNA"] ?? raw.TOTAL_PENGGUNA ?? 0
  );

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

export function normalizeSummaryPayload(payload) {
  const safePayload = payload && typeof payload === "object" ? payload : {};
  const rawMurid = Array.isArray(safePayload.murid)
    ? safePayload.murid.map(normalizeRecord).filter(Boolean)
    : [];
  const rawGuru = Array.isArray(safePayload.guru)
    ? safePayload.guru.map(normalizeRecord).filter(Boolean)
    : [];
  const meta = safePayload.meta && typeof safePayload.meta === "object"
    ? safePayload.meta
    : null;

  const ppdSet = new Set(DEFAULT_PPDS);
  const ruangSet = new Set();

  const collect = (list) => {
    for (let i = 0; i < list.length; i++) {
      if (list[i].ppd) ppdSet.add(list[i].ppd);
      if (list[i].nama_ruang) ruangSet.add(list[i].nama_ruang);
    }
  };

  collect(rawMurid);
  collect(rawGuru);

  return {
    rawMurid,
    rawGuru,
    meta,
    allPpds: Array.from(ppdSet).sort((a, b) => a.localeCompare(b)),
    allRuang: Array.from(ruangSet).sort((a, b) => a.localeCompare(b))
  };
}

export function aggregateSchools(records, ruangFilter = "", levelFilter = "") {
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
        key,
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
      pct,
      nama_ruang: Array.from(item.ruangSet).join(", ")
    });
  }
  return results;
}

export function buildCompareRows(muridRows, guruRows) {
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
      muridPct,
      guruPct,
      diff,
      muridGap: entry.murid ? entry.murid.belum_aktif : 0,
      guruGap: entry.guru ? entry.guru.belum_aktif : 0
    });
  }
  return rows;
}

export function summarizeGroup(rows) {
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
    withTotalCount,
    active,
    total,
    gap: Math.max(0, total - active),
    pct: calcWeightedPct(active, total),
    fullCount,
    lowCount
  };
}

export function buildPpdBreakdown(muridRows, guruRows, allPpds = DEFAULT_PPDS) {
  const ppdSet = new Set(Array.isArray(allPpds) ? allPpds : DEFAULT_PPDS);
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

export function getToneClasses(pct, hasData = true) {
  if (!hasData) {
    return {
      text: "text-slate-600 dark:text-slate-300",
      bg: "bg-slate-100 dark:bg-slate-800",
      border: "border-slate-200 dark:border-slate-700",
      bar: "fill-slate-300 dark:fill-slate-600"
    };
  }
  if (pct >= 100) {
    return {
      text: "text-emerald-700 dark:text-emerald-300",
      bg: "bg-emerald-50 dark:bg-emerald-950/60",
      border: "border-emerald-200 dark:border-emerald-800",
      bar: "fill-emerald-500 dark:fill-emerald-400"
    };
  }
  if (pct >= 80) {
    return {
      text: "text-indigo-700 dark:text-indigo-300",
      bg: "bg-indigo-50 dark:bg-indigo-950/60",
      border: "border-indigo-200 dark:border-indigo-800",
      bar: "fill-indigo-500 dark:fill-indigo-400"
    };
  }
  if (pct >= 50) {
    return {
      text: "text-amber-700 dark:text-amber-300",
      bg: "bg-amber-50 dark:bg-amber-950/60",
      border: "border-amber-200 dark:border-amber-800",
      bar: "fill-amber-500 dark:fill-amber-400"
    };
  }
  return {
    text: "text-rose-700 dark:text-rose-300",
    bg: "bg-rose-50 dark:bg-rose-950/60",
    border: "border-rose-200 dark:border-rose-800",
    bar: "fill-rose-500 dark:fill-rose-400"
  };
}

export function buildSummaryWarnings(meta) {
  const messages = [];
  if (meta) {
    if (meta.murid_found === false) {
      messages.push("Tab 'Murid' tidak ditemui dalam Google Sheet.");
    }
    if (meta.guru_found === false) {
      messages.push("Tab 'Guru' tidak ditemui dalam Google Sheet.");
    }
  }
  return messages;
}

export function buildSummaryMetaLabel(allRuang = [], selectedRuang = "", meta = null) {
  const parts = [];
  if (allRuang.length > 0) {
    parts.push(`Ruang: ${selectedRuang || allRuang.join(", ")}`);
  }
  const ts = meta ? formatUpdatedAt(meta.updated_at) : "";
  if (ts) {
    parts.push(`Kemaskini: ${ts}`);
  }
  return parts.length > 0 ? parts.join(" • ") : "Sumber: Tab Murid & Guru";
}

export function matchesRangeSingle(row, range) {
  if (!range) return true;
  if (row.total_pengguna <= 0) return false;
  if (range === "100") return row.pengguna_aktif >= row.total_pengguna;
  if (range === "80plus") return row.pct >= 80;
  if (range === "50to79") return row.pct >= 50 && row.pct < 80;
  if (range === "below50") return row.pct < 50;
  return true;
}

export function matchesRangeCompare(row, range) {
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

export function getRangeLabel(range) {
  if (range === "100") return "Capai 100%";
  if (range === "80plus") return "80% ke atas";
  if (range === "50to79") return "50% – 79.99%";
  if (range === "below50") return "Bawah 50%";
  if (range === "gap30") return "Jurang G - M ≥ 30%";
  return "Semua Julat";
}

export function getRecommendedSort(mode, range) {
  if (range === "gap30") return "gap_desc";
  if (range === "50to79" || range === "below50") return "pct_asc";
  if (range === "100" || range === "80plus") return "pct_desc";
  if (mode === "compare") return "gap_desc";
  return "pct_desc";
}

export function getSortContextMeta(activeMode, selectedRange, sortBy) {
  const baseCls = "px-4 py-2 border-b text-xs font-medium";
  const isHighAchievement = selectedRange === "100" || selectedRange === "80plus";

  if (activeMode === "compare") {
    if (sortBy === "gap_desc") {
      const title = selectedRange === "gap30"
        ? "⚠️ PADANAN JURANG GURU & MURID (≥ 30%) — KEUTAMAAN PENYELARASAN"
        : (selectedRange === "below50"
          ? "⚠️ PADANAN GURU & MURID (MURID < 50%) — KEUTAMAAN PENYELARASAN"
          : "📊 PADANAN GURU & MURID (Jurang Terbesar → Terkecil)");
      return {
        hintText: "Susunan: Jurang Terbesar (Guru − Murid) dahulu — keutamaan penyelarasan penggunaan murid • Data sebahagian diletakkan di bawah",
        hintClass: `${baseCls} border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200`,
        orderLabel: "Jurang Terbesar (G − M) → Terkecil",
        reportSectionTitle: title,
        reportSectionNote: "Nota: Disusun daripada jurang tertinggi bagi mengenal pasti sekolah yang memerlukan penyelarasan segera, bukan kedudukan pencapaian."
      };
    }
    if (sortBy === "pct_desc") {
      const title = selectedRange === "100"
        ? "🏆 PADANAN SEKOLAH CAPAI 100% (GURU & MURID)"
        : (selectedRange === "80plus"
          ? "🌟 PADANAN GURU & MURID (MURID ≥ 80%)"
          : (selectedRange === "below50"
            ? "⚠️ PADANAN GURU & MURID (MURID < 50%) — KEUTAMAAN INTERVENSI"
            : "📊 PADANAN GURU & MURID (Peratus Murid Tertinggi → Terendah)"));
      return {
        hintText: "Susunan: Peratus Murid Tertinggi ke Terendah (Pencapaian) • Data sebahagian diletakkan di bawah",
        hintClass: isHighAchievement
          ? `${baseCls} border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200`
          : `${baseCls} border-slate-200 bg-indigo-50/50 text-indigo-800 dark:border-slate-700 dark:bg-indigo-950/40 dark:text-indigo-200`,
        orderLabel: "Peratus Murid Tertinggi → Terendah",
        reportSectionTitle: title,
        reportSectionNote: selectedRange === "below50"
          ? "Nota: Semua sekolah dalam senarai ini mempunyai peratus murid di bawah 50% bagi tindakan susulan."
          : ""
      };
    }
    if (sortBy === "name_asc") {
      return {
        hintText: "Susunan: Abjad Nama Sekolah (A–Z)",
        hintClass: `${baseCls} border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200`,
        orderLabel: "Abjad Nama Sekolah (A–Z)",
        reportSectionTitle: "📋 PADANAN GURU & MURID (Susunan Nama Sekolah A–Z)",
        reportSectionNote: ""
      };
    }
    if (isHighAchievement) {
      return {
        hintText: "Susunan: Peratus Murid Terendah ke Tertinggi dalam julat pencapaian terpilih • Data sebahagian diletakkan di bawah",
        hintClass: `${baseCls} border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200`,
        orderLabel: "Dalam Julat Pencapaian: Terendah → Tertinggi",
        reportSectionTitle: selectedRange === "100"
          ? "🏆 PADANAN SEKOLAH CAPAI 100% (GURU & MURID)"
          : "🌟 PADANAN GURU & MURID (MURID ≥ 80%)",
        reportSectionNote: ""
      };
    }
    return {
      hintText: "Susunan: Peratus Murid Terendah ke Tertinggi — Keutamaan Intervensi (bukan kedudukan pencapaian) • Data sebahagian diletakkan di bawah",
      hintClass: `${baseCls} border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200`,
      orderLabel: "Keutamaan Intervensi: Peratus Murid Terendah → Tertinggi",
      reportSectionTitle: selectedRange === "below50"
        ? "⚠️ PADANAN GURU & MURID (MURID < 50%) — KEUTAMAAN INTERVENSI"
        : "⚠️ PADANAN GURU & MURID — KEUTAMAAN INTERVENSI",
      reportSectionNote: "Nota: Disusun daripada peratus murid terendah dahulu bagi keutamaan tindakan susulan / intervensi, bukan kedudukan pencapaian."
    };
  }

  const roleLabel = activeMode === "guru" ? "GURU" : "MURID";
  let title = `📋 SENARAI SEKOLAH ${roleLabel}`;
  if (selectedRange === "100") {
    title = `🏆 SEKOLAH ${roleLabel} CAPAI 100%`;
  } else if (selectedRange === "80plus") {
    title = `🌟 SEKOLAH ${roleLabel} ≥ 80%`;
  } else if (selectedRange === "50to79") {
    title = `📌 SEKOLAH ${roleLabel} 50% – 79.99%`;
  } else if (selectedRange === "below50") {
    title = `⚠️ SEKOLAH ${roleLabel} < 50% — KEUTAMAAN INTERVENSI`;
  } else if (sortBy === "pct_asc") {
    title = `⚠️ SENARAI SEKOLAH ${roleLabel} — KEUTAMAAN INTERVENSI`;
  } else if (sortBy === "gap_desc") {
    title = `⚠️ SENARAI SEKOLAH ${roleLabel} — FOKUS BELUM AKTIF TERBESAR`;
  }

  if (sortBy === "pct_desc") {
    return {
      hintText: "Susunan: Peratus Tertinggi ke Terendah (Pencapaian) • Sekolah tiada data diletakkan di bawah",
      hintClass: isHighAchievement
        ? `${baseCls} border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200`
        : `${baseCls} border-slate-200 bg-indigo-50/50 text-indigo-800 dark:border-slate-700 dark:bg-indigo-950/40 dark:text-indigo-200`,
      orderLabel: "Peratus Tertinggi → Terendah",
      reportSectionTitle: title,
      reportSectionNote: selectedRange === "below50"
        ? "Nota: Semua sekolah dalam senarai ini berada di bawah 50% untuk tindakan susulan (dipaparkan tertinggi ke terendah dalam julat)."
        : ""
    };
  }
  if (sortBy === "gap_desc") {
    return {
      hintText: "Susunan: Bilangan Belum Aktif Terbesar dahulu — Keutamaan Intervensi Impak Tinggi • Sekolah tiada data diletakkan di bawah",
      hintClass: `${baseCls} border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200`,
      orderLabel: "Belum Aktif Terbesar → Terkecil",
      reportSectionTitle: title,
      reportSectionNote: "Nota: Disusun mengikut bilangan pengguna belum aktif tertinggi dahulu bagi memfokuskan tindakan susulan berimpak besar."
    };
  }
  if (sortBy === "name_asc") {
    return {
      hintText: "Susunan: Abjad Nama Sekolah (A–Z)",
      hintClass: `${baseCls} border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200`,
      orderLabel: "Abjad Nama Sekolah (A–Z)",
      reportSectionTitle: `${title} (A–Z)`,
      reportSectionNote: ""
    };
  }
  if (isHighAchievement) {
    return {
      hintText: "Susunan: Peratus Terendah ke Tertinggi dalam julat pencapaian terpilih • Sekolah tiada data diletakkan di bawah",
      hintClass: `${baseCls} border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200`,
      orderLabel: "Dalam Julat Pencapaian: Terendah → Tertinggi",
      reportSectionTitle: title,
      reportSectionNote: ""
    };
  }
  return {
    hintText: "Susunan: Peratus Terendah ke Tertinggi — Keutamaan Intervensi (bukan kedudukan pencapaian) • Sekolah tiada data diletakkan di bawah",
    hintClass: `${baseCls} border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200`,
    orderLabel: "Keutamaan Intervensi: Terendah → Tertinggi",
    reportSectionTitle: title,
    reportSectionNote: "Nota: Disusun daripada peratus terendah dahulu bagi keutamaan tindakan susulan / intervensi, bukan kedudukan pencapaian."
  };
}

export function filterAndSortSchools({
  activeMode = "murid",
  muridRows = [],
  guruRows = [],
  compareRows = [],
  selectedPpd = "",
  searchQuery = "",
  selectedRange = "",
  sortBy = "pct_desc"
}) {
  const ppdFilter = String(selectedPpd || "").trim().toUpperCase();
  const q = String(searchQuery || "").trim().toLowerCase();
  const source = activeMode === "compare"
    ? compareRows
    : (activeMode === "guru" ? guruRows : muridRows);

  const filtered = source.filter((row) => {
    if (ppdFilter && row.ppd !== ppdFilter) return false;
    if (q) {
      const mKod = row.kodsekolah.toLowerCase().includes(q);
      const mName = row.nama_sekolah.toLowerCase().includes(q);
      if (!mKod && !mName) return false;
    }
    if (activeMode === "compare") {
      return matchesRangeCompare(row, selectedRange);
    }
    return matchesRangeSingle(row, selectedRange);
  });

  if (activeMode === "compare") {
    filtered.sort((a, b) => {
      if (sortBy === "pct_desc") {
        const aHas = a.muridPct !== null;
        const bHas = b.muridPct !== null;
        if (aHas !== bHas) return aHas ? -1 : 1;
        if (aHas && b.muridPct !== a.muridPct) return b.muridPct - a.muridPct;
        return a.nama_sekolah.localeCompare(b.nama_sekolah);
      }
      if (sortBy === "gap_desc") {
        const aHas = a.diff !== null;
        const bHas = b.diff !== null;
        if (aHas !== bHas) return aHas ? -1 : 1;
        if (aHas && b.diff !== a.diff) return b.diff - a.diff;
        if (b.muridGap !== a.muridGap) return b.muridGap - a.muridGap;
        return a.nama_sekolah.localeCompare(b.nama_sekolah);
      }
      if (sortBy === "name_asc") {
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
      if (sortBy === "name_asc") {
        return a.nama_sekolah.localeCompare(b.nama_sekolah);
      }
      const aHasData = a.total_pengguna > 0;
      const bHasData = b.total_pengguna > 0;
      if (aHasData !== bHasData) return aHasData ? -1 : 1;
      if (sortBy === "pct_desc") {
        if (b.pct !== a.pct) return b.pct - a.pct;
        if (b.total_pengguna !== a.total_pengguna) return b.total_pengguna - a.total_pengguna;
        return a.nama_sekolah.localeCompare(b.nama_sekolah);
      }
      if (sortBy === "gap_desc") {
        if (b.belum_aktif !== a.belum_aktif) return b.belum_aktif - a.belum_aktif;
        if (a.pct !== b.pct) return a.pct - b.pct;
        return a.nama_sekolah.localeCompare(b.nama_sekolah);
      }
      if (a.pct !== b.pct) return a.pct - b.pct;
      if (b.belum_aktif !== a.belum_aktif) return b.belum_aktif - a.belum_aktif;
      return a.nama_sekolah.localeCompare(b.nama_sekolah);
    });
  }

  return filtered;
}

export function getCompareBadge(row) {
  if (row.muridPct === null || row.guruPct === null) {
    return {
      label: "Data Sebahagian",
      className: "px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
    };
  }
  if (row.muridPct >= 100 && row.guruPct >= 100) {
    return {
      label: "Kedua-dua 100%",
      className: "px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
    };
  }
  if (row.guruPct >= 80 && row.muridPct < 50) {
    return {
      label: "Murid Perlu Fokus",
      className: "px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
    };
  }
  if (row.diff !== null && row.diff >= 30) {
    return {
      label: "Jurang Besar",
      className: "px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
    };
  }
  return {
    label: "Seimbang / Baik",
    className: "px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800"
  };
}

export function formatSchoolLine(row, index, activeMode, includePpd) {
  const ppdTag = includePpd ? ` [${row.ppd}]` : "";
  if (activeMode === "compare") {
    const mTxt = row.muridPct !== null ? formatPercent(row.muridPct) : "Tiada Data";
    const gTxt = row.guruPct !== null ? formatPercent(row.guruPct) : "Tiada Data";
    const diffTxt = row.diff !== null ? formatSignedPercent(row.diff) : "-";
    const statusLabel = getCompareBadge(row).label;
    return `${index + 1}. ${row.kodsekolah} – ${row.nama_sekolah}${ppdTag} | M: ${mTxt} | G: ${gTxt} | Beza: ${diffTxt} (${statusLabel})`;
  }
  if (row.total_pengguna > 0) {
    return `${index + 1}. ${row.kodsekolah} – ${row.nama_sekolah}${ppdTag} | ${formatPercent(row.pct)} (${formatNumber(row.pengguna_aktif)}/${formatNumber(row.total_pengguna)}, belum: ${formatNumber(row.belum_aktif)})`;
  }
  return `${index + 1}. ${row.kodsekolah} – ${row.nama_sekolah}${ppdTag} | Tiada Data (0/0)`;
}

export function buildSummaryReportText({
  selectedPpd = "",
  selectedLevel = "",
  selectedRuang = "",
  allRuang = [],
  activeMode = "murid",
  selectedRange = "",
  searchQuery = "",
  sortBy = "pct_desc",
  meta = null,
  muridRows = [],
  guruRows = [],
  ppdBreakdown = [],
  filteredRows = []
}) {
  const scope = selectedPpd || "JPN MELAKA";
  const includePpd = !selectedPpd;
  const levelLabel = selectedLevel === "rendah"
    ? "Sekolah Rendah"
    : (selectedLevel === "menengah" ? "Sekolah Menengah" : "Semua Sekolah");
  const modeLabel = activeMode === "compare"
    ? "Padanan Jurang (Guru & Murid)"
    : (activeMode === "guru" ? "Guru" : "Murid");
  const ctx = getSortContextMeta(activeMode, selectedRange, sortBy);

  const inScope = (rows) => (selectedPpd ? rows.filter((r) => r.ppd === selectedPpd) : rows);
  const mSum = summarizeGroup(inScope(muridRows));
  const gSum = summarizeGroup(inScope(guruRows));

  const lines = [];
  lines.push(`📊 RUMUSAN PENGGUNAAN AI TOOLS — ${scope}`);
  lines.push(`🏫 Peringkat: ${levelLabel}`);
  if (selectedRuang || allRuang.length > 0) {
    lines.push(`🧩 Ruang: ${selectedRuang || allRuang.join(", ")}`);
  }
  lines.push(`📑 Paparan Jadual: ${modeLabel} | Julat: ${getRangeLabel(selectedRange)}`);
  if (searchQuery.trim()) {
    lines.push(`🔎 Carian: ${searchQuery.trim()}`);
  }
  lines.push(`↕️ Susunan: ${ctx.orderLabel}`);
  const ts = meta ? formatUpdatedAt(meta.updated_at) : "";
  if (ts) {
    lines.push(`🕒 Kemaskini: ${ts}`);
  }
  lines.push("━━━━━━━━━━━━━━━━━━");
  lines.push(`👨‍🎓 MURID: ${formatPercent(mSum.pct)} (${formatNumber(mSum.active)} / ${formatNumber(mSum.total)})`);
  lines.push(`• Belum Aktif: ${formatNumber(mSum.gap)} | Capai 100%: ${formatNumber(mSum.fullCount)}/${formatNumber(mSum.schools)} | <50%: ${formatNumber(mSum.lowCount)}`);
  lines.push(`👩‍🏫 GURU: ${formatPercent(gSum.pct)} (${formatNumber(gSum.active)} / ${formatNumber(gSum.total)})`);
  lines.push(`• Belum Aktif: ${formatNumber(gSum.gap)} | Capai 100%: ${formatNumber(gSum.fullCount)}/${formatNumber(gSum.schools)} | <50%: ${formatNumber(gSum.lowCount)}`);

  if (includePpd && ppdBreakdown.length > 1) {
    lines.push("━━━━━━━━━━━━━━━━━━");
    lines.push("📍 PECAHAN MENGIKUT DAERAH (Tertinggi → Terendah Murid %):");
    for (let i = 0; i < ppdBreakdown.length; i++) {
      const b = ppdBreakdown[i];
      if (b.isStateTotal) continue;
      lines.push(`• ${b.label}: Murid ${formatPercent(b.murid.pct)} (${formatNumber(b.murid.active)}/${formatNumber(b.murid.total)}) | Guru ${formatPercent(b.guru.pct)} (${formatNumber(b.guru.active)}/${formatNumber(b.guru.total)})`);
    }
  }

  lines.push("━━━━━━━━━━━━━━━━━━");
  lines.push(ctx.reportSectionTitle);
  lines.push(`📌 Jumlah Dipaparkan: ${formatNumber(filteredRows.length)} buah sekolah`);
  if (ctx.reportSectionNote) {
    lines.push(ctx.reportSectionNote);
  }
  if (filteredRows.length === 0) {
    lines.push("Tiada padanan sekolah bagi kriteria tapisan semasa.");
  } else {
    for (let i = 0; i < filteredRows.length; i++) {
      lines.push(formatSchoolLine(filteredRows[i], i, activeMode, includePpd));
    }
  }

  lines.push("━━━━━━━━━━━━━━━━━━");
  lines.push(`Terima kasih. ${scope}`);

  return lines.join("\n");
}

export function buildFilteredSchoolsText({
  selectedPpd = "",
  selectedLevel = "",
  activeMode = "murid",
  selectedRange = "",
  searchQuery = "",
  sortBy = "pct_desc",
  filteredRows = []
}) {
  const scope = selectedPpd || "JPN MELAKA";
  const includePpd = !selectedPpd;
  const ctx = getSortContextMeta(activeMode, selectedRange, sortBy);
  const levelLabel = selectedLevel === "rendah"
    ? "Sekolah Rendah"
    : (selectedLevel === "menengah" ? "Sekolah Menengah" : "Semua Sekolah");

  const lines = [];
  lines.push(`${ctx.reportSectionTitle} — ${scope}`);
  lines.push(`🏫 Peringkat: ${levelLabel} | Julat: ${getRangeLabel(selectedRange)}`);
  if (searchQuery.trim()) {
    lines.push(`🔎 Carian: ${searchQuery.trim()}`);
  }
  lines.push(`↕️ Susunan: ${ctx.orderLabel}`);
  lines.push(`📌 Jumlah: ${formatNumber(filteredRows.length)} buah sekolah`);
  if (ctx.reportSectionNote) {
    lines.push(ctx.reportSectionNote);
  }
  lines.push("━━━━━━━━━━━━━━━━━━");

  for (let i = 0; i < filteredRows.length; i++) {
    lines.push(formatSchoolLine(filteredRows[i], i, activeMode, includePpd));
  }

  return lines.join("\n");
}