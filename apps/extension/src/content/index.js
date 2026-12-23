import { MESSAGE_TYPES, STORAGE_KEYS } from '@readease/shared';

function applyStateAttributes(settings) {
  const root = document.documentElement;
  const enabled = Boolean(settings?.[STORAGE_KEYS.ENABLED]);
  root.dataset.readeaseEnabled = String(enabled);

  if (settings?.[STORAGE_KEYS.TARGET_LANGUAGE]) {
    root.dataset.readeaseLanguage = settings[STORAGE_KEYS.TARGET_LANGUAGE];
  }
}

// Initialize dataset attributes from stored preferences without altering page layout.
chrome.storage.local
  .get([STORAGE_KEYS.ENABLED, STORAGE_KEYS.TARGET_LANGUAGE])
  .then((settings) => applyStateAttributes(settings))
  .catch(() => {
    // Ignore storage errors on restricted frames.
  });

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === MESSAGE_TYPES.SETTINGS_UPDATED) {
    applyStateAttributes(message.payload);
    sendResponse({ ok: true });
    return false;
  }

  if (message?.type === MESSAGE_TYPES.GET_PAGE_STATUS) {
    sendResponse({
      ok: true,
      url: window.location.href,
      title: document.title,
      enabled: document.documentElement.dataset.readeaseEnabled === 'true',
      language: document.documentElement.dataset.readeaseLanguage || null,
    });
    return false;
  }

  return false;
});
