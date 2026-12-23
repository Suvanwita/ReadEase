import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findBestVoice,
  segmentParagraphsToSentences,
  SpeechController,
} from '../packages/multimodal/src/index.js';

class FakeUtterance {
  constructor(text) {
    this.text = text;
    this.rate = 1;
    this.lang = '';
    this.voice = null;
    this.onstart = null;
    this.onend = null;
    this.onerror = null;
    this.onboundary = null;
  }
}

class FakeSpeechSynthesis {
  constructor(voices = []) {
    this._voices = voices;
    this.spoken = [];
    this.canceled = 0;
    this.paused = 0;
    this.resumed = 0;
  }

  getVoices() {
    return this._voices;
  }

  speak(utterance) {
    this.spoken.push(utterance);
    if (utterance.onstart) utterance.onstart();
  }

  cancel() {
    this.canceled += 1;
  }

  pause() {
    this.paused += 1;
  }

  resume() {
    this.resumed += 1;
  }
}

const SAMPLE_VOICES = [
  { name: 'English US', lang: 'en-US', voiceURI: 'en-us', default: true, localService: true },
  { name: 'Hindi India', lang: 'hi-IN', voiceURI: 'hi-in', default: false, localService: true },
  { name: 'Bengali India', lang: 'bn-IN', voiceURI: 'bn-in', default: false, localService: true },
];

test('segments English, Hindi, and Bengali paragraphs into indexed sentences', () => {
  const en = segmentParagraphsToSentences(['First sentence. Second sentence!', 'New paragraph.']);
  assert.equal(en.length, 3);
  assert.equal(en[0].paragraphIndex, 0);
  assert.equal(en[2].paragraphIndex, 1);

  const hi = segmentParagraphsToSentences('पहला वाक्य। दूसरा वाक्य।');
  assert.equal(hi.length, 2);

  const bn = segmentParagraphsToSentences('প্রথম বাক্য। দ্বিতীয় বাক্য।');
  assert.equal(bn.length, 2);
});

test('selects matching voice and reports clear message when voice is missing', () => {
  const en = findBestVoice(SAMPLE_VOICES, 'eng_Latn');
  assert.equal(en.voice?.voiceURI, 'en-us');
  assert.equal(en.unavailableReason, null);

  const hi = findBestVoice(SAMPLE_VOICES, 'hin_Deva');
  assert.equal(hi.voice?.voiceURI, 'hi-in');

  const bn = findBestVoice(SAMPLE_VOICES, 'ben_Beng');
  assert.equal(bn.voice?.voiceURI, 'bn-in');

  const missing = findBestVoice([SAMPLE_VOICES[0]], 'ben_Beng');
  assert.equal(missing.voice, null);
  assert.match(missing.unavailableReason, /Bengali/i);
});

test('SpeechController handles play, pause, resume, speed, word boundaries, and highlighting', () => {
  const synth = new FakeSpeechSynthesis(SAMPLE_VOICES);
  const highlighted = [];
  const wordEvents = [];

  const controller = new SpeechController({
    synth,
    UtteranceCtor: FakeUtterance,
    onSentenceChange: (item) => highlighted.push(item ? item.index : null),
    onWordBoundary: (ev) => wordEvents.push(ev),
  });

  const items = segmentParagraphsToSentences('Sentence one. Sentence two.');
  controller.loadItems(items);
  controller.setRate(1.25);

  assert.equal(controller.play(), true);
  assert.equal(controller.getState().status, 'playing');
  assert.equal(synth.spoken.length, 1);
  assert.equal(synth.spoken[0].rate, 1.25);
  assert.equal(highlighted.at(-1), 0);

  // Word boundary event forwarding
  synth.spoken[0].onboundary({ name: 'word', charIndex: 0, charLength: 8 });
  assert.equal(wordEvents.length, 1);
  assert.equal(wordEvents[0].charLength, 8);

  // Pause and resume
  controller.pause();
  assert.equal(controller.getState().status, 'paused');
  assert.equal(synth.paused, 1);

  controller.resume();
  assert.equal(controller.getState().status, 'playing');
  assert.equal(synth.resumed, 1);

  // Advance to second sentence on end
  synth.spoken[0].onend();
  assert.equal(synth.spoken.length, 2);
  assert.equal(controller.getState().currentIndex, 1);
  assert.equal(highlighted.at(-1), 1);

  // Stop clears playback and cancels synth
  controller.stop({ keepPosition: true });
  assert.equal(controller.getState().status, 'idle');
  assert.equal(controller.getState().currentIndex, 1);
});

test('SpeechController stops speech on language switch and handles missing Hindi voice', () => {
  const synth = new FakeSpeechSynthesis([SAMPLE_VOICES[0]]); // English only
  const controller = new SpeechController({ synth, UtteranceCtor: FakeUtterance });
  controller.loadItems(segmentParagraphsToSentences('Hello world.'));

  assert.equal(controller.play(), true);
  controller.setLanguage('hin_Deva');
  assert.equal(controller.getState().status, 'idle');

  // Playing Hindi with no Hindi voice fails gracefully with a clear notice
  assert.equal(controller.play(), false);
  assert.match(controller.getState().error, /Hindi/i);
});
