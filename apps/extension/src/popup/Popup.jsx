import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_LANGUAGE_CODE,
  DEFAULT_SETTINGS,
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
  const [targetLanguage, setTargetLanguage] = useState(DEFAULT_LANGUAGE_CODE);
  const [health, setHealth] = useState({ status: 'checking', detail: 'Checking...' });
  const [pageNotice, setPageNotice] = useState(null);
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

      const serviceStatus = response.data?.status || 'ok';
      setHealth({
        status: 'online',
        detail: `Connected (${serviceStatus})`,
      });
    });
  }, []);

  useEffect(() => {
    chrome.runtime.sendMessage({ type: MESSAGE_TYPES.GET_SETTINGS }, (response) => {
      if (!chrome.runtime.lastError && response?.ok && response.settings) {
        setTargetLanguage(
          response.settings[STORAGE_KEYS.TARGET_LANGUAGE] || DEFAULT_LANGUAGE_CODE
        );
      }
    });

    chrome.runtime.sendMessage({ type: MESSAGE_TYPES.GET_PAGE_STATUS }, (response) => {
      if (!chrome.runtime.lastError && response?.ok) {
        setEnabled(Boolean(response.enabled));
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
      (response) => {
        setSaving(false);
        if (!chrome.runtime.lastError && response?.ok && response.settings) {
          setTargetLanguage(
            response.settings[STORAGE_KEYS.TARGET_LANGUAGE] || DEFAULT_LANGUAGE_CODE
          );
        }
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
      : health.status === 'offline'
        ? 'bg-rose-500'
        : 'bg-amber-400';

  const statusBadgeClasses =
    health.status === 'online'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : health.status === 'offline'
        ? 'bg-rose-50 text-rose-700 border-rose-200'
        : 'bg-amber-50 text-amber-700 border-amber-200';

  const noticeClasses =
    pageNotice?.tone === 'error'
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : pageNotice?.tone === 'ok'
        ? 'border-teal-200 bg-teal-50 text-teal-800'
        : 'border-slate-200 bg-slate-100 text-slate-700';

  return (
    <main className="w-[340px] bg-slate-50 p-4 text-slate-900">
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
          title="Recheck local AI service status"
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:opacity-85 ${statusBadgeClasses}`}
        >
          <span className={`h-2 w-2 rounded-full ${statusColor}`} aria-hidden="true" />
          <span>
            {health.status === 'online'
              ? 'AI Ready'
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
          <p className={`rounded-lg border px-3 py-2 text-xs ${noticeClasses}`} role="status">
            {pageNotice.text}
          </p>
        )}

        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3 shadow-xs">
          <label
            htmlFor="language-select"
            className="block text-sm font-medium text-slate-900"
          >
            Translation language
          </label>
          <select
            id="language-select"
            value={targetLanguage}
            onChange={handleLanguageChange}
            disabled={saving}
            className="mt-2 block w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 transition hover:border-slate-400 focus:border-teal-600 focus:bg-white"
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label} — {lang.nativeLabel} ({lang.code})
              </option>
            ))}
          </select>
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
