import type { ClosetItem } from '../types';
import { getFilledPhotoEntries } from './resaleHelpers';

export const VINTED_EXTENSION_ZIP_URL = '/downloads/csale-vinted-helper.zip';

export function getInstalledVintedExtensionVersion(): string {
  if (typeof document === 'undefined') return '';
  return document.documentElement.dataset.csaleVintedExtensionVersion || '';
}

export function subscribeVintedExtensionDetected(
  onVersion: (version: string) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const existing = getInstalledVintedExtensionVersion();
  if (existing) onVersion(existing);

  const onCustomReady = (ev: Event) => {
    const detail = (ev as CustomEvent<{ version?: string }>).detail;
    const ver = detail?.version || getInstalledVintedExtensionVersion() || '1.0.0';
    if (ver) onVersion(ver);
  };

  const onMessage = (ev: MessageEvent) => {
    if (ev.source !== window) return;
    const data = ev.data;
    if (
      data &&
      typeof data === 'object' &&
      data.source === 'csale-vinted-extension' &&
      data.type === 'CSALE_VINTED_PONG'
    ) {
      onVersion(String(data.version || '1.0.0'));
    }
  };

  window.addEventListener('csale-vinted-extension-ready', onCustomReady);
  window.addEventListener('message', onMessage);

  const ping = () => {
    try {
      window.postMessage(
        { source: 'csale-web-app', type: 'CSALE_VINTED_PING' },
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
    window.removeEventListener('csale-vinted-extension-ready', onCustomReady);
    window.removeEventListener('message', onMessage);
  };
}

export async function sendItemToVintedExtension(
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
    material: (item.material || '').trim(),
    condition: item.condition || 'EUC',
    listingPrice: Number(item.targetPrice) || 0,
    estWeightOz: Number(item.estWeightOz) || 0,
    tags: (item.tagsDraft || '').trim(),
    photos,
  };

  const requestId = `vreq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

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
        data.source !== 'csale-vinted-extension' ||
        data.type !== 'CSALE_VINTED_SEND_RESULT' ||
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
            'Could not reach the Vinted Chrome Helper. Refresh this tab once and try again.',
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
          'The Vinted Chrome Helper did not respond. Make sure it is turned on in chrome://extensions, then refresh this tab.',
      });
    }, 5000);

    window.addEventListener('message', onReply);
    window.postMessage(
      {
        source: 'csale-web-app',
        type: 'CSALE_SEND_TO_VINTED',
        requestId,
        payload,
      },
      window.location.origin
    );
  });
}
