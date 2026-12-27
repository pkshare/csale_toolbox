import {
  CANDIDATE_PLATFORMS,
  CHECKLIST_STEP_IDS,
  MAX_PHOTOS,
  PHOTO_CHECK_IDS,
  PHOTO_SLOTS,
  PHOTO_SLOT_FIELDS,
  VALID_CONDITIONS,
  VALID_STATUSES,
  type ClosetItem,
  type ClosetSettings,
  type ConditionTier,
  type ItemStatus,
  type StepMissingFieldsResult,
  type StepMissingTarget,
  type WorkspaceTab,
} from '../types';

export const MAX_THUMBNAIL_BYTES = 185_000;
export const MAX_TOTAL_THUMBNAILS_BYTES = 740_000;

export function getPhotoSlots(
  item: Partial<
    Pick<ClosetItem, 'photoSlot0' | 'photoSlot1' | 'photoSlot2' | 'photoSlot3' | 'photoThumbnails'>
  >
): [string, string, string, string] {
  const hasExplicitSlots =
    item.photoSlot0 !== undefined ||
    item.photoSlot1 !== undefined ||
    item.photoSlot2 !== undefined ||
    item.photoSlot3 !== undefined;

  if (hasExplicitSlots) {
    return [
      typeof item.photoSlot0 === 'string' ? item.photoSlot0 : '',
      typeof item.photoSlot1 === 'string' ? item.photoSlot1 : '',
      typeof item.photoSlot2 === 'string' ? item.photoSlot2 : '',
      typeof item.photoSlot3 === 'string' ? item.photoSlot3 : '',
    ];
  }

  const legacy = Array.isArray(item.photoThumbnails) ? item.photoThumbnails : [];
  return [
    typeof legacy[0] === 'string' ? legacy[0] : '',
    typeof legacy[1] === 'string' ? legacy[1] : '',
    typeof legacy[2] === 'string' ? legacy[2] : '',
    typeof legacy[3] === 'string' ? legacy[3] : '',
  ];
}

export function countFilledPhotos(
  item: Partial<
    Pick<ClosetItem, 'photoSlot0' | 'photoSlot1' | 'photoSlot2' | 'photoSlot3' | 'photoThumbnails'>
  >
): number {
  return getPhotoSlots(item).filter(Boolean).length;
}

export function getCoverPhoto(
  item: Partial<
    Pick<ClosetItem, 'photoSlot0' | 'photoSlot1' | 'photoSlot2' | 'photoSlot3' | 'photoThumbnails'>
  >
): string {
  const slots = getPhotoSlots(item);
  return slots[0] || slots.find(Boolean) || '';
}

export function calculatePlatformFees(platform: string, price: number): {
  fees: number;
  net: number;
  note: string;
} {
  if (!price || price <= 0) {
    return { fees: 0, net: 0, note: 'Enter a price to see net take-home' };
  }
  const p = platform.toLowerCase();
  if (p.includes('poshmark')) {
    const fees = price < 15 ? 2.95 : round2(price * 0.2);
    return {
      fees,
      net: round2(Math.max(0, price - fees)),
      note: price < 15 ? 'Poshmark $2.95 flat fee under $15' : 'Poshmark 20% fee (buyer pays flat-rate shipping)',
    };
  }
  if (p.includes('ebay')) {
    const fees = round2(price * 0.136 + 0.4);
    return {
      fees,
      net: round2(Math.max(0, price - fees)),
      note: 'Est. eBay ~13.6% + $0.40 (before any seller-paid shipping)',
    };
  }
  if (p.includes('depop')) {
    const fees = round2(price * 0.033 + 0.45);
    return {
      fees,
      net: round2(Math.max(0, price - fees)),
      note: 'Est. Depop ~3.3% + $0.45 payment processing',
    };
  }
  if (p.includes('mercari')) {
    const fees = round2(price * 0.1);
    return {
      fees,
      net: round2(Math.max(0, price - fees)),
      note: 'Est. Mercari ~10% selling fee',
    };
  }
  if (p.includes('vinted') || p.includes('facebook')) {
    return {
      fees: 0,
      net: round2(price),
      note: p.includes('vinted')
        ? 'Vinted 0% seller fee (buyer pays protection + shipping)'
        : '0% fee for local pickup',
    };
  }
  const fees = round2(price * 0.15);
  return {
    fees,
    net: round2(Math.max(0, price - fees)),
    note: 'Estimated ~15% resale platform fee',
  };
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function getActivePlatforms(
  settings: Pick<ClosetSettings, 'primaryPlatform' | 'secondaryPlatform' | 'overflowPlatform'>
): string[] {
  return [settings.primaryPlatform, settings.secondaryPlatform, settings.overflowPlatform]
    .map((s) => s.trim())
    .filter(Boolean);
}

export function getPlatformTitleLimit(platform: string): number {
  const match = CANDIDATE_PLATFORMS.find(
    (p) => p.id.toLowerCase() === (platform || '').trim().toLowerCase()
  );
  return match?.titleLimit ?? 80;
}

export function getMeasurementHints(category: string): string[] {
  const c = (category || '').toLowerCase();
  if (c.includes('jean') || c.includes('pant') || c.includes('trouser') || c.includes('short') || c.includes('legging')) {
    return ['Waist (flat across top)', 'Front Rise (crotch seam to top)', 'Inseam (crotch to hem)', 'Leg Opening (optional)'];
  }
  if (c.includes('dress') || c.includes('jumpsuit') || c.includes('romper')) {
    return ['Pit to Pit (armpit to armpit)', 'Waist (flat across narrowest point)', 'Length (shoulder to hem)'];
  }
  if (c.includes('skirt')) {
    return ['Waist (flat across waistband)', 'Hips (flat ~7" below waist)', 'Length (waistband to hem)'];
  }
  if (c.includes('shoe') || c.includes('boot') || c.includes('sneaker') || c.includes('heel')) {
    return ['Inside size stamp (US / EU)', 'Heel height (if applicable)', 'Boot shaft height (if boots)'];
  }
  return ['Pit to Pit (armpit seam to armpit seam)', 'Length (top of shoulder to bottom hem)', 'Sleeve (shoulder seam to cuff, optional)'];
}

export function getMissingPostingChecks(item: ClosetItem): string[] {
  const missing: string[] = [];
  if (!item.brand.trim()) missing.push('Confirm brand name from inside label');
  if (!item.size.trim()) missing.push('Confirm tag size');
  if (!item.material.trim()) missing.push('Check fabric/care tag (cotton, linen, wool, etc.)');
  if (!item.measurements.trim()) missing.push('Add 2–3 quick flat-lay measurements');
  if (!item.targetPrice || item.targetPrice <= 0) missing.push('Set your approved asking price');
  if (!item.assignedPlatform.trim()) missing.push('Choose which active platform to post on');
  if (item.photoChecks.length < 3 && countFilledPhotos(item) < 2) {
    missing.push('Verify you have front, back & tag photos ready on your phone');
  }
  return missing;
}

export function getStepMissingFields(item: ClosetItem): StepMissingFieldsResult {
  const step1: StepMissingTarget[] = [];
  const step2: StepMissingTarget[] = [];
  const step3: StepMissingTarget[] = [];

  if (!item.brand.trim()) {
    step1.push({ step: 1, field: 'brand', label: 'Add brand name', required: true });
  }
  if (!item.category.trim()) {
    step1.push({ step: 1, field: 'category', label: 'Add garment type', required: true });
  }
  if (!item.size.trim()) {
    step1.push({ step: 1, field: 'size', label: 'Add tag size', required: true });
  }
  if (!item.material.trim()) {
    step1.push({ step: 1, field: 'material', label: 'Add fabric / care tag', required: false });
  }
  if (!item.measurements.trim()) {
    step1.push({ step: 1, field: 'measurements', label: 'Add flat-lay measurements', required: false });
  }
  if (item.photoChecks.length < 3 && countFilledPhotos(item) < 2) {
    step1.push({
      step: 1,
      field: 'photoSlot0',
      label: 'Add or check front, back & tag photos',
      required: false,
    });
  }

  if (!item.assignedPlatform.trim()) {
    step2.push({ step: 2, field: 'assignedPlatform', label: 'Pick a selling platform', required: true });
  }
  if (!item.targetPrice || item.targetPrice <= 0) {
    step2.push({ step: 2, field: 'targetPrice', label: 'Set asking price', required: true });
  }
  if (item.floorPrice > 0 && item.targetPrice > 0 && item.floorPrice > item.targetPrice) {
    step2.push({
      step: 2,
      field: 'floorPrice',
      label: 'Lower floor price below asking price',
      required: false,
    });
  }

  const titleLimit = getPlatformTitleLimit(item.assignedPlatform);
  if (!item.titleDraft.trim()) {
    step3.push({ step: 3, field: 'titleDraft', label: 'Draft listing title', required: true });
  } else if (item.titleDraft.length > titleLimit) {
    step3.push({
      step: 3,
      field: 'titleDraft',
      label: `Shorten title under ${titleLimit} chars`,
      required: false,
    });
  }
  if (!item.descriptionDraft.trim()) {
    step3.push({ step: 3, field: 'descriptionDraft', label: 'Draft listing description', required: true });
  }

  const all = [...step1, ...step2, ...step3];
  const step1RequiredCount = step1.filter((t) => t.required).length;
  const step2RequiredCount = step2.filter((t) => t.required).length;
  const step3RequiredCount = step3.filter((t) => t.required).length;

  return {
    step1,
    step2,
    step3,
    all,
    requiredCount: step1RequiredCount + step2RequiredCount + step3RequiredCount,
    step1RequiredCount,
    step2RequiredCount,
    step3RequiredCount,
  };
}

export function buildAutoTitle(item: ClosetItem, maxLen?: number): string {
  const limit = maxLen ?? getPlatformTitleLimit(item.assignedPlatform);
  const parts = [
    item.brand.trim(),
    item.material.trim().split(',')[0]?.trim(),
    item.color.trim(),
    item.category.trim(),
    item.condition === 'NWT' ? 'NWT' : '',
    item.size.trim() ? `Size ${item.size.trim()}` : '',
  ].filter(Boolean);
  return parts.join(' ').slice(0, limit);
}

export function buildAutoDescription(item: ClosetItem, homeNote: string): string {
  const lines: string[] = [];
  const headline = [item.brand, item.color, item.category].filter(Boolean).join(' ').trim();
  lines.push(
    headline
      ? `${headline} in ${item.condition || 'great pre-loved'} condition.`
      : `Classic closet piece in ${item.condition || 'great pre-loved'} condition.`
  );
  lines.push('');
  lines.push('Details:');
  if (item.brand) lines.push(`• Brand: ${item.brand}`);
  if (item.size) lines.push(`• Size: ${item.size}`);
  if (item.color) lines.push(`• Color: ${item.color}`);
  if (item.material) lines.push(`• Material: ${item.material}`);
  lines.push(`• Condition: ${item.condition}${item.flawsNoted ? ` — ${item.flawsNoted}` : ' (no flaws noted)'}`);

  if (item.measurements.trim()) {
    lines.push('');
    lines.push('Approximate Flat-Lay Measurements:');
    item.measurements
      .split(/\n|;/)
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((m) => lines.push(`• ${m}`));
  }

  if (homeNote.trim()) {
    lines.push('');
    lines.push(homeNote.trim());
  }

  return lines.join('\n');
}

export function findBundleCandidates(items: ClosetItem[]): { size: string; items: ClosetItem[] }[] {
  const eligible = items.filter((it) => {
    if (it.status === 'sold') return false;
    const price = it.targetPrice || it.quickPrice || 0;
    if (price <= 0) return false;
    const { net } = calculatePlatformFees(it.assignedPlatform || 'Poshmark', price);
    return net < 12;
  });

  const bySize = new Map<string, ClosetItem[]>();
  eligible.forEach((it) => {
    const key = (it.size || 'Unspecified Size').trim().toUpperCase();
    const arr = bySize.get(key) || [];
    arr.push(it);
    bySize.set(key, arr);
  });

  return Array.from(bySize.entries())
    .filter(([, group]) => group.length >= 2)
    .map(([size, group]) => ({ size, items: group }));
}

export function getNextItemCode(items: Pick<ClosetItem, 'itemCode'>[]): string {
  let maxNum = 0;
  for (const item of items) {
    const match = /ITEM-(\d+)/i.exec(item.itemCode || '');
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `ITEM-${String(maxNum + 1).padStart(3, '0')}`;
}

export function validateThumbnailsBudget(thumbs: readonly string[]): { ok: boolean; error?: string } {
  if (!Array.isArray(thumbs)) {
    return { ok: false, error: 'Photo list could not be read. Please try uploading again.' };
  }
  if (thumbs.length > MAX_PHOTOS) {
    return {
      ok: false,
      error: `You can save up to ${MAX_PHOTOS} reference thumbnails per item. Remove one first to add another.`,
    };
  }
  let totalBytes = 0;
  for (let i = 0; i < thumbs.length; i += 1) {
    const t = thumbs[i];
    if (t === '') continue; // Empty slot placeholder
    if (typeof t !== 'string' || !t.startsWith('data:image/') || t.length < 11) {
      return {
        ok: false,
        error: `Photo ${i + 1} is not in a supported image format. Please replace it with a JPG or PNG photo.`,
      };
    }
    if (t.length > MAX_THUMBNAIL_BYTES) {
      return {
        ok: false,
        error: `Photo ${i + 1} is slightly too large for fast phone-and-PC syncing. Try retaking or replacing that photo.`,
      };
    }
    totalBytes += t.length;
  }
  if (totalBytes > MAX_TOTAL_THUMBNAILS_BYTES) {
    return {
      ok: false,
      error: 'These photos together exceed our fast cross-device sync limit. Try replacing one with a simpler shot.',
    };
  }
  return { ok: true };
}

export async function compressImageToDataUrl(
  file: File,
  maxDim = 1080,
  quality = 0.8
): Promise<string> {
  const isHeic =
    /heic|heif/i.test(file.type || '') || /\.(heic|heif)$/i.test(file.name || '');

  const objectUrl = URL.createObjectURL(file);
  const canvas = document.createElement('canvas');

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => {
        if (isHeic) {
          reject(
            new Error(
              "This iPhone HEIC photo couldn't be read by this desktop browser. Upload it directly from your iPhone, or convert it to JPG first."
            )
          );
        } else {
          reject(new Error('Unsupported photo format. Please try a JPG, PNG, or WebP photo.'));
        }
      };
      el.src = objectUrl;
    });

    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    if (!naturalW || !naturalH) {
      throw new Error('Could not read that photo. Please try taking or picking another photo.');
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser image processing is unavailable right now.');
    }

    const pass1Qualities = Array.from(
      new Set([quality, 0.8, 0.72, 0.64, 0.56].filter((q) => q <= quality && q > 0))
    );
    const passes: Array<{ dim: number; qualities: number[] }> = [
      { dim: maxDim, qualities: pass1Qualities.length ? pass1Qualities : [0.8, 0.72, 0.64, 0.56] },
      { dim: Math.min(860, maxDim), qualities: [0.76, 0.66, 0.56, 0.48] },
      { dim: Math.min(640, maxDim), qualities: [0.7, 0.58, 0.48] },
      { dim: Math.min(480, maxDim), qualities: [0.62, 0.5, 0.4] },
    ];

    for (const pass of passes) {
      const scale = Math.min(1, pass.dim / Math.max(naturalW, naturalH));
      const w = Math.max(1, Math.round(naturalW * scale));
      const h = Math.max(1, Math.round(naturalH * scale));
      canvas.width = w;
      canvas.height = h;
      // Fill solid white first so transparent PNGs never turn black in JPEG conversion
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      for (const q of pass.qualities) {
        const dataUrl = canvas.toDataURL('image/jpeg', q);
        if (dataUrl.startsWith('data:image/jpeg;base64,') && dataUrl.length <= MAX_THUMBNAIL_BYTES) {
          return dataUrl;
        }
      }
    }

    throw new Error(
      'This photo is too detailed to fit our fast cross-device sync limit. Try a simpler shot or crop closer to the garment.'
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
    canvas.width = 0;
    canvas.height = 0;
  }
}

export function getPlatformCreateUrl(platform: string): string {
  const p = (platform || '').trim().toLowerCase();
  if (p.includes('poshmark')) return 'https://poshmark.com/create-listing';
  if (p.includes('ebay')) return 'https://www.ebay.com/sl/sell';
  if (p.includes('depop')) return 'https://www.depop.com/products/create/';
  if (p.includes('mercari')) return 'https://www.mercari.com/sell/';
  if (p.includes('vinted')) return 'https://www.vinted.com/items/new';
  if (p.includes('facebook')) return 'https://www.facebook.com/marketplace/create/item';
  return '';
}

export function buildPhotoFilename(itemCode: string, slotIndex: 0 | 1 | 2 | 3): string {
  const slot = PHOTO_SLOTS[slotIndex];
  const safeCode = (itemCode || 'ITEM').replace(/[^a-zA-Z0-9_-]/g, '');
  const safeRole = slot.role
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return `${safeCode}_${slot.number}_${safeRole}.jpg`;
}

export function dataUrlToImageFile(dataUrl: string, filename: string): File | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  try {
    const mime = match[1];
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new File([bytes], filename, { type: mime });
  } catch {
    return null;
  }
}

export function canShareImageFiles(): boolean {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function' ||
    typeof File === 'undefined'
  ) {
    return false;
  }
  try {
    const probe = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'probe.jpg', {
      type: 'image/jpeg',
    });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export function getFilledPhotoEntries(
  item: Pick<ClosetItem, 'itemCode' | 'photoSlot0' | 'photoSlot1' | 'photoSlot2' | 'photoSlot3' | 'photoThumbnails'>
): Array<{ slotIndex: 0 | 1 | 2 | 3; label: string; dataUrl: string; filename: string }> {
  const slots = getPhotoSlots(item);
  const entries: Array<{ slotIndex: 0 | 1 | 2 | 3; label: string; dataUrl: string; filename: string }> = [];
  for (const slot of PHOTO_SLOTS) {
    const dataUrl = slots[slot.index];
    if (!dataUrl) continue;
    entries.push({
      slotIndex: slot.index,
      label: slot.shortLabel,
      dataUrl,
      filename: buildPhotoFilename(item.itemCode, slot.index),
    });
  }
  return entries;
}

export function downloadSinglePhoto(dataUrl: string, filename: string): boolean {
  const file = dataUrlToImageFile(dataUrl, filename);
  if (!file || typeof document === 'undefined') return false;
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
  return true;
}

export async function downloadAllItemPhotos(
  item: Pick<ClosetItem, 'itemCode' | 'photoSlot0' | 'photoSlot1' | 'photoSlot2' | 'photoSlot3' | 'photoThumbnails'>
): Promise<number> {
  const entries = getFilledPhotoEntries(item);
  let count = 0;
  for (let i = 0; i < entries.length; i += 1) {
    if (downloadSinglePhoto(entries[i].dataUrl, entries[i].filename)) {
      count += 1;
    }
    if (i < entries.length - 1) {
      // Stagger downloads by 260ms so Chrome/Edge/Safari don't silently drop files 2–4
      await new Promise((resolve) => window.setTimeout(resolve, 260));
    }
  }
  return count;
}

export async function shareItemPhotos(
  item: Pick<ClosetItem, 'itemCode' | 'photoSlot0' | 'photoSlot1' | 'photoSlot2' | 'photoSlot3' | 'photoThumbnails'>
): Promise<{ ok: boolean; cancelled?: boolean; message: string }> {
  const entries = getFilledPhotoEntries(item);
  if (entries.length === 0) {
    return { ok: false, message: 'Add at least one photo on Step 1 first.' };
  }

  const files = entries
    .map((entry) => dataUrlToImageFile(entry.dataUrl, entry.filename))
    .filter((f): f is File => f !== null);

  if (!files.length) {
    return { ok: false, message: 'Could not prepare those photos for sharing.' };
  }

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files })
  ) {
    try {
      await navigator.share({
        files,
        title: `${item.itemCode} Photos`,
      });
      return {
        ok: true,
        message: `Shared ${files.length} photo${files.length === 1 ? '' : 's'}!`,
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { ok: false, cancelled: true, message: '' };
      }
      return {
        ok: false,
        message: 'Could not open the Share menu — tap Download on any photo below instead.',
      };
    }
  }

  return {
    ok: false,
    message: 'Your browser does not support multi-photo sharing — use Download Photos instead.',
  };
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to iOS Safari / restricted-context textarea fallback
    }
  }

  if (typeof document === 'undefined') return false;

  let textarea: HTMLTextAreaElement | null = null;
  try {
    textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    textarea.style.fontSize = '16px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, Math.max(99999, text.length));
    return Boolean(document.execCommand('copy'));
  } catch {
    return false;
  } finally {
    if (textarea && textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number' && Number.isNaN(a) && Number.isNaN(b)) {
    return true;
  }
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA);
  const keysB = Object.keys(objB);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(objB, key)) return false;
    if (!deepEqual(objA[key], objB[key])) return false;
  }
  return true;
}

const ITEM_STRING_LIMITS: Partial<Record<keyof ClosetItem, number>> = {
  ownerId: 128,
  itemCode: 24,
  brand: 80,
  category: 80,
  size: 40,
  color: 60,
  material: 120,
  flawsNoted: 400,
  measurements: 400,
  assignedPlatform: 40,
  crossListPlatform: 40,
  titleDraft: 140,
  descriptionDraft: 4000,
  tagsDraft: 400,
  packageType: 40,
  notes: 1000,
  createdAt: 40,
  updatedAt: 40,
};

const VALID_PHOTO_CHECK_SET = new Set<string>(PHOTO_CHECK_IDS);
const VALID_CHECKLIST_SET = new Set<string>(CHECKLIST_STEP_IDS);
const VALID_CONDITION_SET = new Set<string>(VALID_CONDITIONS);
const VALID_STATUS_SET = new Set<string>(VALID_STATUSES);
const VALID_TABS_SET = new Set<WorkspaceTab>(['closet', 'platforms', 'prompts', 'offers', 'guide']);

function clampNumber(val: unknown, max: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return round2(Math.min(max, num));
}

function normalizeCondition(val: unknown): ConditionTier | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (VALID_CONDITION_SET.has(trimmed)) return trimmed as ConditionTier;
  const upper = trimmed.toUpperCase();
  if (upper === 'NWT' || upper.includes('NEW WITH TAG')) return 'NWT';
  if (upper === 'NWOT' || upper.includes('NEW WITHOUT TAG')) return 'NWOT';
  if (upper === 'EUC' || upper.includes('EXCELLENT') || upper.includes('LIKE NEW')) return 'EUC';
  if (upper === 'GUC' || upper.includes('GOOD')) return 'GUC';
  if (upper === 'FAIR' || upper.includes('WORN')) return 'Fair';
  return undefined;
}

export function sanitizeItemPatch(patch: Partial<ClosetItem>): Partial<ClosetItem> {
  const clean: Partial<ClosetItem> = {};

  for (const [key, maxLen] of Object.entries(ITEM_STRING_LIMITS) as Array<
    [keyof ClosetItem, number]
  >) {
    const raw = patch[key];
    if (raw !== undefined) {
      const str = typeof raw === 'string' ? raw : String(raw ?? '');
      (clean as Record<string, unknown>)[key] = str.slice(0, maxLen);
    }
  }

  if (patch.status !== undefined) {
    const s = String(patch.status).trim();
    if (VALID_STATUS_SET.has(s)) {
      clean.status = s as ItemStatus;
    }
  }

  if (patch.condition !== undefined) {
    const normalized = normalizeCondition(patch.condition);
    if (normalized) {
      clean.condition = normalized;
    }
  }

  const priceKeys = [
    'quickPrice',
    'targetPrice',
    'aimHighPrice',
    'floorPrice',
    'soldPrice',
  ] as const;
  for (const key of priceKeys) {
    if (patch[key] !== undefined) {
      clean[key] = clampNumber(patch[key], 100000);
    }
  }

  if (patch.estWeightOz !== undefined) {
    clean.estWeightOz = clampNumber(patch.estWeightOz, 5000);
  }

  if (patch.photoChecks !== undefined && Array.isArray(patch.photoChecks)) {
    const seen = new Set<string>();
    const validChecks: string[] = [];
    for (const check of patch.photoChecks) {
      if (typeof check === 'string' && VALID_PHOTO_CHECK_SET.has(check) && !seen.has(check)) {
        seen.add(check);
        validChecks.push(check);
        if (validChecks.length >= 10) break;
      }
    }
    clean.photoChecks = validChecks;
  }

  for (const slotField of PHOTO_SLOT_FIELDS) {
    const rawSlot = patch[slotField];
    if (rawSlot !== undefined) {
      if (rawSlot === '') {
        clean[slotField] = '';
      } else if (
        typeof rawSlot === 'string' &&
        rawSlot.startsWith('data:image/') &&
        rawSlot.length >= 11 &&
        rawSlot.length <= 200000
      ) {
        clean[slotField] = rawSlot;
      }
    }
  }

  if (patch.photoThumbnails !== undefined && Array.isArray(patch.photoThumbnails)) {
    const validThumbs: string[] = [];
    let totalBytes = 0;
    for (const thumb of patch.photoThumbnails) {
      if (validThumbs.length >= MAX_PHOTOS) break;
      if (thumb === '') {
        validThumbs.push('');
      } else if (
        typeof thumb === 'string' &&
        thumb.startsWith('data:image/') &&
        thumb.length >= 11 &&
        thumb.length <= 200000 &&
        totalBytes + thumb.length <= MAX_TOTAL_THUMBNAILS_BYTES
      ) {
        validThumbs.push(thumb);
        totalBytes += thumb.length;
      }
    }
    clean.photoThumbnails = validThumbs;
  }

  if (
    clean.assignedPlatform !== undefined &&
    clean.crossListPlatform !== undefined &&
    clean.assignedPlatform.trim() !== '' &&
    clean.assignedPlatform.trim().toLowerCase() === clean.crossListPlatform.trim().toLowerCase()
  ) {
    clean.crossListPlatform = '';
  }

  return clean;
}

export function sanitizeSettingsPatch(patch: Partial<ClosetSettings>): Partial<ClosetSettings> {
  const clean: Partial<ClosetSettings> = {};
  const strLimits: Partial<Record<keyof ClosetSettings, number>> = {
    ownerId: 128,
    displayName: 80,
    primaryPlatform: 40,
    secondaryPlatform: 40,
    overflowPlatform: 40,
    homeNote: 240,
    lastItemId: 128,
    updatedAt: 40,
  };

  for (const [key, maxLen] of Object.entries(strLimits) as Array<
    [keyof ClosetSettings, number]
  >) {
    const raw = patch[key];
    if (raw !== undefined) {
      const str = typeof raw === 'string' ? raw : String(raw ?? '');
      (clean as Record<string, unknown>)[key] = str.slice(0, maxLen);
    }
  }

  if (
    patch.shippingPreference === 'easiest_flat_rate' ||
    patch.shippingPreference === 'max_payout_weigh'
  ) {
    clean.shippingPreference = patch.shippingPreference;
  }

  if (patch.lastTab !== undefined && VALID_TABS_SET.has(patch.lastTab)) {
    clean.lastTab = patch.lastTab;
  }

  if (patch.checklistDone !== undefined && Array.isArray(patch.checklistDone)) {
    const seen = new Set<string>();
    const validDone: string[] = [];
    for (const step of patch.checklistDone) {
      if (typeof step === 'string' && VALID_CHECKLIST_SET.has(step) && !seen.has(step)) {
        seen.add(step);
        validDone.push(step);
        if (validDone.length >= 20) break;
      }
    }
    clean.checklistDone = validDone;
  }

  return clean;
}

export function exportItemsToCsv(items: ClosetItem[]): void {
  const headers = [
    'item_code',
    'status',
    'brand',
    'category',
    'size',
    'color',
    'material',
    'condition',
    'flaws_noted',
    'measurements',
    'assigned_platform',
    'cross_list_platform',
    'quick_price',
    'target_price',
    'aim_high_price',
    'floor_price',
    'est_net_payout',
    'sold_price',
    'title_draft',
    'description_draft',
    'tags_draft',
    'package_type',
    'est_weight_oz',
    'notes',
  ];

  const escapeCell = (val: unknown) => {
    let s = String(val ?? '');
    // Neutralize spreadsheet formula injection
    if (/^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const rows = items.map((it) => {
    const { net } = calculatePlatformFees(it.assignedPlatform || 'Poshmark', it.targetPrice || 0);
    return [
      it.itemCode,
      it.status,
      it.brand,
      it.category,
      it.size,
      it.color,
      it.material,
      it.condition,
      it.flawsNoted,
      it.measurements,
      it.assignedPlatform,
      it.crossListPlatform,
      it.quickPrice || '',
      it.targetPrice || '',
      it.aimHighPrice || '',
      it.floorPrice || '',
      it.targetPrice ? net : '',
      it.soldPrice || '',
      it.titleDraft,
      it.descriptionDraft,
      it.tagsDraft,
      it.packageType,
      it.estWeightOz || '',
      it.notes,
    ]
      .map(escapeCell)
      .join(',');
  });

  // Prepend UTF-8 BOM so Excel displays em-dashes, bullets, and smart quotes cleanly
  const csv = `\uFEFF${[headers.join(','), ...rows].join('\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `closet_inventory_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Delay revoking object URL for iOS Safari download reliability
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

// Dynamic Copy-Paste AI Prompts (100% Free — works in Gemini, ChatGPT, or Claude!)
export function buildItemPrompt(item: ClosetItem, settings: ClosetSettings): string {
  const active = getActivePlatforms(settings);
  const platformLine = item.assignedPlatform || active[0] || 'Poshmark or eBay';
  const titleLimit = getPlatformTitleLimit(platformLine);
  return `You are my friendly, plain-English clothing resale assistant. Never invent details that aren't provided or visible in photos.

Here is my item (${item.itemCode}):
- Brand: ${item.brand || 'Not sure yet (check photo if attached)'}
- Category: ${item.category || 'Unknown'}
- Size: ${item.size || 'Unknown'}
- Color: ${item.color || 'Unknown'}
- Material: ${item.material || 'Unknown (do not guess)'}
- Condition: ${item.condition || 'EUC'}
- Flaws noted: ${item.flawsNoted || 'None noted yet'}
- Measurements: ${item.measurements || 'Not measured yet'}
- Target selling platform: ${platformLine}
${settings.homeNote ? `- Confirmed home/shipping note: ${settings.homeNote}` : ''}
${item.notes ? `- Extra notes: ${item.notes}` : ''}

Please give me:
1. A quick check of any missing details I should confirm before posting (at most 2–3 easy questions).
2. Three realistic secondhand pricing bands: Quick Sale, Sweet Spot (Recommended), and Aim High, plus estimated fees & net take-home on ${platformLine}, and a suggested private floor price.
3. A ready-to-paste Title (max ${titleLimit} characters, buyer search terms first).
4. A clean, scannable Description with honest condition notes and 6–8 relevant keywords/tags.
5. Suggested package type (poly mailer vs. box) and estimated shipping weight.`;
}

export function buildPlatformSelectorPrompt(items: ClosetItem[], settings: ClosetSettings): string {
  const summaryLines = items.length
    ? items
        .slice(0, 25)
        .map(
          (it) =>
            `- ${it.itemCode}: ${it.brand || 'Unknown brand'} ${it.category || 'item'} (Size ${it.size || '?'}, ${it.condition}, ${it.color || 'color ?'})`
        )
        .join('\n')
    : '- (Paste a rough list of 5–15 clothes you want to sell here)';

  return `You are my plain-English clothing resale coach. I want to keep life simple: recommend ONLY 1–2 active selling platforms (and a strict hard cap of 3 ever—keep Slot 3 empty unless clearly needed).

My shipping preference: ${
    settings.shippingPreference === 'easiest_flat_rate'
      ? 'Easiest possible shipping (flat-rate labels, minimal weighing)'
      : 'Happy to weigh packages on a kitchen scale to maximize take-home payout'
  }

Here is my current batch of clothes:
${summaryLines}

Please give me:
1. Recommended Slot 1 (Primary), optional Slot 2 (Secondary), and Slot 3 (Overflow — leave empty if unnecessary) from Poshmark, eBay, Depop, Mercari, Vinted, or Facebook Marketplace.
2. Plain-English pros, fees, shipping effort, and why we should skip the other platforms.
3. Which items (if any) are low-dollar basics I should bundle together by size.`;
}

export function buildOfferPrompt(item: ClosetItem, buyerMessage: string, offeredPrice: string): string {
  const offeredNum = Number(offeredPrice) || 0;
  const { net } = calculatePlatformFees(item.assignedPlatform || 'Poshmark', offeredNum);
  return `You are my friendly clothing resale sales coach. Help me reply to a buyer message/offer politely and without drama.

Item: ${item.itemCode} — ${item.brand} ${item.category} (Size ${item.size})
Platform: ${item.assignedPlatform || 'Poshmark'}
My asking price: $${item.targetPrice || '?'}
My private floor price (lowest I'll happily accept): $${item.floorPrice || 'Not set'}
Buyer's offer/message: "${buyerMessage || (offeredNum > 0 ? `Offered $${offeredNum}` : 'Asked about the item')}"
${offeredNum > 0 ? `(Estimated net take-home at $${offeredNum}: ~$${net})` : ''}

Please show me the quick net-payout math and write 3 short, warm, copy-paste reply options:
- Option A: Accept (if at or above my floor price)
- Option B: Friendly counteroffer splitting the difference
- Option C: Polite decline / hold firm`;
}
