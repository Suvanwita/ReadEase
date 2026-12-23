import { getCachedTranslations, setCachedTranslations } from './cache.js';

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'SVG',
  'MATH',
  'CANVAS',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'OPTION',
  'CODE',
  'PRE',
  'KBD',
  'SAMP',
  'VAR',
]);

const EXTENSION_UI_IDS = new Set([
  'readease-reader-host',
  'readease-reading-ruler-host',
  'readease-selection-tooltip',
]);

const HAS_LETTERS_RE = /[A-Za-z\u00C0-\u024F\u0900-\u09FF]/;
const DEFAULT_BATCH_SIZE = 20;
const DEFAULT_DEBOUNCE_MS = 350;

function isInsideSkippedElement(node) {
  let current = node.parentElement;
  while (current) {
    if (SKIP_TAGS.has(current.tagName)) return true;
    if (EXTENSION_UI_IDS.has(current.id)) return true;
    if (current.getAttribute('data-readease-ui') === 'true') return true;
    if (current.getAttribute('data-readease-translated') === 'true') return true;
    if (current.getAttribute('translate') === 'no') return true;
    if (current.getAttribute('contenteditable') === 'true') return true;
    if (current.getAttribute('contenteditable') === '') return true;
    current = current.parentElement;
  }
  return false;
}

function splitWhitespaceAffixes(rawText) {
  const leadingMatch = rawText.match(/^\s*/);
  const trailingMatch = rawText.match(/\s*$/);
  const leading = leadingMatch ? leadingMatch[0] : '';
  const trailing = trailingMatch ? trailingMatch[0] : '';
  const core = rawText.slice(leading.length, rawText.length - trailing.length);
  return { leading, core, trailing };
}

function isEligibleTextContent(core) {
  if (!core || core.length < 2) return false;
  if (!HAS_LETTERS_RE.test(core)) return false;
  return true;
}

export class InPageTranslator {
  /**
   * @param {Object} options
   * @param {(segments: string[], targetLanguage: string) => Promise<string[]>} options.translateSegments
   * @param {number} [options.batchSize=20]
   * @param {number} [options.debounceMs=350]
   */
  constructor({
    translateSegments,
    batchSize = DEFAULT_BATCH_SIZE,
    debounceMs = DEFAULT_DEBOUNCE_MS,
  }) {
    if (typeof translateSegments !== 'function') {
      throw new Error('InPageTranslator requires a translateSegments function.');
    }
    this.translateSegments = translateSegments;
    this.batchSize = batchSize;
    this.debounceMs = debounceMs;

    // Stable node tracking & original-content snapshots.
    this.nodeMeta = new WeakMap();
    this.trackedNodes = new Set();
    this.nextNodeId = 1;

    this.activeLanguage = null;
    this.activeScope = null; // 'page' | 'article' | null
    this.activeRoot = null;
    this.isTranslating = false;
    this.observer = null;
    this.debounceTimer = null;
    this.pendingRoots = new Set();
    this.inFlightNodes = new Set();
    this.onMutationError = null;
  }

  _ensureSnapshot(node) {
    let meta = this.nodeMeta.get(node);
    if (!meta) {
      const { leading, core, trailing } = splitWhitespaceAffixes(node.nodeValue || '');
      meta = {
        id: `re_node_${this.nextNodeId++}`,
        originalValue: node.nodeValue || '',
        leading,
        core,
        trailing,
        currentLanguage: null,
      };
      this.nodeMeta.set(node, meta);
      this.trackedNodes.add(node);
    }
    return meta;
  }

  collectEligibleNodes(root) {
    const doc = root?.ownerDocument || globalThis.document;
    if (!root || !doc) return [];

    const nodes = [];
    const walker = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
    let current = walker.nextNode();

    while (current) {
      if (!isInsideSkippedElement(current)) {
        const existing = this.nodeMeta.get(current);
        const core = existing
          ? existing.core
          : splitWhitespaceAffixes(current.nodeValue || '').core;

        if (isEligibleTextContent(core)) {
          nodes.push(current);
        }
      }
      current = walker.nextNode();
    }

    return nodes;
  }

  async _translateNodes(nodes, targetLanguage) {
    // Filter out nodes already translated into this exact target language or currently in flight.
    const candidates = nodes.filter((node) => {
      if (this.inFlightNodes.has(node)) return false;
      const meta = this._ensureSnapshot(node);
      return meta.currentLanguage !== targetLanguage;
    });

    if (candidates.length === 0) {
      return { translatedCount: 0, cacheHits: 0, apiRequests: 0 };
    }

    for (const node of candidates) {
      this.inFlightNodes.add(node);
    }

    try {
      // Deduplicate by original core text so repeated labels translate once.
      const uniqueOriginals = [...new Set(candidates.map((n) => this.nodeMeta.get(n).core))];

      // 1. Check IndexedDB cache first.
      const cachedMap = await getCachedTranslations(uniqueOriginals, targetLanguage);
      const cacheHits = cachedMap.size;
      const uncached = uniqueOriginals.filter((text) => !cachedMap.has(text));
      let apiRequests = 0;

      // 2. Translate uncached text in batches via FastAPI proxy.
      for (let i = 0; i < uncached.length; i += this.batchSize) {
        const batch = uncached.slice(i, i + this.batchSize);
        apiRequests += 1;
        const translatedBatch = await this.translateSegments(batch, targetLanguage);

        if (!Array.isArray(translatedBatch) || translatedBatch.length !== batch.length) {
          throw new Error('Translation service returned an invalid segment count.');
        }

        const toCache = [];
        for (let j = 0; j < batch.length; j++) {
          const original = batch[j];
          const translated = String(translatedBatch[j] ?? '').trim();
          if (translated) {
            cachedMap.set(original, translated);
            toCache.push({ original, translated });
          }
        }

        if (toCache.length > 0) {
          await setCachedTranslations(toCache, targetLanguage);
        }
      }

      // 3. Apply translations in place while preserving whitespace affixes & DOM structure.
      let translatedCount = 0;
      for (const node of candidates) {
        const meta = this.nodeMeta.get(node);
        const translated = cachedMap.get(meta.core);
        if (!translated) continue;
        node.nodeValue = `${meta.leading}${translated}${meta.trailing}`;
        meta.currentLanguage = targetLanguage;
        translatedCount += 1;
      }

      return { translatedCount, cacheHits, apiRequests };
    } finally {
      for (const node of candidates) {
        this.inFlightNodes.delete(node);
      }
    }
  }

  _stopObserver() {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    this.pendingRoots.clear();
  }

  _startObserver(root) {
    this._stopObserver();
    const MutationObs =
      root?.ownerDocument?.defaultView?.MutationObserver || globalThis.MutationObserver;
    if (!MutationObs || !root) return;

    this.observer = new MutationObs((mutations) => {
      if (!this.activeLanguage || !this.activeRoot) return;

      for (const mutation of mutations) {
        if (mutation.type !== 'childList' || !mutation.addedNodes.length) continue;
        for (const added of mutation.addedNodes) {
          if (added.nodeType === 1 /* ELEMENT_NODE */) {
            if (
              EXTENSION_UI_IDS.has(added.id) ||
              added.getAttribute?.('data-readease-ui') === 'true'
            ) {
              continue;
            }
            this.pendingRoots.add(added);
          } else if (added.nodeType === 3 /* TEXT_NODE */ && added.parentElement) {
            this.pendingRoots.add(added.parentElement);
          }
        }
      }

      if (this.pendingRoots.size === 0) return;
      if (this.debounceTimer) clearTimeout(this.debounceTimer);

      this.debounceTimer = setTimeout(async () => {
        const rootsToScan = [...this.pendingRoots];
        this.pendingRoots.clear();
        this.debounceTimer = null;

        if (!this.activeLanguage) return;

        const newNodes = [];
        const seen = new Set();
        for (const subRoot of rootsToScan) {
          if (!this.activeRoot?.contains(subRoot)) continue;
          for (const node of this.collectEligibleNodes(subRoot)) {
            if (seen.has(node)) continue;
            const meta = this.nodeMeta.get(node);
            if (meta?.currentLanguage === this.activeLanguage) continue;
            seen.add(node);
            newNodes.push(node);
          }
        }

        if (newNodes.length === 0) return;
        try {
          await this._translateNodes(newNodes, this.activeLanguage);
        } catch (err) {
          if (typeof this.onMutationError === 'function') {
            this.onMutationError(err);
          }
        }
      }, this.debounceMs);
    });

    this.observer.observe(root, { childList: true, subtree: true });
  }

  /**
   * Translate all eligible text nodes within `root` into `targetLanguage`.
   * Always translates from the original English snapshot so language switching
   * (e.g., Hindi -> Bengali) never compounds translation errors.
   */
  async translateRoot(root, targetLanguage, scope = 'page') {
    if (!root) {
      throw new Error('No DOM container available to translate.');
    }
    if (!targetLanguage) {
      throw new Error('Target language is required.');
    }

    // If switching scope (e.g. page -> article), restore prior scope first cleanly.
    if (this.activeRoot && this.activeRoot !== root) {
      this.restoreOriginal();
    }

    this.isTranslating = true;
    try {
      const nodes = this.collectEligibleNodes(root);
      const stats = await this._translateNodes(nodes, targetLanguage);

      this.activeRoot = root;
      this.activeLanguage = targetLanguage;
      this.activeScope = scope;
      this._startObserver(root);

      return {
        scope,
        targetLanguage,
        ...stats,
      };
    } finally {
      this.isTranslating = false;
    }
  }

  /**
   * Translate a single arbitrary text string (used for selected text tooltip).
   */
  async translateText(text, targetLanguage) {
    const trimmed = String(text || '').trim();
    if (!trimmed) {
      throw new Error('Select some text to translate.');
    }

    const cached = await getCachedTranslations([trimmed], targetLanguage);
    if (cached.has(trimmed)) {
      return {
        original: trimmed,
        translated: cached.get(trimmed),
        targetLanguage,
        cached: true,
      };
    }

    const translatedBatch = await this.translateSegments([trimmed], targetLanguage);
    const translated = String(translatedBatch?.[0] ?? '').trim();
    if (!translated) {
      throw new Error('Translation service returned an empty translation.');
    }

    await setCachedTranslations([{ original: trimmed, translated }], targetLanguage);
    return {
      original: trimmed,
      translated,
      targetLanguage,
      cached: false,
    };
  }

  /**
   * Restore every translated text node to its exact original content.
   */
  restoreOriginal() {
    this._stopObserver();

    let restoredCount = 0;
    for (const node of this.trackedNodes) {
      const meta = this.nodeMeta.get(node);
      if (meta && meta.currentLanguage !== null) {
        node.nodeValue = meta.originalValue;
        meta.currentLanguage = null;
        restoredCount += 1;
      }
    }

    this.activeLanguage = null;
    this.activeScope = null;
    this.activeRoot = null;

    return { restoredCount };
  }

  getStatus() {
    return {
      active: Boolean(this.activeLanguage),
      scope: this.activeScope,
      targetLanguage: this.activeLanguage,
      translating: this.isTranslating,
      trackedNodes: this.trackedNodes.size,
    };
  }
}
