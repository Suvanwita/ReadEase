const DB_NAME = 'readease_personalization';
const DB_VERSION = 1;
const POSITIONS_STORE = 'reading_positions';
const HISTORY_STORE = 'reading_history';
const MAX_HISTORY_ITEMS = 50;

const memoryPositions = new Map();
const memoryHistory = new Map();
let dbPromise = null;

export function makeArticleKey(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ''));
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    const fallback = String(rawUrl || '').trim();
    return fallback ? fallback.split('?')[0].split('#')[0] : 'unknown';
  }
}

function hasIndexedDb() {
  return typeof globalThis.indexedDB !== 'undefined' && globalThis.indexedDB !== null;
}

function openDb() {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = globalThis.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(POSITIONS_STORE)) {
          db.createObjectStore(POSITIONS_STORE, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(HISTORY_STORE)) {
          db.createObjectStore(HISTORY_STORE, { keyPath: 'key' });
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

function normalizePosition(raw, key) {
  if (!raw || typeof raw !== 'object') return null;
  const sentenceIndex = Math.max(0, Math.floor(Number(raw.sentenceIndex) || 0));
  const paragraphIndex = Math.max(0, Math.floor(Number(raw.paragraphIndex) || 0));
  const totalSentences = Math.max(0, Math.floor(Number(raw.totalSentences) || 0));

  return {
    key,
    sentenceIndex,
    paragraphIndex,
    totalSentences,
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

export async function saveReadingPosition(url, position) {
  const key = makeArticleKey(url);
  const record = normalizePosition(position, key);
  if (!record) return null;

  const db = await openDb();
  if (!db) {
    memoryPositions.set(key, record);
    return record;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(POSITIONS_STORE, 'readwrite');
      tx.objectStore(POSITIONS_STORE).put(record);
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => resolve(record);
    } catch {
      resolve(record);
    }
  });
}

export async function getReadingPosition(url) {
  const key = makeArticleKey(url);
  const db = await openDb();
  if (!db) {
    return memoryPositions.get(key) || null;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(POSITIONS_STORE, 'readonly');
      const req = tx.objectStore(POSITIONS_STORE).get(key);
      req.onsuccess = () => resolve(normalizePosition(req.result, key));
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function recordReadingHistory(url, { title = '', wordCount = 0, readingMinutes = 1 } = {}) {
  const key = makeArticleKey(url);
  const entry = {
    key,
    url: key,
    title: String(title || 'Untitled article').slice(0, 160),
    wordCount: Math.max(0, Math.floor(Number(wordCount) || 0)),
    readingMinutes: Math.max(1, Math.floor(Number(readingMinutes) || 1)),
    lastOpenedAt: Date.now(),
  };

  const db = await openDb();
  if (!db) {
    memoryHistory.set(key, entry);
    if (memoryHistory.size > MAX_HISTORY_ITEMS) {
      const sorted = [...memoryHistory.values()].sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
      memoryHistory.clear();
      for (const item of sorted.slice(0, MAX_HISTORY_ITEMS)) {
        memoryHistory.set(item.key, item);
      }
    }
    return entry;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(HISTORY_STORE, 'readwrite');
      const store = tx.objectStore(HISTORY_STORE);
      store.put(entry);

      const allReq = store.getAll();
      allReq.onsuccess = () => {
        const items = Array.isArray(allReq.result) ? allReq.result : [];
        if (items.length > MAX_HISTORY_ITEMS) {
          items.sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
          for (const stale of items.slice(MAX_HISTORY_ITEMS)) {
            store.delete(stale.key);
          }
        }
      };

      tx.oncomplete = () => resolve(entry);
      tx.onerror = () => resolve(entry);
    } catch {
      resolve(entry);
    }
  });
}

export async function getReadingHistory(limit = 20) {
  const db = await openDb();
  if (!db) {
    return [...memoryHistory.values()]
      .sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
      .slice(0, limit);
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(HISTORY_STORE, 'readonly');
      const req = tx.objectStore(HISTORY_STORE).getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? req.result : [];
        items.sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
        resolve(items.slice(0, limit));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function clearReadingProgressStore() {
  memoryPositions.clear();
  memoryHistory.clear();
  const db = await openDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([POSITIONS_STORE, HISTORY_STORE], 'readwrite');
      tx.objectStore(POSITIONS_STORE).clear();
      tx.objectStore(HISTORY_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
