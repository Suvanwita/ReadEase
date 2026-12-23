import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_LANGUAGE_CODE,
  DEFAULT_SETTINGS,
  LANGUAGE_BY_CODE,
  MESSAGE_TYPES,
  STORAGE_KEYS,
  SUPPORTED_LANGUAGES,
} from '@readease/shared';

function LogoMark() {
  return (
    <div
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-indigo-600 text-white shadow-sm"
      aria-hidden="true"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5"
      >
        <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H10a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4.5A2.5 2.5 0 0 0 2 19.5Z" />
        <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H14a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h5.5a2.5 2.5 0 0 1 2.5 2.5Z" />
      </svg>
    </div>
  );
}

export default function Popup() {
  const [enabled, setEnabled] = useState(DEFAULT_SETTINGS[STORAGE_KEYS.ENABLED]);
  const [targetLanguage, setTargetLanguage] = useState('hin_Deva');
  const [health, setHealth] = useState({ status: 'checking', detail: 'Checking...' });
  const [pageNotice, setPageNotice] = useState(null);
  const [translationStatus, setTranslationStatus] = useState({
    active: false,
    scope: null,
    targetLanguage: null,
  });
  const [translationBusy, setTranslationBusy] = useState(null); // 'page' | 'article' | 'selection' | 'restore' | null
  const [translationNotice, setTranslationNotice] = useState(null);
  const [simplifyLevel, setSimplifyLevel] = useState('intermediate');
  const [understandingBusy, setUnderstandingBusy] = useState(null);
  const [understandingNotice, setUnderstandingNotice] = useState(null);
  const [compBusy, setCompBusy] = useState(false);
  const [compNotice, setCompNotice] = useState(null);
  const [savedComp, setSavedComp] = useState(null);
  const [saving, setSaving] = useState(false);

  const checkHealth = useCallback(() => {
    setHealth({ status: 'checking', detail: 'Checking...' });
    chrome.runtime.sendMessage({ type: MESSAGE_TYPES.CHECK_AI_HEALTH }, (response) => {
      if (chrome.runtime.lastError || !response?.ok) {
        setHealth({
          status: 'offline',
          detail: response?.error || 'Offline',
        });
        return;
      }

      const modelLoaded = Boolean(response.data?.model?.model_loaded);
      setHealth({
        status: modelLoaded ? 'online' : 'degraded',
        detail: modelLoaded ? 'IndicTrans2 ready' : 'Service up (model not loaded)',
      });
    });
  }, []);

  useEffect(() => {
    chrome.runtime.sendMessage({ type: MESSAGE_TYPES.GET_SETTINGS }, (response) => {
      if (!chrome.runtime.lastError && response?.ok && response.settings) {
        const stored = response.settings[STORAGE_KEYS.TARGET_LANGUAGE] || DEFAULT_LANGUAGE_CODE;
        setTargetLanguage(stored === 'eng_Latn' ? 'hin_Deva' : stored);
      }
    });

    chrome.runtime.sendMessage({ type: MESSAGE_TYPES.GET_PAGE_STATUS }, (response) => {
      if (!chrome.runtime.lastError && response?.ok) {
        setEnabled(Boolean(response.enabled));
        if (response.translation) {
          setTranslationStatus(response.translation);
        }
        if (response.url) {
          try {
            const parsed = new URL(response.url);
            const key = `${parsed.origin}${parsed.pathname}`;
            chrome.storage.local
              .get([STORAGE_KEYS.COMPREHENSION_PROGRESS])
              .then((stored) => {
                const record = stored?.[STORAGE_KEYS.COMPREHENSION_PROGRESS]?.[key];
                if (record) setSavedComp(record);
              })
              .catch(() => {});
          } catch {
            // Ignore malformed URLs.
          }
        }
      } else {
        setEnabled(false);
      }
    });

    checkHealth();
  }, [checkHealth]);

  const handleToggle = () => {
    const next = !enabled;
    setSaving(true);
    setPageNotice(null);

    chrome.runtime.sendMessage(
      {
        type: MESSAGE_TYPES.TOGGLE_READER,
        payload: { enabled: next, language: targetLanguage },
      },
      (response) => {
        setSaving(false);
        if (chrome.runtime.lastError || !response?.ok) {
          setEnabled(false);
          setPageNotice({
            tone: 'error',
            text: response?.error || 'Unable to toggle reader mode on this page.',
          });
          return;
        }

        const isActive = Boolean(response.active);
        setEnabled(isActive);

        if (isActive) {
          setPageNotice({
            tone: 'ok',
            text: `Reader active (${response.readingMinutes} min · ${response.wordCount} words)`,
          });
        } else {
          setTranslationStatus({ active: false, scope: null, targetLanguage: null });
          setPageNotice({
            tone: 'neutral',
            text: 'Original webpage restored.',
          });
        }
      }
    );
  };

  const handleLanguageChange = (event) => {
    const nextLang = event.target.value;
    setTargetLanguage(nextLang);
    setSaving(true);

    chrome.runtime.sendMessage(
      {
        type: MESSAGE_TYPES.UPDATE_SETTINGS,
        payload: { [STORAGE_KEYS.TARGET_LANGUAGE]: nextLang },
      },
      () => {
        setSaving(false);
      }
    );
  };

  const runTranslationAction = (actionKey, messageType, payload) => {
    setTranslationBusy(actionKey);
    setTranslationNotice(null);

    chrome.runtime.sendMessage({ type: messageType, payload }, (response) => {
      setTranslationBusy(null);

      if (chrome.runtime.lastError || !response?.ok) {
        setTranslationNotice({
          tone: 'error',
          text:
            response?.error ||
            chrome.runtime.lastError?.message ||
            'Translation failed.',
        });
        return;
      }

      if (actionKey === 'restore') {
        setTranslationStatus({ active: false, scope: null, targetLanguage: null });
        setTranslationNotice({
          tone: 'neutral',
          text: `Restored original webpage (${response.restoredCount || 0} text nodes).`,
        });
        return;
      }

      if (actionKey === 'selection') {
        setTranslationNotice({
          tone: 'ok',
          text: response.cached
            ? 'Selection translated (from IndexedDB cache).'
            : 'Selection translated on page.',
        });
        return;
      }

      const langLabel = LANGUAGE_BY_CODE[response.targetLanguage]?.label || response.targetLanguage;
      setTranslationStatus({
        active: Boolean(response.active),
        scope: response.scope,
        targetLanguage: response.targetLanguage,
      });

      const cacheNote = response.cacheHits > 0 ? ` · ${response.cacheHits} cached` : '';
      setTranslationNotice({
        tone: 'ok',
        text: `Translated ${response.translatedCount} nodes to ${langLabel}${cacheNote}.`,
      });
    });
  };

  const runUnderstanding = (task) => {
    setUnderstandingBusy(task);
    setUnderstandingNotice(null);

    chrome.runtime.sendMessage(
      {
        type: MESSAGE_TYPES.RUN_UNDERSTANDING,
        payload: { task, level: simplifyLevel },
      },
      (response) => {
        setUnderstandingBusy(null);
        if (chrome.runtime.lastError || !response?.ok) {
          setUnderstandingNotice({
            tone: 'error',
            text:
              response?.error ||
              chrome.runtime.lastError?.message ||
              'Unable to run understanding task.',
          });
          return;
        }
        setUnderstandingNotice({
          tone: 'ok',
          text: `Opened ${task} panel on page.`,
        });
      }
    );
  };

  const openComprehension = (revisitOnly = false) => {
    setCompBusy(true);
    setCompNotice(null);

    chrome.runtime.sendMessage(
      {
        type: MESSAGE_TYPES.OPEN_COMPREHENSION,
        payload: { revisitOnly },
      },
      (response) => {
        setCompBusy(false);
        if (chrome.runtime.lastError || !response?.ok) {
          setCompNotice({
            tone: 'error',
            text:
              response?.error ||
              chrome.runtime.lastError?.message ||
              'Unable to open comprehension exercises.',
          });
          return;
        }
        setCompNotice({
          tone: 'ok',
          text: revisitOnly
            ? 'Opened saved exercise results on page.'
            : 'Generated comprehension panel on page.',
        });
      }
    );
  };

  const handleOpenSettings = () => {
    if (chrome.runtime.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else {
      window.open(chrome.runtime.getURL('options.html'));
    }
  };

  const statusColor =
    health.status === 'online'
      ? 'bg-emerald-500'
      : health.status === 'degraded'
        ? 'bg-amber-500'
        : health.status === 'offline'
          ? 'bg-rose-500'
          : 'bg-amber-400';

  const statusBadgeClasses =
    health.status === 'online'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : health.status === 'degraded'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : health.status === 'offline'
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : 'bg-amber-50 text-amber-700 border-amber-200';

  const noticeClass = (tone) =>
    tone === 'error'
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : tone === 'ok'
        ? 'border-teal-200 bg-teal-50 text-teal-800'
        : 'border-slate-200 bg-slate-100 text-slate-700';

  const translationTargets = SUPPORTED_LANGUAGES.filter((l) => l.code !== 'eng_Latn');

  return (
    <main className="max-h-[600px] w-[340px] overflow-y-auto bg-slate-50 p-4 text-slate-900">
      <header className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2.5">
          <LogoMark />
          <div>
            <h1 className="text-base font-semibold leading-tight tracking-tight text-slate-900">
              ReadEase
            </h1>
            <p className="text-xs text-slate-500">Reading accessibility</p>
          </div>
        </div>

        <button
          type="button"
          onClick={checkHealth}
          title={health.detail}
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:opacity-85 ${statusBadgeClasses}`}
        >
          <span className={`h-2 w-2 rounded-full ${statusColor}`} aria-hidden="true" />
          <span>
            {health.status === 'online'
              ? 'AI Ready'
              : health.status === 'degraded'
                ? 'Model Setup'
                : health.status === 'offline'
                  ? 'AI Offline'
                  : 'Checking'}
          </span>
        </button>
      </header>

      <section className="mt-4 space-y-3" aria-label="Reading controls">
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-3 shadow-xs">
          <div className="pr-3">
            <p id="toggle-label" className="text-sm font-medium text-slate-900">
              Reading assistance
            </p>
            <p className="text-xs text-slate-500">
              {enabled ? 'Clean reader mode active' : 'Activate clean reading mode'}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-labelledby="toggle-label"
            disabled={saving}
            onClick={handleToggle}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-60 ${
              enabled ? 'bg-teal-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                enabled ? 'translate-x-5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>

        {pageNotice && (
          <p className={`rounded-lg border px-3 py-2 text-xs ${noticeClass(pageNotice.tone)}`} role="status">
            {pageNotice.text}
          </p>
        )}

        {/* In-page Multilingual Translation */}
        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3 shadow-xs">
          <div className="flex items-center justify-between">
            <label htmlFor="language-select" className="text-sm font-medium text-slate-900">
              In-page translation
            </label>
            {translationStatus.active && (
              <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-medium text-teal-700">
                {LANGUAGE_BY_CODE[translationStatus.targetLanguage]?.label || 'Active'}
              </span>
            )}
          </div>

          <select
            id="language-select"
            value={targetLanguage}
            onChange={handleLanguageChange}
            disabled={saving || Boolean(translationBusy)}
            className="mt-2 block w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 transition hover:border-slate-400 focus:border-teal-600 focus:bg-white"
          >
            {translationTargets.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label} — {lang.nativeLabel} ({lang.code})
              </option>
            ))}
          </select>

          <div className="mt-2.5 grid grid-cols-1 gap-1.5">
            <button
              type="button"
              disabled={Boolean(translationBusy)}
              onClick={() =>
                runTranslationAction('page', MESSAGE_TYPES.TRANSLATE_PAGE, { targetLanguage })
              }
              className="rounded-lg bg-teal-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-teal-700 disabled:opacity-60"
            >
              {translationBusy === 'page' ? 'Translating webpage…' : 'Translate entire webpage'}
            </button>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={Boolean(translationBusy)}
                onClick={() =>
                  runTranslationAction('article', MESSAGE_TYPES.TRANSLATE_ARTICLE, { targetLanguage })
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
              >
                {translationBusy === 'article' ? 'Translating…' : 'Main article'}
              </button>

              <button
                type="button"
                disabled={Boolean(translationBusy)}
                onClick={() =>
                  runTranslationAction('selection', MESSAGE_TYPES.TRANSLATE_SELECTION, {
                    targetLanguage,
                  })
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
              >
                {translationBusy === 'selection' ? 'Translating…' : 'Selected text'}
              </button>
            </div>

            <button
              type="button"
              disabled={Boolean(translationBusy) || !translationStatus.active}
              onClick={() =>
                runTranslationAction('restore', MESSAGE_TYPES.RESTORE_TRANSLATION, {})
              }
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {translationBusy === 'restore' ? 'Restoring…' : 'Restore original webpage'}
            </button>
          </div>

          {translationNotice && (
            <p
              className={`mt-2.5 rounded-lg border px-2.5 py-2 text-[11px] leading-snug ${noticeClass(translationNotice.tone)}`}
              role="status"
            >
              {translationNotice.text}
            </p>
          )}
        </div>

        {/* Intelligent Content Understanding */}
        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-900">Understanding</span>
            <select
              aria-label="Simplification level"
              value={simplifyLevel}
              onChange={(e) => setSimplifyLevel(e.target.value)}
              disabled={Boolean(understandingBusy)}
              className="rounded-md border border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-800 focus:border-teal-600 focus:bg-white"
            >
              <option value="basic">Basic</option>
              <option value="intermediate">Intermediate</option>
              <option value="detailed">Detailed</option>
            </select>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={Boolean(understandingBusy)}
              onClick={() => runUnderstanding('simplify')}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
            >
              {understandingBusy === 'simplify' ? 'Simplifying…' : 'Simplify text'}
            </button>
            <button
              type="button"
              disabled={Boolean(understandingBusy)}
              onClick={() => runUnderstanding('summarize')}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
            >
              {understandingBusy === 'summarize' ? 'Summarizing…' : 'Summary'}
            </button>
            <button
              type="button"
              disabled={Boolean(understandingBusy)}
              onClick={() => runUnderstanding('vocabulary')}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
            >
              {understandingBusy === 'vocabulary' ? 'Analyzing…' : 'Vocabulary'}
            </button>
            <button
              type="button"
              disabled={Boolean(understandingBusy)}
              onClick={() => runUnderstanding('concepts')}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
            >
              {understandingBusy === 'concepts' ? 'Extracting…' : 'Key concepts'}
            </button>
          </div>

          <button
            type="button"
            disabled={Boolean(understandingBusy)}
            onClick={() => runUnderstanding('explain')}
            className="mt-1.5 w-full rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 transition hover:bg-teal-100 disabled:opacity-60"
          >
            {understandingBusy === 'explain' ? 'Explaining…' : 'Explain selection'}
          </button>

          {understandingNotice && (
            <p
              className={`mt-2 rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug ${noticeClass(understandingNotice.tone)}`}
              role="status"
            >
              {understandingNotice.text}
            </p>
          )}
        </div>

        {/* Comprehension Support */}
        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-900">Comprehension</span>
            {savedComp && (
              <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-medium text-teal-700">
                {savedComp.correct}/{savedComp.attempted} correct
              </span>
            )}
          </div>

          <div className="mt-2.5 grid grid-cols-1 gap-1.5">
            <button
              type="button"
              disabled={compBusy}
              onClick={() => openComprehension(false)}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {compBusy ? 'Generating…' : 'Generate questions'}
            </button>
            {savedComp && (
              <button
                type="button"
                disabled={compBusy}
                onClick={() => openComprehension(true)}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
              >
                Revisit saved results ({savedComp.attempted}/{savedComp.total})
              </button>
            )}
          </div>

          {compNotice && (
            <p
              className={`mt-2 rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug ${noticeClass(compNotice.tone)}`}
              role="status"
            >
              {compNotice.text}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-700">Local AI service</span>
            <span className="truncate pl-2 text-slate-500">{health.detail}</span>
          </div>
        </div>
      </section>

      <footer className="mt-4">
        <button
          type="button"
          onClick={handleOpenSettings}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
          </svg>
          <span>Open reading settings</span>
        </button>
      </footer>
    </main>
  );
}
