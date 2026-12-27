(() => {
  const EXT_VERSION = chrome.runtime.getManifest().version || '1.0.0';

  // Announce presence cleanly so Closet Sale Toolbox switches to 1-click "Send to Poshmark"
  function announceReady() {
    try {
      document.documentElement.dataset.csaleExtensionVersion = EXT_VERSION;
      window.dispatchEvent(
        new CustomEvent('csale-extension-ready', {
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

    if (data.type === 'CSALE_PING') {
      announceReady();
      window.postMessage(
        {
          source: 'csale-extension',
          type: 'CSALE_PONG',
          version: EXT_VERSION,
        },
        window.location.origin
      );
      return;
    }

    if (data.type === 'CSALE_SEND_TO_POSHMARK' && data.payload) {
      const requestId = data.requestId || '';
      try {
        chrome.runtime.sendMessage(
          {
            type: 'CSALE_STAGE_ITEM',
            payload: data.payload,
            openTab: true,
          },
          (resp) => {
            if (chrome.runtime.lastError || !resp?.ok) {
              window.postMessage(
                {
                  source: 'csale-extension',
                  type: 'CSALE_SEND_RESULT',
                  requestId,
                  ok: false,
                  error:
                    resp?.error ||
                    chrome.runtime.lastError?.message ||
                    'Could not hand off to the Chrome Helper. Try refreshing this page once.',
                },
                window.location.origin
              );
              return;
            }
            window.postMessage(
              {
                source: 'csale-extension',
                type: 'CSALE_SEND_RESULT',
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
            source: 'csale-extension',
            type: 'CSALE_SEND_RESULT',
            requestId,
            ok: false,
            error: 'Please refresh this tab once to reconnect the Poshmark Chrome Helper.',
          },
          window.location.origin
        );
      }
    }
  });
})();
