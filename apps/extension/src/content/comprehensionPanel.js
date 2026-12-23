import { STORAGE_KEYS } from '@readease/shared';

const PANEL_ID = 'readease-comprehension-panel';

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
    width: min(460px, calc(100vw - 32px));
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

  .close-btn, .btn {
    border: 1px solid #cbd5e1;
    background: #ffffff;
    color: #1e293b;
    border-radius: 8px;
    padding: 6px 11px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }

  .close-btn:hover, .btn:hover {
    background: #f1f5f9;
  }

  .btn-primary {
    background: #0f766e;
    border-color: #0f766e;
    color: #ffffff;
  }

  .btn-primary:hover {
    background: #115e59;
  }

  .btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .body {
    padding: 16px;
    overflow-y: auto;
    font-size: 14px;
    line-height: 1.55;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .progress-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 9px 12px;
    border-radius: 10px;
    background: #f0fdfa;
    border: 1px solid #99f6e4;
    font-size: 12px;
    color: #115e59;
    font-weight: 600;
  }

  .section-title {
    margin: 0 0 8px;
    font-size: 12px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #475569;
  }

  .card {
    border: 1px solid #e2e8f0;
    background: #f8fafc;
    border-radius: 12px;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .q-type {
    display: inline-block;
    align-self: flex-start;
    padding: 2px 7px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    background: #e2e8f0;
    color: #334155;
  }

  .q-text {
    font-weight: 600;
    color: #0f172a;
    margin: 0;
  }

  .options {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .option-label {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: 8px;
    border: 1px solid #e2e8f0;
    background: #ffffff;
    cursor: pointer;
    font-size: 13px;
  }

  .option-label:hover {
    border-color: #94a3b8;
  }

  .short-input {
    width: 100%;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    padding: 8px 10px;
    font: inherit;
    font-size: 13px;
    background: #ffffff;
    color: #0f172a;
  }

  .feedback {
    border-radius: 8px;
    padding: 8px 10px;
    font-size: 12px;
    line-height: 1.5;
  }

  .feedback-correct {
    background: #ecfdf5;
    border: 1px solid #a7f3d0;
    color: #065f46;
  }

  .feedback-improve {
    background: #fffbeb;
    border: 1px solid #fde68a;
    color: #92400e;
  }

  .error {
    color: #9f1239;
    background: #fff1f2;
    border: 1px solid #fecdd3;
    border-radius: 10px;
    padding: 10px 12px;
    font-size: 13px;
  }

  .loading {
    color: #475569;
    font-size: 13px;
  }

  .concept-item {
    border: 1px solid #e2e8f0;
    background: #ffffff;
    border-radius: 8px;
    padding: 8px 10px;
    font-size: 13px;
  }

  .concept-term {
    font-weight: 700;
    color: #0f172a;
  }
`;

export function hideComprehensionPanel() {
  document.getElementById(PANEL_ID)?.remove();
}

function getArticleKey() {
  try {
    const url = new URL(window.location.href);
    return `${url.origin}${url.pathname}`;
  } catch {
    return window.location.href || 'unknown';
  }
}

async function loadArticleProgress(key) {
  try {
    const stored = await chrome.storage.local.get([STORAGE_KEYS.COMPREHENSION_PROGRESS]);
    const all = stored?.[STORAGE_KEYS.COMPREHENSION_PROGRESS] || {};
    return all[key] || null;
  } catch {
    return null;
  }
}

async function saveArticleProgress(key, record) {
  try {
    const stored = await chrome.storage.local.get([STORAGE_KEYS.COMPREHENSION_PROGRESS]);
    const all = stored?.[STORAGE_KEYS.COMPREHENSION_PROGRESS] || {};
    all[key] = { ...record, updatedAt: Date.now() };
    await chrome.storage.local.set({ [STORAGE_KEYS.COMPREHENSION_PROGRESS]: all });
  } catch {
    // Ignore storage quota or teardown errors.
  }
}

/**
 * Display the Comprehension Support Shadow DOM panel with grounded MCQ/short-answer
 * exercises, explanations, important concepts, and local progress persistence.
 */
export async function showComprehensionPanel({
  title = 'Check Your Understanding',
  exercises = null,
  error = '',
  loading = false,
  onEvaluate = async () => ({ ok: false, error: 'Evaluator unavailable' }),
  onRegenerate = () => {},
}) {
  hideComprehensionPanel();

  const articleKey = getArticleKey();
  const savedProgress = await loadArticleProgress(articleKey);
  const activeExercises = exercises || savedProgress?.exercises || null;
  const resultsById = { ...(savedProgress?.results || {}) };

  const host = document.createElement('div');
  host.id = PANEL_ID;
  host.setAttribute('data-readease-ui', 'true');
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-label', `ReadEase Comprehension: ${title}`);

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
  eyebrow.textContent = 'ReadEase Comprehension';
  const heading = document.createElement('span');
  heading.className = 'title';
  heading.textContent = title;
  titleWrap.append(eyebrow, heading);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'close-btn';
  closeBtn.textContent = 'Close';
  closeBtn.addEventListener('click', () => hideComprehensionPanel());

  header.append(titleWrap, closeBtn);

  const body = document.createElement('div');
  body.className = 'body';

  if (loading) {
    const loadingEl = document.createElement('div');
    loadingEl.className = 'loading';
    loadingEl.textContent = 'Generating grounded exercises from this article…';
    body.appendChild(loadingEl);
    panel.append(header, body);
    shadow.appendChild(panel);
    document.documentElement.appendChild(host);
    return;
  }

  if (error) {
    const errEl = document.createElement('div');
    errEl.className = 'error';
    errEl.textContent = error;
    body.appendChild(errEl);
    panel.append(header, body);
    shadow.appendChild(panel);
    document.documentElement.appendChild(host);
    return;
  }

  if (!activeExercises) {
    const empty = document.createElement('div');
    empty.className = 'loading';
    empty.textContent = 'No exercises yet for this article.';
    body.appendChild(empty);
    panel.append(header, body);
    shadow.appendChild(panel);
    document.documentElement.appendChild(host);
    return;
  }

  const progressBar = document.createElement('div');
  progressBar.className = 'progress-bar';
  const progressText = document.createElement('span');
  const regenBtn = document.createElement('button');
  regenBtn.type = 'button';
  regenBtn.className = 'btn';
  regenBtn.textContent = 'Regenerate';
  regenBtn.addEventListener('click', () => onRegenerate());
  progressBar.append(progressText, regenBtn);
  body.appendChild(progressBar);

  function updateProgressSummary() {
    const questions = activeExercises.questions || [];
    const attempted = questions.filter((q) => Boolean(resultsById[q.id])).length;
    const correct = questions.filter((q) => resultsById[q.id]?.is_correct).length;
    progressText.textContent = `Local progress: ${correct} correct / ${attempted} attempted (${questions.length} total)`;
    saveArticleProgress(articleKey, {
      articleTitle: document.title,
      exercises: activeExercises,
      results: resultsById,
      attempted,
      correct,
      total: questions.length,
    });
  }

  function renderFeedback(container, result) {
    container.innerHTML = '';
    if (!result) return;
    const box = document.createElement('div');
    box.className = `feedback ${result.is_correct ? 'feedback-correct' : 'feedback-improve'}`;
    box.textContent = result.explanation || (result.is_correct ? 'Correct.' : 'Needs improvement.');
    container.appendChild(box);
  }

  // Questions section
  const qSection = document.createElement('section');
  const qTitle = document.createElement('h3');
  qTitle.className = 'section-title';
  qTitle.textContent = 'Exercises';
  qSection.appendChild(qTitle);

  const qList = document.createElement('div');
  qList.style.display = 'flex';
  qList.style.flexDirection = 'column';
  qList.style.gap = '10px';

  for (const item of activeExercises.questions || []) {
    const card = document.createElement('div');
    card.className = 'card';

    const typeBadge = document.createElement('span');
    typeBadge.className = 'q-type';
    typeBadge.textContent = item.type === 'mcq' ? 'Multiple choice' : 'Short answer';

    const qText = document.createElement('p');
    qText.className = 'q-text';
    qText.textContent = item.question;

    card.append(typeBadge, qText);

    const feedbackWrap = document.createElement('div');
    let getAnswer = () => '';

    if (item.type === 'mcq') {
      const optionsWrap = document.createElement('div');
      optionsWrap.className = 'options';
      const radioName = `readease_mcq_${item.id}`;
      const previousAnswer = resultsById[item.id]?.user_answer || '';

      for (const option of item.options || []) {
        const label = document.createElement('label');
        label.className = 'option-label';
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = radioName;
        radio.value = option;
        if (previousAnswer === option) radio.checked = true;
        const span = document.createElement('span');
        span.textContent = option;
        label.append(radio, span);
        optionsWrap.appendChild(label);
      }

      getAnswer = () => {
        const checked = optionsWrap.querySelector('input[type="radio"]:checked');
        return checked ? checked.value : '';
      };

      card.appendChild(optionsWrap);
    } else {
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'short-input';
      input.placeholder = 'Write your answer based on the article…';
      input.value = resultsById[item.id]?.user_answer || '';
      getAnswer = () => input.value.trim();
      card.appendChild(input);
    }

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'btn btn-primary';
    submitBtn.style.alignSelf = 'flex-start';
    submitBtn.textContent = resultsById[item.id] ? 'Update answer' : 'Submit answer';

    submitBtn.addEventListener('click', async () => {
      const answer = getAnswer();
      if (!answer) {
        renderFeedback(feedbackWrap, {
          is_correct: false,
          explanation: 'Please select or enter an answer first.',
        });
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Checking…';

      const evalResponse = await onEvaluate({
        question: item.question,
        user_answer: answer,
        expected_answer: item.type === 'mcq' ? item.correct_answer : item.expected_answer,
        source_sentence: item.source_sentence,
        question_type: item.type,
      });

      submitBtn.disabled = false;
      submitBtn.textContent = 'Update answer';

      if (!evalResponse?.ok) {
        renderFeedback(feedbackWrap, {
          is_correct: false,
          explanation: evalResponse?.error || 'Could not evaluate answer.',
        });
        return;
      }

      resultsById[item.id] = evalResponse.data;
      renderFeedback(feedbackWrap, evalResponse.data);
      updateProgressSummary();
    });

    if (resultsById[item.id]) {
      renderFeedback(feedbackWrap, resultsById[item.id]);
    }

    card.append(submitBtn, feedbackWrap);
    qList.appendChild(card);
  }

  qSection.appendChild(qList);
  body.appendChild(qSection);

  // Important concepts section
  if (activeExercises.concepts?.length) {
    const cSection = document.createElement('section');
    const cTitle = document.createElement('h3');
    cTitle.className = 'section-title';
    cTitle.textContent = 'Important concepts';
    cSection.appendChild(cTitle);

    const cList = document.createElement('div');
    cList.style.display = 'flex';
    cList.style.flexDirection = 'column';
    cList.style.gap = '6px';

    for (const concept of activeExercises.concepts) {
      const item = document.createElement('div');
      item.className = 'concept-item';
      const term = document.createElement('span');
      term.className = 'concept-term';
      term.textContent = `${concept.term}: `;
      const desc = document.createElement('span');
      desc.textContent = concept.explanation || '';
      item.append(term, desc);
      cList.appendChild(item);
    }

    cSection.appendChild(cList);
    body.appendChild(cSection);
  }

  updateProgressSummary();

  panel.append(header, body);
  shadow.appendChild(panel);
  document.documentElement.appendChild(host);
}
