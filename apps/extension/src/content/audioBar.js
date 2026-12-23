import {
  filterVoicesByLanguage,
  segmentParagraphsToSentences,
  SpeechController,
} from '@readease/multimodal';
import { getReadingPosition, saveReadingPosition } from '@readease/personalization';

const TTS_BLOCK_SELECTOR = 'p, li, blockquote, h2, h3, h4';
const TTS_ACTIVE_CLASS = 'readease-tts-active';

export const AUDIO_BAR_STYLES = `
  .readease-audio-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 20px;
    background: var(--re-bg, #ffffff);
    border-bottom: 1px solid var(--re-border, #e2e8f0);
    flex-shrink: 0;
    flex-wrap: wrap;
    font-size: 13px;
  }

  .readease-audio-group {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .readease-audio-pos {
    font-size: 12px;
    color: var(--re-muted, #64748b);
    white-space: nowrap;
  }

  .readease-audio-notice {
    font-size: 12px;
    color: #9a3412;
    background: #fff7ed;
    border: 1px solid #fed7aa;
    border-radius: 6px;
    padding: 4px 8px;
    display: none;
  }

  .readease-audio-notice.is-visible {
    display: inline-block;
  }

  .readease-article .${TTS_ACTIVE_CLASS} {
    background: rgba(13, 148, 136, 0.16);
    border-radius: 6px;
    box-shadow: -4px 0 0 0 var(--re-accent, #0f766e);
    transition: background-color 140ms ease;
  }
`;

function collectParagraphBlocks(articleRoot) {
  const blocks = [...articleRoot.querySelectorAll(TTS_BLOCK_SELECTOR)].filter((el) => {
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    return text.length > 0;
  });
  return blocks;
}

/**
 * Create a browser-native SpeechSynthesis audio bar synced with sentence highlighting
 * inside the Reader View article container.
 */
export function createAudioBar({ articleRoot, initialLanguage = 'eng_Latn' }) {
  const bar = document.createElement('div');
  bar.className = 'readease-audio-bar';
  bar.setAttribute('data-readease-ui', 'true');
  bar.setAttribute('aria-label', 'Audio reading controls');

  const controls = document.createElement('div');
  controls.className = 'readease-audio-group';

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'readease-btn';
  playBtn.textContent = 'Play';

  const stopBtn = document.createElement('button');
  stopBtn.type = 'button';
  stopBtn.className = 'readease-btn';
  stopBtn.textContent = 'Stop';
  stopBtn.disabled = true;

  const speedGroup = document.createElement('div');
  speedGroup.className = 'readease-lang-group';
  const speedLabel = document.createElement('label');
  speedLabel.className = 'readease-lang-label';
  speedLabel.setAttribute('for', 'readease-tts-rate');
  speedLabel.textContent = 'Speed';
  const speedSelect = document.createElement('select');
  speedSelect.id = 'readease-tts-rate';
  speedSelect.className = 'readease-select';
  for (const rate of [0.75, 1, 1.25, 1.5, 1.75, 2]) {
    const opt = document.createElement('option');
    opt.value = String(rate);
    opt.textContent = `${rate}×`;
    speedSelect.appendChild(opt);
  }
  speedSelect.value = '1';
  speedGroup.append(speedLabel, speedSelect);

  const voiceGroup = document.createElement('div');
  voiceGroup.className = 'readease-lang-group';
  const voiceLabel = document.createElement('label');
  voiceLabel.className = 'readease-lang-label';
  voiceLabel.setAttribute('for', 'readease-tts-voice');
  voiceLabel.textContent = 'Voice';
  const voiceSelect = document.createElement('select');
  voiceSelect.id = 'readease-tts-voice';
  voiceSelect.className = 'readease-select';
  voiceGroup.append(voiceLabel, voiceSelect);

  controls.append(playBtn, stopBtn, speedGroup, voiceGroup);

  const rightGroup = document.createElement('div');
  rightGroup.className = 'readease-audio-group';
  const posEl = document.createElement('span');
  posEl.className = 'readease-audio-pos';
  posEl.textContent = 'Ready';
  const noticeEl = document.createElement('span');
  noticeEl.className = 'readease-audio-notice';
  noticeEl.setAttribute('role', 'status');
  rightGroup.append(posEl, noticeEl);

  bar.append(controls, rightGroup);

  // Track DOM block elements mapped to sentence items
  let blockElements = [];
  let highlightedEl = null;

  function clearHighlight() {
    if (highlightedEl) {
      highlightedEl.classList.remove(TTS_ACTIVE_CLASS);
      highlightedEl = null;
    }
  }

  function highlightItem(item) {
    clearHighlight();
    if (!item) return;
    const el = blockElements[item.paragraphIndex];
    if (!el) return;
    highlightedEl = el;
    el.classList.add(TTS_ACTIVE_CLASS);
    try {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch {
      // Ignore in environments without scrollIntoView.
    }
  }

  function loadArticleSentences() {
    blockElements = collectParagraphBlocks(articleRoot);
    const paragraphs = blockElements.map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim());
    return segmentParagraphsToSentences(paragraphs);
  }

  function getCurrentUrl() {
    return globalThis.location?.href || globalThis.document?.location?.href || '';
  }

  const controller = new SpeechController({
    onSentenceChange: (item, state) => {
      highlightItem(item);
      if (item && state?.total > 0) {
        saveReadingPosition(getCurrentUrl(), {
          sentenceIndex: item.index,
          paragraphIndex: item.paragraphIndex,
          totalSentences: state.total,
        }).catch(() => {});
      }
    },
    onStateChange: (state) => {
      if (!state.supported) {
        playBtn.disabled = true;
        stopBtn.disabled = true;
        posEl.textContent = 'Speech unavailable';
        noticeEl.textContent = 'Browser does not support Web Speech API.';
        noticeEl.classList.add('is-visible');
        return;
      }

      if (state.status === 'playing') {
        playBtn.textContent = 'Pause';
        stopBtn.disabled = false;
      } else if (state.status === 'paused') {
        playBtn.textContent = 'Resume';
        stopBtn.disabled = false;
      } else {
        playBtn.textContent = state.currentIndex > 0 ? 'Resume' : 'Play';
        stopBtn.disabled = state.currentIndex === 0;
      }

      if (state.total > 0) {
        if (state.status === 'idle' && state.currentIndex === 0) {
          posEl.textContent = `Ready · ${state.total} sentences`;
        } else {
          posEl.textContent = `Sentence ${state.currentIndex + 1} / ${state.total} · ¶${state.paragraphIndex + 1}`;
        }
      } else {
        posEl.textContent = 'No text';
      }

      const alertText = state.error || state.voiceUnavailableReason || '';
      if (alertText) {
        noticeEl.textContent = alertText;
        noticeEl.classList.add('is-visible');
      } else {
        noticeEl.textContent = '';
        noticeEl.classList.remove('is-visible');
      }
    },
  });

  function populateVoices() {
    const allVoices = controller.getVoices();
    const matching = filterVoicesByLanguage(allVoices, controller.language);
    const list = matching.length > 0 ? matching : allVoices;

    voiceSelect.innerHTML = '';
    if (list.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No voices available';
      voiceSelect.appendChild(opt);
      voiceSelect.disabled = true;
      return;
    }

    voiceSelect.disabled = false;
    for (const voice of list) {
      const opt = document.createElement('option');
      opt.value = voice.voiceURI;
      opt.textContent = `${voice.name} (${voice.lang})`;
      voiceSelect.appendChild(opt);
    }

    const { voice } = controller.resolveVoice();
    if (voice) {
      voiceSelect.value = voice.voiceURI;
    }
  }

  controller.setLanguage(initialLanguage);
  controller.loadItems(loadArticleSentences(), { resetPosition: true });
  populateVoices();

  // Restore last reading position saved locally for this article.
  getReadingPosition(getCurrentUrl())
    .then((saved) => {
      if (
        saved &&
        saved.sentenceIndex > 0 &&
        saved.sentenceIndex < controller.items.length &&
        controller.status === 'idle'
      ) {
        controller.currentIndex = saved.sentenceIndex;
        posEl.textContent = `Resume at ${saved.sentenceIndex + 1} / ${controller.items.length} · ¶${saved.paragraphIndex + 1}`;
        playBtn.textContent = 'Resume';
        stopBtn.disabled = false;
      }
    })
    .catch(() => {});

  const onVoicesChanged = () => {
    populateVoices();
    controller.resolveVoice();
  };

  if (globalThis.speechSynthesis?.addEventListener) {
    globalThis.speechSynthesis.addEventListener('voiceschanged', onVoicesChanged);
  }

  playBtn.addEventListener('click', () => {
    const state = controller.getState();
    if (state.status === 'playing') {
      controller.pause();
    } else if (state.status === 'paused') {
      controller.resume();
    } else {
      // Refresh items if article was translated since last load.
      if (state.total === 0) {
        controller.loadItems(loadArticleSentences(), { resetPosition: true });
      }
      controller.play();
    }
  });

  stopBtn.addEventListener('click', () => {
    controller.stop({ keepPosition: false });
    clearHighlight();
  });

  speedSelect.addEventListener('change', (event) => {
    controller.setRate(Number(event.target.value));
  });

  voiceSelect.addEventListener('change', (event) => {
    controller.setVoice(event.target.value);
  });

  // Allow clicking any paragraph to start listening from that paragraph.
  articleRoot.addEventListener('click', (event) => {
    if (event.target?.closest?.('a, button')) return;
    const block = event.target?.closest?.(TTS_BLOCK_SELECTOR);
    if (!block) return;
    const paraIdx = blockElements.indexOf(block);
    if (paraIdx === -1) return;
    const itemIndex = controller.items.findIndex((i) => i.paragraphIndex === paraIdx);
    if (itemIndex !== -1 && controller.status === 'playing') {
      controller.play(itemIndex);
    }
  });

  return {
    element: bar,
    setLanguage(languageCode) {
      controller.setLanguage(languageCode);
      controller.loadItems(loadArticleSentences(), { resetPosition: true });
      populateVoices();
    },
    reloadContent() {
      controller.loadItems(loadArticleSentences(), { resetPosition: true });
    },
    speakText(text) {
      const items = segmentParagraphsToSentences(text);
      controller.loadItems(items, { resetPosition: true });
      controller.play(0);
    },
    destroy() {
      controller.stop({ keepPosition: false });
      clearHighlight();
      if (globalThis.speechSynthesis?.removeEventListener) {
        globalThis.speechSynthesis.removeEventListener('voiceschanged', onVoicesChanged);
      }
    },
  };
}
