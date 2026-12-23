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

async function requestTranslation(segments, targetLanguage) {
  const settings = await getSettings();
  const baseUrl = (settings[STORAGE_KEYS.AI_SERVICE_URL] || DEFAULT_AI_SERVICE_URL).replace(
    /\/+$/,
    ''
  );
  const endpoint = `${baseUrl}/translate`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        segments,
        target_language: targetLanguage,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const message =
        data?.detail?.message ||
        (typeof data?.detail === 'string' ? data.detail : null) ||
        `Translation service error (HTTP ${response.status}).`;
      return {
        ok: false,
        status: response.status,
        code: data?.detail?.code || 'translation_error',
        error: message,
      };
    }

    return {
      ok: true,
      translatedSegments: data?.translated_segments || [],
      targetLanguage: data?.target_language || targetLanguage,
      totalSentences: data?.total_sentences || 0,
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      ok: false,
      code: 'network_error',
      error:
        err?.name === 'AbortError'
          ? 'Translation request timed out.'
          : 'Local AI translation service is unreachable. Start FastAPI on port 8000.',
    };
  }
}

async function requestIntelligence(task, body) {
  const allowedTasks = new Set(['simplify', 'summarize', 'vocabulary', 'explain', 'concepts']);
  if (!allowedTasks.has(task)) {
    return { ok: false, error: `Unsupported understanding task: ${task}` };
  }

  const settings = await getSettings();
  const baseUrl = (settings[STORAGE_KEYS.AI_SERVICE_URL] || DEFAULT_AI_SERVICE_URL).replace(
    /\/+$/,
    ''
  );
  const endpoint = `${baseUrl}/${task}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const json = await response.json().catch(() => null);
    if (!response.ok) {
      const message =
        json?.detail?.message ||
        (typeof json?.detail === 'string' ? json.detail : null) ||
        `Understanding service error (HTTP ${response.status}).`;
      return {
        ok: false,
        status: response.status,
        code: json?.detail?.code || 'intelligence_error',
        error: message,
      };
    }

    return {
      ok: true,
      task: json?.task || task,
      data: json?.data || {},
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      ok: false,
      code: 'network_error',
      error:
        err?.name === 'AbortError'
          ? 'Understanding request timed out.'
          : 'Local AI service is unreachable. Start FastAPI on port 8000.',
    };
  }
}

async function requestComprehension(action, body) {
  const allowed = new Set(['generate', 'evaluate']);
  if (!allowed.has(action)) {
    return { ok: false, error: `Unsupported comprehension action: ${action}` };
  }

  const settings = await getSettings();
  const baseUrl = (settings[STORAGE_KEYS.AI_SERVICE_URL] || DEFAULT_AI_SERVICE_URL).replace(
    /\/+$/,
    ''
  );
  const endpoint = `${baseUrl}/comprehension/${action}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const json = await response.json().catch(() => null);
    if (!response.ok) {
      const message =
        json?.detail?.message ||
        (typeof json?.detail === 'string' ? json.detail : null) ||
        `Comprehension service error (HTTP ${response.status}).`;
      return {
        ok: false,
        status: response.status,
        code: json?.detail?.code || 'comprehension_error',
        error: message,
      };
    }

    return {
      ok: true,
      task: json?.task || action,
      data: json?.data || {},
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      ok: false,
      code: 'network_error',
      error:
        err?.name === 'AbortError'
          ? 'Comprehension request timed out.'
          : 'Local AI service is unreachable. Start FastAPI on port 8000.',
    };
  }
}

async function forwardToActiveTab(message) {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id) {
    return { ok: false, error: 'No active tab found.' };
  }
  try {
    const response = await chrome.tabs.sendMessage(activeTab.id, message);
    return response || { ok: false, error: 'No response from page.' };
  } catch {
    return {
      ok: false,
      error: 'Translation is unavailable on this page (try a regular webpage).',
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

  if (type === MESSAGE_TYPES.TRANSLATE_SEGMENTS) {
    requestTranslation(payload?.segments || [], payload?.target_language)
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  if (type === MESSAGE_TYPES.INTELLIGENCE_REQUEST) {
    requestIntelligence(payload?.task, payload?.body)
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  if (type === MESSAGE_TYPES.COMPREHENSION_REQUEST) {
    requestComprehension(payload?.action, payload?.body)
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  if (
    type === MESSAGE_TYPES.TRANSLATE_PAGE ||
    type === MESSAGE_TYPES.TRANSLATE_ARTICLE ||
    type === MESSAGE_TYPES.TRANSLATE_SELECTION ||
    type === MESSAGE_TYPES.RESTORE_TRANSLATION ||
    type === MESSAGE_TYPES.GET_TRANSLATION_STATUS ||
    type === MESSAGE_TYPES.RUN_UNDERSTANDING ||
    type === MESSAGE_TYPES.OPEN_COMPREHENSION ||
    type === MESSAGE_TYPES.TTS_CONTROL
  ) {
    forwardToActiveTab({ type, payload })
      .then((result) => sendResponse(result))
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
