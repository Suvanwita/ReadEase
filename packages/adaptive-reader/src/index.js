export {
  FONT_FAMILIES,
  FONT_WEIGHT_OPTIONS,
  COLOR_THEMES,
  RULER_COLORS,
  DEFAULT_PROFILE_ID,
  DEFAULT_READING_PREFERENCES,
  BUILTIN_DEFAULT_PROFILE,
  normalizeReadingPreferences,
  getFontFamilyCss,
  getThemePalette,
  getRulerColor,
  getEffectiveSpacing,
  createProfile,
  arePreferencesDefault,
} from './defaults.js';

export {
  applyAdaptivePreferencesToPage,
  clearAdaptivePreferencesFromPage,
  isReadingRulerActive,
  isFocusModeActive,
  buildLivePageCss,
} from './pageEngine.js';
