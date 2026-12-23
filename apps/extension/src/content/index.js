import { extractArticle } from '@readease/content-engine';
import { DEFAULT_LANGUAGE_CODE, MESSAGE_TYPES, STORAGE_KEYS } from '@readease/shared';
import {
  closeReader,
  isReaderOpen,
  openReader,
  updateReaderLanguage,
} from './readerView.js';

let currentLanguage = DEFAULT_LANGUAGE_CODE;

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
    onExit: () => {
      closeReader();
      applyStateAttributes(false, currentLanguage);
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
  });

  applyStateAttributes(true, targetLang);
  return {
    ok: true,
    active: true,
    ...summary,
  };
}

function deactivateReader() {
  closeReader();
  applyStateAttributes(false, currentLanguage);
  return {
    ok: true,
    active: false,
  };
}

// Keep dataset metadata synced without auto-covering pages on load.
chrome.storage.local
  .get([STORAGE_KEYS.TARGET_LANGUAGE])
  .then((settings) => {
    currentLanguage = settings?.[STORAGE_KEYS.TARGET_LANGUAGE] || DEFAULT_LANGUAGE_CODE;
    applyStateAttributes(isReaderOpen(), currentLanguage);
  })
  .catch(() => {
    // Ignore storage errors on restricted frames.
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
