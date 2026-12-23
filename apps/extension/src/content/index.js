import {
  applyAdaptivePreferencesToPage,
  DEFAULT_READING_PREFERENCES,
  normalizeReadingPreferences,
} from '@readease/adaptive-reader';
import { extractArticle } from '@readease/content-engine';
import {
  InPageTranslator,
  locateMainArticleElement,
} from '@readease/translation-engine';
import {
  DEFAULT_LANGUAGE_CODE,
  LANGUAGE_BY_CODE,
  MESSAGE_TYPES,
  STORAGE_KEYS,
} from '@readease/shared';
import {
  applyReaderPreferences,
  closeReader,
  isReaderOpen,
  openReader,
  updateReaderLanguage,
} from './readerView.js';
import { showSelectionTooltip } from './selectionTooltip.js';

let currentLanguage = DEFAULT_LANGUAGE_CODE;
let currentPreferences = { ...DEFAULT_READING_PREFERENCES };

async function sendSegmentsToBackground(segments, targetLanguage) {
  const response = await chrome.runtime.sendMessage({
    type: MESSAGE_TYPES.TRANSLATE_SEGMENTS,
    payload: {
      segments,
      target_language: targetLanguage,
    },
  });

  if (!response?.ok) {
    throw new Error(response?.error || 'Translation request failed.');
  }

  return response.translatedSegments;
}

const translator = new InPageTranslator({
  translateSegments: sendSegmentsToBackground,
  batchSize: 20,
  debounceMs: 350,
});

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

function getActiveTranslationRoot(scope) {
  if (isReaderOpen()) {
    const readerHost = document.getElementById('readease-reader-host');
    const articleContainer = readerHost?.shadowRoot?.querySelector('.readease-container');
    if (articleContainer) return articleContainer;
  }

  if (scope === 'article') {
    return locateMainArticleElement(document);
  }
  return document.body;
}

function getSelectedText() {
  const readerHost = document.getElementById('readease-reader-host');
  if (readerHost?.shadowRoot?.getSelection) {
    const shadowSel = String(readerHost.shadowRoot.getSelection() || '').trim();
    if (shadowSel) return shadowSel;
  }
  return String(window.getSelection?.() || '').trim();
}

async function handleTranslateScope(scope, targetLanguage) {
  const lang = targetLanguage || currentLanguage;
  if (lang === 'eng_Latn') {
    const restored = translator.restoreOriginal();
    return { ok: true, restored: true, ...restored, ...translator.getStatus() };
  }

  const root = getActiveTranslationRoot(scope);
  if (!root) {
    return {
      ok: false,
      error:
        scope === 'article'
          ? 'Could not locate a main article section on this page.'
          : 'No webpage body available to translate.',
    };
  }

  const result = await translator.translateRoot(root, lang, scope);
  return {
    ok: true,
    ...result,
    ...translator.getStatus(),
  };
}

async function handleTranslateSelection(targetLanguage) {
  const lang = targetLanguage || currentLanguage;
  const selected = getSelectedText();
  const langLabel = LANGUAGE_BY_CODE[lang]?.label || lang;

  if (!selected) {
    return {
      ok: false,
      error: 'Highlight some text on the webpage first, then click Translate selected text.',
    };
  }

  if (lang === 'eng_Latn') {
    return {
      ok: false,
      error: 'Select Hindi (hin_Deva) or Bengali (ben_Beng) to translate selected text.',
    };
  }

  showSelectionTooltip({
    label: `ReadEase · ${langLabel}`,
    original: selected,
    loading: true,
  });

  try {
    const result = await translator.translateText(selected, lang);
    showSelectionTooltip({
      label: `ReadEase · ${langLabel}`,
      original: result.original,
      translated: result.translated,
      cached: result.cached,
    });
    return { ok: true, ...result };
  } catch (err) {
    const message = err?.message || 'Unable to translate selected text.';
    showSelectionTooltip({
      label: `ReadEase · ${langLabel}`,
      original: selected,
      error: message,
    });
    return { ok: false, error: message };
  }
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
      translator.restoreOriginal();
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

      if (nextLang === 'eng_Latn') {
        translator.restoreOriginal();
      } else {
        handleTranslateScope('article', nextLang).catch((err) => {
          showSelectionTooltip({
            label: 'ReadEase Translation',
            error: err?.message || 'Translation failed.',
          });
        });
      }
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
  translator.restoreOriginal();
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
      translation: translator.getStatus(),
    });
    return false;
  }

  if (type === MESSAGE_TYPES.GET_TRANSLATION_STATUS) {
    sendResponse({ ok: true, ...translator.getStatus() });
    return false;
  }

  if (type === MESSAGE_TYPES.TRANSLATE_PAGE) {
    handleTranslateScope('page', payload?.targetLanguage)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }

  if (type === MESSAGE_TYPES.TRANSLATE_ARTICLE) {
    handleTranslateScope('article', payload?.targetLanguage)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }

  if (type === MESSAGE_TYPES.TRANSLATE_SELECTION) {
    handleTranslateSelection(payload?.targetLanguage)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }

  if (type === MESSAGE_TYPES.RESTORE_TRANSLATION) {
    const restored = translator.restoreOriginal();
    sendResponse({ ok: true, ...restored, ...translator.getStatus() });
    return false;
  }

  return false;
});
