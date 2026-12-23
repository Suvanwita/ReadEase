import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import {
  clearTranslationCache,
  InPageTranslator,
  locateMainArticleElement,
} from '../packages/translation-engine/src/index.js';

const WEBPAGE_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>ReadEase Translation Test</title>
  <style>.hidden { display: none; }</style>
</head>
<body>
  <nav><a id="nav-link" href="/home">Navigation Home</a></nav>
  <article id="main-article">
    <h1 id="headline">Accessible Reading for Everyone</h1>
    <p id="intro">Clear language helps <a id="inline-link" href="https://example.com/guide">every learner</a> understand complex ideas quickly.</p>
    <ul>
      <li id="item-1">Simple typography reduces fatigue.</li>
      <li id="item-2">Multilingual access expands reach.</li>
    </ul>
    <table>
      <tr><td id="cell-1">Table Feature</td></tr>
    </table>
    <pre><code id="code-sample">const untouched = true;</code></pre>
    <img id="hero-img" src="https://example.com/hero.png" alt="Hero diagram" />
    <button id="action-btn" type="button">Submit Feedback</button>
    <input id="text-input" type="text" value="Do not translate input" />
    <textarea id="text-area">Do not translate textarea</textarea>
    <div id="editable" contenteditable="true">Editable note</div>
  </article>
  <aside id="sidebar">Sidebar Sponsored Link</aside>
  <div id="readease-reader-host" data-readease-ui="true">Extension UI text</div>
  <script>window.__untouched = 42;</script>
</body>
</html>`;

function createRecorderTranslator() {
  const calls = [];
  const fn = async (segments, targetLanguage) => {
    calls.push({ segments: [...segments], targetLanguage });
    return segments.map((s) => `[${targetLanguage}] ${s}`);
  };
  return { fn, calls };
}

test('full workflow: English -> Hindi -> Bengali -> Hindi -> Restore original English', async () => {
  await clearTranslationCache();
  const dom = new JSDOM(WEBPAGE_HTML, { url: 'https://example.com/article' });
  const { fn, calls } = createRecorderTranslator();
  const translator = new InPageTranslator({ translateSegments: fn, batchSize: 10 });

  const doc = dom.window.document;
  const origHeadline = doc.getElementById('headline').textContent;
  const origNav = doc.getElementById('nav-link').textContent;
  const origCode = doc.getElementById('code-sample').textContent;
  const origEditable = doc.getElementById('editable').textContent;
  const origExtUi = doc.getElementById('readease-reader-host').textContent;
  const origHref = doc.getElementById('inline-link').getAttribute('href');
  const origImgSrc = doc.getElementById('hero-img').getAttribute('src');

  // 1. Translate entire webpage to Hindi
  const hiRes = await translator.translateRoot(doc.body, 'hin_Deva', 'page');
  assert.ok(hiRes.translatedCount >= 6);
  assert.ok(doc.getElementById('headline').textContent.startsWith('[hin_Deva] '));
  assert.ok(doc.getElementById('nav-link').textContent.startsWith('[hin_Deva] '));
  assert.ok(doc.getElementById('inline-link').textContent.startsWith('[hin_Deva] '));
  assert.ok(doc.getElementById('cell-1').textContent.startsWith('[hin_Deva] '));
  assert.ok(doc.getElementById('action-btn').textContent.startsWith('[hin_Deva] '));

  // Skipped elements and attributes must remain untouched
  assert.equal(doc.getElementById('code-sample').textContent, origCode);
  assert.equal(doc.getElementById('editable').textContent, origEditable);
  assert.equal(doc.getElementById('readease-reader-host').textContent, origExtUi);
  assert.equal(doc.getElementById('inline-link').getAttribute('href'), origHref);
  assert.equal(doc.getElementById('hero-img').getAttribute('src'), origImgSrc);

  // 2. Switch Hindi -> Bengali (must translate from ORIGINAL English, not from Hindi!)
  const callsBeforeBn = calls.length;
  await translator.translateRoot(doc.body, 'ben_Beng', 'page');
  const bnSegments = calls.slice(callsBeforeBn).flatMap((c) => c.segments);
  assert.ok(bnSegments.includes(origHeadline), 'Expected original English text sent for Bengali');
  assert.ok(bnSegments.every((s) => !s.includes('[hin_Deva]')), 'Must never double-translate Hindi');
  assert.equal(doc.getElementById('headline').textContent, `[ben_Beng] ${origHeadline}`);

  // 3. Switch Bengali -> Hindi (must hit cache with 0 new API calls!)
  const hiCached = await translator.translateRoot(doc.body, 'hin_Deva', 'page');
  assert.equal(hiCached.apiRequests, 0);
  assert.ok(hiCached.cacheHits > 0);
  assert.equal(doc.getElementById('headline').textContent, `[hin_Deva] ${origHeadline}`);

  // 4. Restore original English
  const restored = translator.restoreOriginal();
  assert.ok(restored.restoredCount >= 6);
  assert.equal(doc.getElementById('headline').textContent, origHeadline);
  assert.equal(doc.getElementById('nav-link').textContent, origNav);
  assert.equal(translator.getStatus().active, false);
});

test('main article translation scopes to Readability-located article container only', async () => {
  await clearTranslationCache();
  const dom = new JSDOM(WEBPAGE_HTML, { url: 'https://example.com/article' });
  const doc = dom.window.document;
  const { fn } = createRecorderTranslator();
  const translator = new InPageTranslator({ translateSegments: fn });

  const articleEl = locateMainArticleElement(doc);
  assert.ok(articleEl);
  assert.equal(articleEl.id, 'main-article');

  await translator.translateRoot(articleEl, 'hin_Deva', 'article');
  assert.ok(doc.getElementById('headline').textContent.startsWith('[hin_Deva] '));
  // Navigation & sidebar stay in original English
  assert.equal(doc.getElementById('nav-link').textContent, 'Navigation Home');
  assert.equal(doc.getElementById('sidebar').textContent, 'Sidebar Sponsored Link');

  translator.restoreOriginal();
});

test('MutationObserver translates newly added dynamic content without duplicating prior nodes', async () => {
  await clearTranslationCache();
  const dom = new JSDOM(WEBPAGE_HTML, { url: 'https://example.com/article' });
  const doc = dom.window.document;
  const { fn, calls } = createRecorderTranslator();
  const translator = new InPageTranslator({ translateSegments: fn, debounceMs: 30 });

  await translator.translateRoot(doc.body, 'hin_Deva', 'page');
  const callsAfterInitial = calls.length;

  const dynamicP = doc.createElement('p');
  dynamicP.id = 'dynamic-p';
  dynamicP.textContent = 'Newly loaded paragraph arrives dynamically.';
  doc.getElementById('main-article').appendChild(dynamicP);

  await new Promise((resolve) => setTimeout(resolve, 100));

  assert.equal(dynamicP.textContent, '[hin_Deva] Newly loaded paragraph arrives dynamically.');
  assert.equal(calls.length, callsAfterInitial + 1);
  assert.deepEqual(calls[calls.length - 1].segments, ['Newly loaded paragraph arrives dynamically.']);

  translator.restoreOriginal();
  assert.equal(dynamicP.textContent, 'Newly loaded paragraph arrives dynamically.');
});

test('selected text translation caches repeat lookups', async () => {
  await clearTranslationCache();
  const { fn, calls } = createRecorderTranslator();
  const translator = new InPageTranslator({ translateSegments: fn });

  const first = await translator.translateText('Good morning.', 'ben_Beng');
  assert.equal(first.cached, false);
  assert.equal(first.translated, '[ben_Beng] Good morning.');
  assert.equal(calls.length, 1);

  const second = await translator.translateText('Good morning.', 'ben_Beng');
  assert.equal(second.cached, true);
  assert.equal(second.translated, '[ben_Beng] Good morning.');
  assert.equal(calls.length, 1);
});
