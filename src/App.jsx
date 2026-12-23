import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import ThemeToggle from "./components/ThemeToggle.jsx";
import { useToast } from "./components/ToastProvider.jsx";
import { envReady, getConfigError, getEnv, isConfigReady } from "./lib/config.js";
import { CACHE_KEYS, getCache, setCache } from "./lib/idb-cache.js";
import { DEFAULT_PPDS } from "./lib/summary-engine.js";
import PemaklumanPage from "./pages/PemaklumanPage.jsx";
import SummaryPage from "./pages/SummaryPage.jsx";

const SESSION_KEY = "dashboard_session_active";

const EMPTY_SUMMARY_PAYLOAD = Object.freeze({
  murid: [],
  guru: [],
  meta: null
});

const SYNC_BADGE_CLS = Object.freeze({
  idle: "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
  syncing: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  ready: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  error: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
});

const TAB_ACTIVE_CLS = "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:bg-indigo-500";
const TAB_IDLE_CLS = "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white";

function normalizeSummary(payload) {
  const safe = payload && typeof payload === "object" ? payload : {};
  return {
    murid: Array.isArray(safe.murid) ? safe.murid : [],
    guru: Array.isArray(safe.guru) ? safe.guru : [],
    meta: safe.meta && typeof safe.meta === "object" ? safe.meta : null
  };
}

function readAndMarkSessionActive() {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) {
      return false;
    }
    const wasActive = Boolean(window.sessionStorage.getItem(SESSION_KEY));
    if (!wasActive) {
      window.sessionStorage.setItem(SESSION_KEY, "1");
    }
    return wasActive;
  } catch {
    return false;
  }
}

function SyncIndicator({ state, label }) {
  const badgeCls = SYNC_BADGE_CLS[state] || SYNC_BADGE_CLS.idle;
  const dotCls = state === "syncing"
    ? "bg-amber-500"
    : state === "ready"
      ? "bg-emerald-500"
      : state === "error"
        ? "bg-rose-500"
        : "bg-slate-400";

  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex min-h-[36px] items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${badgeCls}`}
    >
      <span className="relative flex h-2 w-2 shrink-0">
        {state === "syncing" ? (
          <span className="absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75 motion-safe:animate-ping" />
        ) : null}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${dotCls}`} />
      </span>
      <span className="whitespace-nowrap">{label}</span>
    </span>
  );
}

export function App() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState("pemakluman");
  const [selectedPpd, setSelectedPpd] = useState("");
  const [teachersData, setTeachersData] = useState([]);
  const [summaryPayload, setSummaryPayload] = useState(EMPTY_SUMMARY_PAYLOAD);
  const [syncStatus, setSyncStatus] = useState({ state: "idle", label: "Menyemak status..." });
  const [isInitializing, setIsInitializing] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);

  const isMountedRef = useRef(true);
  const teachersRef = useRef([]);
  const syncStateRef = useRef("idle");
  const isSyncingRef = useRef(false);
  const requestIdRef = useRef(0);
  const abortControllerRef = useRef(null);
  const inFlightEmailsRef = useRef(new Set());
  const forceInitialRemoteRef = useRef(null);

  useEffect(() => {
    teachersRef.current = teachersData;
  }, [teachersData]);

  useEffect(() => {
    syncStateRef.current = syncStatus.state;
  }, [syncStatus.state]);

  useEffect(() => {
    isSyncingRef.current = isSyncing;
  }, [isSyncing]);

  const updateSyncStatus = useCallback((state, label) => {
    syncStateRef.current = state;
    if (isMountedRef.current) {
      setSyncStatus({ state, label });
    }
  }, []);

  const ppdOptions = useMemo(() => {
    const set = new Set(DEFAULT_PPDS);
    const collect = (list, key) => {
      if (!Array.isArray(list)) return;
      for (let i = 0; i < list.length; i++) {
        const val = String(list[i]?.[key] || "").trim().toUpperCase();
        if (val && val !== "TIADA PPD") {
          set.add(val);
        }
      }
    };
    collect(teachersData, "ppd");
    collect(summaryPayload.murid, "ppd");
    collect(summaryPayload.guru, "ppd");
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [teachersData, summaryPayload]);

  const handlePpdChange = useCallback((nextPpd) => {
    setSelectedPpd(String(nextPpd || "").trim().toUpperCase());
  }, []);

  const handleTabSwitch = useCallback((nextTab) => {
    const normalized = nextTab === "summary" ? "summary" : "pemakluman";
    setActiveTab((prev) => {
      if (prev === normalized) return prev;
      const canTransition =
        typeof document !== "undefined" &&
        typeof document.startViewTransition === "function" &&
        (typeof window === "undefined" ||
          !window.matchMedia ||
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      if (canTransition) {
        try {
          document.startViewTransition(() => {
            setActiveTab(normalized);
          });
          return prev;
        } catch {
          return normalized;
        }
      }
      return normalized;
    });
  }, []);

  const fetchFromNetwork = useCallback(async ({ showErrorToast = true } = {}) => {
    const currentRequestId = ++requestIdRef.current;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    if (isMountedRef.current) {
      setIsSyncing(true);
    }
    isSyncingRef.current = true;
    updateSyncStatus("syncing", "Menyegerak data...");

    try {
      await envReady;
      if (controller.signal.aborted || !isMountedRef.current || currentRequestId !== requestIdRef.current) {
        return;
      }

      const env = getEnv();
      const endpoint = env.GAS_ENDPOINT_URL || "";

      if (!isConfigReady() || !endpoint) {
        updateSyncStatus("error", "URL Pelayan Tiada");
        if (showErrorToast) {
          showToast(getConfigError() || "Konfigurasi GAS_ENDPOINT_URL tidak ditemui.", "error");
        }
        return;
      }

      const response = await fetch(endpoint, {
        method: "GET",
        redirect: "follow",
        headers: {
          "Content-Type": "text/plain"
        },
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const rawText = await response.text();
      const result = JSON.parse(rawText);

      if (controller.signal.aborted || !isMountedRef.current || currentRequestId !== requestIdRef.current) {
        return;
      }

      if (result && result.status === "success" && Array.isArray(result.data)) {
        const hasSummaryPayload = Array.isArray(result.murid) || Array.isArray(result.guru);
        const nextSummary = normalizeSummary(result);

        teachersRef.current = result.data;
        setTeachersData(result.data);
        if (hasSummaryPayload) {
          setSummaryPayload(nextSummary);
        }

        await setCache(CACHE_KEYS.TEACHERS, result.data);
        if (hasSummaryPayload) {
          await setCache(CACHE_KEYS.SUMMARY, nextSummary);
        }

        if (isMountedRef.current && currentRequestId === requestIdRef.current) {
          updateSyncStatus("ready", "Terkini");
        }
      } else {
        updateSyncStatus("error", "Ralat format data");
        if (showErrorToast) {
          showToast("Gagal membaca struktur data pelayan", "error");
        }
      }
    } catch (error) {
      if (error && error.name === "AbortError") {
        return;
      }
      if (!isMountedRef.current || currentRequestId !== requestIdRef.current) {
        return;
      }

      const [cached, summaryCached] = await Promise.all([
        getCache(CACHE_KEYS.TEACHERS),
        getCache(CACHE_KEYS.SUMMARY)
      ]);

      if (!isMountedRef.current || currentRequestId !== requestIdRef.current) {
        return;
      }

      if (cached && Array.isArray(cached.data) && teachersRef.current.length === 0) {
        teachersRef.current = cached.data;
        setTeachersData(cached.data);
        if (summaryCached && summaryCached.data && typeof summaryCached.data === "object") {
          setSummaryPayload(normalizeSummary(summaryCached.data));
        }
        updateSyncStatus("ready", "Data Tempatan");
        if (showErrorToast) {
          showToast("Gagal berhubung dengan pelayan Google Sheets", "error");
        }
        return;
      }

      updateSyncStatus("error", "Luar Talian");
      if (showErrorToast) {
        showToast("Gagal berhubung dengan pelayan Google Sheets", "error");
      }
    } finally {
      if (currentRequestId === requestIdRef.current) {
        isSyncingRef.current = false;
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        if (isMountedRef.current) {
          setIsSyncing(false);
          setIsInitializing(false);
        }
      }
    }
  }, [showToast, updateSyncStatus]);

  const hydrateAndSync = useCallback(async (forceRemote = false) => {
    await envReady;
    if (!isMountedRef.current) return;

    updateSyncStatus("syncing", "Menyegerak data...");

    if (!forceRemote) {
      const [cached, summaryCached] = await Promise.all([
        getCache(CACHE_KEYS.TEACHERS),
        getCache(CACHE_KEYS.SUMMARY)
      ]);

      if (!isMountedRef.current) return;

      if (cached && Array.isArray(cached.data)) {
        teachersRef.current = cached.data;
        setTeachersData(cached.data);
        if (summaryCached && summaryCached.data && typeof summaryCached.data === "object") {
          setSummaryPayload(normalizeSummary(summaryCached.data));
        }
        setIsInitializing(false);
        updateSyncStatus("ready", "Data Tempatan");

        if (cached.isStale || !summaryCached || summaryCached.isStale) {
          fetchFromNetwork({ showErrorToast: false });
        }
        return;
      }
    }

    await fetchFromNetwork({ showErrorToast: true });
  }, [fetchFromNetwork, updateSyncStatus]);

  useEffect(() => {
    isMountedRef.current = true;
    if (forceInitialRemoteRef.current === null) {
      forceInitialRemoteRef.current = !readAndMarkSessionActive();
    }
    hydrateAndSync(forceInitialRemoteRef.current);

    return () => {
      isMountedRef.current = false;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, [hydrateAndSync]);

  useEffect(() => {
    const handleReconnectCheck = async () => {
      if (document.visibilityState === "hidden" || isSyncingRef.current) {
        return;
      }
      if (syncStateRef.current === "error") {
        fetchFromNetwork({ showErrorToast: false });
        return;
      }
      const [cached, summaryCached] = await Promise.all([
        getCache(CACHE_KEYS.TEACHERS),
        getCache(CACHE_KEYS.SUMMARY)
      ]);
      if (!isMountedRef.current || isSyncingRef.current) return;
      if (!cached || cached.isStale || !summaryCached || summaryCached.isStale) {
        fetchFromNetwork({ showErrorToast: false });
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        handleReconnectCheck();
      }
    };

    const onOnline = () => {
      if (!isSyncingRef.current) {
        fetchFromNetwork({ showErrorToast: false });
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", onOnline);
    };
  }, [fetchFromNetwork]);

  const handleToggleStatus = useCallback(async (email, nextStatus) => {
    const cleanEmail = String(email || "").trim();
    const targetKey = cleanEmail.toLowerCase();
    if (!targetKey || inFlightEmailsRef.current.has(targetKey)) {
      return false;
    }

    const currentList = teachersRef.current;
    const targetIndex = currentList.findIndex(
      (record) => String(record?.email || "").trim().toLowerCase() === targetKey
    );
    if (targetIndex === -1) {
      return false;
    }

    const previousStatus = Boolean(currentList[targetIndex].status_pemakluman);
    const nextValue = Boolean(nextStatus);
    inFlightEmailsRef.current.add(targetKey);

    const optimisticList = currentList.map((record, idx) =>
      idx === targetIndex ? { ...record, status_pemakluman: nextValue } : record
    );
    teachersRef.current = optimisticList;
    setTeachersData(optimisticList);
    await setCache(CACHE_KEYS.TEACHERS, optimisticList);

    try {
      await envReady;
      const endpoint = getEnv().GAS_ENDPOINT_URL || "";
      if (!isConfigReady() || !endpoint) {
        throw new Error(getConfigError() || "Konfigurasi GAS_ENDPOINT_URL tiada");
      }

      const response = await fetch(endpoint, {
        method: "POST",
        redirect: "follow",
        headers: {
          "Content-Type": "text/plain"
        },
        body: JSON.stringify({
          email: cleanEmail,
          status: nextValue
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const rawText = await response.text();
      const result = JSON.parse(rawText);

      if (result && result.status === "success") {
        showToast(`Status pemakluman ${cleanEmail} berjaya dikemas kini.`, "success");
        return true;
      }

      throw new Error((result && result.message) || "Ralat kemaskini");
    } catch {
      const rolledBackList = teachersRef.current.map((record) =>
        String(record?.email || "").trim().toLowerCase() === targetKey
          ? { ...record, status_pemakluman: previousStatus }
          : record
      );
      teachersRef.current = rolledBackList;
      if (isMountedRef.current) {
        setTeachersData(rolledBackList);
      }
      await setCache(CACHE_KEYS.TEACHERS, rolledBackList);
      showToast(`Gagal mengemas kini ${cleanEmail}. Tindakan dikembalikan.`, "error");
      return false;
    } finally {
      inFlightEmailsRef.current.delete(targetKey);
    }
  }, [showToast]);

  const isSummaryTab = activeTab === "summary";

  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-slate-50 text-slate-800 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/assets/icoppdag.png"
              alt="Logo PPD"
              className="h-10 w-10 shrink-0 object-contain"
            />
            <div className="min-w-0">
              <h1 className="truncate text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl">
                Papan Pemuka Semakan Ai-Tools
              </h1>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                Sistem Semakan &amp; Pengesahan Pemakluman Kepada Guru Terlibat
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <SyncIndicator state={syncStatus.state} label={syncStatus.label} />
            <button
              type="button"
              onClick={() => fetchFromNetwork({ showErrorToast: true })}
              disabled={isSyncing}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 dark:focus-visible:ring-offset-slate-900"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isSyncing ? "motion-safe:animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Muat Semula</span>
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <nav
          role="tablist"
          aria-label="Navigasi Paparan Utama"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <button
            id="tab-main-pemakluman"
            type="button"
            role="tab"
            aria-selected={!isSummaryTab}
            aria-controls="panel-pemakluman"
            onClick={() => handleTabSwitch("pemakluman")}
            className={!isSummaryTab ? TAB_ACTIVE_CLS : TAB_IDLE_CLS}
          >
            <span>Pemakluman Guru</span>
          </button>
          <button
            id="tab-main-summary"
            type="button"
            role="tab"
            aria-selected={isSummaryTab}
            aria-controls="panel-summary"
            onClick={() => handleTabSwitch("summary")}
            className={isSummaryTab ? TAB_ACTIVE_CLS : TAB_IDLE_CLS}
          >
            <span>Rumusan AI Tools (Murid &amp; Guru)</span>
          </button>
        </nav>

        <section
          id="panel-pemakluman"
          role="tabpanel"
          aria-labelledby="tab-main-pemakluman"
          hidden={isSummaryTab}
          className={isSummaryTab ? "hidden" : ""}
        >
          <PemaklumanPage
            teachersData={teachersData}
            ppdOptions={ppdOptions}
            selectedPpd={selectedPpd}
            onPpdChange={handlePpdChange}
            onToggleStatus={handleToggleStatus}
            isLoading={isInitializing}
          />
        </section>

        <section
          id="panel-summary"
          role="tabpanel"
          aria-labelledby="tab-main-summary"
          hidden={!isSummaryTab}
          className={!isSummaryTab ? "hidden" : ""}
        >
          <SummaryPage
            summaryPayload={summaryPayload}
            selectedPpd={selectedPpd}
            onPpdChange={handlePpdChange}
            isLoading={isInitializing}
          />
        </section>
      </main>

      <footer className="mt-auto border-t border-slate-200 bg-white py-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto max-w-7xl px-4 text-center text-xs text-slate-500 dark:text-slate-400 sm:px-6 lg:px-8">
          Sistem Papan Pemuka Pemakluman Sekolah &bull; Data Terhubung Google Sheets
        </div>
      </footer>
    </div>
  );
}

export default App;