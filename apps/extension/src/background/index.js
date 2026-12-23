import {
  DEFAULT_PROFILE_ID,
  DEFAULT_READING_PREFERENCES,
  normalizeReadingPreferences,
} from '@readease/adaptive-reader';
import {
  DEFAULT_AI_SERVICE_URL,
  DEFAULT_SETTINGS,
  MESSAGE_TYPES,
  STORAGE_KEYS,
} from '@readease/shared';

async function getSettings() {
  const stored = await chrome.storage.local.get(Object.values(STORAGE_KEYS));
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
  };
}

async function updateSettings(patch) {
  const allowed = {};
  for (const key of Object.values(STORAGE_KEYS)) {
    if (key in patch) {
      allowed[key] = patch[key];
    }
  }

  await chrome.storage.local.set(allowed);
  const nextSettings = await getSettings();

  // Notify the active tab's content script about the updated settings.
  try {
    const [activeTab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (activeTab?.id) {
      chrome.tabs
        .sendMessage(activeTab.id, {
          type: MESSAGE_TYPES.SETTINGS_UPDATED,
          payload: nextSettings,
        })
        .catch(() => {
          // Content script may not be injected on restricted chrome:// pages.
        });
    }
  } catch {
    // Ignore tab query errors when no active tab is available.
  }

  return nextSettings;
}

async function checkAiHealth(overrideUrl) {
  const settings = await getSettings();
  const baseUrl = (overrideUrl || settings[STORAGE_KEYS.AI_SERVICE_URL] || DEFAULT_AI_SERVICE_URL)
    .replace(/\/+$/, '');
  const endpoint = `${baseUrl}/health`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);

  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!response.ok) {
      return {
        ok: false,
        url: endpoint,
        error: `HTTP ${response.status}`,
      };
    }

    const data = await response.json();
    return {
      ok: true,
      url: endpoint,
      data,
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      ok: false,
      url: endpoint,
      error: err?.name === 'AbortError' ? 'Request timed out' : 'Service unreachable',
    };
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(Object.values(STORAGE_KEYS));
  const missing = {};

  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    if (existing[key] === undefined) {
      missing[key] = value;
    }
  }
  if (existing[STORAGE_KEYS.READING_PREFERENCES] === undefined) {
    missing[STORAGE_KEYS.READING_PREFERENCES] = DEFAULT_READING_PREFERENCES;
  }
  if (existing[STORAGE_KEYS.READING_PROFILES] === undefined) {
    missing[STORAGE_KEYS.READING_PROFILES] = [];
  }
  if (existing[STORAGE_KEYS.ACTIVE_PROFILE_ID] === undefined) {
    missing[STORAGE_KEYS.ACTIVE_PROFILE_ID] = DEFAULT_PROFILE_ID;
  }

  if (Object.keys(missing).length > 0) {
    await chrome.storage.local.set(missing);
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const { type, payload } = message || {};

  if (type === MESSAGE_TYPES.GET_SETTINGS) {
    getSettings()
      .then((settings) => sendResponse({ ok: true, settings }))
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  if (type === MESSAGE_TYPES.UPDATE_SETTINGS) {
    updateSettings(payload || {})
      .then((settings) => sendResponse({ ok: true, settings }))
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  if (type === MESSAGE_TYPES.CHECK_AI_HEALTH) {
    checkAiHealth(payload?.url)
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  if (type === MESSAGE_TYPES.OPEN_OPTIONS) {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return false;
  }

  if (type === MESSAGE_TYPES.TOGGLE_READER) {
    chrome.tabs
      .query({ active: true, currentWindow: true })
      .then(async ([activeTab]) => {
        if (!activeTab?.id) {
          sendResponse({ ok: false, error: 'No active tab found.' });
          return;
        }
        try {
          const response = await chrome.tabs.sendMessage(activeTab.id, {
            type: MESSAGE_TYPES.TOGGLE_READER,
            payload,
          });
          if (response?.ok) {
            await chrome.storage.local.set({
              [STORAGE_KEYS.ENABLED]: Boolean(response.active),
            });
          }
          sendResponse(response || { ok: false, error: 'No response from page.' });
        } catch {
          sendResponse({
            ok: false,
            error: 'Reader mode is unavailable on this page (try a regular webpage).',
          });
        }
      })
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  if (type === MESSAGE_TYPES.UPDATE_READING_PREFERENCES) {
    const normalized = normalizeReadingPreferences(payload);
    chrome.storage.local
      .set({ [STORAGE_KEYS.READING_PREFERENCES]: normalized })
      .then(async () => {
        try {
          const tabs = await chrome.tabs.query({});
          for (const tab of tabs) {
            if (!tab.id) continue;
            chrome.tabs
              .sendMessage(tab.id, {
                type: MESSAGE_TYPES.READING_PREFERENCES_UPDATED,
                payload: normalized,
              })
              .catch(() => {});
          }
        } catch {
          // Ignore tab broadcast errors.
        }
        sendResponse({ ok: true, preferences: normalized });
      })
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  if (type === MESSAGE_TYPES.GET_PAGE_STATUS) {
    chrome.tabs
      .query({ active: true, currentWindow: true })
      .then(async ([activeTab]) => {
        if (!activeTab?.id) {
          sendResponse({ ok: false, enabled: false });
          return;
        }
        try {
          const response = await chrome.tabs.sendMessage(activeTab.id, {
            type: MESSAGE_TYPES.GET_PAGE_STATUS,
          });
          sendResponse(response || { ok: false, enabled: false });
        } catch {
          sendResponse({ ok: false, enabled: false, restricted: true });
        }
      })
      .catch(() => sendResponse({ ok: false, enabled: false }));
    return true;
  }

  return false;
});
