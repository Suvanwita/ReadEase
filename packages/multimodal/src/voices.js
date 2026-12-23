const LANG_PREFIX_BY_CODE = Object.freeze({
  eng_Latn: 'en',
  hin_Deva: 'hi',
  ben_Beng: 'bn',
});

const LANG_LABEL_BY_CODE = Object.freeze({
  eng_Latn: 'English',
  hin_Deva: 'Hindi',
  ben_Beng: 'Bengali',
});

export function getBcp47Prefix(languageCode) {
  return LANG_PREFIX_BY_CODE[languageCode] || 'en';
}

export function getLanguageLabel(languageCode) {
  return LANG_LABEL_BY_CODE[languageCode] || languageCode || 'English';
}

export function getAvailableVoices(synth = globalThis.speechSynthesis) {
  if (!synth || typeof synth.getVoices !== 'function') return [];
  const voices = synth.getVoices() || [];
  return [...voices].sort((a, b) => {
    const langCmp = String(a.lang || '').localeCompare(String(b.lang || ''));
    if (langCmp !== 0) return langCmp;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
}

export function filterVoicesByLanguage(voices, languageCode) {
  const prefix = getBcp47Prefix(languageCode).toLowerCase();
  return (voices || []).filter((voice) =>
    String(voice.lang || '').toLowerCase().startsWith(prefix)
  );
}

export function findBestVoice(voices, languageCode, preferredVoiceURI = '') {
  const all = voices || [];
  const matching = filterVoicesByLanguage(all, languageCode);

  if (preferredVoiceURI) {
    const exactMatch = matching.find((v) => v.voiceURI === preferredVoiceURI);
    if (exactMatch) {
      return { voice: exactMatch, matching, unavailableReason: null };
    }
    const anyMatch = all.find((v) => v.voiceURI === preferredVoiceURI);
    if (anyMatch) {
      return { voice: anyMatch, matching, unavailableReason: null };
    }
  }

  if (matching.length > 0) {
    const localDefault = matching.find((v) => v.default) || matching.find((v) => v.localService) || matching[0];
    return { voice: localDefault, matching, unavailableReason: null };
  }

  const label = getLanguageLabel(languageCode);
  return {
    voice: null,
    matching: [],
    unavailableReason: `No ${label} voice is installed in this browser or OS. Install a ${label} speech voice to listen in ${label}.`,
  };
}
