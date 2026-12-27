import type { ClosetItem } from '../types';
import { getFilledPhotoEntries } from './resaleHelpers';

export const CHROME_EXTENSION_ZIP_URL = '/downloads/csale-poshmark-helper.zip';

export function getInstalledExtensionVersion(): string {
  if (typeof document === 'undefined') return '';
  return document.documentElement.dataset.csaleExtensionVersion || '';
}

export function subscribeExtensionDetected(
  onVersion: (version: string) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const existing = getInstalledExtensionVersion();
  if (existing) onVersion(existing);

  const onCustomReady = (ev: Event) => {
    const detail = (ev as CustomEvent<{ version?: string }>).detail;
    const ver = detail?.version || getInstalledExtensionVersion() || '1.0.0';
    if (ver) onVersion(ver);
  };

  const onMessage = (ev: MessageEvent) => {
    if (ev.source !== window) return;
    const data = ev.data;
    if (
      data &&
      typeof data === 'object' &&
      data.source === 'csale-extension' &&
      data.type === 'CSALE_PONG'
    ) {
      onVersion(String(data.version || '1.0.0'));
    }
  };

  window.addEventListener('csale-extension-ready', onCustomReady);
  window.addEventListener('message', onMessage);

  // Ping immediately and once after 400ms in case the content script loads at document_idle
  const ping = () => {
    try {
      window.postMessage(
        { source: 'csale-web-app', type: 'CSALE_PING' },
        window.location.origin
      );
    } catch {
      // Ignore postMessage errors in restricted frames
    }
  };
  ping();
  const timer = window.setTimeout(ping, 450);

  return () => {
    window.clearTimeout(timer);
    window.removeEventListener('csale-extension-ready', onCustomReady);
    window.removeEventListener('message', onMessage);
  };
}

export async function sendItemToPoshmarkExtension(
  item: ClosetItem
): Promise<{ ok: boolean; error?: string }> {
  if (typeof window === 'undefined') {
    return { ok: false, error: 'Browser window is unavailable.' };
  }

  const photos = getFilledPhotoEntries(item).map((entry) => ({
    slotIndex: entry.slotIndex,
    label: entry.label,
    filename: entry.filename,
    dataUrl: entry.dataUrl,
  }));

  const payload = {
    itemCode: item.itemCode || 'ITEM',
    title: (item.titleDraft || '').trim(),
    description: (item.descriptionDraft || '').trim(),
    brand: (item.brand || '').trim(),
    category: (item.category || '').trim(),
    size: (item.size || '').trim(),
    color: (item.color || '').trim(),
    condition: item.condition || 'EUC',
    listingPrice: Number(item.targetPrice) || 0,
    tags: (item.tagsDraft || '').trim(),
    photos,
  };

  const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  return new Promise((resolve) => {
    let settled = false;

    const cleanup = () => {
      window.removeEventListener('message', onReply);
      window.clearTimeout(timeoutId);
    };

    const onReply = (ev: MessageEvent) => {
      if (ev.source !== window) return;
      const data = ev.data;
      if (
        !data ||
        typeof data !== 'object' ||
        data.source !== 'csale-extension' ||
        data.type !== 'CSALE_SEND_RESULT' ||
        data.requestId !== requestId
      ) {
        return;
      }
      if (settled) return;
      settled = true;
      cleanup();
      if (data.ok) {
        resolve({ ok: true });
      } else {
        resolve({
          ok: false,
          error:
            String(data.error || '') ||
            'Could not reach the Poshmark Chrome Helper. Refresh this tab once and try again.',
        });
      }
    };

    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        ok: false,
        error:
          'The Poshmark Chrome Helper did not respond. Make sure it is turned on in chrome://extensions, then refresh this tab.',
      });
    }, 5000);

    window.addEventListener('message', onReply);
    window.postMessage(
      {
        source: 'csale-web-app',
        type: 'CSALE_SEND_TO_POSHMARK',
        requestId,
        payload,
      },
      window.location.origin
    );
  });
}
