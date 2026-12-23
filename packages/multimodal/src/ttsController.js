import { findBestVoice, getAvailableVoices, getBcp47Prefix } from './voices.js';

/**
 * Browser-native Web Speech API controller with sentence-level tracking,
 * optional word-boundary events, playback speed control, and stale-event guards.
 */
export class SpeechController {
  constructor({
    synth = globalThis.speechSynthesis,
    UtteranceCtor = globalThis.SpeechSynthesisUtterance,
    onStateChange = () => {},
    onSentenceChange = () => {},
    onWordBoundary = () => {},
  } = {}) {
    this.synth = synth || null;
    this.UtteranceCtor = UtteranceCtor || null;
    this.onStateChange = onStateChange;
    this.onSentenceChange = onSentenceChange;
    this.onWordBoundary = onWordBoundary;

    this.items = [];
    this.currentIndex = 0;
    this.lastCompletedIndex = 0;
    this.status = 'idle'; // 'idle' | 'playing' | 'paused'
    this.rate = 1.0;
    this.language = 'eng_Latn';
    this.preferredVoiceURI = '';
    this.activeVoice = null;
    this.voiceUnavailableReason = null;
    this.error = null;
    this.runId = 0;
  }

  isSupported() {
    return Boolean(this.synth && this.UtteranceCtor);
  }

  getVoices() {
    return getAvailableVoices(this.synth);
  }

  resolveVoice() {
    const voices = this.getVoices();
    const { voice, matching, unavailableReason } = findBestVoice(
      voices,
      this.language,
      this.preferredVoiceURI
    );
    this.activeVoice = voice;
    this.voiceUnavailableReason = unavailableReason;
    return { voice, matching, unavailableReason };
  }

  getState() {
    const currentItem = this.items[this.currentIndex] || null;
    return {
      supported: this.isSupported(),
      status: this.status,
      currentIndex: this.currentIndex,
      paragraphIndex: currentItem ? currentItem.paragraphIndex : 0,
      total: this.items.length,
      rate: this.rate,
      language: this.language,
      voiceURI: this.activeVoice?.voiceURI || this.preferredVoiceURI || '',
      voiceAvailable: Boolean(this.activeVoice),
      voiceUnavailableReason: this.voiceUnavailableReason,
      error: this.error,
    };
  }

  _emitState() {
    this.onStateChange(this.getState());
  }

  loadItems(items, { resetPosition = true } = {}) {
    this.stop({ keepPosition: !resetPosition });
    this.items = Array.isArray(items) ? items : [];
    if (resetPosition) {
      this.currentIndex = 0;
      this.lastCompletedIndex = 0;
    } else if (this.currentIndex >= this.items.length) {
      this.currentIndex = 0;
    }
    this.resolveVoice();
    this._emitState();
  }

  setLanguage(languageCode) {
    if (this.language === languageCode) return;
    const wasPlaying = this.status === 'playing';
    this.language = languageCode;
    this.preferredVoiceURI = '';
    this.resolveVoice();

    if (wasPlaying) {
      this.stop({ keepPosition: true });
    } else {
      this._emitState();
    }
  }

  setVoice(voiceURI) {
    this.preferredVoiceURI = voiceURI || '';
    this.resolveVoice();
    if (this.status === 'playing') {
      const idx = this.currentIndex;
      this._speakFrom(idx);
    } else {
      this._emitState();
    }
  }

  setRate(rate) {
    const num = Number(rate);
    if (!Number.isFinite(num)) return;
    this.rate = Math.min(2.0, Math.max(0.5, Number(num.toFixed(2))));

    if (this.status === 'playing') {
      this._speakFrom(this.currentIndex);
    } else {
      this._emitState();
    }
  }

  play(startIndex = null) {
    if (!this.isSupported()) {
      this.error = 'Web Speech API (SpeechSynthesis) is not supported in this browser.';
      this._emitState();
      return false;
    }

    if (this.items.length === 0) {
      this.error = 'No readable text available for narration.';
      this._emitState();
      return false;
    }

    this.resolveVoice();
    if (this.voiceUnavailableReason && this.language !== 'eng_Latn') {
      this.error = this.voiceUnavailableReason;
      this._emitState();
      return false;
    }

    if (this.status === 'paused' && startIndex === null) {
      return this.resume();
    }

    this.error = null;
    const targetIndex =
      startIndex !== null
        ? Math.max(0, Math.min(startIndex, this.items.length - 1))
        : Math.max(0, Math.min(this.currentIndex, this.items.length - 1));

    this._speakFrom(targetIndex);
    return true;
  }

  pause() {
    if (!this.isSupported() || this.status !== 'playing') return;
    try {
      this.synth.pause();
      this.status = 'paused';
      this._emitState();
    } catch {
      this.stop({ keepPosition: true });
    }
  }

  resume() {
    if (!this.isSupported() || this.status !== 'paused') return false;
    try {
      this.synth.resume();
      this.status = 'playing';
      this._emitState();
      return true;
    } catch {
      this._speakFrom(this.currentIndex);
      return true;
    }
  }

  stop({ keepPosition = true } = {}) {
    this.runId += 1;
    if (this.isSupported()) {
      try {
        this.synth.cancel();
      } catch {
        // Ignore cancel errors on torn-down windows.
      }
    }
    this.status = 'idle';
    if (!keepPosition) {
      this.currentIndex = 0;
      this.lastCompletedIndex = 0;
      this.onSentenceChange(null, this.getState());
    }
    this._emitState();
  }

  _speakFrom(index) {
    if (!this.isSupported() || index >= this.items.length) {
      this.status = 'idle';
      this.currentIndex = 0;
      this.lastCompletedIndex = 0;
      this.onSentenceChange(null, this.getState());
      this._emitState();
      return;
    }

    this.runId += 1;
    const activeRun = this.runId;

    try {
      this.synth.cancel();
    } catch {
      // Ignore cancel errors.
    }

    const item = this.items[index];
    this.currentIndex = index;
    this.status = 'playing';

    const utterance = new this.UtteranceCtor(item.text);
    utterance.rate = this.rate;
    utterance.lang = this.activeVoice?.lang || getBcp47Prefix(this.language);
    if (this.activeVoice) {
      utterance.voice = this.activeVoice;
    }

    utterance.onstart = () => {
      if (this.runId !== activeRun) return;
      this.status = 'playing';
      this.onSentenceChange(item, this.getState());
      this._emitState();
    };

    utterance.onboundary = (event) => {
      if (this.runId !== activeRun) return;
      if (event.name === 'word') {
        this.onWordBoundary({
          sentence: item,
          charIndex: event.charIndex,
          charLength: event.charLength || 0,
        });
      }
    };

    utterance.onend = () => {
      if (this.runId !== activeRun) return;
      this.lastCompletedIndex = index;
      const next = index + 1;
      if (next < this.items.length) {
        this._speakFrom(next);
      } else {
        this.status = 'idle';
        this.currentIndex = 0;
        this.onSentenceChange(null, this.getState());
        this._emitState();
      }
    };

    utterance.onerror = (event) => {
      if (this.runId !== activeRun) return;
      // Ignore expected interruptions from cancel()/stop().
      if (event?.error === 'canceled' || event?.error === 'interrupted') {
        return;
      }
      this.status = 'idle';
      this.error = `Speech error: ${event?.error || 'unknown'}`;
      this._emitState();
    };

    this.onSentenceChange(item, this.getState());
    this._emitState();
    this.synth.speak(utterance);
  }
}
