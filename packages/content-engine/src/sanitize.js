const ALLOWED_TAGS = new Set([
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p', 'div', 'section', 'article', 'main', 'span',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'a', 'img', 'figure', 'figcaption', 'picture', 'source',
  'blockquote', 'q', 'cite', 'abbr', 'time',
  'pre', 'code', 'kbd', 'samp', 'var',
  'strong', 'b', 'em', 'i', 'u', 's', 'mark', 'small', 'sub', 'sup',
  'br', 'hr',
  'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
]);

const DROP_ENTIRELY_TAGS = new Set([
  'script', 'style', 'noscript', 'iframe', 'object', 'embed',
  'form', 'input', 'button', 'select', 'textarea',
  'nav', 'aside', 'footer', 'svg', 'canvas', 'audio', 'video',
]);

const ALLOWED_ATTRS = new Map([
  ['a', new Set(['href', 'title'])],
  ['img', new Set(['src', 'srcset', 'alt', 'title', 'width', 'height', 'loading'])],
  ['source', new Set(['srcset', 'media', 'type'])],
  ['ol', new Set(['start', 'type'])],
  ['th', new Set(['colspan', 'rowspan', 'scope'])],
  ['td', new Set(['colspan', 'rowspan'])],
  ['abbr', new Set(['title'])],
  ['time', new Set(['datetime'])],
  ['code', new Set(['class'])],
  ['pre', new Set(['class'])],
  ['blockquote', new Set(['cite'])],
  ['q', new Set(['cite'])],
]);

function isSafeUrl(rawValue, allowDataImage = false) {
  if (!rawValue) return false;
  const trimmed = rawValue.trim();
  if (!trimmed) return false;

  if (allowDataImage && /^data:image\/(png|jpe?g|gif|webp|avif|svg\+xml);/i.test(trimmed)) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function resolveUrl(rawValue, baseUrl) {
  if (!rawValue) return null;
  const trimmed = rawValue.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('#')) return trimmed;
  try {
    return new URL(trimmed, baseUrl).href;
  } catch {
    return null;
  }
}

function sanitizeSrcset(srcset, baseUrl) {
  if (!srcset) return '';
  return srcset
    .split(',')
    .map((candidate) => candidate.trim())
    .filter(Boolean)
    .map((candidate) => {
      const [urlPart, descriptor] = candidate.split(/\s+/, 2);
      const resolved = resolveUrl(urlPart, baseUrl);
      if (!resolved || !isSafeUrl(resolved)) return null;
      return descriptor ? `${resolved} ${descriptor}` : resolved;
    })
    .filter(Boolean)
    .join(', ');
}

function isTrackingPixel(el) {
  const widthAttr = Number.parseInt(el.getAttribute('width') || '', 10);
  const heightAttr = Number.parseInt(el.getAttribute('height') || '', 10);
  if ((widthAttr > 0 && widthAttr <= 2) || (heightAttr > 0 && heightAttr <= 2)) {
    return true;
  }
  const src = (el.getAttribute('src') || '').toLowerCase();
  if (!src || src.startsWith('about:')) return true;
  return false;
}

function sanitizeNode(node, doc, baseUrl) {
  if (node.nodeType === 3) {
    // Text node
    return doc.createTextNode(node.nodeValue || '');
  }

  if (node.nodeType !== 1) {
    return null;
  }

  const tag = node.tagName.toLowerCase();
  if (DROP_ENTIRELY_TAGS.has(tag)) {
    return null;
  }

  if (!ALLOWED_TAGS.has(tag)) {
    // Unwrap unknown containers while keeping safe descendant content.
    const fragment = doc.createDocumentFragment();
    for (const child of node.childNodes) {
      const cleanChild = sanitizeNode(child, doc, baseUrl);
      if (cleanChild) fragment.appendChild(cleanChild);
    }
    return fragment;
  }

  if (tag === 'img' && isTrackingPixel(node)) {
    return null;
  }

  const cleanEl = doc.createElement(tag);
  const allowedForTag = ALLOWED_ATTRS.get(tag);

  if (allowedForTag) {
    for (const attr of allowedForTag) {
      if (!node.hasAttribute(attr)) continue;
      const rawValue = node.getAttribute(attr);

      if (attr === 'href' || attr === 'cite') {
        if (rawValue && rawValue.trim().startsWith('#')) {
          cleanEl.setAttribute(attr, rawValue.trim());
        } else {
          const resolved = resolveUrl(rawValue, baseUrl);
          if (resolved && isSafeUrl(resolved)) {
            cleanEl.setAttribute(attr, resolved);
          }
        }
      } else if (attr === 'src') {
        const resolved = resolveUrl(rawValue, baseUrl);
        if (resolved && isSafeUrl(resolved, true)) {
          cleanEl.setAttribute('src', resolved);
        }
      } else if (attr === 'srcset') {
        const cleanSrcset = sanitizeSrcset(rawValue, baseUrl);
        if (cleanSrcset) {
          cleanEl.setAttribute('srcset', cleanSrcset);
        }
      } else if (attr === 'class') {
        // Only keep language-* classes for code highlighting semantics.
        const safeClasses = (rawValue || '')
          .split(/\s+/)
          .filter((cls) => /^(language|lang)-[a-z0-9_-]+$/i.test(cls));
        if (safeClasses.length > 0) {
          cleanEl.setAttribute('class', safeClasses.join(' '));
        }
      } else if (rawValue !== null) {
        cleanEl.setAttribute(attr, rawValue);
      }
    }
  }

  if (tag === 'a' && cleanEl.hasAttribute('href')) {
    const href = cleanEl.getAttribute('href');
    if (href && !href.startsWith('#')) {
      cleanEl.setAttribute('target', '_blank');
      cleanEl.setAttribute('rel', 'noopener noreferrer');
    }
  }

  if (tag === 'img') {
    if (!cleanEl.hasAttribute('src') && !cleanEl.hasAttribute('srcset')) {
      return null;
    }
    cleanEl.setAttribute('loading', 'lazy');
  }

  for (const child of node.childNodes) {
    const cleanChild = sanitizeNode(child, doc, baseUrl);
    if (cleanChild) cleanEl.appendChild(cleanChild);
  }

  // Drop empty headings and paragraphs without images or line breaks.
  if ((tag === 'p' || /^h[1-6]$/.test(tag)) && !cleanEl.textContent?.trim() && !cleanEl.querySelector('img')) {
    return null;
  }

  return cleanEl;
}

/**
 * Sanitize extracted article HTML using a strict semantic allowlist.
 * Preserves headings, paragraphs, lists, links, images, code, quotes, and tables.
 */
export function sanitizeArticleHtml(rawHtml, baseUrl, docRef = globalThis.document) {
  const parser = new docRef.defaultView.DOMParser();
  const parsed = parser.parseFromString(rawHtml || '', 'text/html');
  const container = docRef.createElement('div');

  for (const child of parsed.body.childNodes) {
    const cleanChild = sanitizeNode(child, docRef, baseUrl);
    if (cleanChild) container.appendChild(cleanChild);
  }

  return container.innerHTML;
}
