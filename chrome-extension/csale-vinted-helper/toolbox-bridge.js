(() => {
  const EXT_VERSION = chrome.runtime.getManifest().version || '1.0.0';

  function announceReady() {
    try {
      document.documentElement.dataset.csaleVintedExtensionVersion = EXT_VERSION;
      window.dispatchEvent(
        new CustomEvent('csale-vinted-extension-ready', {
          detail: { version: EXT_VERSION },
        })
      );
    } catch {
      // Ignore DOM readiness edge cases
    }
  }

  announceReady();

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || typeof data !== 'object' || data.source !== 'csale-web-app') return;

    if (data.type === 'CSALE_VINTED_PING') {
      announceReady();
      window.postMessage(
        {
          source: 'csale-vinted-extension',
          type: 'CSALE_VINTED_PONG',
          version: EXT_VERSION,
        },
        window.location.origin
      );
      return;
    }

    if (data.type === 'CSALE_SEND_TO_VINTED' && data.payload) {
      const requestId = data.requestId || '';
      try {
        chrome.runtime.sendMessage(
          {
            type: 'CSALE_VINTED_STAGE_ITEM',
            payload: data.payload,
            openTab: true,
          },
          (resp) => {
            if (chrome.runtime.lastError || !resp?.ok) {
              window.postMessage(
                {
                  source: 'csale-vinted-extension',
                  type: 'CSALE_VINTED_SEND_RESULT',
                  requestId,
                  ok: false,
                  error:
                    resp?.error ||
                    chrome.runtime.lastError?.message ||
                    'Could not hand off to the Vinted Chrome Helper. Try refreshing this page once.',
                },
                window.location.origin
              );
              return;
            }
            window.postMessage(
              {
                source: 'csale-vinted-extension',
                type: 'CSALE_VINTED_SEND_RESULT',
                requestId,
                ok: true,
              },
              window.location.origin
            );
          }
        );
      } catch {
        window.postMessage(
          {
            source: 'csale-vinted-extension',
            type: 'CSALE_VINTED_SEND_RESULT',
            requestId,
            ok: false,
            error: 'Please refresh this tab once to reconnect the Vinted Chrome Helper.',
          },
          window.location.origin
        );
      }
    }
  });
})();
