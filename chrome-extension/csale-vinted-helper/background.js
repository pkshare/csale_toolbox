const STORAGE_KEY = 'csale_staged_vinted_item';
const VINTED_SELL_URL = 'https://www.vinted.com/items/new';

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;

  if (msg.type === 'CSALE_VINTED_STAGE_ITEM' && msg.payload) {
    const staged = {
      ...msg.payload,
      stagedAt: new Date().toISOString(),
    };

    chrome.storage.local.set({ [STORAGE_KEY]: staged }, () => {
      if (chrome.runtime.lastError) {
        sendResponse({
          ok: false,
          error: chrome.runtime.lastError.message || 'Could not save staged item in Chrome.',
        });
        return;
      }

      if (msg.openTab !== false) {
        chrome.tabs.create({ url: VINTED_SELL_URL, active: true }, () => {
          sendResponse({ ok: true });
        });
      } else {
        sendResponse({ ok: true });
      }
    });
    return true;
  }

  if (msg.type === 'CSALE_VINTED_GET_STAGED') {
    chrome.storage.local.get([STORAGE_KEY], (res) => {
      sendResponse({ ok: true, item: res?.[STORAGE_KEY] || null });
    });
    return true;
  }

  if (msg.type === 'CSALE_VINTED_CLEAR_STAGED') {
    chrome.storage.local.remove([STORAGE_KEY], () => {
      sendResponse({ ok: true });
    });
    return true;
  }

  return false;
});
