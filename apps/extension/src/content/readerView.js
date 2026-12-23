import {
  DEFAULT_READING_PREFERENCES,
  getEffectiveSpacing,
  getFontFamilyCss,
  getThemePalette,
  normalizeReadingPreferences,
} from '@readease/adaptive-reader';
import { DEFAULT_LANGUAGE_CODE, SUPPORTED_LANGUAGES } from '@readease/shared';
import { AUDIO_BAR_STYLES, createAudioBar } from './audioBar.js';

const READER_HOST_ID = 'readease-reader-host';
const FOCUS_ACTIVE_ATTR = 'data-readease-reader-focus-active';
const FOCUS_BLOCK_SELECTOR = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, pre';

const READER_STYLES = `
  :host {
    all: initial;
    display: block;
    position: fixed;
    inset: 0;
    z-index: 2147483646;
    font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI",
      Roboto, "Helvetica Neue", Arial, sans-serif;
    color: var(--re-text, #1f2937);
    background: var(--re-bg, #fbf5e6);
  }

  *, *::before, *::after {
    box-sizing: border-box;
  }

  .readease-shell {
    position: fixed;
    inset: 0;
    display: flex;
    flex-direction: column;
    background: var(--re-bg, #fbf5e6);
    color: var(--re-text, #1f2937);
    overflow: hidden;
    transition: background-color 150ms ease, color 150ms ease;
  }

  .readease-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 20px;
    background: var(--re-surface, #f3ead6);
    border-bottom: 1px solid var(--re-border, #dfd2b5);
    flex-shrink: 0;
    flex-wrap: wrap;
  }

  .readease-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .readease-logo {
    width: 30px;
    height: 30px;
    border-radius: 8px;
    background: linear-gradient(135deg, #0d9488 0%, #4f46e5 100%);
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .readease-brand-name {
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: var(--re-text, #1f2937);
  }

  .readease-brand-tag {
    font-size: 12px;
    color: var(--re-muted, #64748b);
    display: none;
  }

  @media (min-width: 640px) {
    .readease-brand-tag {
      display: inline;
    }
  }

  .readease-controls {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .readease-lang-group {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: var(--re-bg, #ffffff);
    border: 1px solid var(--re-border, #cbd5e1);
    border-radius: 8px;
    padding: 4px 8px;
  }

  .readease-lang-label {
    font-size: 12px;
    font-weight: 500;
    color: var(--re-muted, #475569);
  }

  .readease-select {
    font: inherit;
    font-size: 13px;
    color: var(--re-text, #0f172a);
    background: transparent;
    border: none;
    outline: none;
    cursor: pointer;
    padding: 2px 4px;
  }

  .readease-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font: inherit;
    font-size: 13px;
    font-weight: 500;
    line-height: 1;
    padding: 8px 12px;
    border-radius: 8px;
    border: 1px solid var(--re-border, #cbd5e1);
    background: var(--re-bg, #ffffff);
    color: var(--re-text, #0f172a);
    cursor: pointer;
    transition: opacity 120ms ease, border-color 120ms ease;
  }

  .readease-btn:hover {
    opacity: 0.88;
    border-color: var(--re-accent, #0f766e);
  }

  .readease-btn-active {
    border-color: var(--re-accent, #0f766e);
    box-shadow: 0 0 0 1px var(--re-accent, #0f766e);
  }

  .readease-btn-exit {
    background: var(--re-text, #0f172a);
    border-color: var(--re-text, #0f172a);
    color: var(--re-bg, #ffffff);
  }

  .readease-btn:focus-visible,
  .readease-lang-group:focus-within,
  .readease-select:focus-visible {
    outline: 2px solid var(--re-accent, #0d9488);
    outline-offset: 2px;
  }

  .readease-scroll {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 40px 24px 80px;
    scroll-behavior: smooth;
  }

  .readease-container {
    max-width: 72ch;
    margin: 0 auto;
  }

  .readease-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
    font-size: 13px;
    color: var(--re-muted, #64748b);
    margin-bottom: 14px;
  }

  .readease-site {
    font-weight: 600;
    color: var(--re-accent, #0f766e);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    font-size: 11px;
  }

  .readease-title {
    font-family: var(--re-font, Georgia, serif);
    font-size: clamp(28px, 4vw, 38px);
    line-height: 1.22;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: var(--re-text, #0f172a);
    margin: 0 0 14px;
  }

  .readease-byline {
    font-size: 14px;
    color: var(--re-muted, #475569);
    margin: 0 0 28px;
    padding-bottom: 20px;
    border-bottom: 1px solid var(--re-border, #e2e8f0);
  }

  .readease-status-banner {
    display: none;
    margin: 0 0 20px;
    padding: 10px 14px;
    border-radius: 10px;
    border: 1px solid var(--re-accent, #0f766e);
    background: var(--re-surface, #f0fdfa);
    color: var(--re-text, #115e59);
    font-size: 13px;
  }

  .readease-status-banner.is-visible {
    display: block;
  }

  .readease-status-banner.is-error {
    border-color: #fda4af;
    background: #fff1f2;
    color: #9f1239;
  }

  .readease-article {
    font-family: var(--re-font, Georgia, serif);
    font-size: var(--re-font-size, 18px);
    font-weight: var(--re-font-weight, 400);
    letter-spacing: var(--re-letter-spacing, 0em);
    word-spacing: var(--re-word-spacing, 0em);
    line-height: var(--re-line-height, 1.75);
    color: var(--re-text, #1f2937);
    overflow-wrap: break-word;
  }

  .readease-article > :first-child {
    margin-top: 0;
  }

  .readease-article h1,
  .readease-article h2,
  .readease-article h3,
  .readease-article h4,
  .readease-article h5,
  .readease-article h6 {
    font-family: var(--re-font, ui-sans-serif, system-ui, sans-serif);
    color: var(--re-text, #0f172a);
    font-weight: 700;
    line-height: 1.3;
    letter-spacing: var(--re-letter-spacing, -0.015em);
    word-spacing: var(--re-word-spacing, 0em);
    margin: 1.8em 0 0.7em;
  }

  .readease-article h1 { font-size: 1.6em; }
  .readease-article h2 { font-size: 1.4em; }
  .readease-article h3 { font-size: 1.2em; }
  .readease-article h4 { font-size: 1.05em; }

  .readease-article p {
    margin: 0 0 var(--re-paragraph-spacing, 1.25em);
  }

  .readease-article ul,
  .readease-article ol {
    margin: 0 0 1.35em;
    padding-left: 1.5em;
  }

  .readease-article li {
    margin: 0.45em 0;
  }

  .readease-article a {
    color: var(--re-accent, #0f766e);
    text-decoration: underline;
    text-decoration-thickness: 1.5px;
    text-underline-offset: 2px;
  }

  .readease-article img {
    display: block;
    max-width: 100%;
    height: auto;
    margin: 1.6em auto 0.6em;
    border-radius: 10px;
    background: var(--re-surface, #e2e8f0);
  }

  .readease-article figure {
    margin: 1.8em 0;
  }

  .readease-article figure img {
    margin: 0 auto;
  }

  .readease-article figcaption {
    margin-top: 8px;
    text-align: center;
    font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
    font-size: 13px;
    line-height: 1.5;
    color: var(--re-muted, #64748b);
  }

  .readease-article blockquote {
    margin: 1.6em 0;
    padding: 0.2em 0 0.2em 1.2em;
    border-left: 4px solid var(--re-accent, #0d9488);
    color: var(--re-muted, #334155);
    font-style: italic;
  }

  .readease-article pre {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
    font-size: 14px;
    line-height: 1.6;
    background: var(--re-code-bg, #0f172a);
    color: var(--re-code-text, #e2e8f0);
    padding: 16px 18px;
    border-radius: 10px;
    overflow-x: auto;
    margin: 1.6em 0;
  }

  .readease-article code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
    font-size: 0.88em;
    background: var(--re-code-bg, #e2e8f0);
    color: var(--re-code-text, #0f172a);
    padding: 2px 5px;
    border-radius: 4px;
  }

  .readease-article pre code {
    background: transparent;
    color: inherit;
    padding: 0;
    font-size: inherit;
  }

  .readease-article table {
    width: 100%;
    border-collapse: collapse;
    margin: 1.6em 0;
    font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
    font-size: 14px;
    line-height: 1.5;
    overflow-x: auto;
    display: block;
  }

  .readease-article th,
  .readease-article td {
    border: 1px solid var(--re-border, #cbd5e1);
    padding: 8px 12px;
    text-align: left;
  }

  .readease-article th {
    background: var(--re-surface, #f1f5f9);
    font-weight: 600;
    color: var(--re-text, #0f172a);
  }

  .readease-article hr {
    border: 0;
    border-top: 1px solid var(--re-border, #e2e8f0);
    margin: 2em 0;
  }

  /* Focus Mode inside Reader View */
  .readease-shell[data-focus="true"] .readease-article p,
  .readease-shell[data-focus="true"] .readease-article li,
  .readease-shell[data-focus="true"] .readease-article blockquote,
  .readease-shell[data-focus="true"] .readease-article pre,
  .readease-shell[data-focus="true"] .readease-article h1,
  .readease-shell[data-focus="true"] .readease-article h2,
  .readease-shell[data-focus="true"] .readease-article h3,
  .readease-shell[data-focus="true"] .readease-article h4,
  .readease-shell[data-focus="true"] .readease-article h5,
  .readease-shell[data-focus="true"] .readease-article h6 {
    opacity: 0.3;
    transition: opacity 140ms ease, outline-color 140ms ease;
  }

  .readease-shell[data-focus="true"] .readease-article [${FOCUS_ACTIVE_ATTR}="true"],
  .readease-shell[data-focus="true"] .readease-article [${FOCUS_ACTIVE_ATTR}="true"] * {
    opacity: 1;
  }

  .readease-shell[data-focus="true"] .readease-article [${FOCUS_ACTIVE_ATTR}="true"] {
    border-radius: 6px;
    outline: 2px solid var(--re-ruler-border, rgba(202, 138, 4, 0.6));
    outline-offset: 6px;
  }

  .readease-footer {
    margin-top: 48px;
    padding-top: 20px;
    border-top: 1px solid var(--re-border, #e2e8f0);
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    font-size: 13px;
    color: var(--re-muted, #64748b);
  }
${AUDIO_BAR_STYLES}
`;

function createSvgIcon(paths, size = 16) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = paths;
  return svg;
}

const BOOK_ICON =
  '<path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H10a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4.5A2.5 2.5 0 0 0 2 19.5Z" />' +
  '<path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H14a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h5.5a2.5 2.5 0 0 1 2.5 2.5Z" />';

const SETTINGS_ICON =
  '<circle cx="12" cy="12" r="3" />' +
  '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />';

const CLOSE_ICON = '<path d="M18 6 6 18" /><path d="m6 6 12 12" />';

let activeState = null;

function applyCssVars(host, shell, rawPrefs) {
  const prefs = normalizeReadingPreferences(rawPrefs);
  const theme = getThemePalette(prefs.theme);
  const fontCss = getFontFamilyCss(prefs);
  const spacing = getEffectiveSpacing(prefs);

  host.style.setProperty('--re-bg', theme.background);
  host.style.setProperty('--re-surface', theme.surface);
  host.style.setProperty('--re-text', theme.text);
  host.style.setProperty('--re-muted', theme.muted);
  host.style.setProperty('--re-border', theme.border);
  host.style.setProperty('--re-accent', theme.accent);
  host.style.setProperty('--re-code-bg', theme.codeBg);
  host.style.setProperty('--re-code-text', theme.codeText);
  host.style.setProperty('--re-ruler-border', theme.rulerBorder);
  host.style.setProperty('--re-font', fontCss);
  host.style.setProperty('--re-font-size', `${prefs.fontSize}px`);
  host.style.setProperty('--re-font-weight', String(prefs.fontWeight));
  host.style.setProperty('--re-letter-spacing', `${spacing.letterSpacing}em`);
  host.style.setProperty('--re-word-spacing', `${spacing.wordSpacing}em`);
  host.style.setProperty('--re-line-height', String(spacing.lineHeight));
  host.style.setProperty('--re-paragraph-spacing', `${spacing.paragraphSpacing}em`);

  shell.setAttribute('data-theme', prefs.theme);
  shell.setAttribute('data-focus', String(prefs.focusMode));
}

function restorePageState() {
  if (!activeState) return;

  const {
    host,
    audioBar,
    prevHtmlOverflow,
    prevBodyOverflow,
    prevAriaHidden,
    prevFocus,
    keydownHandler,
  } = activeState;

  if (audioBar) {
    audioBar.destroy();
  }

  document.removeEventListener('keydown', keydownHandler, true);

  if (host?.parentNode) {
    host.parentNode.removeChild(host);
  }

  document.documentElement.style.overflow = prevHtmlOverflow;
  if (document.body) {
    document.body.style.overflow = prevBodyOverflow;
  }

  for (const [el, prevValue] of prevAriaHidden.entries()) {
    if (prevValue === null) {
      el.removeAttribute('aria-hidden');
    } else {
      el.setAttribute('aria-hidden', prevValue);
    }
  }

  if (prevFocus && typeof prevFocus.focus === 'function') {
    try {
      prevFocus.focus({ preventScroll: true });
    } catch {
      // Ignore if element is no longer focusable.
    }
  }

  activeState = null;
}

export function isReaderOpen() {
  return Boolean(activeState && document.getElementById(READER_HOST_ID));
}

export function updateReaderLanguage(languageCode) {
  if (!activeState) return;
  const select = activeState.shadow.querySelector('#readease-lang-select');
  if (select && select.value !== languageCode) {
    select.value = languageCode;
  }
  if (activeState.audioBar) {
    activeState.audioBar.setLanguage(languageCode);
  }
}

export function setReaderStatus(message, tone = 'info') {
  if (!activeState) return;
  const banner = activeState.shadow.querySelector('.readease-status-banner');
  if (!banner) return;
  if (!message) {
    banner.textContent = '';
    banner.classList.remove('is-visible', 'is-error');
    return;
  }
  banner.textContent = message;
  banner.classList.add('is-visible');
  banner.classList.toggle('is-error', tone === 'error');
}

export function reloadReaderAudio() {
  if (activeState?.audioBar) {
    activeState.audioBar.reloadContent();
  }
}

export function applyReaderPreferences(rawPrefs) {
  if (!activeState) return;
  const prefs = normalizeReadingPreferences(rawPrefs);
  applyCssVars(activeState.host, activeState.shell, prefs);
  activeState.focusBtn.classList.toggle('readease-btn-active', prefs.focusMode);
  activeState.focusBtn.setAttribute('aria-pressed', String(prefs.focusMode));
  activeState.rulerBtn.classList.toggle('readease-btn-active', prefs.readingRuler);
  activeState.rulerBtn.setAttribute('aria-pressed', String(prefs.readingRuler));
}

export function closeReader() {
  restorePageState();
}

/**
 * Mount the isolated Shadow DOM reader mode overlay without modifying original DOM content.
 */
export function openReader(article, options = {}) {
  const {
    targetLanguage = DEFAULT_LANGUAGE_CODE,
    preferences = DEFAULT_READING_PREFERENCES,
    onExit = () => closeReader(),
    onOpenSettings = () => {},
    onLanguageChange = () => {},
    onPreferencesPatch = () => {},
  } = options;

  const initialPrefs = normalizeReadingPreferences(preferences);

  // Replace existing overlay cleanly if already open.
  if (activeState) {
    restorePageState();
  }

  const prevFocus = document.activeElement;
  const prevHtmlOverflow = document.documentElement.style.overflow;
  const prevBodyOverflow = document.body ? document.body.style.overflow : '';
  const prevAriaHidden = new Map();

  for (const child of document.body ? document.body.children : []) {
    prevAriaHidden.set(child, child.getAttribute('aria-hidden'));
    child.setAttribute('aria-hidden', 'true');
  }

  const host = document.createElement('div');
  host.id = READER_HOST_ID;
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-modal', 'true');
  host.setAttribute('aria-label', `ReadEase reading mode: ${article.title}`);

  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = READER_STYLES;
  shadow.appendChild(style);

  const shell = document.createElement('div');
  shell.className = 'readease-shell';
  applyCssVars(host, shell, initialPrefs);

  // Toolbar
  const toolbar = document.createElement('header');
  toolbar.className = 'readease-toolbar';

  const brand = document.createElement('div');
  brand.className = 'readease-brand';
  const logo = document.createElement('span');
  logo.className = 'readease-logo';
  logo.appendChild(createSvgIcon(BOOK_ICON, 17));
  const brandName = document.createElement('span');
  brandName.className = 'readease-brand-name';
  brandName.textContent = 'ReadEase';
  const brandTag = document.createElement('span');
  brandTag.className = 'readease-brand-tag';
  brandTag.textContent = 'Clean Reading Mode';
  brand.append(logo, brandName, brandTag);

  const controls = document.createElement('div');
  controls.className = 'readease-controls';

  // Quick Reading Ruler toggle inside Reader Mode
  const rulerBtn = document.createElement('button');
  rulerBtn.type = 'button';
  rulerBtn.className = `readease-btn${initialPrefs.readingRuler ? ' readease-btn-active' : ''}`;
  rulerBtn.setAttribute('aria-pressed', String(initialPrefs.readingRuler));
  rulerBtn.textContent = 'Ruler';
  rulerBtn.addEventListener('click', () => {
    const next = rulerBtn.getAttribute('aria-pressed') !== 'true';
    onPreferencesPatch({ readingRuler: next });
  });

  // Quick Focus Mode toggle inside Reader Mode
  const focusBtn = document.createElement('button');
  focusBtn.type = 'button';
  focusBtn.className = `readease-btn${initialPrefs.focusMode ? ' readease-btn-active' : ''}`;
  focusBtn.setAttribute('aria-pressed', String(initialPrefs.focusMode));
  focusBtn.textContent = 'Focus';
  focusBtn.addEventListener('click', () => {
    const next = focusBtn.getAttribute('aria-pressed') !== 'true';
    onPreferencesPatch({ focusMode: next });
  });

  // Translation controls
  const langGroup = document.createElement('div');
  langGroup.className = 'readease-lang-group';
  const langLabel = document.createElement('label');
  langLabel.className = 'readease-lang-label';
  langLabel.setAttribute('for', 'readease-lang-select');
  langLabel.textContent = 'Translate';
  const langSelect = document.createElement('select');
  langSelect.id = 'readease-lang-select';
  langSelect.className = 'readease-select';
  for (const lang of SUPPORTED_LANGUAGES) {
    const opt = document.createElement('option');
    opt.value = lang.code;
    opt.textContent = `${lang.label} — ${lang.nativeLabel}`;
    langSelect.appendChild(opt);
  }
  langSelect.value = targetLanguage;

  const statusBanner = document.createElement('div');
  statusBanner.className = 'readease-status-banner';
  statusBanner.setAttribute('data-readease-ui', 'true');
  statusBanner.setAttribute('role', 'status');

  langSelect.addEventListener('change', (event) => {
    const nextCode = event.target.value;
    const selected = SUPPORTED_LANGUAGES.find((l) => l.code === nextCode);
    onLanguageChange(nextCode);

    if (nextCode === 'eng_Latn') {
      statusBanner.classList.remove('is-visible');
      statusBanner.textContent = '';
    } else if (selected) {
      statusBanner.textContent = `Translating article into ${selected.label} (${selected.nativeLabel})…`;
      statusBanner.classList.add('is-visible');
    }
  });

  langGroup.append(langLabel, langSelect);

  // Reading settings button
  const settingsBtn = document.createElement('button');
  settingsBtn.type = 'button';
  settingsBtn.className = 'readease-btn';
  settingsBtn.appendChild(createSvgIcon(SETTINGS_ICON, 15));
  const settingsText = document.createElement('span');
  settingsText.textContent = 'Reading settings';
  settingsBtn.appendChild(settingsText);
  settingsBtn.addEventListener('click', () => onOpenSettings());

  // Exit button
  const exitBtn = document.createElement('button');
  exitBtn.type = 'button';
  exitBtn.className = 'readease-btn readease-btn-exit';
  exitBtn.appendChild(createSvgIcon(CLOSE_ICON, 15));
  const exitText = document.createElement('span');
  exitText.textContent = 'Exit reader mode';
  exitBtn.appendChild(exitText);
  exitBtn.addEventListener('click', () => onExit());

  controls.append(rulerBtn, focusBtn, langGroup, settingsBtn, exitBtn);
  toolbar.append(brand, controls);

  // Article body
  const scrollArea = document.createElement('div');
  scrollArea.className = 'readease-scroll';

  const container = document.createElement('article');
  container.className = 'readease-container';
  if (article.lang) container.setAttribute('lang', article.lang);
  if (article.dir) container.setAttribute('dir', article.dir);

  const meta = document.createElement('div');
  meta.className = 'readease-meta';
  meta.setAttribute('data-readease-ui', 'true');
  if (article.siteName) {
    const siteEl = document.createElement('span');
    siteEl.className = 'readease-site';
    siteEl.textContent = article.siteName;
    meta.appendChild(siteEl);
  }
  const timeEl = document.createElement('span');
  timeEl.textContent = `${article.readingMinutes} min read · ${article.wordCount.toLocaleString()} words`;
  meta.appendChild(timeEl);

  const titleEl = document.createElement('h1');
  titleEl.className = 'readease-title';
  titleEl.textContent = article.title;

  container.append(meta, titleEl);

  if (article.byline) {
    const bylineEl = document.createElement('p');
    bylineEl.className = 'readease-byline';
    bylineEl.textContent = article.byline;
    container.appendChild(bylineEl);
  }

  container.appendChild(statusBanner);

  const contentEl = document.createElement('div');
  contentEl.className = 'readease-article';
  contentEl.innerHTML = article.contentHtml;
  container.appendChild(contentEl);

  // Focus mode tracking inside Shadow DOM article
  let activeFocusBlock = null;
  const updateFocusBlock = (target) => {
    const block = target?.closest ? target.closest(FOCUS_BLOCK_SELECTOR) : null;
    if (!block || !contentEl.contains(block) || block === activeFocusBlock) return;
    if (activeFocusBlock) activeFocusBlock.removeAttribute(FOCUS_ACTIVE_ATTR);
    activeFocusBlock = block;
    activeFocusBlock.setAttribute(FOCUS_ACTIVE_ATTR, 'true');
  };
  contentEl.addEventListener('pointerover', (e) => updateFocusBlock(e.target), { passive: true });
  contentEl.addEventListener('focusin', (e) => updateFocusBlock(e.target), { passive: true });
  contentEl.addEventListener('touchstart', (e) => updateFocusBlock(e.target), { passive: true });

  // Footer with exit/return button
  const footer = document.createElement('footer');
  footer.className = 'readease-footer';
  footer.setAttribute('data-readease-ui', 'true');
  const sourceInfo = document.createElement('span');
  sourceInfo.textContent = 'Reading extracted content from the current page.';
  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'readease-btn';
  backBtn.textContent = 'Return to original page';
  backBtn.addEventListener('click', () => onExit());
  footer.append(sourceInfo, backBtn);
  container.appendChild(footer);

  scrollArea.appendChild(container);
  const audioBar = createAudioBar({
    articleRoot: contentEl,
    initialLanguage: targetLanguage,
  });
  shell.append(toolbar, audioBar.element, scrollArea);
  shadow.appendChild(shell);

  const keydownHandler = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onExit();
    }
  };
  document.addEventListener('keydown', keydownHandler, true);

  document.documentElement.style.overflow = 'hidden';
  if (document.body) {
    document.body.style.overflow = 'hidden';
  }

  document.documentElement.appendChild(host);
  exitBtn.focus({ preventScroll: true });

  activeState = {
    host,
    shell,
    shadow,
    audioBar,
    focusBtn,
    rulerBtn,
    prevHtmlOverflow,
    prevBodyOverflow,
    prevAriaHidden,
    prevFocus,
    keydownHandler,
  };

  return {
    title: article.title,
    wordCount: article.wordCount,
    readingMinutes: article.readingMinutes,
    structure: article.structure,
  };
}
