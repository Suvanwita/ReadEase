const SENTENCE_RE = /[^.!?।\n]+(?:[.!?।]+|$)/g;

/**
 * Segment an array of paragraph strings (or a single string) into indexed
 * sentence items suitable for sequential SpeechSynthesis playback and highlighting.
 */
export function segmentParagraphsToSentences(input) {
  const paragraphs = Array.isArray(input)
    ? input
    : String(input || '')
        .split(/\r?\n\s*\r?\n+/)
        .map((p) => p.trim())
        .filter(Boolean);

  const items = [];
  let index = 0;

  for (let paragraphIndex = 0; paragraphIndex < paragraphs.length; paragraphIndex++) {
    const rawPara = String(paragraphs[paragraphIndex] || '').replace(/\s+/g, ' ').trim();
    if (!rawPara) continue;

    const matches = rawPara.match(SENTENCE_RE) || [rawPara];
    for (const rawSent of matches) {
      const text = rawSent.trim();
      if (!text) continue;
      items.push({
        index,
        paragraphIndex,
        text,
      });
      index += 1;
    }
  }

  return items;
}
