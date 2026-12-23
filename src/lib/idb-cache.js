import { envReady, getEnv } from "./config.js";

const DEFAULT_CACHE_TTL_MS = 300000;
const memoryCache = new Map();

export const CACHE_KEYS = Object.freeze({
  TEACHERS: "teachers_data_cache",
  SUMMARY: "aitools_summary_cache"
});

let dbPromise = null;
let activeDbSignature = "";

async function resolveConfig() {
  await envReady;
  const cfg = getEnv();
  return {
    dbName: cfg.DB_NAME || "SchoolDashboardDB",
    dbVersion: cfg.DB_VERSION || 1,
    storeName: cfg.STORE_NAME || "teachers_data",
    ttlMs: cfg.CACHE_TTL_MS || DEFAULT_CACHE_TTL_MS
  };
}

function closePreviousDb(pendingPromise) {
  if (!pendingPromise) return;
  pendingPromise
    .then((db) => {
      if (db && typeof db.close === "function") {
        db.close();
      }
    })
    .catch(() => {});
}

async function getDB() {
  const cfg = await resolveConfig();
  const signature = `${cfg.dbName}:${cfg.dbVersion}:${cfg.storeName}`;

  if (dbPromise && activeDbSignature === signature) {
    return dbPromise;
  }

  if (dbPromise && activeDbSignature !== signature) {
    closePreviousDb(dbPromise);
    dbPromise = null;
    activeDbSignature = "";
  }

  activeDbSignature = signature;

  dbPromise = new Promise((resolve) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      dbPromise = null;
      activeDbSignature = "";
      resolve(null);
      return;
    }

    let settled = false;
    const finish = (dbInstance) => {
      if (settled) return;
      settled = true;
      if (!dbInstance && activeDbSignature === signature) {
        dbPromise = null;
        activeDbSignature = "";
      }
      resolve(dbInstance);
    };

    try {
      const request = window.indexedDB.open(cfg.dbName, cfg.dbVersion);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(cfg.storeName)) {
          db.createObjectStore(cfg.storeName, { keyPath: "key" });
        } else if (event.oldVersion > 0 && event.oldVersion < (event.newVersion || cfg.dbVersion)) {
          const tx = event.target.transaction;
          if (tx) {
            tx.objectStore(cfg.storeName).clear();
          }
        }
      };

      request.onsuccess = (event) => {
        const db = event.target.result;
        db.onversionchange = () => {
          db.close();
          if (activeDbSignature === signature) {
            dbPromise = null;
            activeDbSignature = "";
          }
        };
        db.onclose = () => {
          if (activeDbSignature === signature) {
            dbPromise = null;
            activeDbSignature = "";
          }
        };
        if (settled) {
          db.close();
          return;
        }
        finish(db);
      };

      request.onerror = () => {
        finish(null);
      };

      request.onblocked = () => {
        finish(null);
      };
    } catch {
      finish(null);
    }
  });

  return dbPromise;
}

function buildResult(record, ttlMs, dbVersion) {
  if (!record || typeof record !== "object") return null;
  if (record.dbVersion !== undefined && record.dbVersion !== dbVersion) {
    return null;
  }
  const updatedAt = Number(record.updatedAt) || 0;
  return {
    data: record.value,
    updatedAt,
    isStale: Date.now() - updatedAt > ttlMs
  };
}

export async function setCache(key, value) {
  if (typeof key !== "string" || !key) return false;

  const cfg = await resolveConfig();
  const record = {
    key,
    value,
    dbVersion: cfg.dbVersion,
    updatedAt: Date.now()
  };

  try {
    const db = await getDB();
    if (!db || !db.objectStoreNames.contains(cfg.storeName)) {
      memoryCache.set(key, record);
      return true;
    }

    return await new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      try {
        const tx = db.transaction(cfg.storeName, "readwrite");
        const store = tx.objectStore(cfg.storeName);
        store.put(record);
        tx.oncomplete = () => {
          memoryCache.delete(key);
          done(true);
        };
        tx.onerror = () => {
          memoryCache.set(key, record);
          done(false);
        };
        tx.onabort = () => {
          memoryCache.set(key, record);
          done(false);
        };
      } catch {
        memoryCache.set(key, record);
        done(false);
      }
    });
  } catch {
    memoryCache.set(key, record);
    return false;
  }
}

export async function getCache(key) {
  if (typeof key !== "string" || !key) return null;

  const cfg = await resolveConfig();

  try {
    const db = await getDB();
    let record = null;

    if (!db || !db.objectStoreNames.contains(cfg.storeName)) {
      record = memoryCache.get(key) || null;
    } else {
      record = await new Promise((resolve) => {
        let settled = false;
        const done = (value) => {
          if (settled) return;
          settled = true;
          resolve(value);
        };

        try {
          const tx = db.transaction(cfg.storeName, "readonly");
          const store = tx.objectStore(cfg.storeName);
          const req = store.get(key);
          req.onsuccess = () => done(req.result || null);
          req.onerror = () => done(memoryCache.get(key) || null);
          tx.onabort = () => done(memoryCache.get(key) || null);
        } catch {
          done(memoryCache.get(key) || null);
        }
      });
    }

    if (!record) {
      record = memoryCache.get(key) || null;
    }

    return buildResult(record, cfg.ttlMs, cfg.dbVersion);
  } catch {
    return buildResult(memoryCache.get(key) || null, cfg.ttlMs, cfg.dbVersion);
  }
}

export async function clearCache() {
  memoryCache.clear();
  try {
    const cfg = await resolveConfig();
    const db = await getDB();
    if (!db || !db.objectStoreNames.contains(cfg.storeName)) return true;

    return await new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      try {
        const tx = db.transaction(cfg.storeName, "readwrite");
        const store = tx.objectStore(cfg.storeName);
        store.clear();
        tx.oncomplete = () => done(true);
        tx.onerror = () => done(false);
        tx.onabort = () => done(false);
      } catch {
        done(false);
      }
    });
  } catch {
    return false;
  }
}

export const idbCache = Object.freeze({
  set: setCache,
  get: getCache,
  clear: clearCache
});