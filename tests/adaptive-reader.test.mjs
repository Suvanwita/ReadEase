import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import {
  applyAdaptivePreferencesToPage,
  clearAdaptivePreferencesFromPage,
  COLOR_THEMES,
  createProfile,
  DEFAULT_READING_PREFERENCES,
  getEffectiveSpacing,
  isFocusModeActive,
  isReadingRulerActive,
  normalizeReadingPreferences,
} from '../packages/adaptive-reader/src/index.js';
import { extractArticle } from '../packages/content-engine/src/index.js';
import {
  applyReaderPreferences,
  closeReader,
  openReader,
} from '../apps/extension/src/content/readerView.js';

const SAMPLE_HTML = `<!doctype html>
<html lang="en">
<head><title>Adaptive Reading Test Article</title></head>
<body>
  <article>
    <h1>Adaptive Reading Test Article</h1>
    <p id="p1">First paragraph with clear reading structure and comfortable line length for testing adaptive typography controls.</p>
    <p id="p2">Second paragraph used to verify spacing, theme colors, reading ruler movement, and focus mode emphasis.</p>
  </article>
</body>
</html>`;

test('normalizes preferences and clamps out-of-range values', () => {
  const result = normalizeReadingPreferences({
    fontSize: 99,
    fontWeight: 550,
    fontFamily: 'unknown',
    letterSpacing: -1,
    wordSpacing: 5,
    lineHeight: 0.5,
    paragraphSpacing: 10,
    theme: 'invalid',
  });

  assert.equal(result.fontSize, 32);
  assert.equal(result.fontWeight, DEFAULT_READING_PREFERENCES.fontWeight);
  assert.equal(result.fontFamily, DEFAULT_READING_PREFERENCES.fontFamily);
  assert.equal(result.letterSpacing, 0);
  assert.equal(result.wordSpacing, 0.5);
  assert.equal(result.lineHeight, 1.2);
  assert.equal(result.paragraphSpacing, 2.5);
  assert.equal(result.theme, DEFAULT_READING_PREFERENCES.theme);
});

test('dyslexia-friendly mode increases effective letter and word spacing', () => {
  const normal = getEffectiveSpacing({ dyslexiaFriendly: false, letterSpacing: 0.02, wordSpacing: 0.04, lineHeight: 1.5 });
  const dyslexic = getEffectiveSpacing({ dyslexiaFriendly: true, letterSpacing: 0.02, wordSpacing: 0.04, lineHeight: 1.5 });

  assert.ok(dyslexic.letterSpacing > normal.letterSpacing);
  assert.ok(dyslexic.wordSpacing > normal.wordSpacing);
  assert.ok(dyslexic.lineHeight >= 1.8);
});

test('supports all four color themes and custom profiles', () => {
  const ids = COLOR_THEMES.map((t) => t.id);
  assert.deepEqual(ids, ['light', 'dark', 'warm', 'high-contrast']);

  const profile = createProfile('Night High Contrast', {
    theme: 'high-contrast',
    fontSize: 22,
    readingRuler: true,
    focusMode: true,
  });

  assert.ok(profile.id.startsWith('profile_'));
  assert.equal(profile.name, 'Night High Contrast');
  assert.equal(profile.builtin, false);
  assert.equal(profile.settings.theme, 'high-contrast');
  assert.equal(profile.settings.fontSize, 22);
});

test('applies styles, reading ruler, and focus mode on live webpage without mutating content', () => {
  const dom = new JSDOM(SAMPLE_HTML, { url: 'https://example.com/article' });
  const prevDocument = globalThis.document;
  globalThis.document = dom.window.document;

  try {
    const p1Text = dom.window.document.getElementById('p1').textContent;

    applyAdaptivePreferencesToPage({
      applyToPage: true,
      fontSize: 22,
      fontWeight: 600,
      letterSpacing: 0.05,
      wordSpacing: 0.1,
      lineHeight: 2,
      paragraphSpacing: 1.8,
      theme: 'dark',
      readingRuler: true,
      focusMode: true,
    });

    assert.equal(dom.window.document.documentElement.getAttribute('data-readease-adaptive'), 'true');
    assert.equal(dom.window.document.documentElement.getAttribute('data-readease-theme'), 'dark');
    assert.ok(dom.window.document.getElementById('readease-adaptive-styles'));
    assert.equal(isReadingRulerActive(), true);
    assert.equal(isFocusModeActive(), true);

    // Move pointer to verify reading ruler tracks Y position
    const rulerHost = dom.window.document.getElementById('readease-reading-ruler-host');
    const band = rulerHost.shadowRoot.querySelector('.readease-ruler-band');
    const moveEvent = new dom.window.MouseEvent('mousemove', { clientY: 240, bubbles: true });
    dom.window.document.dispatchEvent(moveEvent);
    assert.equal(band.style.top, '240px');

    // Update ruler height, opacity, and color dynamically while mounted
    applyAdaptivePreferencesToPage({
      readingRuler: true,
      rulerHeight: 64,
      rulerOpacity: 40,
      rulerColor: 'pink',
    });
    assert.equal(band.style.height, '64px');
    assert.equal(band.style.opacity, '0.4');
    assert.match(band.style.backgroundColor, /254,\s*205,\s*211/);

    // Original text untouched
    assert.equal(dom.window.document.getElementById('p1').textContent, p1Text);

    // Clean removal restores page cleanly
    clearAdaptivePreferencesFromPage();
    assert.equal(dom.window.document.getElementById('readease-adaptive-styles'), null);
    assert.equal(dom.window.document.documentElement.getAttribute('data-readease-adaptive'), null);
    assert.equal(isReadingRulerActive(), false);
    assert.equal(isFocusModeActive(), false);
  } finally {
    clearAdaptivePreferencesFromPage();
    globalThis.document = prevDocument;
  }
});

test('updates Shadow DOM Reader View CSS variables immediately on preference change', () => {
  const dom = new JSDOM(SAMPLE_HTML, { url: 'https://example.com/article' });
  const prevDocument = globalThis.document;
  globalThis.document = dom.window.document;

  try {
    const article = extractArticle(dom.window.document, { url: dom.window.location.href });
    openReader(article, {
      preferences: { theme: 'light', fontSize: 18, focusMode: false },
    });

    const host = dom.window.document.getElementById('readease-reader-host');
    assert.equal(host.style.getPropertyValue('--re-font-size'), '18px');

    applyReaderPreferences({ theme: 'high-contrast', fontSize: 24, focusMode: true });
    assert.equal(host.style.getPropertyValue('--re-font-size'), '24px');
    assert.equal(host.style.getPropertyValue('--re-bg'), '#000000');
    assert.equal(host.shadowRoot.querySelector('.readease-shell').getAttribute('data-focus'), 'true');
  } finally {
    closeReader();
    globalThis.document = prevDocument;
  }
});
