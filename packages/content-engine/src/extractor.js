import { Readability } from '@mozilla/readability';
import { sanitizeArticleHtml } from './sanitize.js';

const NOISE_SELECTORS = [
  'script',
  'style',
  'noscript',
  'iframe',
  'nav',
  '[role="navigation"]',
  '[role="banner"]',
  '[role="complementary"]',
  '[aria-label*="advertisement" i]',
  '[data-ad]',
  '[data-ad-slot]',
  '[data-testid*="ad" i]',
  '.advertisement',
  '.ad-banner',
  '.ad-container',
  '.ad-slot',
  '.cookie-banner',
  '.cookie-notice',
  '.newsletter-signup',
  '.social-share',
  '.share-buttons',
  '.related-articles',
  '.recommended-posts',
];

function stripNoise(clonedDoc) {
  for (const selector of NOISE_SELECTORS) {
    try {
      const nodes = clonedDoc.querySelectorAll(selector);
      for (const node of nodes) {
        node.remove();
      }
    } catch {
      // Skip unsupported selectors cleanly.
    }
  }
}

function normalizeWhitespace(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

export function estimateReadingTime(text, wordsPerMinute = 200) {
  const words = normalizeWhitespace(text).split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(words / wordsPerMinute));
  return { words, minutes };
}

export function analyzeArticleStructure(html, docRef = globalThis.document) {
  const parser = new docRef.defaultView.DOMParser();
  const parsed = parser.parseFromString(html || '', 'text/html');
  const root = parsed.body;

  return {
    headings: root.querySelectorAll('h1, h2, h3, h4, h5, h6').length,
    paragraphs: root.querySelectorAll('p').length,
    lists: root.querySelectorAll('ul, ol').length,
    links: root.querySelectorAll('a[href]').length,
    images: root.querySelectorAll('img[src]').length,
    codeBlocks: root.querySelectorAll('pre').length,
    blockquotes: root.querySelectorAll('blockquote').length,
  };
}

function removeDuplicateLeadingTitle(html, title, docRef) {
  if (!title) return html;
  const parser = new docRef.defaultView.DOMParser();
  const parsed = parser.parseFromString(html || '', 'text/html');
  const normalizedTitle = normalizeWhitespace(title).toLowerCase();

  const firstHeading = parsed.body.querySelector('h1, h2');
  if (firstHeading) {
    const isLeading =
      parsed.body.firstElementChild === firstHeading ||
      (parsed.body.firstElementChild?.contains(firstHeading) &&
        normalizeWhitespace(parsed.body.firstElementChild.textContent).toLowerCase() === normalizedTitle);

    if (isLeading && normalizeWhitespace(firstHeading.textContent).toLowerCase() === normalizedTitle) {
      firstHeading.remove();
    }
  }

  return parsed.body.innerHTML;
}

function resolveTitle(parsed, doc) {
  const h1Text = normalizeWhitespace(doc.querySelector('article h1, main h1, h1')?.textContent || '');
  const rawTitle = normalizeWhitespace(parsed.title || doc.title || '');

  if (!rawTitle) {
    return h1Text || 'Untitled article';
  }

  if (h1Text && rawTitle !== h1Text && rawTitle.toLowerCase().startsWith(h1Text.toLowerCase())) {
    const trailing = rawTitle.slice(h1Text.length).trim();
    if (/^[—–\-|•·:]/.test(trailing)) {
      return h1Text;
    }
  }

  return rawTitle;
}

/**
 * Extract the main readable article from a Document without mutating it.
 *
 * @param {Document} doc - The source webpage document.
 * @param {Object} [options]
 * @param {string} [options.url] - Base URL for resolving relative links and images.
 * @returns {object|null} Extracted article payload or null if no readable article was found.
 */
export function extractArticle(doc = globalThis.document, options = {}) {
  if (!doc || !doc.body) return null;

  const baseUrl = options.url || doc.location?.href || 'about:blank';
  const clonedDoc = doc.cloneNode(true);

  stripNoise(clonedDoc);

  const reader = new Readability(clonedDoc, {
    keepClasses: true,
    charThreshold: 120,
  });
  const parsed = reader.parse();

  if (!parsed || !parsed.content || !normalizeWhitespace(parsed.textContent)) {
    return null;
  }

  const title = resolveTitle(parsed, doc);
  const sanitized = sanitizeArticleHtml(parsed.content, baseUrl, doc);
  const contentHtml = removeDuplicateLeadingTitle(sanitized, title, doc);
  const readingStats = estimateReadingTime(parsed.textContent);
  const structure = analyzeArticleStructure(contentHtml, doc);

  return {
    title,
    byline: normalizeWhitespace(parsed.byline || ''),
    siteName: normalizeWhitespace(parsed.siteName || ''),
    excerpt: normalizeWhitespace(parsed.excerpt || ''),
    lang: parsed.lang || doc.documentElement?.lang || '',
    dir: parsed.dir || doc.documentElement?.dir || 'auto',
    url: baseUrl,
    contentHtml,
    textContent: parsed.textContent.trim(),
    wordCount: readingStats.words,
    readingMinutes: readingStats.minutes,
    structure,
  };
}
