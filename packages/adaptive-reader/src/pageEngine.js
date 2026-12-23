import {
  getEffectiveSpacing,
  getFontFamilyCss,
  getRulerColor,
  getThemePalette,
  normalizeReadingPreferences,
} from './defaults.js';

const ADAPTIVE_STYLE_ID = 'readease-adaptive-styles';
const FONT_FACE_STYLE_ID = 'readease-font-faces';
const RULER_HOST_ID = 'readease-reading-ruler-host';
const FOCUS_ACTIVE_ATTR = 'data-readease-focus-active';

const FOCUS_BLOCK_SELECTOR = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, pre';

let rulerState = null;
let focusState = null;

function ensureExtensionFontFaces(doc) {
  const getURL = globalThis.chrome?.runtime?.getURL;
  if (!doc?.head || typeof getURL !== 'function') return;
  if (doc.getElementById(FONT_FACE_STYLE_ID)) return;

  const fontStyle = doc.createElement('style');
  fontStyle.id = FONT_FACE_STYLE_ID;
  fontStyle.textContent = `
    @font-face {
      font-family: "Atkinson Hyperlegible";
      font-style: normal;
      font-weight: 400;
      font-display: swap;
      src: url("${getURL('fonts/atkinson-hyperlegible-latin-400-normal.woff2')}") format("woff2");
    }
    @font-face {
      font-family: "Atkinson Hyperlegible";
      font-style: normal;
      font-weight: 700;
      font-display: swap;
      src: url("${getURL('fonts/atkinson-hyperlegible-latin-700-normal.woff2')}") format("woff2");
    }
    @font-face {
      font-family: "OpenDyslexic";
      font-style: normal;
      font-weight: 400;
      font-display: swap;
      src: url("${getURL('fonts/opendyslexic-latin-400-normal.woff2')}") format("woff2");
    }
    @font-face {
      font-family: "OpenDyslexic";
      font-style: normal;
      font-weight: 700;
      font-display: swap;
      src: url("${getURL('fonts/opendyslexic-latin-700-normal.woff2')}") format("woff2");
    }
  `;
  doc.head.appendChild(fontStyle);
}

function buildLivePageCss(prefs) {
  const theme = getThemePalette(prefs.theme);
  const fontCss = getFontFamilyCss(prefs);
  const spacing = getEffectiveSpacing(prefs);

  const rules = [];

  if (prefs.applyToPage) {
    rules.push(`
      html[data-readease-adaptive="true"],
      html[data-readease-adaptive="true"] body {
        background-color: ${theme.background} !important;
        color: ${theme.text} !important;
        font-family: ${fontCss} !important;
        font-weight: ${prefs.fontWeight} !important;
      }

      html[data-readease-adaptive="true"] body *:not(pre):not(code):not(kbd):not(samp):not(svg):not(svg *):not([data-readease-ui="true"]):not([data-readease-ui="true"] *) {
        font-family: ${fontCss} !important;
      }

      html[data-readease-adaptive="true"] body p,
      html[data-readease-adaptive="true"] body li,
      html[data-readease-adaptive="true"] body blockquote,
      html[data-readease-adaptive="true"] body td,
      html[data-readease-adaptive="true"] body th {
        font-family: ${fontCss} !important;
        font-size: ${prefs.fontSize}px !important;
        font-weight: ${prefs.fontWeight} !important;
        letter-spacing: ${spacing.letterSpacing}em !important;
        word-spacing: ${spacing.wordSpacing}em !important;
        line-height: ${spacing.lineHeight} !important;
        color: ${theme.text} !important;
      }

      html[data-readease-adaptive="true"] body p {
        margin-bottom: ${spacing.paragraphSpacing}em !important;
      }

      html[data-readease-adaptive="true"] body h1,
      html[data-readease-adaptive="true"] body h2,
      html[data-readease-adaptive="true"] body h3,
      html[data-readease-adaptive="true"] body h4,
      html[data-readease-adaptive="true"] body h5,
      html[data-readease-adaptive="true"] body h6 {
        font-family: ${fontCss} !important;
        color: ${theme.text} !important;
        letter-spacing: ${spacing.letterSpacing}em !important;
        word-spacing: ${spacing.wordSpacing}em !important;
        line-height: ${Math.max(1.25, spacing.lineHeight - 0.35)} !important;
      }

      html[data-readease-adaptive="true"] body a {
        color: ${theme.accent} !important;
        text-decoration: underline !important;
      }

      html[data-readease-adaptive="true"] body pre,
      html[data-readease-adaptive="true"] body code {
        background-color: ${theme.codeBg} !important;
        color: ${theme.codeText} !important;
      }
    `);
  }

  if (prefs.focusMode) {
    rules.push(`
      html[data-readease-focus="true"] body p,
      html[data-readease-focus="true"] body li,
      html[data-readease-focus="true"] body blockquote,
      html[data-readease-focus="true"] body pre,
      html[data-readease-focus="true"] body h1,
      html[data-readease-focus="true"] body h2,
      html[data-readease-focus="true"] body h3,
      html[data-readease-focus="true"] body h4,
      html[data-readease-focus="true"] body h5,
      html[data-readease-focus="true"] body h6 {
        opacity: 0.34 !important;
        transition: opacity 150ms ease, background-color 150ms ease !important;
      }

      html[data-readease-focus="true"] [${FOCUS_ACTIVE_ATTR}="true"],
      html[data-readease-focus="true"] [${FOCUS_ACTIVE_ATTR}="true"] * {
        opacity: 1 !important;
      }

      html[data-readease-focus="true"] [${FOCUS_ACTIVE_ATTR}="true"] {
        border-radius: 6px;
        outline: 2px solid ${theme.rulerBorder};
        outline-offset: 4px;
      }
    `);
  }

  return rules.join('\n');
}

function getRulerHeight(prefs) {
  return Math.max(20, Math.min(120, Math.round(Number(prefs.rulerHeight) || 32)));
}

function getRulerStyles(prefs) {
  const color = getRulerColor(prefs.rulerColor);
  const ratio = Math.max(0.1, Math.min(1, (Number(prefs.rulerOpacity) || 70) / 100));
  const bgAlpha = Number((ratio * 0.65).toFixed(2));
  return {
    bg: `rgba(${color.rgb}, ${bgAlpha})`,
    border: color.border,
    opacity: String(ratio),
  };
}

function applyBandStyles(band, height, bg, border, opacity) {
  band.style.setProperty('height', `${height}px`, 'important');
  band.style.setProperty('background-color', bg, 'important');
  band.style.setProperty('border-top', `2px solid ${border}`, 'important');
  band.style.setProperty('border-bottom', `2px solid ${border}`, 'important');
  band.style.setProperty('opacity', opacity, 'important');
}

function mountReadingRuler(prefs) {
  const doc = globalThis.document;
  if (!doc) return;

  const height = getRulerHeight(prefs);
  const { bg, border, opacity } = getRulerStyles(prefs);

  // If rulerState was reset (e.g., extension reload) or detached, remove stale host first.
  const existingHost = doc.getElementById(RULER_HOST_ID);
  if (rulerState && (!existingHost || existingHost !== rulerState.host)) {
    unmountReadingRuler();
  }
  if (!rulerState && existingHost) {
    existingHost.remove();
  }

  if (!rulerState) {
    const host = doc.createElement('div');
    host.id = RULER_HOST_ID;
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:2147483647;margin:0;padding:0;border:0;background:transparent;';

    const shadow = host.attachShadow({ mode: 'open' });

    const band = doc.createElement('div');
    band.className = 'readease-ruler-band';
    band.style.cssText = [
      'position:fixed',
      'left:0',
      'right:0',
      'top:40vh',
      'transform:translateY(-50%)',
      'pointer-events:none',
      'box-sizing:border-box',
      'transition:background-color 120ms ease, border-color 120ms ease, height 80ms ease, opacity 80ms ease',
    ].join(';');
    applyBandStyles(band, height, bg, border, opacity);

    shadow.appendChild(band);

    let currentY = 260;
    const updatePosition = (clientY) => {
      if (Number.isFinite(clientY)) {
        currentY = clientY;
        band.style.top = `${clientY}px`;
      }
    };

    const onPointerMove = (e) => updatePosition(e.clientY);
    const onTouchMove = (e) => {
      const touch = e.touches?.[0];
      if (touch) updatePosition(touch.clientY);
    };
    const onKeyDown = (e) => {
      if (!e.altKey) return;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        updatePosition(Math.max(0, currentY - 24));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const maxY = doc.defaultView?.innerHeight || 1200;
        updatePosition(Math.min(maxY, currentY + 24));
      }
    };

    doc.addEventListener('pointermove', onPointerMove, { passive: true });
    doc.addEventListener('mousemove', onPointerMove, { passive: true });
    doc.addEventListener('touchstart', onTouchMove, { passive: true });
    doc.addEventListener('touchmove', onTouchMove, { passive: true });
    doc.addEventListener('keydown', onKeyDown);

    doc.documentElement.appendChild(host);
    rulerState = { host, band, onPointerMove, onTouchMove, onKeyDown };
  } else {
    applyBandStyles(rulerState.band, height, bg, border, opacity);
  }
}

function unmountReadingRuler() {
  if (!rulerState) return;
  const doc = globalThis.document;
  if (doc) {
    doc.removeEventListener('pointermove', rulerState.onPointerMove);
    doc.removeEventListener('mousemove', rulerState.onPointerMove);
    doc.removeEventListener('touchstart', rulerState.onTouchMove);
    doc.removeEventListener('touchmove', rulerState.onTouchMove);
    doc.removeEventListener('keydown', rulerState.onKeyDown);
  }
  rulerState.host.remove();
  rulerState = null;
}

function enableFocusMode() {
  const doc = globalThis.document;
  if (!doc) return;

  doc.documentElement.setAttribute('data-readease-focus', 'true');
  if (focusState) return;

  let activeEl = null;

  const setActive = (candidate) => {
    const block = candidate?.closest ? candidate.closest(FOCUS_BLOCK_SELECTOR) : null;
    if (!block || block === activeEl || block.id === 'readease-reader-host') return;
    if (activeEl) activeEl.removeAttribute(FOCUS_ACTIVE_ATTR);
    activeEl = block;
    activeEl.setAttribute(FOCUS_ACTIVE_ATTR, 'true');
  };

  const onPointerOver = (e) => setActive(e.target);
  const onFocusIn = (e) => setActive(e.target);
  const onTouchStart = (e) => setActive(e.target);

  doc.addEventListener('pointerover', onPointerOver, { passive: true });
  doc.addEventListener('focusin', onFocusIn, { passive: true });
  doc.addEventListener('touchstart', onTouchStart, { passive: true });

  focusState = {
    onPointerOver,
    onFocusIn,
    onTouchStart,
    clearActive: () => {
      if (activeEl) {
        activeEl.removeAttribute(FOCUS_ACTIVE_ATTR);
        activeEl = null;
      }
    },
  };
}

function disableFocusMode() {
  const doc = globalThis.document;
  if (doc) {
    doc.documentElement.removeAttribute('data-readease-focus');
  }
  if (!focusState) return;
  if (doc) {
    doc.removeEventListener('pointerover', focusState.onPointerOver);
    doc.removeEventListener('focusin', focusState.onFocusIn);
    doc.removeEventListener('touchstart', focusState.onTouchStart);
  }
  focusState.clearActive();
  focusState = null;
}

/**
 * Apply adaptive reading styles, reading ruler, and focus mode to the live webpage
 * without permanently mutating any original website DOM content.
 */
export function applyAdaptivePreferencesToPage(rawPrefs, { readerOpen = false } = {}) {
  const doc = globalThis.document;
  if (!doc || !doc.head) return;

  const prefs = normalizeReadingPreferences(rawPrefs);
  const shouldStylePage = !readerOpen && prefs.applyToPage;
  const shouldFocusPage = !readerOpen && prefs.focusMode;

  let styleEl = doc.getElementById(ADAPTIVE_STYLE_ID);

  if (shouldStylePage || readerOpen) {
    ensureExtensionFontFaces(doc);
  }

  if (shouldStylePage || shouldFocusPage) {
    if (!styleEl) {
      styleEl = doc.createElement('style');
      styleEl.id = ADAPTIVE_STYLE_ID;
      doc.head.appendChild(styleEl);
    }
    styleEl.textContent = buildLivePageCss({
      ...prefs,
      applyToPage: shouldStylePage,
      focusMode: shouldFocusPage,
    });
  } else if (styleEl) {
    styleEl.remove();
  }

  if (shouldStylePage) {
    doc.documentElement.setAttribute('data-readease-adaptive', 'true');
    doc.documentElement.setAttribute('data-readease-theme', prefs.theme);
  } else {
    doc.documentElement.removeAttribute('data-readease-adaptive');
    doc.documentElement.removeAttribute('data-readease-theme');
  }

  if (shouldFocusPage) {
    enableFocusMode();
  } else {
    disableFocusMode();
  }

  if (prefs.readingRuler) {
    mountReadingRuler(prefs);
  } else {
    unmountReadingRuler();
  }
}

export function clearAdaptivePreferencesFromPage() {
  const doc = globalThis.document;
  if (doc) {
    doc.getElementById(ADAPTIVE_STYLE_ID)?.remove();
    doc.documentElement.removeAttribute('data-readease-adaptive');
    doc.documentElement.removeAttribute('data-readease-theme');
  }
  disableFocusMode();
  unmountReadingRuler();
}

export function isReadingRulerActive() {
  return Boolean(rulerState && globalThis.document?.getElementById(RULER_HOST_ID));
}

export function isFocusModeActive() {
  return Boolean(focusState && globalThis.document?.documentElement.hasAttribute('data-readease-focus'));
}

export { buildLivePageCss };
