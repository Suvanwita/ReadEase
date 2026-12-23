const PANEL_ID = 'readease-understanding-panel';

const PANEL_STYLES = `
  :host {
    all: initial;
    position: fixed;
    top: 16px;
    right: 16px;
    z-index: 2147483647;
    font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI",
      Roboto, "Noto Sans Devanagari", "Noto Sans Bengali", sans-serif;
  }

  *, *::before, *::after {
    box-sizing: border-box;
  }

  .panel {
    width: min(420px, calc(100vw - 32px));
    max-height: calc(100vh - 32px);
    display: flex;
    flex-direction: column;
    background: #ffffff;
    color: #0f172a;
    border: 1px solid #cbd5e1;
    border-radius: 16px;
    box-shadow: 0 22px 48px -12px rgba(15, 23, 42, 0.28);
    overflow: hidden;
  }

  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 12px 16px;
    background: #f8fafc;
    border-bottom: 1px solid #e2e8f0;
    flex-shrink: 0;
  }

  .title-wrap {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .eyebrow {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #0f766e;
  }

  .title {
    font-size: 15px;
    font-weight: 600;
    color: #0f172a;
  }

  .close-btn {
    border: 1px solid #cbd5e1;
    background: #ffffff;
    color: #334155;
    border-radius: 8px;
    padding: 5px 10px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }

  .close-btn:hover {
    background: #f1f5f9;
    color: #0f172a;
  }

  .body {
    padding: 16px;
    overflow-y: auto;
    font-size: 14px;
    line-height: 1.65;
  }

  .loading {
    color: #475569;
    font-size: 13px;
  }

  .error {
    color: #9f1239;
    background: #fff1f2;
    border: 1px solid #fecdd3;
    border-radius: 10px;
    padding: 10px 12px;
    font-size: 13px;
    line-height: 1.5;
  }

  .text-block {
    white-space: pre-wrap;
    color: #1e293b;
  }

  .meta {
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid #e2e8f0;
    font-size: 12px;
    color: #64748b;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .badge {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    background: #f0fdfa;
    color: #115e59;
    border: 1px solid #99f6e4;
  }

  .badge-warn {
    background: #fffbeb;
    color: #92400e;
    border-color: #fde68a;
  }

  .item-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .item-card {
    border: 1px solid #e2e8f0;
    background: #f8fafc;
    border-radius: 10px;
    padding: 10px 12px;
  }

  .item-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
  }

  .item-word {
    font-weight: 700;
    color: #0f172a;
    font-size: 14px;
  }

  .item-pos {
    font-size: 11px;
    color: #0f766e;
    font-style: italic;
  }

  .item-def {
    font-size: 13px;
    color: #1e293b;
    margin: 0;
  }

  .item-ctx {
    margin-top: 6px;
    font-size: 12px;
    color: #64748b;
    border-left: 2px solid #cbd5e1;
    padding-left: 8px;
  }
`;

export function hideUnderstandingPanel() {
  document.getElementById(PANEL_ID)?.remove();
}

function buildBodyContent(task, data, body) {
  if (task === 'simplify') {
    const p = document.createElement('div');
    p.className = 'text-block';
    p.textContent = data.simplified || '';
    body.appendChild(p);

    const meta = document.createElement('div');
    meta.className = 'meta';
    const levelBadge = document.createElement('span');
    levelBadge.className = 'badge';
    levelBadge.textContent = `Level: ${data.level}`;
    meta.appendChild(levelBadge);

    if (data.preserved_facts?.length) {
      const preserved = document.createElement('span');
      preserved.className = 'badge';
      preserved.textContent = `Preserved: ${data.preserved_facts.join(', ')}`;
      meta.appendChild(preserved);
    }
    if (data.missing_facts?.length) {
      const missing = document.createElement('span');
      missing.className = 'badge badge-warn';
      missing.textContent = `Check values: ${data.missing_facts.join(', ')}`;
      meta.appendChild(missing);
    }
    body.appendChild(meta);
    return;
  }

  if (task === 'summarize') {
    const p = document.createElement('div');
    p.className = 'text-block';
    p.textContent = data.summary || '';
    body.appendChild(p);

    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = `${data.source_word_count} → ${data.summary_word_count} words · ${data.chunks_processed} chunk(s)`;
    body.appendChild(meta);
    return;
  }

  if (task === 'explain') {
    const p = document.createElement('div');
    p.className = 'text-block';
    p.textContent = data.explanation || '';
    body.appendChild(p);

    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = data.used_context
      ? 'Generated using surrounding article context'
      : 'Generated from selected passage';
    body.appendChild(meta);
    return;
  }

  if (task === 'vocabulary') {
    const items = data.items || [];
    if (items.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'loading';
      empty.textContent = 'No difficult vocabulary terms were flagged in this passage.';
      body.appendChild(empty);
      return;
    }

    const list = document.createElement('div');
    list.className = 'item-list';
    for (const item of items) {
      const card = document.createElement('div');
      card.className = 'item-card';

      const head = document.createElement('div');
      head.className = 'item-head';
      const word = document.createElement('span');
      word.className = 'item-word';
      word.textContent = item.word;
      head.appendChild(word);

      if (item.part_of_speech) {
        const pos = document.createElement('span');
        pos.className = 'item-pos';
        pos.textContent = item.part_of_speech;
        head.appendChild(pos);
      }

      const def = document.createElement('p');
      def.className = 'item-def';
      def.textContent =
        item.definition || 'Install NLTK WordNet corpus to show dictionary definitions.';

      card.append(head, def);

      if (item.context_sentence) {
        const ctx = document.createElement('div');
        ctx.className = 'item-ctx';
        ctx.textContent = item.context_sentence;
        card.appendChild(ctx);
      }

      list.appendChild(card);
    }
    body.appendChild(list);
    return;
  }

  if (task === 'concepts') {
    const concepts = data.concepts || [];
    if (concepts.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'loading';
      empty.textContent = 'No key concepts found in this passage.';
      body.appendChild(empty);
      return;
    }

    const list = document.createElement('div');
    list.className = 'item-list';
    for (const concept of concepts) {
      const card = document.createElement('div');
      card.className = 'item-card';

      const head = document.createElement('div');
      head.className = 'item-head';
      const term = document.createElement('span');
      term.className = 'item-word';
      term.textContent = concept.term;
      head.appendChild(term);

      if (concept.part_of_speech) {
        const pos = document.createElement('span');
        pos.className = 'item-pos';
        pos.textContent = concept.part_of_speech;
        head.appendChild(pos);
      }

      const exp = document.createElement('p');
      exp.className = 'item-def';
      exp.textContent = concept.explanation || '';

      card.append(head, exp);
      list.appendChild(card);
    }
    body.appendChild(list);
  }
}

export function showUnderstandingPanel({ title, task, data = null, error = '', loading = false }) {
  hideUnderstandingPanel();

  const host = document.createElement('div');
  host.id = PANEL_ID;
  host.setAttribute('data-readease-ui', 'true');
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-label', `ReadEase Understanding: ${title}`);

  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = PANEL_STYLES;
  shadow.appendChild(style);

  const panel = document.createElement('div');
  panel.className = 'panel';

  const header = document.createElement('div');
  header.className = 'header';
  const titleWrap = document.createElement('div');
  titleWrap.className = 'title-wrap';
  const eyebrow = document.createElement('span');
  eyebrow.className = 'eyebrow';
  eyebrow.textContent = 'ReadEase Understanding';
  const heading = document.createElement('span');
  heading.className = 'title';
  heading.textContent = title;
  titleWrap.append(eyebrow, heading);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'close-btn';
  closeBtn.textContent = 'Close';
  closeBtn.addEventListener('click', () => hideUnderstandingPanel());

  header.append(titleWrap, closeBtn);

  const body = document.createElement('div');
  body.className = 'body';

  if (loading) {
    const loadingEl = document.createElement('div');
    loadingEl.className = 'loading';
    loadingEl.textContent = 'Analyzing webpage content…';
    body.appendChild(loadingEl);
  } else if (error) {
    const errEl = document.createElement('div');
    errEl.className = 'error';
    errEl.textContent = error;
    body.appendChild(errEl);
  } else if (data) {
    buildBodyContent(task, data, body);
  }

  panel.append(header, body);
  shadow.appendChild(panel);
  document.documentElement.appendChild(host);
}
