import { useEffect, useState } from 'react';
import {
  DEFAULT_AI_SERVICE_URL,
  DEFAULT_LANGUAGE_CODE,
  DEFAULT_SETTINGS,
  MESSAGE_TYPES,
  STORAGE_KEYS,
  SUPPORTED_LANGUAGES,
} from '@readease/shared';

export default function Options() {
  const [enabled, setEnabled] = useState(DEFAULT_SETTINGS[STORAGE_KEYS.ENABLED]);
  const [targetLanguage, setTargetLanguage] = useState(DEFAULT_LANGUAGE_CODE);
  const [aiServiceUrl, setAiServiceUrl] = useState(DEFAULT_AI_SERVICE_URL);
  const [savedNotice, setSavedNotice] = useState('');
  const [healthResult, setHealthResult] = useState(null);

  useEffect(() => {
    chrome.runtime.sendMessage({ type: MESSAGE_TYPES.GET_SETTINGS }, (response) => {
      if (!chrome.runtime.lastError && response?.ok && response.settings) {
        setEnabled(Boolean(response.settings[STORAGE_KEYS.ENABLED]));
        setTargetLanguage(
          response.settings[STORAGE_KEYS.TARGET_LANGUAGE] || DEFAULT_LANGUAGE_CODE
        );
        setAiServiceUrl(
          response.settings[STORAGE_KEYS.AI_SERVICE_URL] || DEFAULT_AI_SERVICE_URL
        );
      }
    });
  }, []);

  const handleSave = (event) => {
    event.preventDefault();
    const cleanedUrl = aiServiceUrl.trim().replace(/\/+$/, '') || DEFAULT_AI_SERVICE_URL;

    chrome.runtime.sendMessage(
      {
        type: MESSAGE_TYPES.UPDATE_SETTINGS,
        payload: {
          [STORAGE_KEYS.ENABLED]: enabled,
          [STORAGE_KEYS.TARGET_LANGUAGE]: targetLanguage,
          [STORAGE_KEYS.AI_SERVICE_URL]: cleanedUrl,
        },
      },
      (response) => {
        if (!chrome.runtime.lastError && response?.ok) {
          setAiServiceUrl(cleanedUrl);
          setSavedNotice('Settings saved.');
          setTimeout(() => setSavedNotice(''), 2500);
        }
      }
    );
  };

  const handleTestConnection = () => {
    setHealthResult({ status: 'checking', text: 'Checking /health endpoint...' });
    chrome.runtime.sendMessage(
      {
        type: MESSAGE_TYPES.CHECK_AI_HEALTH,
        payload: { url: aiServiceUrl.trim() || DEFAULT_AI_SERVICE_URL },
      },
      (response) => {
        if (chrome.runtime.lastError || !response?.ok) {
          setHealthResult({
            status: 'error',
            text: `Failed: ${response?.error || 'Service unreachable'}`,
          });
          return;
        }
        setHealthResult({
          status: 'ok',
          text: `Connected to ${response.url} — ${JSON.stringify(response.data)}`,
        });
      }
    );
  };

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <header className="mb-8 flex items-center gap-3 border-b border-slate-200 pb-5">
        <div
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-indigo-600 text-white shadow-sm"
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
            className="h-6 w-6"
          >
            <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H10a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4.5A2.5 2.5 0 0 0 2 19.5Z" />
            <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H14a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h5.5a2.5 2.5 0 0 1 2.5 2.5Z" />
          </svg>
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            ReadEase Settings
          </h1>
          <p className="text-sm text-slate-600">
            Configure default reading accessibility preferences and local AI service connection.
          </p>
        </div>
      </header>

      <form onSubmit={handleSave} className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-medium text-slate-900">General preferences</h2>

          <div className="mt-4 flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <label htmlFor="default-enabled" className="text-sm font-medium text-slate-800">
                Enable reading assistance
              </label>
              <p className="text-xs text-slate-500">
                Toggle ReadEase state stored in the browser extension.
              </p>
            </div>
            <input
              id="default-enabled"
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
            />
          </div>

          <div className="mt-4">
            <label htmlFor="default-language" className="block text-sm font-medium text-slate-800">
              Default translation language
            </label>
            <select
              id="default-language"
              value={targetLanguage}
              onChange={(e) => setTargetLanguage(e.target.value)}
              className="mt-2 block w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:bg-white"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label} — {lang.nativeLabel} ({lang.code})
                </option>
              ))}
            </select>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-medium text-slate-900">Local AI service</h2>
          <p className="mt-1 text-xs text-slate-500">
            Endpoint used to check service health and communicate with the FastAPI backend.
          </p>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input
              type="url"
              aria-label="Local AI service URL"
              value={aiServiceUrl}
              onChange={(e) => setAiServiceUrl(e.target.value)}
              placeholder={DEFAULT_AI_SERVICE_URL}
              className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:bg-white"
            />
            <button
              type="button"
              onClick={handleTestConnection}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
            >
              Test connection
            </button>
          </div>

          {healthResult && (
            <p
              className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
                healthResult.status === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : healthResult.status === 'error'
                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              {healthResult.text}
            </p>
          )}
        </section>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
          >
            Save settings
          </button>
          {savedNotice && (
            <span className="text-sm font-medium text-emerald-700" role="status">
              {savedNotice}
            </span>
          )}
        </div>
      </form>
    </main>
  );
}
