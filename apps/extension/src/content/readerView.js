import { DEFAULT_LANGUAGE_CODE, SUPPORTED_LANGUAGES } from '@readease/shared';

const READER_HOST_ID = 'readease-reader-host';

const READER_STYLES = `
  :host {
    all: initial;
    display: block;
    position: fixed;
    inset: 0;
    z-index: 2147483647;
    font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI",
      Roboto, "Helvetica Neue", Arial, sans-serif;
    color: #1f2937;
    background: #fbfaf7;
  }

  *, *::before, *::after {
    box-sizing: border-box;
  }

  .readease-shell {
    position: fixed;
    inset: 0;
    display: flex;
    flex-direction: column;
    background: #fbfaf7;
    color: #1f2937;
    overflow: hidden;
  }

  .readease-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 20px;
    background: rgba(255, 255, 255, 0.94);
    backdrop-filter: blur(8px);
    border-bottom: 1px solid #e5e7eb;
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
    color: #0f172a;
  }

  .readease-brand-tag {
    font-size: 12px;
    color: #64748b;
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
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    padding: 4px 8px;
  }

  .readease-lang-label {
    font-size: 12px;
    font-weight: 500;
    color: #475569;
  }

  .readease-select {
    font: inherit;
    font-size: 13px;
    color: #0f172a;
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
    border: 1px solid #cbd5e1;
    background: #ffffff;
    color: #0f172a;
    cursor: pointer;
    transition: background-color 120ms ease, border-color 120ms ease;
  }

  .readease-btn:hover {
    background: #f1f5f9;
    border-color: #94a3b8;
  }

  .readease-btn-exit {
    background: #0f172a;
    border-color: #0f172a;
    color: #ffffff;
  }

  .readease-btn-exit:hover {
    background: #1e293b;
    border-color: #1e293b;
  }

  .readease-btn:focus-visible,
  .readease-lang-group:focus-within,
  .readease-select:focus-visible {
    outline: 2px solid #0d9488;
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
    color: #64748b;
    margin-bottom: 14px;
  }

  .readease-site {
    font-weight: 600;
    color: #0f766e;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    font-size: 11px;
  }

  .readease-title {
    font-family: Georgia, "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Palatino, serif;
    font-size: clamp(28px, 4vw, 38px);
    line-height: 1.22;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: #0f172a;
    margin: 0 0 14px;
  }

  .readease-byline {
    font-size: 14px;
    color: #475569;
    margin: 0 0 28px;
    padding-bottom: 20px;
    border-bottom: 1px solid #e2e8f0;
  }

  .readease-status-banner {
    display: none;
    margin: 0 0 20px;
    padding: 10px 14px;
    border-radius: 10px;
    border: 1px solid #ccfbf1;
    background: #f0fdfa;
    color: #115e59;
    font-size: 13px;
  }

  .readease-status-banner.is-visible {
    display: block;
  }

  .readease-article {
    font-family: Georgia, "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Palatino, serif;
    font-size: 18px;
    line-height: 1.75;
    color: #1f2937;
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
    font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #0f172a;
    font-weight: 700;
    line-height: 1.3;
    letter-spacing: -0.015em;
    margin: 1.9em 0 0.7em;
  }

  .readease-article h1 { font-size: 1.6em; }
  .readease-article h2 { font-size: 1.4em; }
  .readease-article h3 { font-size: 1.2em; }
  .readease-article h4 { font-size: 1.05em; }

  .readease-article p {
    margin: 0 0 1.25em;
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
    color: #0f766e;
    text-decoration: underline;
    text-decoration-thickness: 1.5px;
    text-underline-offset: 2px;
  }

  .readease-article a:hover {
    color: #115e59;
  }

  .readease-article img {
    display: block;
    max-width: 100%;
    height: auto;
    margin: 1.6em auto 0.6em;
    border-radius: 10px;
    background: #e2e8f0;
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
    color: #64748b;
  }

  .readease-article blockquote {
    margin: 1.6em 0;
    padding: 0.2em 0 0.2em 1.2em;
    border-left: 4px solid #0d9488;
    color: #334155;
    font-style: italic;
  }

  .readease-article pre {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
    font-size: 14px;
    line-height: 1.6;
    background: #0f172a;
    color: #e2e8f0;
    padding: 16px 18px;
    border-radius: 10px;
    overflow-x: auto;
    margin: 1.6em 0;
  }

  .readease-article code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
    font-size: 0.88em;
    background: #e2e8f0;
    color: #0f172a;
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
    border: 1px solid #cbd5e1;
    padding: 8px 12px;
    text-align: left;
  }

  .readease-article th {
    background: #f1f5f9;
    font-weight: 600;
    color: #0f172a;
  }

  .readease-article hr {
    border: 0;
    border-top: 1px solid #e2e8f0;
    margin: 2em 0;
  }

  .readease-footer {
    margin-top: 48px;
    padding-top: 20px;
    border-top: 1px solid #e2e8f0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    font-size: 13px;
    color: #64748b;
  }

  .readease-source-link {
    color: #0f766e;
    text-decoration: none;
    font-weight: 500;
  }

  .readease-source-link:hover {
    text-decoration: underline;
  }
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

function restorePageState() {
  if (!activeState) return;

  const {
    host,
    prevHtmlOverflow,
    prevBodyOverflow,
    prevAriaHidden,
    prevFocus,
    keydownHandler,
  } = activeState;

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
    onExit = () => closeReader(),
    onOpenSettings = () => {},
    onLanguageChange = () => {},
  } = options;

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
  statusBanner.setAttribute('role', 'status');

  langSelect.addEventListener('change', (event) => {
    const nextCode = event.target.value;
    const selected = SUPPORTED_LANGUAGES.find((l) => l.code === nextCode);
    onLanguageChange(nextCode);

    if (selected) {
      statusBanner.textContent = `Target language set to ${selected.label} (${selected.code}). Live translation pipeline will connect in a future update.`;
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

  controls.append(langGroup, settingsBtn, exitBtn);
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

  // Footer with exit/return link
  const footer = document.createElement('footer');
  footer.className = 'readease-footer';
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
  shell.append(toolbar, scrollArea);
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
    shadow,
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
