import {
  applyAdaptivePreferencesToPage,
  DEFAULT_READING_PREFERENCES,
  normalizeReadingPreferences,
} from '@readease/adaptive-reader';
import { extractArticle } from '@readease/content-engine';
import { segmentParagraphsToSentences, SpeechController } from '@readease/multimodal';
import { recordReadingHistory } from '@readease/personalization';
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
  reloadReaderAudio,
  setReaderStatus,
  updateReaderLanguage,
} from './readerView.js';
import { showSelectionTooltip } from './selectionTooltip.js';
import { showUnderstandingPanel } from './understandingPanel.js';
import { showComprehensionPanel } from './comprehensionPanel.js';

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

const pageSpeech = new SpeechController();

function handleTtsControl(payload = {}) {
  const { action, rate, voiceURI, language } = payload;

  if (action === 'stop') {
    pageSpeech.stop({ keepPosition: false });
    return { ok: true, status: 'idle' };
  }

  if (typeof rate === 'number') pageSpeech.setRate(rate);
  if (language) pageSpeech.setLanguage(language);
  if (voiceURI) pageSpeech.setVoice(voiceURI);

  if (action === 'read-selection') {
    const selected = getSelectedText();
    if (!selected) {
      return { ok: false, error: 'Highlight some text on the webpage first.' };
    }
    pageSpeech.loadItems(segmentParagraphsToSentences(selected), { resetPosition: true });
    const started = pageSpeech.play(0);
    return started
      ? { ok: true, status: pageSpeech.getState().status, total: pageSpeech.items.length }
      : { ok: false, error: pageSpeech.getState().error || 'Unable to start speech.' };
  }

  if (action === 'read-article') {
    const root = getActiveTranslationRoot('article');
    const text = (root?.textContent || document.body?.textContent || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) {
      return { ok: false, error: 'No readable article text found on this page.' };
    }
    pageSpeech.loadItems(segmentParagraphsToSentences(text), { resetPosition: true });
    const started = pageSpeech.play(0);
    return started
      ? { ok: true, status: pageSpeech.getState().status, total: pageSpeech.items.length }
      : { ok: false, error: pageSpeech.getState().error || 'Unable to start speech.' };
  }

  return { ok: false, error: `Unsupported TTS action: ${action}` };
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
  if (isReaderOpen()) {
    reloadReaderAudio();
  }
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

async function handleRunUnderstanding(payload) {
  const { task, level = 'intermediate' } = payload || {};
  const titles = {
    simplify: `Simplified (${level})`,
    summarize: 'Article Summary',
    vocabulary: 'Vocabulary Assistant',
    explain: 'Contextual Explanation',
    concepts: 'Key Concepts',
  };
  const title = titles[task] || 'Content Understanding';

  const selected = getSelectedText();
  const articleEl = getActiveTranslationRoot('article');
  const articleText = (articleEl?.textContent || document.body?.textContent || '')
    .replace(/\s+/g, ' ')
    .trim();

  let requestBody = {};
  if (task === 'explain') {
    if (!selected) {
      return { ok: false, error: 'Highlight a sentence or paragraph first to explain it.' };
    }
    requestBody = {
      text: selected,
      context: articleText ? articleText.slice(0, 1200) : null,
    };
  } else if (task === 'simplify') {
    const targetText = selected || articleText.slice(0, 2400);
    if (!targetText) {
      return { ok: false, error: 'No readable text found to simplify.' };
    }
    requestBody = { text: targetText, level };
  } else {
    const targetText = selected || articleText.slice(0, 6000);
    if (!targetText) {
      return { ok: false, error: 'No readable text found on this page.' };
    }
    requestBody = { text: targetText };
  }

  showUnderstandingPanel({ title, task, loading: true });

  const response = await chrome.runtime.sendMessage({
    type: MESSAGE_TYPES.INTELLIGENCE_REQUEST,
    payload: { task, body: requestBody },
  });

  if (!response?.ok) {
    const message = response?.error || 'Unable to process content understanding request.';
    showUnderstandingPanel({ title, task, error: message });
    return { ok: false, error: message };
  }

  showUnderstandingPanel({ title, task, data: response.data });
  return { ok: true, task };
}

async function handleOpenComprehension(payload = {}) {
  const articleEl = getActiveTranslationRoot('article');
  const articleText = (articleEl?.textContent || document.body?.textContent || '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!articleText) {
    return { ok: false, error: 'No readable article text found on this page.' };
  }

  const evaluator = (body) =>
    chrome.runtime.sendMessage({
      type: MESSAGE_TYPES.COMPREHENSION_REQUEST,
      payload: { action: 'evaluate', body },
    });

  if (payload.revisitOnly) {
    await showComprehensionPanel({
      title: 'Saved Progress',
      onEvaluate: evaluator,
      onRegenerate: () => handleOpenComprehension({ forceGenerate: true }),
    });
    return { ok: true };
  }

  await showComprehensionPanel({
    title: 'Generating Exercises',
    loading: true,
  });

  const response = await chrome.runtime.sendMessage({
    type: MESSAGE_TYPES.COMPREHENSION_REQUEST,
    payload: {
      action: 'generate',
      body: {
        text: articleText.slice(0, 6000),
        num_mcq: 2,
        num_short: 2,
      },
    },
  });

  if (!response?.ok) {
    const message = response?.error || 'Could not generate comprehension exercises.';
    await showComprehensionPanel({ title: 'Comprehension Support', error: message });
    return { ok: false, error: message };
  }

  await showComprehensionPanel({
    title: 'Check Your Understanding',
    exercises: response.data,
    onEvaluate: evaluator,
    onRegenerate: () => handleOpenComprehension({ forceGenerate: true }),
  });
  return { ok: true };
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
        reloadReaderAudio();
        setReaderStatus('');
      } else {
        const label = LANGUAGE_BY_CODE[nextLang]?.label || nextLang;
        handleTranslateScope('article', nextLang)
          .then((res) => {
            if (res?.ok) {
              setReaderStatus(`Translated into ${label} (${res.translatedCount} text nodes).`);
            } else {
              setReaderStatus(res?.error || 'Translation failed.', 'error');
            }
          })
          .catch((err) => {
            setReaderStatus(err?.message || 'Translation failed.', 'error');
          });
      }
    },
    onPreferencesPatch: (patch) => {
      updatePreferencesPatch(patch);
    },
  });

  applyStateAttributes(true, targetLang);
  syncAdaptiveState();
  recordReadingHistory(window.location.href, {
    title: summary.title,
    wordCount: summary.wordCount,
    readingMinutes: summary.readingMinutes,
  }).catch(() => {});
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

// Ensure browser speech stops cleanly when navigating away or closing the tab.
window.addEventListener('pagehide', () => {
  try {
    globalThis.speechSynthesis?.cancel();
  } catch {
    // Ignore teardown errors.
  }
});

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
    if (isReaderOpen()) {
      reloadReaderAudio();
    }
    sendResponse({ ok: true, ...restored, ...translator.getStatus() });
    return false;
  }

  if (type === MESSAGE_TYPES.RUN_UNDERSTANDING) {
    handleRunUnderstanding(payload)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }

  if (type === MESSAGE_TYPES.OPEN_COMPREHENSION) {
    handleOpenComprehension(payload)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }

  if (type === MESSAGE_TYPES.TTS_CONTROL) {
    sendResponse(handleTtsControl(payload));
    return false;
  }

  return false;
});
