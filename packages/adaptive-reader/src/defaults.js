export const FONT_FAMILIES = Object.freeze([
  {
    id: 'atkinson',
    label: 'Atkinson Hyperlegible',
    subtitle: 'Braille Institute',
    css: '"Atkinson Hyperlegible", "Segoe UI", Arial, sans-serif',
  },
  {
    id: 'dyslexic',
    label: 'OpenDyslexic',
    subtitle: 'Weighted letters',
    css: '"OpenDyslexic", "Lexend", "Atkinson Hyperlegible", "Comic Sans MS", Verdana, sans-serif',
  },
  {
    id: 'arial',
    label: 'Arial',
    subtitle: 'Classic sans',
    css: 'Arial, "Liberation Sans", "Helvetica Neue", Helvetica, sans-serif',
  },
  {
    id: 'verdana',
    label: 'Verdana',
    subtitle: 'Wide screen sans',
    css: 'Verdana, "DejaVu Sans", "Segoe UI", sans-serif',
  },
  {
    id: 'default',
    label: 'Default (System)',
    subtitle: 'System UI',
    css: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  {
    id: 'sans',
    label: 'Accessible Sans (Verdana)',
    subtitle: 'Wide screen sans',
    css: 'Verdana, "Segoe UI", Arial, Helvetica, sans-serif',
  },
  {
    id: 'serif',
    label: 'Reading Serif (Georgia)',
    subtitle: 'Classic serif',
    css: 'Georgia, "Iowan Old Style", "Palatino Linotype", Palatino, serif',
  },
  {
    id: 'mono',
    label: 'Monospace',
    subtitle: 'Fixed width',
    css: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
  },
]);

export const RULER_COLORS = Object.freeze([
  { id: 'yellow', label: 'Yellow', hex: '#fde68a', rgb: '253, 230, 138', border: '#d97706' },
  { id: 'blue', label: 'Blue', hex: '#bae6fd', rgb: '186, 230, 253', border: '#0284c7' },
  { id: 'green', label: 'Green', hex: '#a7f3d0', rgb: '167, 243, 208', border: '#059669' },
  { id: 'lavender', label: 'Lavender', hex: '#ddd6fe', rgb: '221, 214, 254', border: '#7c3aed' },
  { id: 'pink', label: 'Pink', hex: '#fecdd3', rgb: '254, 205, 211', border: '#e11d48' },
]);

export const FONT_WEIGHT_OPTIONS = Object.freeze([
  { value: 400, label: 'Normal (400)' },
  { value: 500, label: 'Medium (500)' },
  { value: 600, label: 'Semibold (600)' },
  { value: 700, label: 'Bold (700)' },
]);

export const COLOR_THEMES = Object.freeze([
  {
    id: 'light',
    label: 'Light',
    background: '#ffffff',
    surface: '#f8fafc',
    text: '#111827',
    muted: '#4b5563',
    border: '#e2e8f0',
    accent: '#0f766e',
    codeBg: '#f1f5f9',
    codeText: '#0f172a',
    rulerBg: 'rgba(250, 204, 21, 0.16)',
    rulerBorder: 'rgba(202, 138, 4, 0.65)',
    focusDim: 'rgba(15, 23, 42, 0.14)',
  },
  {
    id: 'dark',
    label: 'Dark',
    background: '#111827',
    surface: '#1f2937',
    text: '#f3f4f6',
    muted: '#9ca3af',
    border: '#374151',
    accent: '#2dd4bf',
    codeBg: '#0b1220',
    codeText: '#e2e8f0',
    rulerBg: 'rgba(45, 212, 191, 0.16)',
    rulerBorder: 'rgba(45, 212, 191, 0.7)',
    focusDim: 'rgba(0, 0, 0, 0.45)',
  },
  {
    id: 'warm',
    label: 'Warm',
    background: '#fbf5e6',
    surface: '#f3ead6',
    text: '#2d241b',
    muted: '#6b5a49',
    border: '#dfd2b5',
    accent: '#9a3412',
    codeBg: '#efe5cd',
    codeText: '#2d241b',
    rulerBg: 'rgba(217, 119, 6, 0.16)',
    rulerBorder: 'rgba(180, 83, 9, 0.6)',
    focusDim: 'rgba(45, 36, 27, 0.18)',
  },
  {
    id: 'high-contrast',
    label: 'High contrast',
    background: '#000000',
    surface: '#111111',
    text: '#ffffff',
    muted: '#fef08a',
    border: '#ffffff',
    accent: '#fde047',
    codeBg: '#1a1a1a',
    codeText: '#fde047',
    rulerBg: 'rgba(253, 224, 71, 0.22)',
    rulerBorder: '#fde047',
    focusDim: 'rgba(0, 0, 0, 0.72)',
  },
]);

export const DEFAULT_PROFILE_ID = 'default';

export const DEFAULT_READING_PREFERENCES = Object.freeze({
  applyToPage: false,
  fontSize: 18,
  fontWeight: 400,
  fontFamily: 'serif',
  dyslexiaFriendly: false,
  letterSpacing: 0,
  wordSpacing: 0,
  lineHeight: 1.75,
  paragraphSpacing: 1.25,
  readingRuler: false,
  rulerHeight: 32,
  rulerOpacity: 70,
  rulerColor: 'lavender',
  focusMode: false,
  theme: 'warm',
});

export const BUILTIN_DEFAULT_PROFILE = Object.freeze({
  id: DEFAULT_PROFILE_ID,
  name: 'Default',
  builtin: true,
  settings: DEFAULT_READING_PREFERENCES,
});

const FONT_FAMILY_MAP = new Map(FONT_FAMILIES.map((f) => [f.id, f]));
const THEME_MAP = new Map(COLOR_THEMES.map((t) => [t.id, t]));
const RULER_COLOR_MAP = new Map(RULER_COLORS.map((c) => [c.id, c]));
const ALLOWED_WEIGHTS = new Set(FONT_WEIGHT_OPTIONS.map((w) => w.value));

function clamp(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function getRulerColor(colorId) {
  return RULER_COLOR_MAP.get(colorId) || RULER_COLOR_MAP.get('lavender');
}

export function normalizeReadingPreferences(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const weight = Number(source.fontWeight);

  return {
    applyToPage: Boolean(source.applyToPage),
    fontSize: clamp(source.fontSize, 14, 32, DEFAULT_READING_PREFERENCES.fontSize),
    fontWeight: ALLOWED_WEIGHTS.has(weight) ? weight : DEFAULT_READING_PREFERENCES.fontWeight,
    fontFamily: FONT_FAMILY_MAP.has(source.fontFamily)
      ? source.fontFamily
      : DEFAULT_READING_PREFERENCES.fontFamily,
    dyslexiaFriendly: Boolean(source.dyslexiaFriendly),
    letterSpacing: Number(
      clamp(source.letterSpacing, 0, 0.2, DEFAULT_READING_PREFERENCES.letterSpacing).toFixed(2)
    ),
    wordSpacing: Number(
      clamp(source.wordSpacing, 0, 0.5, DEFAULT_READING_PREFERENCES.wordSpacing).toFixed(2)
    ),
    lineHeight: Number(
      clamp(source.lineHeight, 1.2, 2.4, DEFAULT_READING_PREFERENCES.lineHeight).toFixed(2)
    ),
    paragraphSpacing: Number(
      clamp(source.paragraphSpacing, 0.5, 2.5, DEFAULT_READING_PREFERENCES.paragraphSpacing).toFixed(2)
    ),
    readingRuler: Boolean(source.readingRuler),
    rulerHeight: Math.round(
      clamp(source.rulerHeight, 20, 120, DEFAULT_READING_PREFERENCES.rulerHeight)
    ),
    rulerOpacity: Math.round(
      clamp(source.rulerOpacity, 10, 100, DEFAULT_READING_PREFERENCES.rulerOpacity)
    ),
    rulerColor: RULER_COLOR_MAP.has(source.rulerColor)
      ? source.rulerColor
      : DEFAULT_READING_PREFERENCES.rulerColor,
    focusMode: Boolean(source.focusMode),
    theme: THEME_MAP.has(source.theme) ? source.theme : DEFAULT_READING_PREFERENCES.theme,
  };
}

export function getFontFamilyCss(prefs) {
  const normalized = normalizeReadingPreferences(prefs);
  if (normalized.dyslexiaFriendly) {
    return FONT_FAMILY_MAP.get('dyslexic').css;
  }
  return FONT_FAMILY_MAP.get(normalized.fontFamily)?.css || FONT_FAMILY_MAP.get('default').css;
}

export function getThemePalette(themeId) {
  return THEME_MAP.get(themeId) || THEME_MAP.get('light');
}

export function getEffectiveSpacing(prefs) {
  const normalized = normalizeReadingPreferences(prefs);
  const dyslexiaBoost = normalized.dyslexiaFriendly ? { letter: 0.04, word: 0.12 } : { letter: 0, word: 0 };

  return {
    letterSpacing: Number((normalized.letterSpacing + dyslexiaBoost.letter).toFixed(2)),
    wordSpacing: Number((normalized.wordSpacing + dyslexiaBoost.word).toFixed(2)),
    lineHeight: normalized.dyslexiaFriendly
      ? Math.max(normalized.lineHeight, 1.8)
      : normalized.lineHeight,
    paragraphSpacing: normalized.paragraphSpacing,
  };
}

export function createProfile(name, settings) {
  const cleanName = String(name || '').trim() || 'Custom profile';
  const id = `profile_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    name: cleanName,
    builtin: false,
    settings: normalizeReadingPreferences(settings),
  };
}

export function arePreferencesDefault(prefs) {
  const a = normalizeReadingPreferences(prefs);
  return Object.keys(DEFAULT_READING_PREFERENCES).every(
    (key) => a[key] === DEFAULT_READING_PREFERENCES[key]
  );
}
