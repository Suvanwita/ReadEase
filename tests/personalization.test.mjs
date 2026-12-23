import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearReadingProgressStore,
  getReadingHistory,
  getReadingPosition,
  loadPersonalizationState,
  makeArticleKey,
  normalizeProfiles,
  recordReadingHistory,
  resolveActiveProfileId,
  saveProfilesState,
  saveReadingPosition,
} from '../packages/personalization/src/index.js';
import {
  DEFAULT_PROFILE_ID,
  DEFAULT_READING_PREFERENCES,
} from '../packages/adaptive-reader/src/index.js';

function createFakeChromeStorage(initial = {}) {
  const data = { ...initial };
  return {
    async get(keys) {
      const out = {};
      for (const k of keys) {
        if (k in data) out[k] = data[k];
      }
      return out;
    },
    async set(patch) {
      Object.assign(data, patch);
    },
    _dump() {
      return { ...data };
    },
  };
}

test('sanitizes corrupt or missing stored profiles and preferences safely', async () => {
  const corruptStorage = createFakeChromeStorage({
    readease_reading_preferences: { fontSize: 999, theme: 'neon', readingRuler: 1 },
    readease_reading_profiles: [
      null,
      { id: '', name: 'Broken' },
      { id: 'default', name: 'Cannot override default' },
      { id: 'p1', name: 'Night Mode', settings: { theme: 'dark', fontSize: 20 } },
      { id: 'p1', name: 'Duplicate ID', settings: { theme: 'light' } },
    ],
    readease_active_profile_id: 'non_existent_id',
  });

  const state = await loadPersonalizationState(corruptStorage);
  assert.equal(state.preferences.fontSize, 32);
  assert.equal(state.preferences.theme, DEFAULT_READING_PREFERENCES.theme);
  assert.equal(state.preferences.readingRuler, true);
  assert.equal(state.profiles.length, 1);
  assert.equal(state.profiles[0].name, 'Night Mode');
  assert.equal(state.activeProfileId, DEFAULT_PROFILE_ID);
});

test('saves profiles and restores them cleanly across storage reload', async () => {
  const storage = createFakeChromeStorage();
  const saved = await saveProfilesState(
    [
      { id: 'study', name: 'Study', settings: { fontSize: 20, focusMode: true, theme: 'warm' } },
      { id: 'night', name: 'Night', settings: { fontSize: 18, theme: 'dark', readingRuler: true } },
    ],
    'night',
    storage
  );

  assert.equal(saved.profiles.length, 2);
  assert.equal(saved.activeProfileId, 'night');

  // Simulate browser restart by loading fresh state from storage
  const restored = await loadPersonalizationState(storage);
  assert.equal(restored.profiles.length, 2);
  assert.equal(restored.activeProfileId, 'night');
  assert.equal(restored.profiles[1].settings.readingRuler, true);

  // Deleting active profile falls back to default
  const afterDelete = await saveProfilesState([restored.profiles[0]], 'night', storage);
  assert.equal(afterDelete.activeProfileId, DEFAULT_PROFILE_ID);
});

test('strips query parameters and hashes from canonical article keys', () => {
  assert.equal(
    makeArticleKey('https://example.com/articles/accessibility?utm_source=test#section-2'),
    'https://example.com/articles/accessibility'
  );
  assert.equal(normalizeProfiles('not-an-array').length, 0);
  assert.equal(resolveActiveProfileId('missing', []), DEFAULT_PROFILE_ID);
});

test('stores and restores reading position and bounded reading history locally', async () => {
  await clearReadingProgressStore();

  await saveReadingPosition('https://news.example.com/story?ref=123', {
    sentenceIndex: 7,
    paragraphIndex: 3,
    totalSentences: 20,
  });

  const pos = await getReadingPosition('https://news.example.com/story');
  assert.equal(pos.sentenceIndex, 7);
  assert.equal(pos.paragraphIndex, 3);
  assert.equal(pos.totalSentences, 20);

  await recordReadingHistory('https://news.example.com/story?ref=123', {
    title: 'Solar Transit Story',
    wordCount: 540,
    readingMinutes: 3,
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  await recordReadingHistory('https://docs.example.com/guide', {
    title: 'Accessibility Guide',
    wordCount: 920,
    readingMinutes: 5,
  });

  const history = await getReadingHistory(10);
  assert.equal(history.length, 2);
  assert.equal(history[0].title, 'Accessibility Guide');
  assert.equal(history[1].title, 'Solar Transit Story');

  await clearReadingProgressStore();
  assert.equal((await getReadingHistory(10)).length, 0);
  assert.equal(await getReadingPosition('https://news.example.com/story'), null);
});
