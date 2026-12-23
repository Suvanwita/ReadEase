import { describe, expect, it, beforeEach } from 'vitest';
import axe from 'axe-core';
import { extractArticle } from '../../packages/content-engine/src/index.js';
import {
  applyAdaptivePreferencesToPage,
  clearAdaptivePreferencesFromPage,
  isFocusModeActive,
  isReadingRulerActive,
} from '../../packages/adaptive-reader/src/index.js';
import {
  clearTranslationCache,
  InPageTranslator,
} from '../../packages/translation-engine/src/index.js';
import {
  clearReadingProgressStore,
  getReadingHistory,
  getReadingPosition,
  loadPersonalizationState,
  recordReadingHistory,
  saveProfilesState,
  saveReadingPosition,
} from '../../packages/personalization/src/index.js';
import {
  applyReaderPreferences,
  closeReader,
  isReaderOpen,
  openReader,
  setReaderStatus,
} from '../../apps/extension/src/content/readerView.js';
import { MESSAGE_TYPES, STORAGE_KEYS } from '../../packages/shared/src/index.js';

const ARTICLE_HTML = `
  <header role="banner">
    <nav aria-label="Main"><a href="/home">Home</a><a href="/about">About</a></nav>
  </header>
  <main>
    <article id="story">
      <h1>Accessible Digital Reading Platforms</h1>
      <p>Adaptive typography and clear structure make long technical documents easier to understand for every reader.</p>
      <p>When readers control font size, spacing, and color contrast, comprehension improves without removing original website features.</p>
      <ul>
        <li>Clean extraction preserves headings and lists.</li>
        <li>Translation maps back to exact original text nodes.</li>
      </ul>
      <p>Explore the <a href="https://example.com/docs">documentation portal</a> for more reading tips.</p>
    </article>
  </main>
  <aside role="complementary" class="advertisement">Sponsored Banner Ad</aside>
`;

describe('ReadEase cross-module integration', () => {
  beforeEach(async () => {
    closeReader();
    clearAdaptivePreferencesFromPage();
    await clearTranslationCache();
    await clearReadingProgressStore();
    document.body.innerHTML = ARTICLE_HTML;
  });

  it('extracts article, opens Reader View, applies adaptive settings, translates, updates status, and restores cleanly', async () => {
    const origBodyHtml = document.body.innerHTML;
    const article = extractArticle(document, { url: 'https://example.com/articles/reading' });
    expect(article).not.toBeNull();
    expect(article.title).toBe('Accessible Digital Reading Platforms');
    expect(article.textContent).not.toContain('Sponsored Banner Ad');

    openReader(article, {
      targetLanguage: 'eng_Latn',
      preferences: { theme: 'warm', fontSize: 20, focusMode: true, readingRuler: false },
    });
    expect(isReaderOpen()).toBe(true);

    const host = document.getElementById('readease-reader-host');
    const container = host.shadowRoot.querySelector('.readease-container');
    expect(container).not.toBeNull();

    // Update adaptive prefs live inside Reader View
    applyReaderPreferences({ theme: 'dark', fontSize: 24, focusMode: false, readingRuler: true });
    expect(host.style.getPropertyValue('--re-font-size')).toBe('24px');
    expect(host.style.getPropertyValue('--re-bg')).toBe('#111827');

    // Verify status banner has data-readease-ui="true" so MutationObserver ignores it
    setReaderStatus('Translating into Hindi…');
    const banner = host.shadowRoot.querySelector('.readease-status-banner');
    expect(banner.getAttribute('data-readease-ui')).toBe('true');
    expect(banner.classList.contains('is-visible')).toBe(true);

    // Error state toggles error styling cleanly
    setReaderStatus('Service unavailable (HTTP 503)', 'error');
    expect(banner.classList.contains('is-error')).toBe(true);
    expect(banner.textContent).toContain('503');

    // Translate inside Reader View container — UI chrome must NOT be sent for translation
    const sent = [];
    const translator = new InPageTranslator({
      translateSegments: async (segments, lang) => {
        sent.push(...segments);
        return segments.map((s) => `[${lang}] ${s}`);
      },
      debounceMs: 20,
    });

    const hi = await translator.translateRoot(container, 'hin_Deva', 'article');
    expect(hi.translatedCount).toBeGreaterThan(0);
    expect(sent.every((s) => !s.includes('Service unavailable'))).toBe(true);
    expect(sent.every((s) => !s.includes('Return to original page'))).toBe(true);

    // Switch Hindi -> Bengali translates from original English snapshot
    const bnSent = [];
    translator.translateSegments = async (segments, lang) => {
      bnSent.push(...segments);
      return segments.map((s) => `[${lang}] ${s}`);
    };
    await translator.translateRoot(container, 'ben_Beng', 'article');
    expect(bnSent.every((s) => !s.includes('[hin_Deva]'))).toBe(true);

    // Restore original text & close Reader View
    translator.restoreOriginal();
    closeReader();
    expect(isReaderOpen()).toBe(false);
    expect(document.body.innerHTML).toBe(origBodyHtml);
  });

  it('applies and cleans up live page adaptive styles, reading ruler, and focus mode', () => {
    applyAdaptivePreferencesToPage({
      applyToPage: true,
      theme: 'high-contrast',
      fontSize: 22,
      readingRuler: true,
      focusMode: true,
    });
    expect(isReadingRulerActive()).toBe(true);
    expect(isFocusModeActive()).toBe(true);

    clearAdaptivePreferencesFromPage();
    expect(isReadingRulerActive()).toBe(false);
    expect(isFocusModeActive()).toBe(false);
    expect(document.getElementById('readease-adaptive-styles')).toBeNull();
  });

  it('persists profiles, reading history, and reading position and recovers from corrupt storage', async () => {
    const store = new Map();
    const fakeStorage = {
      async get(keys) {
        const out = {};
        for (const k of keys) if (store.has(k)) out[k] = store.get(k);
        return out;
      },
      async set(patch) {
        for (const [k, v] of Object.entries(patch)) store.set(k, v);
      },
    };

    // Corrupt values recover safely
    store.set(STORAGE_KEYS.READING_PROFILES, 'bad-data');
    store.set(STORAGE_KEYS.READING_PREFERENCES, { fontSize: -10, theme: 'invalid' });
    const recovered = await loadPersonalizationState(fakeStorage);
    expect(recovered.profiles).toEqual([]);
    expect(recovered.preferences.fontSize).toBe(14);
    expect(recovered.activeProfileId).toBe('default');

    // Valid profiles persist
    await saveProfilesState(
      [{ id: 'focus', name: 'Focus', settings: { focusMode: true, theme: 'warm', fontSize: 20 } }],
      'focus',
      fakeStorage
    );
    const reloaded = await loadPersonalizationState(fakeStorage);
    expect(reloaded.activeProfileId).toBe('focus');
    expect(reloaded.profiles[0].settings.focusMode).toBe(true);

    await saveReadingPosition('https://example.com/a?q=1', {
      sentenceIndex: 3,
      paragraphIndex: 1,
      totalSentences: 10,
    });
    await recordReadingHistory('https://example.com/a?q=1', {
      title: 'Test Article',
      wordCount: 300,
      readingMinutes: 2,
    });

    expect((await getReadingPosition('https://example.com/a')).sentenceIndex).toBe(3);
    expect((await getReadingHistory(5))[0].title).toBe('Test Article');
  });

  it('verifies shared message type contracts have unique non-empty values', () => {
    const values = Object.values(MESSAGE_TYPES);
    expect(values.every((v) => typeof v === 'string' && v.startsWith('READEASE_'))).toBe(true);
    expect(new Set(values).size).toBe(values.length);
  });

  it('passes axe-core accessibility checks on Reader View markup', async () => {
    const article = extractArticle(document, { url: 'https://example.com/articles/a11y' });
    openReader(article, { targetLanguage: 'eng_Latn', preferences: { theme: 'light' } });

    const host = document.getElementById('readease-reader-host');
    const results = await axe.run(host.shadowRoot, {
      rules: {
        // Color contrast cannot be computed reliably without a real browser layout engine in jsdom.
        'color-contrast': { enabled: false },
      },
    });

    expect(results.violations).toEqual([]);
    closeReader();
  });
});
