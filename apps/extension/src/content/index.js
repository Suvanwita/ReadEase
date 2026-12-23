import {
  applyAdaptivePreferencesToPage,
  DEFAULT_READING_PREFERENCES,
  normalizeReadingPreferences,
} from '@readease/adaptive-reader';
import { extractArticle } from '@readease/content-engine';
import { DEFAULT_LANGUAGE_CODE, MESSAGE_TYPES, STORAGE_KEYS } from '@readease/shared';
import {
  applyReaderPreferences,
  closeReader,
  isReaderOpen,
  openReader,
  updateReaderLanguage,
} from './readerView.js';

let currentLanguage = DEFAULT_LANGUAGE_CODE;
let currentPreferences = { ...DEFAULT_READING_PREFERENCES };

function syncAdaptiveState() {
  const readerOpen = isReaderOpen();
  if (readerOpen) {
    applyReaderPreferences(currentPreferences);
  }
  applyAdaptivePreferencesToPage(currentPreferences, { readerOpen });
}

function applyStateAttributes(enabled, language) {
  const root = document.documentElement;
  root.dataset.readeaseEnabled = String(Boolean(enabled));
  if (language) {
    currentLanguage = language;
    root.dataset.readeaseLanguage = language;
  }
}

function notifySettingsPatch(patch) {
  chrome.runtime
    .sendMessage({
      type: MESSAGE_TYPES.UPDATE_SETTINGS,
      payload: patch,
    })
    .catch(() => {
      // Extension context may be invalidated during reload.
    });
}

function updatePreferencesPatch(patch) {
  currentPreferences = normalizeReadingPreferences({
    ...currentPreferences,
    ...patch,
  });
  syncAdaptiveState();
  chrome.runtime
    .sendMessage({
      type: MESSAGE_TYPES.UPDATE_READING_PREFERENCES,
      payload: currentPreferences,
    })
    .catch(() => {});
}

function activateReader(language) {
  const targetLang = language || currentLanguage;
  const article = extractArticle(document, { url: window.location.href });

  if (!article) {
    applyStateAttributes(false, targetLang);
    return {
      ok: false,
      error: 'No readable article content was detected on this page.',
    };
  }

  const summary = openReader(article, {
    targetLanguage: targetLang,
    preferences: currentPreferences,
    onExit: () => {
      closeReader();
      applyStateAttributes(false, currentLanguage);
      syncAdaptiveState();
      notifySettingsPatch({ [STORAGE_KEYS.ENABLED]: false });
    },
    onOpenSettings: () => {
      chrome.runtime.sendMessage({ type: MESSAGE_TYPES.OPEN_OPTIONS }).catch(() => {});
    },
    onLanguageChange: (nextLang) => {
      currentLanguage = nextLang;
      applyStateAttributes(true, nextLang);
      notifySettingsPatch({ [STORAGE_KEYS.TARGET_LANGUAGE]: nextLang });
    },
    onPreferencesPatch: (patch) => {
      updatePreferencesPatch(patch);
    },
  });

  applyStateAttributes(true, targetLang);
  syncAdaptiveState();
  return {
    ok: true,
    active: true,
    ...summary,
  };
}

function deactivateReader() {
  closeReader();
  applyStateAttributes(false, currentLanguage);
  syncAdaptiveState();
  return {
    ok: true,
    active: false,
  };
}

// Initialize stored language and adaptive reading preferences on page load.
chrome.storage.local
  .get([STORAGE_KEYS.TARGET_LANGUAGE, STORAGE_KEYS.READING_PREFERENCES])
  .then((settings) => {
    currentLanguage = settings?.[STORAGE_KEYS.TARGET_LANGUAGE] || DEFAULT_LANGUAGE_CODE;
    currentPreferences = normalizeReadingPreferences(settings?.[STORAGE_KEYS.READING_PREFERENCES]);
    applyStateAttributes(isReaderOpen(), currentLanguage);
    syncAdaptiveState();
  })
  .catch(() => {
    // Ignore storage errors on restricted frames.
  });

// Also react immediately to storage changes from Options or Popup.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;

  if (changes[STORAGE_KEYS.READING_PREFERENCES]) {
    currentPreferences = normalizeReadingPreferences(
      changes[STORAGE_KEYS.READING_PREFERENCES].newValue
    );
    syncAdaptiveState();
  }

  if (changes[STORAGE_KEYS.TARGET_LANGUAGE]) {
    currentLanguage = changes[STORAGE_KEYS.TARGET_LANGUAGE].newValue || DEFAULT_LANGUAGE_CODE;
    updateReaderLanguage(currentLanguage);
    applyStateAttributes(isReaderOpen(), currentLanguage);
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const { type, payload } = message || {};

  if (type === MESSAGE_TYPES.TOGGLE_READER) {
    const shouldEnable = Boolean(payload?.enabled);
    const language = payload?.language || currentLanguage;
    const result = shouldEnable ? activateReader(language) : deactivateReader();
    sendResponse(result);
    return false;
  }

  if (type === MESSAGE_TYPES.SETTINGS_UPDATED) {
    const nextLang = payload?.[STORAGE_KEYS.TARGET_LANGUAGE] || currentLanguage;
    currentLanguage = nextLang;
    updateReaderLanguage(nextLang);
    applyStateAttributes(isReaderOpen(), nextLang);
    sendResponse({ ok: true, active: isReaderOpen() });
    return false;
  }

  if (type === MESSAGE_TYPES.READING_PREFERENCES_UPDATED) {
    currentPreferences = normalizeReadingPreferences(payload);
    syncAdaptiveState();
    sendResponse({ ok: true });
    return false;
  }

  if (type === MESSAGE_TYPES.GET_PAGE_STATUS) {
    sendResponse({
      ok: true,
      url: window.location.href,
      title: document.title,
      enabled: isReaderOpen(),
      language: currentLanguage,
    });
    return false;
  }

  return false;
});
