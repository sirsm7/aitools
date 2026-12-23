const DEFAULT_CONFIG = Object.freeze({
  GAS_ENDPOINT_URL: "",
  CACHE_TTL_MS: 300000,
  DB_NAME: "SchoolDashboardDB",
  DB_VERSION: 1,
  STORE_NAME: "teachers_data"
});

let currentEnv = DEFAULT_CONFIG;
let configLoaded = false;
let configError = "";

function sanitizeHttpsUrl(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" ? trimmed : "";
  } catch {
    return "";
  }
}

async function loadRuntimeConfig() {
  let resolvedConfig = { ...DEFAULT_CONFIG };
  configLoaded = false;
  configError = "";

  try {
    const response = await fetch("/api/config", {
      method: "GET",
      headers: {
        Accept: "application/json"
      },
      cache: "no-store"
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      configError = data && typeof data.error === "string"
        ? data.error
        : "Gagal memuatkan konfigurasi pelayan.";
      currentEnv = Object.freeze(resolvedConfig);
      return currentEnv;
    }

    if (data && typeof data === "object") {
      const safeGasUrl = sanitizeHttpsUrl(data.GAS_ENDPOINT_URL);
      const safeTtl = Number.isFinite(data.CACHE_TTL_MS) && data.CACHE_TTL_MS > 0
        ? data.CACHE_TTL_MS
        : DEFAULT_CONFIG.CACHE_TTL_MS;
      const safeDbName = typeof data.DB_NAME === "string" && data.DB_NAME.trim()
        ? data.DB_NAME.trim()
        : DEFAULT_CONFIG.DB_NAME;
      const safeDbVersion = Number.isInteger(data.DB_VERSION) && data.DB_VERSION > 0
        ? data.DB_VERSION
        : DEFAULT_CONFIG.DB_VERSION;
      const safeStoreName = typeof data.STORE_NAME === "string" && data.STORE_NAME.trim()
        ? data.STORE_NAME.trim()
        : DEFAULT_CONFIG.STORE_NAME;

      resolvedConfig = {
        GAS_ENDPOINT_URL: safeGasUrl,
        CACHE_TTL_MS: safeTtl,
        DB_NAME: safeDbName,
        DB_VERSION: safeDbVersion,
        STORE_NAME: safeStoreName
      };

      if (safeGasUrl) {
        configLoaded = true;
      } else {
        configError = "GAS_ENDPOINT_URL tiada atau tidak sah.";
      }
    } else {
      configError = "Format konfigurasi pelayan tidak sah.";
    }
  } catch {
    configError = "Gagal berhubung dengan /api/config.";
  }

  currentEnv = Object.freeze(resolvedConfig);
  return currentEnv;
}

export const envReady = loadRuntimeConfig();

export function getEnv() {
  return currentEnv;
}

export function isConfigReady() {
  return Boolean(configLoaded && currentEnv.GAS_ENDPOINT_URL);
}

export function getConfigError() {
  return configError;
}