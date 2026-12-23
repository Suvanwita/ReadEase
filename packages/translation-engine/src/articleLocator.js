import { Readability } from '@mozilla/readability';

function normalize(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

function getWordSample(text, limit = 60) {
  return new Set(
    normalize(text)
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 4)
      .slice(0, limit)
  );
}

/**
 * Use Mozilla Readability on a cloned document to identify the main article text,
 * then locate the best-matching live DOM element so translation stays scoped to
 * the main article without modifying unrelated navigation or sidebars.
 */
export function locateMainArticleElement(doc = globalThis.document) {
  if (!doc || !doc.body) return null;

  const clonedDoc = doc.cloneNode(true);
  let parsed = null;
  try {
    parsed = new Readability(clonedDoc, { keepClasses: false }).parse();
  } catch {
    parsed = null;
  }

  const semanticCandidates = [
    ...doc.querySelectorAll('article, [role="article"], main, [role="main"]'),
  ].filter(
    (el) =>
      el.id !== 'readease-reader-host' &&
      el.id !== 'readease-selection-tooltip' &&
      el.getAttribute('data-readease-ui') !== 'true'
  );

  if (parsed?.textContent) {
    const targetWords = getWordSample(parsed.textContent);
    if (targetWords.size > 0) {
      let bestEl = null;
      let bestScore = 0;

      const candidates =
        semanticCandidates.length > 0
          ? semanticCandidates
          : [...doc.querySelectorAll('section, div')].filter((el) => {
              const len = normalize(el.textContent).length;
              return len >= 200 && len <= parsed.textContent.length * 2.5;
            });

      for (const el of candidates) {
        const elText = normalize(el.textContent);
        if (!elText) continue;
        const elLower = elText.toLowerCase();
        let hits = 0;
        for (const word of targetWords) {
          if (elLower.includes(word)) hits += 1;
        }
        const coverage = hits / targetWords.size;
        // Prefer tighter containers when coverage is tied.
        const tightness = Math.min(1, parsed.textContent.length / Math.max(1, elText.length));
        const score = coverage * 0.75 + tightness * 0.25;

        if (score > bestScore) {
          bestScore = score;
          bestEl = el;
        }
      }

      if (bestEl && bestScore >= 0.45) {
        return bestEl;
      }
    }
  }

  // Fallback to semantic <article> or <main> if present.
  return doc.querySelector('article') || doc.querySelector('main') || null;
}
