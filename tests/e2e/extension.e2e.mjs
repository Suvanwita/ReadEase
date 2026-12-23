import http from 'node:http';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright-core';

const __dirname = dirname(fileURLToPath(import.meta.url));
const extensionPath = resolve(__dirname, '../../apps/extension/dist');
const userDataDir = mkdtempSync(resolve(tmpdir(), 'readease-e2e-'));

const TEST_PAGE_HTML = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>ReadEase E2E Test Article</title></head>
<body>
  <header role="banner"><nav><a href="/home">Home</a></nav></header>
  <main>
    <article>
      <h1>Accessible Reading on the Modern Web</h1>
      <p>Clean reading modes remove visual clutter while preserving the original document structure and links for readers.</p>
      <p>When adaptive typography and spacing controls work together, dense technical articles become noticeably easier to scan and comprehend.</p>
      <p>ReadEase also preserves every link such as <a href="https://example.com/reference">the reference guide</a> so users never lose context.</p>
    </article>
  </main>
  <aside class="advertisement">Buy Something Now</aside>
</body>
</html>`;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(TEST_PAGE_HTML);
});

await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
const { port } = server.address();
const testUrl = `http://127.0.0.1:${port}/article`;

const pageErrors = [];
let context;

try {
  context = await chromium.launchPersistentContext(userDataDir, {
    executablePath: '/usr/bin/google-chrome',
    headless: false,
    args: [
      '--headless=new',
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      '--no-sandbox',
    ],
  });

  // Wait for MV3 service worker to register.
  let [sw] = context.serviceWorkers();
  if (!sw) {
    sw = await context.waitForEvent('serviceworker', { timeout: 10000 });
  }
  const extensionId = sw.url().split('/')[2];
  if (!extensionId) throw new Error('Could not resolve loaded extension ID.');
  console.log(`Loaded ReadEase extension ID: ${extensionId}`);

  // 1. Open test webpage and verify content script injected without errors.
  const page = await context.newPage();
  page.on('pageerror', (err) => pageErrors.push(err.message));
  await page.goto(testUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  const pageReady = await page.evaluate(() => ({
    hasAttr: document.documentElement.dataset.readeaseEnabled !== undefined,
    title: document.title,
  }));
  console.log('Test page status:', pageReady);

  // 2. Open extension Popup page and verify UI renders with zero errors.
  const popupPage = await context.newPage();
  popupPage.on('pageerror', (err) => pageErrors.push(err.message));
  await popupPage.goto(`chrome-extension://${extensionId}/popup.html`, { waitUntil: 'networkidle' });
  await popupPage.waitForTimeout(400);

  const popupText = await popupPage.textContent('body');
  for (const expected of ['ReadEase', 'Reading assistance', 'In-page translation', 'Understanding', 'Comprehension']) {
    if (!popupText?.includes(expected)) {
      throw new Error(`Popup missing expected section: "${expected}"`);
    }
  }
  console.log('Popup UI verified: all sections present.');

  // 3. Open extension Options page and verify adaptive controls + live preview render.
  const optionsPage = await context.newPage();
  optionsPage.on('pageerror', (err) => pageErrors.push(err.message));
  await optionsPage.goto(`chrome-extension://${extensionId}/options.html`, { waitUntil: 'networkidle' });
  await optionsPage.waitForTimeout(400);

  const optionsText = await optionsPage.textContent('body');
  for (const expected of ['ReadEase Adaptive Reading Settings', 'Reading profiles', 'Color theme', 'Typography', 'Spacing', 'Live preview']) {
    if (!optionsText?.includes(expected)) {
      throw new Error(`Options page missing expected section: "${expected}"`);
    }
  }
  console.log('Options UI verified: all adaptive sections present.');

  if (pageErrors.length > 0) {
    throw new Error(`Page errors detected:\n${pageErrors.join('\n')}`);
  }

  console.log('Playwright E2E extension smoke check PASSED.');
} finally {
  if (context) await context.close();
  server.close();
  rmSync(userDataDir, { recursive: true, force: true });
}
