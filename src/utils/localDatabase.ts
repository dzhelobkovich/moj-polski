import type { AppData } from "../types";
import { migrateWords } from "./wordDetails";

export interface Cache {
  revision: number;
  data: AppData;
  dirty: boolean;
}

export interface LocalRecord {
  version: string;
  cache: Cache | null;
  before?: AppData;
}

interface LegacyRecord {
  data?: AppData;
  before?: AppData;
}

const DB_NAME = "moj-polski-local";
const STORE = "snapshots";
const LEGACY_KEY = "legacy";
const OLD_DATA = "moj-polski-data-v1";
const OLD_BEFORE = "moj-polski-before-material-change";
const accountKey = (user: string) => "account:" + user;
const oldAccountKey = (user: string) => "moj-polski-cloud-" + user;

let database: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  if (!database) {
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) {
          request.result.createObjectStore(STORE);
        }
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () =>
        reject(new Error("Закрой другие вкладки приложения"));
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          database = undefined;
        };
        resolve(db);
      };
    }).catch((error) => {
      database = undefined;
      throw error;
    });
  }
  return database;
}

function readData(value: unknown): AppData {
  const data = value as AppData;
  if (!data || !Array.isArray(data.words) || !Array.isArray(data.reviews)) {
    throw new Error("Не удалось прочитать старые данные");
  }
  // Keep the entire snapshot, including grammar and all review history.
  return migrateWords(data);
}

function readCache(raw: string): Cache {
  const cache = JSON.parse(raw) as Cache;
  if (
    !cache ||
    !Number.isSafeInteger(cache.revision) ||
    cache.revision < 0 ||
    typeof cache.dirty !== "boolean"
  ) {
    throw new Error("Не удалось прочитать старую версию словаря");
  }
  return { ...cache, data: readData(cache.data) };
}

function removeIfUnchanged(key: string, raw: string | null) {
  // Never clear all localStorage: Supabase's session and preferences live there.
  if (raw !== null && localStorage.getItem(key) === raw) {
    localStorage.removeItem(key);
  }
}

export function sameSnapshot(a: unknown, b: unknown): boolean {
  // PostgreSQL JSONB can return object keys in a different order.
  function normalize(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(normalize);
    if (value && typeof value === "object") {
      const object = value as Record<string, unknown>;
      return Object.fromEntries(
        Object.keys(object)
          .sort()
          .filter((key) => object[key] !== undefined)
          .map((key) => [key, normalize(object[key])]),
      );
    }
    return value;
  }
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
}

// Migration is one atomic transaction. Old entries are removed only after it commits.
// If an older app has since written a different snapshot, keep it for manual recovery.
export async function initializeLocal(user: string): Promise<{
  record: LocalRecord | null;
  legacy: AppData | null;
  recovery: AppData | null;
}> {
  const db = await openDatabase();
  const oldKey = oldAccountKey(user);
  const oldCache = localStorage.getItem(oldKey);
  const oldData = localStorage.getItem(OLD_DATA);
  const oldBefore = localStorage.getItem(OLD_BEFORE);

  let clearCache = false;
  let clearData = false;
  let clearBefore = false;

  const result = await new Promise<{
    record: LocalRecord | null;
    legacy: AppData | null;
    recovery: AppData | null;
  }>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const accountRequest = store.get(accountKey(user));
    const legacyRequest = store.get(LEGACY_KEY);
    let accountReady = false;
    let legacyReady = false;
    let result: {
      record: LocalRecord | null;
      legacy: AppData | null;
      recovery: AppData | null;
    };
    let failure: unknown;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () =>
      reject(failure ?? tx.error ?? new Error("Миграция прервана"));

    function migrate() {
      if (!accountReady || !legacyReady) return;
      try {
        let record = (accountRequest.result as LocalRecord | undefined) ?? null;
        const legacy: LegacyRecord = legacyRequest.result ?? {};
        let recovery: AppData | null = null;
        let accountChanged = false;
        let legacyChanged = false;

        if (oldCache !== null) {
          const cache = readCache(oldCache);
          if (!record) {
            record = { version: crypto.randomUUID(), cache };
            accountChanged = true;
            clearCache = true;
          } else if (sameSnapshot(cache, record.cache)) {
            clearCache = true;
          } else {
            // Different versions must not silently overwrite each other.
            recovery = cache.data;
          }
        }
        if (oldData !== null) {
          const data = readData(JSON.parse(oldData));
          if (!legacy.data) {
            legacy.data = data;
            legacyChanged = true;
            clearData = true;
          } else if (sameSnapshot(data, legacy.data)) {
            clearData = true;
          }
        }
        if (oldBefore !== null) {
          const before = readData(JSON.parse(oldBefore));
          // The old undo key was not account-scoped. Attach it only if we
          // can associate it with the old cache for this signed-in account.
          if (record && oldCache !== null && clearCache) {
            if (!record.before) {
              record = { ...record, before, version: crypto.randomUUID() };
              accountChanged = true;
              clearBefore = true;
            } else if (sameSnapshot(before, record.before)) {
              clearBefore = true;
            }
          } else if (!legacy.before) {
            legacy.before = before;
            legacyChanged = true;
            clearBefore = true;
          } else if (sameSnapshot(before, legacy.before)) {
            clearBefore = true;
          }
        }
        if (accountChanged) store.put(record, accountKey(user));
        if (legacyChanged) store.put(legacy, LEGACY_KEY);
        result = { record, legacy: legacy.data ?? null, recovery };
      } catch (error) {
        failure = error;
        tx.abort();
      }
    }

    accountRequest.onsuccess = () => {
      accountReady = true;
      migrate();
    };
    legacyRequest.onsuccess = () => {
      legacyReady = true;
      migrate();
    };
  });

  // At this point IndexedDB has committed the migration.
  // A failure to remove a legacy key does not invalidate the new copy.
  try {
    if (clearCache) removeIfUnchanged(oldKey, oldCache);
    if (clearData) removeIfUnchanged(OLD_DATA, oldData);
    if (clearBefore) removeIfUnchanged(OLD_BEFORE, oldBefore);
  } catch {
    // The originals remain available if the browser blocks cleanup.
  }
  return result;
}

// Compare-and-set protects the local snapshot from another open tab.
// The snapshot and the previous-material version are committed together.
export async function writeLocal(
  user: string,
  record: LocalRecord,
  expectedVersion: string | null,
): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const request = store.get(accountKey(user));
    let failure: unknown;
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(failure ?? tx.error ?? new Error("Сохранение прервано"));
    request.onsuccess = () => {
      const existing = request.result as LocalRecord | undefined;
      if ((existing?.version ?? null) !== expectedVersion) {
        failure = new Error("Данные изменились в другой вкладке");
        tx.abort();
        return;
      }
      try {
        store.put(record, accountKey(user));
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
  });
}

// Useful if migration itself fails, before an editable snapshot is loaded.
export function readOldAccount(user: string): AppData | null {
  const raw = localStorage.getItem(oldAccountKey(user));
  if (raw) return readCache(raw).data;
  const legacy = localStorage.getItem(OLD_DATA);
  return legacy ? readData(JSON.parse(legacy)) : null;
}
