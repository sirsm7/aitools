import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

const ToastContext = createContext(null);

const DEFAULT_DURATION_MS = 3000;
const EXIT_ANIMATION_MS = 300;
const MAX_VISIBLE_TOASTS = 4;

const TOAST_STYLES = Object.freeze({
  success: "bg-emerald-700 text-white border-emerald-800 dark:bg-emerald-800 dark:border-emerald-700",
  error: "bg-rose-700 text-white border-rose-800 dark:bg-rose-800 dark:border-rose-700",
  info: "bg-slate-800 text-white border-slate-900 dark:bg-slate-700 dark:border-slate-600"
});

function ToastIcon({ type }) {
  if (type === "error") {
    return <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  if (type === "info") {
    return <Info className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  return <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef(new Map());

  const clearToastTimers = useCallback((id) => {
    const entry = timersRef.current.get(id);
    if (!entry) return;
    if (entry.hideTimer) {
      window.clearTimeout(entry.hideTimer);
    }
    if (entry.removeTimer) {
      window.clearTimeout(entry.removeTimer);
    }
    timersRef.current.delete(id);
  }, []);

  const dismissToast = useCallback((id) => {
    const existing = timersRef.current.get(id);
    if (!existing) return;

    if (existing.hideTimer) {
      window.clearTimeout(existing.hideTimer);
      existing.hideTimer = null;
    }

    setToasts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, closing: true } : item))
    );

    if (existing.removeTimer) {
      return;
    }

    const removeTimer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
      timersRef.current.delete(id);
    }, EXIT_ANIMATION_MS);

    timersRef.current.set(id, {
      hideTimer: null,
      removeTimer
    });
  }, []);

  const showToast = useCallback(
    (message, type = "success", duration = DEFAULT_DURATION_MS) => {
      const text = typeof message === "string"
        ? message.trim()
        : String(message ?? "").trim();
      if (!text) return null;

      const normalizedType = type === "error" || type === "info" ? type : "success";
      const safeDuration = Number.isFinite(duration) && duration > 0
        ? duration
        : DEFAULT_DURATION_MS;
      const id = nextIdRef.current++;

      setToasts((prev) => {
        const nextList = [
          ...prev,
          { id, message: text, type: normalizedType, closing: false }
        ];
        return nextList.length > MAX_VISIBLE_TOASTS
          ? nextList.slice(nextList.length - MAX_VISIBLE_TOASTS)
          : nextList;
      });

      const hideTimer = window.setTimeout(() => {
        dismissToast(id);
      }, safeDuration);

      timersRef.current.set(id, {
        hideTimer,
        removeTimer: null
      });

      return id;
    },
    [dismissToast]
  );

  useEffect(() => {
    const aliveIds = new Set(toasts.map((item) => item.id));
    for (const id of Array.from(timersRef.current.keys())) {
      if (!aliveIds.has(id)) {
        clearToastTimers(id);
      }
    }
  }, [toasts, clearToastTimers]);

  useEffect(() => {
    const activeTimers = timersRef.current;
    return () => {
      for (const entry of activeTimers.values()) {
        if (entry.hideTimer) {
          window.clearTimeout(entry.hideTimer);
        }
        if (entry.removeTimer) {
          window.clearTimeout(entry.removeTimer);
        }
      }
      activeTimers.clear();
    };
  }, []);

  const contextValue = useMemo(
    () => ({
      showToast,
      dismissToast
    }),
    [showToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        aria-label="Notifikasi sistem"
        className="pointer-events-none fixed right-4 bottom-4 left-4 z-50 flex flex-col items-end gap-2 sm:left-auto sm:w-full sm:max-w-sm"
      >
        {toasts.map((toast) => {
          const isError = toast.type === "error";
          const styleCls = TOAST_STYLES[toast.type] || TOAST_STYLES.success;
          const visibilityCls = toast.closing
            ? "translate-y-1 opacity-0"
            : "translate-y-0 opacity-100";

          return (
            <div
              key={toast.id}
              role={isError ? "alert" : "status"}
              aria-live={isError ? "assertive" : "polite"}
              className={`pointer-events-auto flex w-full items-center gap-2.5 rounded-lg border px-3.5 py-2 text-xs font-semibold shadow-lg transition-all duration-300 sm:w-auto sm:min-w-[240px] sm:max-w-sm ${styleCls} ${visibilityCls}`}
            >
              <ToastIcon type={toast.type} />
              <span className="min-w-0 flex-1 break-words leading-snug">
                {toast.message}
              </span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Tutup notifikasi"
                className="-my-1.5 -mr-2 inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-1 focus-visible:ring-offset-transparent"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast mesti digunakan di dalam ToastProvider.");
  }
  return ctx;
}

export default ToastProvider;