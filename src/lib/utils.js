export function toSafeNumber(value) {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? value : 0;
  }
  const cleaned = String(value ?? "")
    .replace(/,/g, "")
    .replace(/%/g, "")
    .trim();
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function clampPercent(pct) {
  return Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0;
}

export function formatNumber(value) {
  return Math.round(toSafeNumber(value)).toLocaleString("ms-MY");
}

export function formatPercent(pct) {
  return `${clampPercent(pct).toFixed(2)}%`;
}

export function formatSignedPercent(value) {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe >= 0 ? "+" : ""}${safe.toFixed(2)}%`;
}

export function calcWeightedPct(active, total) {
  const safeActive = toSafeNumber(active);
  const safeTotal = toSafeNumber(total);
  if (safeTotal <= 0) return 0;
  return clampPercent((safeActive / safeTotal) * 100);
}

export function formatUpdatedAt(isoString) {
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

export function isSecondarySchool(code, name) {
  const c = String(code || "").trim().toUpperCase();
  const n = String(name || "").trim().toUpperCase();

  if (c.length >= 2) {
    const secondChar = c.charAt(1);
    const pair = c.slice(1, 3);
    if (
      secondChar === "E" ||
      secondChar === "F" ||
      pair === "RA" ||
      pair === "HA" ||
      pair === "KB" ||
      pair === "KA"
    ) {
      return true;
    }
    if (
      pair === "BA" ||
      pair === "BB" ||
      pair === "BC" ||
      pair === "BD" ||
      pair === "BE" ||
      pair === "CT"
    ) {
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

export async function writeToClipboard(text) {
  const content = String(text ?? "");
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof navigator.clipboard.writeText !== "function" ||
    (typeof window !== "undefined" && !window.isSecureContext)
  ) {
    throw new Error("Papan keratan tidak disokong pada konteks pelayar ini.");
  }
  await navigator.clipboard.writeText(content);
  return true;
}