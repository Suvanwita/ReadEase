import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { extractArticle } from '../packages/content-engine/src/index.js';
import {
  openReader,
  closeReader,
  isReaderOpen,
} from '../apps/extension/src/content/readerView.js';

const NEWS_HTML = `<!doctype html>
<html lang="en">
<head><title>City Unveils Solar Transit Expansion — Daily Chronicle</title></head>
<body>
  <header role="banner">
    <nav role="navigation"><a href="/world">World</a><a href="/tech">Tech</a><a href="/sports">Sports</a></nav>
  </header>
  <div class="advertisement" data-ad="top-banner">Buy SuperGadget 3000 Today!</div>
  <main>
    <article>
      <h1>City Unveils Solar Transit Expansion</h1>
      <p class="byline">By Ananya Sen</p>
      <figure>
        <img src="/images/solar-bus.jpg" alt="Solar-powered electric transit bus" width="800" height="450" />
        <figcaption>One of the newly commissioned solar-charged buses.</figcaption>
      </figure>
      <p>Municipal transport officials announced a multi-year plan on Tuesday to expand electric bus corridors powered by rooftop solar microgrids across three districts.</p>
      <h2>Key Project Milestones</h2>
      <ul>
        <li>Deploy 120 low-floor electric buses by late 2027.</li>
        <li>Install solar canopies at four major depots.</li>
        <li>Introduce real-time accessibility audio announcements on every route.</li>
      </ul>
      <p>Commuters can review the full corridor map on the <a href="/maps/corridors">official transit portal</a> for station-level schedules and step-free access details.</p>
      <blockquote>"Reliable, quiet public transit is an accessibility priority as much as a climate commitment," said the transit director during the briefing.</blockquote>
      <p>Engineers noted that battery storage systems installed at each depot will keep buses operating reliably even during extended monsoon cloud cover, reducing diesel backup dependency.</p>
    </article>
  </main>
  <aside role="complementary" class="related-articles">
    <h3>Trending Stories</h3>
    <a href="/trending/1">Unrelated Celebrity News</a>
  </aside>
  <script>window.__tracker = true;</script>
  <img src="https://ads.example.com/pixel.gif" width="1" height="1" alt="" />
</body>
</html>`;

const EDUCATIONAL_HTML = `<!doctype html>
<html lang="en">
<head><title>Understanding Photosynthesis — Open Learning</title></head>
<body>
  <nav role="navigation"><a href="/courses">Courses</a><a href="/login">Sign In</a></nav>
  <div class="cookie-banner">We use cookies to improve your experience.</div>
  <article>
    <h1>Understanding Photosynthesis</h1>
    <p>Photosynthesis is the biological process by which green plants, algae, and certain bacteria convert light energy into chemical energy stored in glucose molecules.</p>
    <h2>The Two Main Stages</h2>
    <p>Scientists divide photosynthesis into two coordinated stages that take place inside the chloroplast organelles of plant cells.</p>
    <ol>
      <li><strong>Light-dependent reactions:</strong> Occur in the thylakoid membranes, capturing sunlight to generate ATP and NADPH while releasing oxygen gas.</li>
      <li><strong>Calvin cycle:</strong> Takes place in the stroma, using ATP and NADPH to fix carbon dioxide into sugars.</li>
    </ol>
    <h2>Why Chloroplasts Matter</h2>
    <img src="diagrams/chloroplast.png" alt="Cross-section diagram of a chloroplast" width="640" height="360" />
    <p>Chlorophyll pigments inside the thylakoid absorb blue and red wavelengths of light most efficiently while reflecting green light, giving most leaves their characteristic color.</p>
    <h3>Further Reading</h3>
    <p>Explore the <a href="https://edu.example.org/cellular-respiration">cellular respiration guide</a> to see how living organisms release the energy stored by photosynthesis.</p>
  </article>
  <aside class="ad-sidebar"><div class="ad-slot">Sponsored Tutoring Ad</div></aside>
</body>
</html>`;

const TECH_DOCS_HTML = `<!doctype html>
<html lang="en">
<head><title>Getting Started with Fetch API — DevDocs</title></head>
<body>
  <header><nav><a href="/docs">Docs</a><a href="/api">API</a></nav></header>
  <aside role="complementary"><nav><a href="#intro">Intro</a><a href="#options">Options</a></nav></aside>
  <main>
    <article>
      <h1>Getting Started with Fetch API</h1>
      <p>The Fetch API provides a modern, promise-based interface for making HTTP requests in browsers and Node.js runtimes. It replaces many verbose patterns required by XMLHttpRequest.</p>
      <h2 id="basic-usage">Basic GET Request</h2>
      <p>Pass a URL string to <code>fetch()</code> and check <code>response.ok</code> before parsing the JSON payload from the server response.</p>
      <pre><code class="language-js">const response = await fetch('https://api.example.com/health');
if (!response.ok) {
  throw new Error(\`HTTP error \${response.status}\`);
}
const data = await response.json();
console.log(data.status);</code></pre>
      <h2 id="options">Common Request Options</h2>
      <table>
        <thead><tr><th>Option</th><th>Description</th></tr></thead>
        <tbody>
          <tr><td>method</td><td>HTTP verb such as GET, POST, PUT, or DELETE.</td></tr>
          <tr><td>headers</td><td>Additional request headers sent to the server.</td></tr>
          <tr><td>signal</td><td>An AbortSignal instance used to cancel timed-out requests.</td></tr>
        </tbody>
      </table>
      <p>For error handling details, see the <a href="/docs/abort-controller">AbortController reference</a> and review browser CORS requirements for cross-origin endpoints.</p>
    </article>
  </main>
</body>
</html>`;

const BLOG_HTML = `<!doctype html>
<html lang="en">
<head><title>Designing Calm Reading Interfaces for the Web — Accessibility Notes</title></head>
<body>
  <nav><a href="/">Home</a><a href="/archive">Archive</a></nav>
  <div class="newsletter-signup">Subscribe to our weekly newsletter!</div>
  <article>
    <h1>Designing Calm Reading Interfaces for the Web</h1>
    <p>Reading long articles online can be exhausting when content competes with sticky banners, flashing widgets, and cramped line lengths. Thoughtful typography transforms comprehension.</p>
    <h2>Measure and Line Height</h2>
    <p>Research in digital readability consistently favors a comfortable line measure between 60 and 75 characters. Lines that are too wide make it harder for the eye to track back to the start of the next line.</p>
    <p>Pairing that measure with generous line height around 1.65 to 1.8 gives paragraphs room to breathe, especially for readers with dyslexia or low vision.</p>
    <h2>Visual Hierarchy Without Clutter</h2>
    <p>Clear headings, distinct list indentation, and calm background contrast allow readers to scan structure effortlessly before diving deep into individual sections.</p>
    <ul>
      <li>Use warm off-white surfaces to soften harsh screen glare.</li>
      <li>Keep link underlines visible rather than relying on color alone.</li>
      <li>Ensure keyboard navigation and visible focus rings work everywhere.</li>
    </ul>
    <blockquote>Accessibility is not a separate mode hidden in a corner; it is the baseline quality of a well-crafted reading experience.</blockquote>
    <p>When readers can toggle seamlessly between the original website and a distraction-free reading view, everyone gains control over how they consume information on the web. Learn more in <a href="/posts/typography-basics">our typography guide</a>.</p>
    <iframe src="https://evil.example.com/embed"></iframe>
  </article>
  <div class="social-share">Share on social media</div>
</body>
</html>`;

function assertCommonExtraction(result, expected) {
  assert.ok(result, 'Expected article extraction to return a result');
  assert.equal(result.title, expected.title);
  assert.ok(result.wordCount >= expected.minWords, `Expected >= ${expected.minWords} words, got ${result.wordCount}`);
  assert.ok(result.readingMinutes >= 1);
  assert.ok(result.structure.paragraphs >= 2, 'Expected paragraphs to be preserved');
  assert.ok(result.structure.headings >= 1, 'Expected headings to be preserved');
  assert.ok(result.structure.links >= 1, 'Expected links to be preserved');

  for (const excluded of expected.exclude) {
    assert.ok(
      !result.textContent.includes(excluded),
      `Expected excluded noise text "${excluded}" to be stripped`
    );
  }
}

test('extracts a news article and excludes nav, ads, sidebars, and tracking pixels', () => {
  const dom = new JSDOM(NEWS_HTML, { url: 'https://news.example.com/stories/solar-transit' });
  const originalHtml = dom.window.document.body.innerHTML;
  const result = extractArticle(dom.window.document, { url: dom.window.location.href });

  assertCommonExtraction(result, {
    title: 'City Unveils Solar Transit Expansion',
    minWords: 70,
    exclude: ['Buy SuperGadget 3000 Today!', 'Unrelated Celebrity News', 'window.__tracker'],
  });

  assert.equal(result.structure.lists, 1);
  assert.equal(result.structure.images, 1);
  assert.equal(result.structure.blockquotes, 1);
  assert.ok(result.contentHtml.includes('https://news.example.com/images/solar-bus.jpg'));
  assert.ok(result.contentHtml.includes('https://news.example.com/maps/corridors'));
  assert.ok(!result.contentHtml.includes('pixel.gif'));
  assert.ok(!result.contentHtml.includes('<script'));

  // Original DOM must not be mutated
  assert.equal(dom.window.document.body.innerHTML, originalHtml);
});

test('extracts an educational webpage with ordered lists, headings, and relative diagram image', () => {
  const dom = new JSDOM(EDUCATIONAL_HTML, { url: 'https://edu.example.org/biology/photosynthesis' });
  const result = extractArticle(dom.window.document, { url: dom.window.location.href });

  assertCommonExtraction(result, {
    title: 'Understanding Photosynthesis',
    minWords: 80,
    exclude: ['We use cookies', 'Sponsored Tutoring Ad'],
  });

  assert.equal(result.structure.lists, 1);
  assert.equal(result.structure.images, 1);
  assert.ok(result.contentHtml.includes('https://edu.example.org/biology/diagrams/chloroplast.png'));
  assert.ok(result.contentHtml.includes('<ol>'));
});

test('extracts a technical documentation page preserving code blocks and tables', () => {
  const dom = new JSDOM(TECH_DOCS_HTML, { url: 'https://devdocs.example.com/web/fetch' });
  const result = extractArticle(dom.window.document, { url: dom.window.location.href });

  assertCommonExtraction(result, {
    title: 'Getting Started with Fetch API',
    minWords: 60,
    exclude: [],
  });

  assert.equal(result.structure.codeBlocks, 1);
  assert.ok(result.contentHtml.includes('<table>'));
  assert.ok(result.contentHtml.includes('language-js'));
  assert.ok(result.contentHtml.includes('https://devdocs.example.com/docs/abort-controller'));
});

test('extracts a long-form blog article and strips cookie/newsletter/share/iframe noise', () => {
  const dom = new JSDOM(BLOG_HTML, { url: 'https://blog.example.com/posts/calm-reading' });
  const result = extractArticle(dom.window.document, { url: dom.window.location.href });

  assertCommonExtraction(result, {
    title: 'Designing Calm Reading Interfaces for the Web',
    minWords: 100,
    exclude: ['Subscribe to our weekly newsletter!', 'Share on social media'],
  });

  assert.equal(result.structure.lists, 1);
  assert.equal(result.structure.blockquotes, 1);
  assert.ok(!result.contentHtml.includes('<iframe'));
  assert.ok(result.contentHtml.includes('https://blog.example.com/posts/typography-basics'));
});

test('mounts Shadow DOM reader view and cleanly restores the original page on exit', () => {
  const dom = new JSDOM(NEWS_HTML, { url: 'https://news.example.com/stories/solar-transit' });
  const prevDocument = globalThis.document;
  globalThis.document = dom.window.document;

  try {
    dom.window.document.documentElement.style.overflow = 'auto';
    const originalBodyHtml = dom.window.document.body.innerHTML;
    const article = extractArticle(dom.window.document, { url: dom.window.location.href });

    let exited = false;
    openReader(article, {
      targetLanguage: 'hin_Deva',
      onExit: () => {
        exited = true;
        closeReader();
      },
    });

    assert.equal(isReaderOpen(), true);
    const host = dom.window.document.getElementById('readease-reader-host');
    assert.ok(host?.shadowRoot, 'Expected Shadow DOM host');
    assert.equal(dom.window.document.documentElement.style.overflow, 'hidden');

    // Reader UI elements exist inside shadow DOM
    assert.equal(
      host.shadowRoot.querySelector('.readease-title')?.textContent,
      'City Unveils Solar Transit Expansion'
    );
    assert.equal(host.shadowRoot.querySelector('#readease-lang-select')?.value, 'hin_Deva');

    // Trigger exit button
    const exitBtn = host.shadowRoot.querySelector('.readease-btn-exit');
    exitBtn.click();

    assert.equal(exited, true);
    assert.equal(isReaderOpen(), false);
    assert.equal(dom.window.document.getElementById('readease-reader-host'), null);
    assert.equal(dom.window.document.documentElement.style.overflow, 'auto');
    assert.equal(dom.window.document.body.innerHTML, originalBodyHtml);
  } finally {
    closeReader();
    globalThis.document = prevDocument;
  }
});
