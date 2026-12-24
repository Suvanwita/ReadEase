import { useCallback, useEffect, useState } from 'react';
import {
  COLOR_THEMES,
  DEFAULT_READING_PREFERENCES,
  FONT_FAMILIES,
  getRulerColor,
  normalizeReadingPreferences,
  RULER_COLORS,
} from '@readease/adaptive-reader';
import {
  DEFAULT_LANGUAGE_CODE,
  LANGUAGE_BY_CODE,
  MESSAGE_TYPES,
  STORAGE_KEYS,
  SUPPORTED_LANGUAGES,
} from '@readease/shared';

const POPUP_FONT_IDS = ['atkinson', 'dyslexic', 'arial', 'verdana'];

function LogoMark() {
  return (
    <div
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-indigo-600 text-white shadow-sm"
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
        className="h-4 w-4"
      >
        <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H10a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4.5A2.5 2.5 0 0 0 2 19.5Z" />
        <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H14a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h5.5a2.5 2.5 0 0 1 2.5 2.5Z" />
      </svg>
    </div>
  );
}

function SliderRow({ id, label, valueText, value, min, max, step, onChange }) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-[13px] font-medium text-slate-800">
          {label}
        </label>
        <span className="rounded-md bg-teal-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-teal-800">
          {valueText}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1.5 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-teal-700"
      />
    </div>
  );
}

export default function Popup() {
  const [enabled, setEnabled] = useState(false);
  const [prefs, setPrefs] = useState(DEFAULT_READING_PREFERENCES);
  const [targetLanguage, setTargetLanguage] = useState('hin_Deva');
  const [health, setHealth] = useState({ status: 'checking', detail: 'Checking...' });
  const [pageNotice, setPageNotice] = useState(null);

  // Translation state
  const [translationStatus, setTranslationStatus] = useState({
    active: false,
    scope: null,
    targetLanguage: null,
  });
  const [translationBusy, setTranslationBusy] = useState(null);
  const [translationNotice, setTranslationNotice] = useState(null);

  // Understanding state
  const [simplifyLevel, setSimplifyLevel] = useState('intermediate');
  const [understandingBusy, setUnderstandingBusy] = useState(null);
  const [understandingNotice, setUnderstandingNotice] = useState(null);

  // Comprehension state
  const [compBusy, setCompBusy] = useState(false);
  const [compNotice, setCompNotice] = useState(null);
  const [savedComp, setSavedComp] = useState(null);

  // Text-to-Speech state
  const [voices, setVoices] = useState([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('');
  const [speechRate, setSpeechRate] = useState(1.0);
  const [ttsStatus, setTtsStatus] = useState('Ready');
  const [ttsNotice, setTtsNotice] = useState('');
  const [saving, setSaving] = useState(false);

  const checkHealth = useCallback(() => {
    setHealth({ status: 'checking', detail: 'Checking...' });
    chrome.runtime.sendMessage({ type: MESSAGE_TYPES.CHECK_AI_HEALTH }, (response) => {
      if (chrome.runtime.lastError || !response?.ok) {
        setHealth({ status: 'offline', detail: response?.error || 'Offline' });
        return;
      }
      const modelLoaded = Boolean(response.data?.model?.model_loaded);
      const geminiReady = Boolean(response.data?.gemini_fallback?.available);
      setHealth({
        status: modelLoaded || geminiReady ? 'online' : 'degraded',
        detail: modelLoaded
          ? 'IndicTrans2 ready'
          : geminiReady
            ? 'Gemini fallback ready'
            : 'Service up (model not loaded)',
      });
    });
  }, []);

  useEffect(() => {
    const loadVoices = () => {
      const list = globalThis.speechSynthesis?.getVoices?.() || [];
      setVoices(list);
      if (list.length > 0 && !selectedVoiceURI) {
        setSelectedVoiceURI(list[0].voiceURI);
      }
    };
    loadVoices();
    globalThis.speechSynthesis?.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      globalThis.speechSynthesis?.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [selectedVoiceURI]);

  useEffect(() => {
    chrome.runtime.sendMessage({ type: MESSAGE_TYPES.GET_SETTINGS }, (response) => {
      if (!chrome.runtime.lastError && response?.ok && response.settings) {
        const stored = response.settings[STORAGE_KEYS.TARGET_LANGUAGE] || DEFAULT_LANGUAGE_CODE;
        setTargetLanguage(stored === 'eng_Latn' ? 'hin_Deva' : stored);
      }
    });

    chrome.storage.local
      .get([STORAGE_KEYS.READING_PREFERENCES])
      .then((stored) => {
        setPrefs(normalizeReadingPreferences(stored?.[STORAGE_KEYS.READING_PREFERENCES]));
      })
      .catch(() => {});

    chrome.runtime.sendMessage({ type: MESSAGE_TYPES.GET_PAGE_STATUS }, (response) => {
      if (!chrome.runtime.lastError && response?.ok) {
        setEnabled(Boolean(response.enabled));
        if (response.translation) setTranslationStatus(response.translation);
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

    const handleStorageChange = (changes, areaName) => {
      if (areaName !== 'local') return;
      if (changes[STORAGE_KEYS.READING_PREFERENCES]) {
        setPrefs(
          normalizeReadingPreferences(changes[STORAGE_KEYS.READING_PREFERENCES].newValue)
        );
      }
      if (changes[STORAGE_KEYS.TARGET_LANGUAGE]) {
        const nextLang =
          changes[STORAGE_KEYS.TARGET_LANGUAGE].newValue || DEFAULT_LANGUAGE_CODE;
        setTargetLanguage(nextLang === 'eng_Latn' ? 'hin_Deva' : nextLang);
      }
    };

    chrome.storage?.onChanged?.addListener?.(handleStorageChange);
    return () => {
      chrome.storage?.onChanged?.removeListener?.(handleStorageChange);
    };
  }, [checkHealth]);

  const updatePrefs = (patch) => {
    setPrefs((prev) => {
      const next = normalizeReadingPreferences({ ...prev, ...patch });
      // Persist immediately and notify active tab directly (zero service-worker wake lag).
      chrome.storage?.local
        ?.set({ [STORAGE_KEYS.READING_PREFERENCES]: next })
        ?.catch?.(() => {});
      chrome.tabs
        ?.query?.({ active: true, currentWindow: true })
        ?.then(([activeTab]) => {
          if (activeTab?.id) {
            chrome.tabs
              .sendMessage(activeTab.id, {
                type: MESSAGE_TYPES.READING_PREFERENCES_UPDATED,
                payload: next,
              })
              .catch(() => {});
          }
        })
        ?.catch?.(() => {});
      chrome.runtime?.sendMessage?.({
        type: MESSAGE_TYPES.UPDATE_READING_PREFERENCES,
        payload: next,
      });
      return next;
    });
  };

  const handleToggleReader = () => {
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
          setPageNotice({ tone: 'neutral', text: 'Original webpage restored.' });
        }
      }
    );
  };

  const sendTts = (action) => {
    setTtsNotice('');
    chrome.runtime.sendMessage(
      {
        type: MESSAGE_TYPES.TTS_CONTROL,
        payload: { action, rate: speechRate, voiceURI: selectedVoiceURI },
      },
      (response) => {
        if (chrome.runtime.lastError || !response?.ok) {
          setTtsStatus('Ready');
          setTtsNotice(response?.error || 'Speech unavailable on this page.');
          return;
        }
        setTtsStatus(action === 'stop' ? 'Ready' : 'Playing');
      }
    );
  };

  const handleLanguageChange = (event) => {
    const nextLang = event.target.value;
    setTargetLanguage(nextLang);
    chrome.runtime.sendMessage({
      type: MESSAGE_TYPES.UPDATE_SETTINGS,
      payload: { [STORAGE_KEYS.TARGET_LANGUAGE]: nextLang },
    });
  };

  const runTranslationAction = (actionKey, messageType, payload) => {
    setTranslationBusy(actionKey);
    setTranslationNotice(null);

    chrome.runtime.sendMessage({ type: messageType, payload }, (response) => {
      setTranslationBusy(null);
      if (chrome.runtime.lastError || !response?.ok) {
        setTranslationNotice({
          tone: 'error',
          text: response?.error || chrome.runtime.lastError?.message || 'Translation failed.',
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
      { type: MESSAGE_TYPES.RUN_UNDERSTANDING, payload: { task, level: simplifyLevel } },
      (response) => {
        setUnderstandingBusy(null);
        if (chrome.runtime.lastError || !response?.ok) {
          setUnderstandingNotice({
            tone: 'error',
            text: response?.error || chrome.runtime.lastError?.message || 'Unable to run task.',
          });
          return;
        }
        setUnderstandingNotice({ tone: 'ok', text: `Opened ${task} panel on page.` });
      }
    );
  };

  const openComprehension = (revisitOnly = false) => {
    setCompBusy(true);
    setCompNotice(null);

    chrome.runtime.sendMessage(
      { type: MESSAGE_TYPES.OPEN_COMPREHENSION, payload: { revisitOnly } },
      (response) => {
        setCompBusy(false);
        if (chrome.runtime.lastError || !response?.ok) {
          setCompNotice({
            tone: 'error',
            text: response?.error || chrome.runtime.lastError?.message || 'Unable to open exercises.',
          });
          return;
        }
        setCompNotice({
          tone: 'ok',
          text: revisitOnly ? 'Opened saved exercise results.' : 'Generated exercises on page.',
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

  const popupFonts = FONT_FAMILIES.filter((f) => POPUP_FONT_IDS.includes(f.id));
  const activeRulerColor = getRulerColor(prefs.rulerColor);
  const translationTargets = SUPPORTED_LANGUAGES.filter((l) => l.code !== 'eng_Latn');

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

  return (
    <main className="max-h-[600px] w-[360px] space-y-3 overflow-y-auto bg-slate-50 p-3 text-slate-900">
      {/* Header */}
      <header className="flex items-center justify-between px-0.5 pb-1">
        <div className="flex items-center gap-2">
          <LogoMark />
          <div>
            <h1 className="text-sm font-semibold leading-tight text-slate-900">ReadEase</h1>
            <p className="text-[11px] text-slate-500">Reading accessibility</p>
          </div>
        </div>
        <button
          type="button"
          onClick={checkHealth}
          title={health.detail}
          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium transition hover:opacity-85 ${statusBadgeClasses}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${statusColor}`} aria-hidden="true" />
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

      {/* READING AIDS */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
          Reading Aids
        </h2>
        <div className="mt-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p id="popup-apply-page-label" className="text-[13px] font-medium text-slate-900">
                Apply styles directly to webpages
              </p>
              <p className="text-[11px] text-slate-500">
                Outside ReadEase reading mode.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.applyToPage}
              aria-labelledby="popup-apply-page-label"
              onClick={() => updatePrefs({ applyToPage: !prefs.applyToPage })}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                prefs.applyToPage ? 'bg-teal-700' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  prefs.applyToPage ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div>
              <p id="popup-focus-mode-label" className="text-[13px] font-medium text-slate-900">
                Focus mode
              </p>
              <p className="text-[11px] text-slate-500">
                Dim surrounding text to emphasize current block.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.focusMode}
              aria-labelledby="popup-focus-mode-label"
              onClick={() => updatePrefs({ focusMode: !prefs.focusMode })}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                prefs.focusMode ? 'bg-teal-700' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  prefs.focusMode ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* TYPOGRAPHY */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <h2 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
          <span className="text-teal-700">T</span> Typography
        </h2>

        <p className="mt-2.5 text-[13px] font-medium text-slate-800">Font family</p>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {popupFonts.map((font) => {
            const active = prefs.fontFamily === font.id;
            return (
              <button
                key={font.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  updatePrefs({
                    fontFamily: font.id,
                    dyslexiaFriendly: font.id === 'dyslexic',
                    applyToPage: true,
                  })
                }
                style={{ fontFamily: font.css }}
                className={`rounded-xl border px-2.5 py-2 text-left transition ${
                  active
                    ? 'border-teal-700 bg-teal-50/70 text-teal-900 ring-1 ring-teal-700/20'
                    : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300'
                }`}
              >
                <span className="block truncate text-[12px] font-semibold">{font.label}</span>
                <span className="block truncate font-sans text-[10px] text-slate-500">
                  {font.subtitle}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-3.5 space-y-3">
          <SliderRow
            id="popup-font-size"
            label="Font size"
            valueText={`${prefs.fontSize}px`}
            value={prefs.fontSize}
            min={14}
            max={32}
            step={1}
            onChange={(value) => updatePrefs({ fontSize: value, applyToPage: true })}
          />
          <SliderRow
            id="popup-letter-spacing"
            label="Letter spacing"
            valueText={`${prefs.letterSpacing.toFixed(2)}em`}
            value={prefs.letterSpacing}
            min={0}
            max={0.2}
            step={0.01}
            onChange={(value) => updatePrefs({ letterSpacing: value, applyToPage: true })}
          />
          <SliderRow
            id="popup-word-spacing"
            label="Word spacing"
            valueText={`${prefs.wordSpacing.toFixed(2)}em`}
            value={prefs.wordSpacing}
            min={0}
            max={0.5}
            step={0.02}
            onChange={(value) => updatePrefs({ wordSpacing: value, applyToPage: true })}
          />
          <SliderRow
            id="popup-line-height"
            label="Line height"
            valueText={prefs.lineHeight.toFixed(1)}
            value={prefs.lineHeight}
            min={1.2}
            max={2.4}
            step={0.1}
            onChange={(value) => updatePrefs({ lineHeight: value, applyToPage: true })}
          />
          <SliderRow
            id="popup-paragraph-spacing"
            label="Paragraph spacing"
            valueText={`${prefs.paragraphSpacing.toFixed(1)}em`}
            value={prefs.paragraphSpacing}
            min={0.5}
            max={2.5}
            step={0.1}
            onChange={(value) => updatePrefs({ paragraphSpacing: value, applyToPage: true })}
          />
        </div>
      </section>

      {/* READING APPEARANCE */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
          Reading Appearance
        </h2>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {COLOR_THEMES.map((theme) => {
            const active = prefs.theme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                aria-pressed={active}
                onClick={() => updatePrefs({ theme: theme.id, applyToPage: true })}
                style={{
                  backgroundColor: theme.background,
                  color: theme.text,
                  borderColor: active ? theme.accent : theme.border,
                }}
                className={`flex flex-col items-center rounded-xl border-2 px-2 py-2.5 transition ${
                  active ? 'ring-2 ring-teal-600/25' : 'hover:opacity-90'
                }`}
              >
                <span
                  style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                  className="mb-1 rounded-md border px-2 py-0.5 text-xs font-semibold"
                >
                  Aa
                </span>
                <span className="text-[11px] font-semibold leading-tight">{theme.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* READING ASSISTANCE */}
      <section className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
          Reading Assistance
        </h2>

        {/* Reading Ruler */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p id="popup-ruler-label" className="text-[13px] font-semibold text-slate-900">
                Reading Ruler
              </p>
              <p className="text-[11px] text-slate-500">
                Follows pointer or <kbd className="font-mono text-[10px]">Alt+↑/↓</kbd>
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.readingRuler}
              aria-labelledby="popup-ruler-label"
              onClick={() => updatePrefs({ readingRuler: !prefs.readingRuler })}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                prefs.readingRuler ? 'bg-teal-700' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  prefs.readingRuler ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          <div className="mt-3 space-y-2.5">
            <SliderRow
              id="popup-ruler-height"
              label="Strip height"
              valueText={`${prefs.rulerHeight}px`}
              value={prefs.rulerHeight}
              min={20}
              max={120}
              step={2}
              onChange={(value) => updatePrefs({ rulerHeight: value })}
            />
            <SliderRow
              id="popup-ruler-opacity"
              label="Opacity"
              valueText={`${prefs.rulerOpacity}%`}
              value={prefs.rulerOpacity}
              min={10}
              max={100}
              step={5}
              onChange={(value) => updatePrefs({ rulerOpacity: value })}
            />

            <div className="flex items-center justify-between pt-0.5">
              <span className="text-[13px] font-medium text-slate-800">Color</span>
              <div className="flex items-center gap-1.5">
                {RULER_COLORS.map((color) => {
                  const active = prefs.rulerColor === color.id;
                  return (
                    <button
                      key={color.id}
                      type="button"
                      title={color.label}
                      aria-label={`Ruler color ${color.label}`}
                      aria-pressed={active}
                      onClick={() => updatePrefs({ rulerColor: color.id })}
                      style={{ backgroundColor: color.hex }}
                      className={`h-5 w-5 rounded-full border transition ${
                        active
                          ? 'border-slate-700 ring-2 ring-teal-600/35'
                          : 'border-slate-300 hover:scale-105'
                      }`}
                    />
                  );
                })}
                <span
                  aria-hidden="true"
                  style={{
                    backgroundColor: activeRulerColor.hex,
                    borderColor: activeRulerColor.border,
                  }}
                  className="ml-1 inline-block h-4 w-6 rounded border"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Text-to-Speech */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-slate-900">Text-to-Speech</span>
            <span className="text-[11px] font-medium text-slate-500">{ttsStatus}</span>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => sendTts('read-article')}
              className="rounded-lg bg-teal-700 px-2.5 py-2 text-xs font-medium text-white transition hover:bg-teal-800"
            >
              Read Article
            </button>
            <button
              type="button"
              onClick={() => sendTts('read-selection')}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
            >
              Read Selection
            </button>
          </div>

          {ttsStatus === 'Playing' && (
            <button
              type="button"
              onClick={() => sendTts('stop')}
              className="mt-1.5 w-full rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-100"
            >
              Stop Reading
            </button>
          )}

          <div className="mt-2.5">
            <label htmlFor="popup-voice-select" className="block text-[12px] font-medium text-slate-700">
              Voice
            </label>
            <select
              id="popup-voice-select"
              value={selectedVoiceURI}
              disabled={voices.length === 0}
              onChange={(e) => setSelectedVoiceURI(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 disabled:text-slate-400"
            >
              {voices.length === 0 ? (
                <option value="">No system voices available</option>
              ) : (
                voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="mt-2.5">
            <SliderRow
              id="popup-speech-rate"
              label="Speech rate"
              valueText={`${speechRate.toFixed(1)}x`}
              value={speechRate}
              min={0.5}
              max={2.0}
              step={0.1}
              onChange={setSpeechRate}
            />
          </div>

          {ttsNotice && (
            <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-800">
              {ttsNotice}
            </p>
          )}
        </div>

        {/* Open Distraction-Free Reader */}
        <button
          type="button"
          disabled={saving}
          onClick={handleToggleReader}
          className={`w-full rounded-xl px-4 py-2.5 text-xs font-semibold transition disabled:opacity-60 ${
            enabled
              ? 'bg-slate-900 text-white hover:bg-slate-800'
              : 'bg-slate-600 text-white hover:bg-slate-700'
          }`}
        >
          {enabled ? 'Exit Distraction-Free Reader' : 'Open Distraction-Free Reader'}
        </button>

        <p className="text-center text-[10px] text-slate-500">
          Reader Mode and Speech run on standard web pages (http/https).
        </p>

        {pageNotice && (
          <p className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${noticeClass(pageNotice.tone)}`} role="status">
            {pageNotice.text}
          </p>
        )}
      </section>

      {/* In-page Multilingual Translation */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex items-center justify-between">
          <label htmlFor="language-select" className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Translation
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
          disabled={Boolean(translationBusy)}
          className="mt-2 block w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900"
        >
          {translationTargets.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.label} — {lang.nativeLabel} ({lang.code})
            </option>
          ))}
        </select>

        <div className="mt-2 grid grid-cols-1 gap-1.5">
          <button
            type="button"
            disabled={Boolean(translationBusy)}
            onClick={() =>
              runTranslationAction('page', MESSAGE_TYPES.TRANSLATE_PAGE, { targetLanguage })
            }
            className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60"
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
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60"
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
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60"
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
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            Restore original webpage
          </button>
        </div>

        {translationNotice && (
          <p className={`mt-2 rounded-lg border px-2 py-1.5 text-[11px] ${noticeClass(translationNotice.tone)}`} role="status">
            {translationNotice.text}
          </p>
        )}
      </section>

      {/* Understanding */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Understanding
          </span>
          <select
            aria-label="Simplification level"
            value={simplifyLevel}
            onChange={(e) => setSimplifyLevel(e.target.value)}
            className="rounded-md border border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-800"
          >
            <option value="basic">Basic</option>
            <option value="intermediate">Intermediate</option>
            <option value="detailed">Detailed</option>
          </select>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={Boolean(understandingBusy)}
            onClick={() => runUnderstanding('simplify')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            Simplify text
          </button>
          <button
            type="button"
            disabled={Boolean(understandingBusy)}
            onClick={() => runUnderstanding('summarize')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            Summary
          </button>
          <button
            type="button"
            disabled={Boolean(understandingBusy)}
            onClick={() => runUnderstanding('vocabulary')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            Vocabulary
          </button>
          <button
            type="button"
            disabled={Boolean(understandingBusy)}
            onClick={() => runUnderstanding('concepts')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            Key concepts
          </button>
        </div>
        <button
          type="button"
          disabled={Boolean(understandingBusy)}
          onClick={() => runUnderstanding('explain')}
          className="mt-1.5 w-full rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100"
        >
          Explain selection
        </button>
        {understandingNotice && (
          <p className={`mt-2 rounded-lg border px-2 py-1.5 text-[11px] ${noticeClass(understandingNotice.tone)}`} role="status">
            {understandingNotice.text}
          </p>
        )}
      </section>

      {/* Comprehension */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Comprehension
          </span>
          {savedComp && (
            <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-medium text-teal-700">
              {savedComp.correct}/{savedComp.attempted} correct
            </span>
          )}
        </div>
        <div className="mt-2 grid grid-cols-1 gap-1.5">
          <button
            type="button"
            disabled={compBusy}
            onClick={() => openComprehension(false)}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            {compBusy ? 'Generating…' : 'Generate questions'}
          </button>
          {savedComp && (
            <button
              type="button"
              disabled={compBusy}
              onClick={() => openComprehension(true)}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Revisit saved results ({savedComp.attempted}/{savedComp.total})
            </button>
          )}
        </div>
        {compNotice && (
          <p className={`mt-2 rounded-lg border px-2 py-1.5 text-[11px] ${noticeClass(compNotice.tone)}`} role="status">
            {compNotice.text}
          </p>
        )}
      </section>

      <footer>
        <button
          type="button"
          onClick={handleOpenSettings}
          className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-100"
        >
          Open reading settings &amp; profiles
        </button>
      </footer>
    </main>
  );
}
