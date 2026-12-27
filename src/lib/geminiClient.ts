import { PHOTO_SLOTS, type ClosetItem, type ClosetSettings } from '../types';
import {
  getActivePlatforms,
  getPhotoSlots,
  getPlatformTitleLimit,
  sanitizeItemPatch,
} from './resaleHelpers';

const STORAGE_KEY = 'csale_user_gemini_api_key';

export function getSavedGeminiKey(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveGeminiKey(key: string): void {
  try {
    const clean = key.trim();
    if (!clean) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, clean);
    }
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

export function clearGeminiKey(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

let cachedWorkingModel: string | null = null;

async function discoverFlashModel(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      method: 'GET',
      headers: {
        'x-goog-api-key': apiKey.trim(),
      },
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const list: Array<{ name?: string; supportedGenerationMethods?: string[] }> = Array.isArray(data?.models)
      ? data.models
      : [];

    const candidates = list
      .filter(
        (m) =>
          typeof m.name === 'string' &&
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent') &&
          /gemini/i.test(m.name) &&
          !/(embedding|imagen|veo|tts|audio|live|aqa|bisheng)/i.test(m.name)
      )
      .map((m) => m.name!.replace(/^models\//, ''));

    // Prefer newest flash models first, then any other gemini generateContent model
    const flash = candidates.filter((n) => /flash/i.test(n) && !/lite/i.test(n)).reverse();
    const flashLite = candidates.filter((n) => /flash/i.test(n) && /lite/i.test(n)).reverse();
    const other = candidates.filter((n) => !/flash/i.test(n)).reverse();
    return Array.from(new Set([...flash, ...flashLite, ...other]));
  } catch {
    return [];
  }
}

async function callGemini(
  apiKey: string,
  parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>,
  expectJson = false
): Promise<{ text: string; model: string }> {
  const cleanKey = apiKey.trim();
  const initialModels = Array.from(
    new Set([
      ...(cachedWorkingModel ? [cachedWorkingModel] : []),
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-2.0-flash',
    ])
  );

  const tried = new Set<string>();
  let lastError = 'Could not reach Gemini right now. Check your connection and try again.';

  const tryModels = async (modelList: string[]): Promise<{ text: string; model: string } | null> => {
    for (const model of modelList) {
      if (tried.has(model)) continue;
      tried.add(model);

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const body: Record<string, unknown> = {
        contents: [{ role: 'user', parts }],
      };
      if (expectJson) {
        body.generationConfig = { responseMimeType: 'application/json' };
      }

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': cleanKey,
        },
        body: JSON.stringify(body),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const text =
          data?.candidates?.[0]?.content?.parts
            ?.map((p: { text?: string }) => p.text || '')
            .join('')
            .trim() || '';
        if (text) {
          cachedWorkingModel = model;
          return { text, model };
        }
      }

      const msg: string = data?.error?.message || `HTTP ${res.status}`;
      lastError = msg;

      // Stop immediately only for invalid/unauthorized API keys (not model deprecation/not-found)
      const isAuthError =
        res.status === 401 ||
        res.status === 403 ||
        /api key not valid|api_key_invalid|permission denied/i.test(msg);
      if (isAuthError) {
        throw new Error(
          "That key wasn't accepted. Double-check that you copied the full Gemini API key from Google AI Studio."
        );
      }
    }
    return null;
  };

  const firstAttempt = await tryModels(initialModels);
  if (firstAttempt) return firstAttempt;

  // Automatic fallback: ask the user's API key which active Gemini Flash models are available
  const discovered = await discoverFlashModel(cleanKey);
  if (discovered.length > 0) {
    const secondAttempt = await tryModels(discovered.slice(0, 6));
    if (secondAttempt) return secondAttempt;
  }

  if (/quota|rate|429/i.test(lastError)) {
    throw new Error('Your personal AI key hit a temporary speed limit. Wait a minute and try again.');
  }
  throw new Error('Could not connect to Gemini right now. Double-check your key and internet connection.');
}

/**
 * Extracts and parses the first balanced JSON object from an AI reply,
 * even if wrapped in markdown code fences or surrounding prose.
 */
function extractFirstJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw
    .replace(/```(?:json)?\s*/gi, '')
    .replace(/```/g, '')
    .trim();

  // Fast path: the entire cleaned string is valid JSON
  try {
    const direct = JSON.parse(cleaned);
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
  } catch {
    // Fall through to balanced-brace extraction
  }

  const start = cleaned.indexOf('{');
  if (start === -1) {
    throw new Error('AI returned an unexpected reply format. Please try tapping Auto-Fill again.');
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        const candidate = cleaned.slice(start, i + 1);
        try {
          const parsed = JSON.parse(candidate);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return parsed as Record<string, unknown>;
          }
        } catch {
          break;
        }
      }
    }
  }

  throw new Error('AI returned an unexpected reply format. Please try tapping Auto-Fill again.');
}

export async function testGeminiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  const clean = apiKey.trim();
  if (!clean) return { ok: false, message: 'Please paste your Gemini API key first.' };
  try {
    await callGemini(clean, [{ text: 'Reply with only the two words: Key works!' }]);
    return {
      ok: true,
      message: 'Connected! Your personal 1-tap AI key is ready to use.',
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : 'That key could not connect. Double-check you copied the full key.',
    };
  }
}

export interface AIItemDraft {
  brand?: string;
  category?: string;
  size?: string;
  color?: string;
  material?: string;
  condition?: 'NWT' | 'NWOT' | 'EUC' | 'GUC' | 'Fair';
  flawsNoted?: string;
  quickPrice?: number;
  targetPrice?: number;
  aimHighPrice?: number;
  floorPrice?: number;
  titleDraft?: string;
  descriptionDraft?: string;
  tagsDraft?: string;
  packageType?: string;
  estWeightOz?: number;
  coachingNote?: string;
}

export async function analyzeItemWithGemini(
  apiKey: string,
  item: ClosetItem,
  settings: ClosetSettings
): Promise<AIItemDraft> {
  const active = getActivePlatforms(settings);
  const platform = item.assignedPlatform || active[0] || 'Poshmark';
  const titleLimit = getPlatformTitleLimit(platform);

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
    {
      text: `You are a practical, honest clothing resale assistant. Inspect any attached photos and the user's notes below. NEVER invent fabric content or hidden details that are not visible or given.
Return ONLY valid JSON with these keys:
{
  "brand": "string (empty if unknown)",
  "category": "string (specific garment type)",
  "size": "string (tag size if visible/given)",
  "color": "string",
  "material": "string (ONLY if visible on tag or provided, else empty)",
  "condition": "NWT | NWOT | EUC | GUC | Fair",
  "flawsNoted": "string (visible flaws or empty)",
  "quickPrice": number,
  "targetPrice": number,
  "aimHighPrice": number,
  "floorPrice": number,
  "titleDraft": "string (max ${titleLimit} chars, high-search keywords first, no fluff)",
  "descriptionDraft": "string (warm, concise, bullet specs, honest condition, measurements placeholder if missing)",
  "tagsDraft": "string (6-8 comma-separated buyer search keywords)",
  "packageType": "Poly Mailer or Cardboard Box",
  "estWeightOz": number,
  "coachingNote": "string (1-2 friendly sentences noting any quick high-value photo or measurement to double-check)"
}

Target platform: ${platform}
Existing notes:
- Brand: ${item.brand || 'unknown'}
- Category: ${item.category || 'unknown'}
- Size: ${item.size || 'unknown'}
- Color: ${item.color || 'unknown'}
- Material: ${item.material || 'unknown'}
- Condition: ${item.condition || 'EUC'}
- Flaws: ${item.flawsNoted || 'none noted'}
- Measurements: ${item.measurements || 'not measured yet'}
- Default home/shipping footer: ${settings.homeNote || 'none'}
- Extra notes: ${item.notes || 'none'}`,
    },
  ];

  const slots = getPhotoSlots(item);
  for (const slot of PHOTO_SLOTS) {
    const dataUrl = slots[slot.index];
    if (!dataUrl) continue;
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl);
    if (match) {
      parts.push({ text: `Photo in Slot ${slot.number} (${slot.role}):` });
      parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
    }
  }

  const { text: raw } = await callGemini(apiKey, parts, true);
  const parsed = extractFirstJsonObject(raw);

  const readOptionalString = (val: unknown): string | undefined =>
    typeof val === 'string' ? val : undefined;

  const readOptionalNumber = (val: unknown): number | undefined => {
    if (val === null || val === undefined || typeof val === 'boolean') return undefined;
    if (typeof val === 'string' && val.trim() === '') return undefined;
    const num = typeof val === 'number' ? val : Number(val);
    return Number.isFinite(num) ? num : undefined;
  };

  const sanitized = sanitizeItemPatch({
    brand: readOptionalString(parsed.brand),
    category: readOptionalString(parsed.category),
    size: readOptionalString(parsed.size),
    color: readOptionalString(parsed.color),
    material: readOptionalString(parsed.material),
    condition: readOptionalString(parsed.condition) as AIItemDraft['condition'] | undefined,
    flawsNoted: readOptionalString(parsed.flawsNoted),
    quickPrice: readOptionalNumber(parsed.quickPrice),
    targetPrice: readOptionalNumber(parsed.targetPrice),
    aimHighPrice: readOptionalNumber(parsed.aimHighPrice),
    floorPrice: readOptionalNumber(parsed.floorPrice),
    titleDraft: readOptionalString(parsed.titleDraft),
    descriptionDraft: readOptionalString(parsed.descriptionDraft),
    tagsDraft: readOptionalString(parsed.tagsDraft),
    packageType: readOptionalString(parsed.packageType),
    estWeightOz: readOptionalNumber(parsed.estWeightOz),
  });

  const coachingNote =
    typeof parsed.coachingNote === 'string' ? parsed.coachingNote.trim().slice(0, 400) : undefined;

  return {
    ...sanitized,
    ...(coachingNote ? { coachingNote } : {}),
  };
}

export async function recommendPlatformsWithGemini(
  apiKey: string,
  items: ClosetItem[],
  settings: ClosetSettings
): Promise<string> {
  const list = items.length
    ? items
        .slice(0, 25)
        .map(
          (it) =>
            `- ${it.itemCode}: ${it.brand || 'Unknown'} ${it.category || 'garment'} (Size ${it.size || '?'}, ${it.condition}, ${it.color || ''})`
        )
        .join('\n')
    : '- General mixed women/men everyday + mid-tier closet';

  const { text } = await callGemini(apiKey, [
    {
      text: `You are a warm, plain-English clothing resale coach. Recommend ONLY 1–2 active selling platforms (hard cap 3 ever, leave Slot 3 empty unless clearly needed) from Poshmark, eBay, Depop, Mercari, Vinted, or Facebook Marketplace.
Shipping preference: ${settings.shippingPreference === 'easiest_flat_rate' ? 'Easiest flat-rate shipping' : 'Willing to weigh packages for higher net payout'}.
Closet items:
${list}

Respond concisely in plain English with:
1) Primary Platform (Slot 1) and why
2) Optional Secondary Platform (Slot 2) and why (or say "Start with 1 only!")
3) Which platforms we are skipping and why
4) Any bundle ideas if you spot lower-dollar items.`,
    },
  ]);
  return text;
}

export async function draftOfferRepliesWithGemini(
  apiKey: string,
  item: ClosetItem,
  buyerMessage: string,
  offeredPrice: string
): Promise<string> {
  const { text } = await callGemini(apiKey, [
    {
      text: `You are a warm, zero-drama clothing resale coach.
Item: ${item.itemCode} — ${item.brand} ${item.category} (Size ${item.size})
Platform: ${item.assignedPlatform || 'Poshmark'}
Asking price: $${item.targetPrice || '?'}
Private floor price (lowest acceptable): $${item.floorPrice || 'not set'}
Buyer message/offer: "${buyerMessage || `Offered $${offeredPrice}`}"

Give:
1) 1-sentence take-home math summary
2) Three short, friendly copy-paste reply options labeled Option A (Accept), Option B (Friendly Counter), and Option C (Polite Hold Firm).`,
    },
  ]);
  return text;
}
