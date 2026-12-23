import { useEffect, useState } from 'react';
import {
  createProfile,
  DEFAULT_PROFILE_ID,
  DEFAULT_READING_PREFERENCES,
  getEffectiveSpacing,
  getFontFamilyCss,
  getRulerColor,
  getThemePalette,
  normalizeReadingPreferences,
} from '@readease/adaptive-reader';
import {
  clearReadingProgressStore,
  getReadingHistory,
  loadPersonalizationState,
  saveProfilesState,
} from '@readease/personalization';
import {
  DEFAULT_AI_SERVICE_URL,
  DEFAULT_LANGUAGE_CODE,
  MESSAGE_TYPES,
  STORAGE_KEYS,
  SUPPORTED_LANGUAGES,
} from '@readease/shared';
import AdaptiveControls from '../components/AdaptiveControls.jsx';

export default function Options() {
  const [targetLanguage, setTargetLanguage] = useState(DEFAULT_LANGUAGE_CODE);
  const [aiServiceUrl, setAiServiceUrl] = useState(DEFAULT_AI_SERVICE_URL);
  const [preferences, setPreferences] = useState(DEFAULT_READING_PREFERENCES);
  const [profiles, setProfiles] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState(DEFAULT_PROFILE_ID);
  const [savedNotice, setSavedNotice] = useState('');
  const [healthResult, setHealthResult] = useState(null);
  const [historyItems, setHistoryItems] = useState([]);
  const [comprehensionSummary, setComprehensionSummary] = useState([]);

  useEffect(() => {
    loadPersonalizationState()
      .then((state) => {
        setPreferences(state.preferences);
        setProfiles(state.profiles);
        setActiveProfileId(state.activeProfileId);
      })
      .catch(() => {});

    chrome.storage.local
      .get([
        STORAGE_KEYS.TARGET_LANGUAGE,
        STORAGE_KEYS.AI_SERVICE_URL,
        STORAGE_KEYS.COMPREHENSION_PROGRESS,
      ])
      .then((stored) => {
        if (stored[STORAGE_KEYS.TARGET_LANGUAGE]) {
          setTargetLanguage(stored[STORAGE_KEYS.TARGET_LANGUAGE]);
        }
        if (stored[STORAGE_KEYS.AI_SERVICE_URL]) {
          setAiServiceUrl(stored[STORAGE_KEYS.AI_SERVICE_URL]);
        }
        const compMap = stored[STORAGE_KEYS.COMPREHENSION_PROGRESS] || {};
        const list = Object.entries(compMap)
          .filter(([, val]) => val && typeof val === 'object')
          .map(([key, val]) => ({ key, ...val }))
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
          .slice(0, 10);
        setComprehensionSummary(list);
      })
      .catch(() => {});

    getReadingHistory(10)
      .then((items) => setHistoryItems(items))
      .catch(() => {});

    const handleStorageChange = (changes, areaName) => {
      if (areaName !== 'local') return;
      if (changes[STORAGE_KEYS.READING_PREFERENCES]) {
        setPreferences(
          normalizeReadingPreferences(changes[STORAGE_KEYS.READING_PREFERENCES].newValue)
        );
      }
      if (changes[STORAGE_KEYS.TARGET_LANGUAGE]) {
        setTargetLanguage(
          changes[STORAGE_KEYS.TARGET_LANGUAGE].newValue || DEFAULT_LANGUAGE_CODE
        );
      }
      if (changes[STORAGE_KEYS.READING_PROFILES]) {
        const raw = changes[STORAGE_KEYS.READING_PROFILES].newValue;
        setProfiles(Array.isArray(raw) ? raw : []);
      }
      if (changes[STORAGE_KEYS.ACTIVE_PROFILE_ID]) {
        setActiveProfileId(
          changes[STORAGE_KEYS.ACTIVE_PROFILE_ID].newValue || DEFAULT_PROFILE_ID
        );
      }
    };

    chrome.storage?.onChanged?.addListener?.(handleStorageChange);
    return () => {
      chrome.storage?.onChanged?.removeListener?.(handleStorageChange);
    };
  }, []);

  const flashSaved = (message) => {
    setSavedNotice(message);
    setTimeout(() => setSavedNotice(''), 2000);
  };

  const persistPreferences = (nextPrefs) => {
    const normalized = normalizeReadingPreferences(nextPrefs);
    setPreferences(normalized);
    chrome.storage?.local
      ?.set({ [STORAGE_KEYS.READING_PREFERENCES]: normalized })
      ?.catch?.(() => {});
    chrome.runtime.sendMessage({
      type: MESSAGE_TYPES.UPDATE_READING_PREFERENCES,
      payload: normalized,
    });
    flashSaved('Updated immediately.');
  };

  const persistProfiles = (nextProfiles, nextActiveId) => {
    saveProfilesState(nextProfiles, nextActiveId)
      .then(({ profiles: clean, activeProfileId: safeId }) => {
        setProfiles(clean);
        setActiveProfileId(safeId);
      })
      .catch(() => {});
  };

  const handleClearProgress = async () => {
    await clearReadingProgressStore();
    await chrome.storage.local.set({ [STORAGE_KEYS.COMPREHENSION_PROGRESS]: {} });
    setHistoryItems([]);
    setComprehensionSummary([]);
    flashSaved('Cleared local reading history and exercise results.');
  };

  const handleSelectProfile = (profileId) => {
    if (profileId === DEFAULT_PROFILE_ID) {
      persistProfiles(profiles, DEFAULT_PROFILE_ID);
      persistPreferences(DEFAULT_READING_PREFERENCES);
      flashSaved('Switched to Default settings.');
      return;
    }

    const profile = profiles.find((p) => p.id === profileId);
    if (!profile) return;
    persistProfiles(profiles, profile.id);
    persistPreferences(profile.settings);
    flashSaved(`Applied profile "${profile.name}".`);
  };

  const handleCreateProfile = (name, currentSettings) => {
    const next = createProfile(name, currentSettings);
    const nextList = [...profiles, next];
    persistProfiles(nextList, next.id);
    flashSaved(`Created profile "${next.name}".`);
  };

  const handleUpdateProfile = (profileId, { name, settings }) => {
    const nextList = profiles.map((p) =>
      p.id === profileId
        ? { ...p, name: name || p.name, settings: normalizeReadingPreferences(settings) }
        : p
    );
    persistProfiles(nextList, profileId);
    flashSaved('Profile updated.');
  };

  const handleDeleteProfile = (profileId) => {
    const nextList = profiles.filter((p) => p.id !== profileId);
    const nextActiveId = activeProfileId === profileId ? DEFAULT_PROFILE_ID : activeProfileId;
    persistProfiles(nextList, nextActiveId);
    flashSaved('Profile deleted.');
  };

  const handleResetDefault = () => {
    persistProfiles(profiles, DEFAULT_PROFILE_ID);
    persistPreferences(DEFAULT_READING_PREFERENCES);
    flashSaved('Restored default reading settings.');
  };

  const handleSaveGeneral = (event) => {
    event.preventDefault();
    const cleanedUrl = aiServiceUrl.trim().replace(/\/+$/, '') || DEFAULT_AI_SERVICE_URL;
    chrome.runtime.sendMessage(
      {
        type: MESSAGE_TYPES.UPDATE_SETTINGS,
        payload: {
          [STORAGE_KEYS.TARGET_LANGUAGE]: targetLanguage,
          [STORAGE_KEYS.AI_SERVICE_URL]: cleanedUrl,
        },
      },
      (response) => {
        if (!chrome.runtime.lastError && response?.ok) {
          setAiServiceUrl(cleanedUrl);
          flashSaved('General settings saved.');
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

  const theme = getThemePalette(preferences.theme);
  const spacing = getEffectiveSpacing(preferences);
  const fontCss = getFontFamilyCss(preferences);
  const rulerColor = getRulerColor(preferences.rulerColor);
  const rulerRatio = Math.max(0.1, Math.min(1, (preferences.rulerOpacity || 70) / 100));

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="flex items-center gap-3">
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
              ReadEase Adaptive Reading Settings
            </h1>
            <p className="text-sm text-slate-600">
              Changes apply immediately and persist across browser restarts.
            </p>
          </div>
        </div>

        {savedNotice && (
          <span
            role="status"
            className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700"
          >
            {savedNotice}
          </span>
        )}
      </header>

      <div className="grid gap-8 lg:grid-cols-[1.25fr_0.9fr]">
        <div className="space-y-6">
          <AdaptiveControls
            preferences={preferences}
            onChange={persistPreferences}
            profiles={profiles}
            activeProfileId={activeProfileId}
            onSelectProfile={handleSelectProfile}
            onCreateProfile={handleCreateProfile}
            onUpdateProfile={handleUpdateProfile}
            onDeleteProfile={handleDeleteProfile}
            onResetDefault={handleResetDefault}
          />

          {/* General & AI Service */}
          <form
            onSubmit={handleSaveGeneral}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h2 className="text-base font-semibold text-slate-900">
              Language &amp; local AI service
            </h2>

            <div className="mt-4">
              <label
                htmlFor="default-language"
                className="block text-sm font-medium text-slate-800"
              >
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

            <button
              type="submit"
              className="mt-4 rounded-xl bg-slate-900 px-5 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              Save general settings
            </button>
          </form>
        </div>

        {/* Live Preview Pane */}
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Live preview</h2>
              <span className="text-xs text-slate-500">
                {theme.label}
                {preferences.dyslexiaFriendly ? ' · Dyslexia-friendly' : ''}
                {preferences.readingRuler ? ' · Ruler on' : ''}
                {preferences.focusMode ? ' · Focus on' : ''}
              </span>
            </div>

            <div
              className="relative overflow-hidden rounded-xl border p-6 transition-colors"
              style={{
                backgroundColor: theme.background,
                color: theme.text,
                borderColor: theme.border,
                fontFamily: fontCss,
                fontSize: `${preferences.fontSize}px`,
                fontWeight: preferences.fontWeight,
                letterSpacing: `${spacing.letterSpacing}em`,
                wordSpacing: `${spacing.wordSpacing}em`,
                lineHeight: spacing.lineHeight,
              }}
            >
              <h3
                className="mb-3 font-bold"
                style={{
                  fontSize: '1.3em',
                  lineHeight: 1.25,
                  opacity: preferences.focusMode ? 0.35 : 1,
                }}
              >
                Comfortable reading adapts to you
              </h3>

              <p
                style={{
                  marginBottom: `${spacing.paragraphSpacing}em`,
                  outline: preferences.focusMode ? `2px solid ${theme.rulerBorder}` : 'none',
                  outlineOffset: '4px',
                  borderRadius: '6px',
                }}
              >
                Adjust font size, weight, spacing, and color themes to see how articles feel
                before opening ReadEase on any webpage.
              </p>

              {preferences.readingRuler && (
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    height: `${preferences.rulerHeight}px`,
                    backgroundColor: `rgba(${rulerColor.rgb}, ${(rulerRatio * 0.65).toFixed(2)})`,
                    borderTop: `2px solid ${rulerColor.border}`,
                    borderBottom: `2px solid ${rulerColor.border}`,
                    opacity: rulerRatio,
                    pointerEvents: 'none',
                  }}
                />
              )}

              <p style={{ opacity: preferences.focusMode ? 0.35 : 1 }}>
                When focus mode is active, surrounding paragraphs gently fade so your eyes stay
                anchored on the passage you are reading right now.
              </p>
            </div>
          </div>

          {/* Local Reading History & Exercise Progress */}
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Local reading history</h2>
              {(historyItems.length > 0 || comprehensionSummary.length > 0) && (
                <button
                  type="button"
                  onClick={handleClearProgress}
                  className="text-xs font-medium text-rose-600 hover:text-rose-800"
                >
                  Clear local data
                </button>
              )}
            </div>

            {historyItems.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                Articles opened in ReadEase Reader Mode appear here locally (no webpage body text stored).
              </p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs">
                {historyItems.map((item) => (
                  <li
                    key={item.key}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                  >
                    <p className="truncate font-medium text-slate-900">{item.title}</p>
                    <p className="mt-0.5 text-slate-500">
                      {item.readingMinutes} min read · {item.wordCount.toLocaleString()} words
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {comprehensionSummary.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Saved comprehension results
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs">
                  {comprehensionSummary.map((item) => (
                    <li
                      key={item.key}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                    >
                      <span className="truncate pr-2 text-slate-800">
                        {item.articleTitle || item.key}
                      </span>
                      <span className="shrink-0 font-semibold text-teal-700">
                        {item.correct}/{item.attempted}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
