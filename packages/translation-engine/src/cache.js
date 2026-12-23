const DB_NAME = 'readease_translation_cache';
const STORE_NAME = 'translations';
const DB_VERSION = 1;

const memoryFallback = new Map();
let dbPromise = null;

function makeCacheKey(text, targetLanguage) {
  return `${targetLanguage}::${text}`;
}

function hasIndexedDb() {
  return typeof globalThis.indexedDB !== 'undefined' && globalThis.indexedDB !== null;
}

function openCacheDb() {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = globalThis.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

/**
 * Retrieve cached translations keyed by original text and target language.
 * @returns {Promise<Map<string, string>>} Map from original text -> translated text.
 */
export async function getCachedTranslations(texts, targetLanguage) {
  const hits = new Map();
  if (!texts?.length || !targetLanguage) return hits;

  const db = await openCacheDb();
  if (!db) {
    for (const text of texts) {
      const key = makeCacheKey(text, targetLanguage);
      if (memoryFallback.has(key)) {
        hits.set(text, memoryFallback.get(key));
      }
    }
    return hits;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);

      for (const text of texts) {
        const key = makeCacheKey(text, targetLanguage);
        const req = store.get(key);
        req.onsuccess = () => {
          if (req.result?.translated) {
            hits.set(text, req.result.translated);
          }
        };
      }

      tx.oncomplete = () => resolve(hits);
      tx.onerror = () => resolve(hits);
    } catch {
      resolve(hits);
    }
  });
}

/**
 * Store newly translated pairs in IndexedDB.
 * @param {Array<{ original: string, translated: string }>} entries
 * @param {string} targetLanguage
 */
export async function setCachedTranslations(entries, targetLanguage) {
  if (!entries?.length || !targetLanguage) return;

  const db = await openCacheDb();
  if (!db) {
    for (const { original, translated } of entries) {
      if (original && translated) {
        memoryFallback.set(makeCacheKey(original, targetLanguage), translated);
      }
    }
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const updatedAt = Date.now();

      for (const { original, translated } of entries) {
        if (!original || !translated) continue;
        store.put({
          key: makeCacheKey(original, targetLanguage),
          original,
          translated,
          targetLanguage,
          updatedAt,
        });
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearTranslationCache() {
  memoryFallback.clear();
  const db = await openCacheDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
