export const SUPPORTED_LANGUAGES = Object.freeze([
  {
    code: 'eng_Latn',
    label: 'English',
    nativeLabel: 'English',
  },
  {
    code: 'hin_Deva',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
  },
  {
    code: 'ben_Beng',
    label: 'Bengali',
    nativeLabel: 'বাংলা',
  },
]);

export const DEFAULT_LANGUAGE_CODE = 'eng_Latn';

export const LANGUAGE_BY_CODE = Object.freeze(
  Object.fromEntries(SUPPORTED_LANGUAGES.map((lang) => [lang.code, lang]))
);
