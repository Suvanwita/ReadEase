const TOOLTIP_ID = 'readease-selection-tooltip';

const TOOLTIP_STYLES = `
  :host {
    all: initial;
    position: fixed;
    right: 20px;
    bottom: 20px;
    z-index: 2147483647;
    font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI",
      Roboto, "Noto Sans Devanagari", "Noto Sans Bengali", sans-serif;
  }

  *, *::before, *::after {
    box-sizing: border-box;
  }

  .card {
    width: min(380px, calc(100vw - 32px));
    background: #ffffff;
    color: #0f172a;
    border: 1px solid #cbd5e1;
    border-radius: 14px;
    box-shadow: 0 18px 40px -12px rgba(15, 23, 42, 0.28);
    overflow: hidden;
  }

  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 14px;
    background: #f8fafc;
    border-bottom: 1px solid #e2e8f0;
  }

  .title {
    font-size: 13px;
    font-weight: 600;
    color: #0f766e;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .btn {
    border: 1px solid #cbd5e1;
    background: #ffffff;
    color: #334155;
    border-radius: 6px;
    padding: 3px 8px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }

  .btn:hover {
    background: #f1f5f9;
    color: #0f172a;
  }

  .body {
    padding: 12px 14px;
    font-size: 14px;
    line-height: 1.6;
    max-height: 260px;
    overflow-y: auto;
  }

  .original {
    font-size: 12px;
    color: #64748b;
    padding-bottom: 8px;
    margin-bottom: 8px;
    border-bottom: 1px dashed #e2e8f0;
  }

  .translated {
    font-size: 15px;
    line-height: 1.65;
    color: #0f172a;
    white-space: pre-wrap;
  }

  .error {
    color: #be123c;
    font-size: 13px;
    background: #fff1f2;
    border: 1px solid #fecdd3;
    border-radius: 8px;
    padding: 8px 10px;
  }

  .loading {
    color: #475569;
    font-size: 13px;
  }

  .meta {
    margin-top: 8px;
    font-size: 11px;
    color: #64748b;
  }
`;

export function hideSelectionTooltip() {
  document.getElementById(TOOLTIP_ID)?.remove();
}

export function showSelectionTooltip({
  label = 'ReadEase Translation',
  original = '',
  translated = '',
  error = '',
  loading = false,
  cached = false,
}) {
  hideSelectionTooltip();

  const host = document.createElement('div');
  host.id = TOOLTIP_ID;
  host.setAttribute('data-readease-ui', 'true');
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-label', label);

  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = TOOLTIP_STYLES;
  shadow.appendChild(style);

  const card = document.createElement('div');
  card.className = 'card';

  const header = document.createElement('div');
  header.className = 'header';
  const title = document.createElement('span');
  title.className = 'title';
  title.textContent = label;

  const actions = document.createElement('div');
  actions.className = 'actions';

  if (translated) {
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', () => {
      navigator.clipboard?.writeText(translated).catch(() => {});
      copyBtn.textContent = 'Copied';
      setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1500);
    });
    actions.appendChild(copyBtn);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn';
  closeBtn.textContent = 'Close';
  closeBtn.addEventListener('click', () => hideSelectionTooltip());
  actions.appendChild(closeBtn);

  header.append(title, actions);

  const body = document.createElement('div');
  body.className = 'body';

  if (original) {
    const origEl = document.createElement('div');
    origEl.className = 'original';
    origEl.textContent = original.length > 220 ? `${original.slice(0, 220)}…` : original;
    body.appendChild(origEl);
  }

  if (loading) {
    const loadingEl = document.createElement('div');
    loadingEl.className = 'loading';
    loadingEl.textContent = 'Translating selected text…';
    body.appendChild(loadingEl);
  } else if (error) {
    const errEl = document.createElement('div');
    errEl.className = 'error';
    errEl.textContent = error;
    body.appendChild(errEl);
  } else if (translated) {
    const transEl = document.createElement('div');
    transEl.className = 'translated';
    transEl.textContent = translated;
    body.appendChild(transEl);

    if (cached) {
      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = 'Served from local IndexedDB cache';
      body.appendChild(meta);
    }
  }

  card.append(header, body);
  shadow.appendChild(card);
  document.documentElement.appendChild(host);
}
