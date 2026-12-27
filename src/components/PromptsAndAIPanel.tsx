import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  KeyRound,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ClosetItem, ClosetSettings } from '../types';
import {
  buildItemPrompt,
  buildOfferPrompt,
  buildPlatformSelectorPrompt,
  copyToClipboard,
} from '../lib/resaleHelpers';
import { clearGeminiKey, saveGeminiKey, testGeminiKey } from '../lib/geminiClient';

interface PromptsAndAIPanelProps {
  items: ClosetItem[];
  settings: ClosetSettings;
  geminiKey: string;
  onGeminiKeyChange: (nextKey: string) => void;
  autoExpandKeySetup?: boolean;
}

export const PromptsAndAIPanel: React.FC<PromptsAndAIPanelProps> = ({
  items,
  settings,
  geminiKey,
  onGeminiKeyChange,
  autoExpandKeySetup = false,
}) => {
  const [keyInput, setKeyInput] = useState(geminiKey);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [copiedId, setCopiedId] = useState('');
  const [copyError, setCopyError] = useState('');
  const [keySectionOpen, setKeySectionOpen] = useState<boolean>(autoExpandKeySetup);
  const [showKeySteps, setShowKeySteps] = useState<boolean>(!geminiKey);

  useEffect(() => {
    setKeyInput(geminiKey);
  }, [geminiKey]);

  useEffect(() => {
    if (autoExpandKeySetup) {
      setKeySectionOpen(true);
      setShowKeySteps(true);
    }
  }, [autoExpandKeySetup]);

  const sampleItem: ClosetItem = items[0] || {
    id: 'sample',
    ownerId: '',
    itemCode: 'ITEM-001',
    status: 'intake_draft',
    brand: 'Everlane',
    category: 'Crewneck Sweater',
    size: 'M',
    color: 'Oatmeal Heather',
    material: '100% Cashmere',
    condition: 'EUC',
    flawsNoted: '',
    measurements: 'Pit to pit: 19", Length: 24"',
    assignedPlatform: settings.primaryPlatform || 'Poshmark',
    crossListPlatform: '',
    quickPrice: 36,
    targetPrice: 48,
    aimHighPrice: 58,
    floorPrice: 38,
    soldPrice: 0,
    titleDraft: '',
    descriptionDraft: '',
    tagsDraft: '',
    packageType: 'Poly Mailer',
    estWeightOz: 12,
    photoChecks: [],
    photoThumbnails: [],
    photoSlot0: '',
    photoSlot1: '',
    photoSlot2: '',
    photoSlot3: '',
    notes: '',
    createdAt: '',
    updatedAt: '',
  };

  const prompts = [
    {
      id: 'intake',
      badge: 'Step 1 · Intake',
      title: 'Sort & Log a New Batch of 5–10 Clothes',
      when: 'Paste this into Gemini or ChatGPT along with photos (or a rough typed list) of 5–10 pieces.',
      text: `You are my warm, plain-English clothing resale assistant. Never invent details that aren't clearly visible in my photos or notes.

I'm starting a small batch of clothes to sell. Please:
1. Group my photos or notes into individual items (ITEM-001, ITEM-002, ...).
2. Extract only what is clearly visible: Brand, Category/Style, Size, Color, Condition (NWT/NWOT/EUC/GUC/Fair), and any visible flaws.
3. Flag anything unsure (like whether a spot is lint or a stain) as a short question—ask at most 2–3 easy questions at once.
4. Note which low-dollar everyday basics in the same size might be smarter to bundle together.`,
    },
    {
      id: 'platforms',
      badge: 'Step 2 · Platforms',
      title: 'Pick My Best 1–2 Selling Platforms (Max 3 Ever)',
      when: 'Auto-filled with your current closet items and shipping preference.',
      text: buildPlatformSelectorPrompt(items, settings),
    },
    {
      id: 'photo_coach',
      badge: 'Step 3 · Photos',
      title: 'Quick Photo Coach Check (No Studio Perfection)',
      when: 'Attach your photos for one garment in Gemini/ChatGPT to see if any 1-minute reshoot is worth taking.',
      text: `Act as my encouraging Clothing Photo Coach. Resale photos just need clarity, honesty, and natural daylight—not studio perfection.

Look at my attached clothing photos and tell me:
1. Which photo makes the strongest Cover / Hero shot?
2. Are any high-value shots missing (front, back, brand/size tag, fabric care tag, flaw close-up, or measurements)?
3. Give me at most 1–2 quick fixes taking under 60 seconds that will genuinely help it sell faster or for more money.`,
    },
    {
      id: 'item_full',
      badge: 'Step 4 · Price & Listing',
      title: `Price & Draft Listing (${sampleItem.itemCode})`,
      when: 'Auto-filled from your latest closet item (you can also copy a custom prompt inside any item card!).',
      text: buildItemPrompt(sampleItem, settings),
    },
    {
      id: 'offer',
      badge: 'Step 5 · Buyer Offers',
      title: 'Draft Polite Replies to a Buyer Offer or Question',
      when: 'Paste a buyer message or offer to get take-home math and 3 zero-drama reply options.',
      text: buildOfferPrompt(sampleItem, '[Paste the buyer message or offer here]', '34'),
    },
    {
      id: 'shipping',
      badge: 'Step 6 · Packing',
      title: 'Packing, Mailer & Shipping Weight Coach',
      when: 'Use right after an item sells so you pick the right mailer and never under-weigh a package.',
      text: `I just sold a clothing item (${sampleItem.brand} ${sampleItem.category}, Size ${sampleItem.size}) on ${sampleItem.assignedPlatform || 'Poshmark'}.

Please tell me in plain English:
1. Should I pack this in a poly mailer or a cardboard box?
2. Roughly how many ounces/pounds will it weigh with packaging (reminding me to round up)?
3. Give me a quick 3-step packing & drop-off checklist so it arrives clean and safe.`,
    },
  ];

  const handleCopy = async (id: string, text: string) => {
    setCopyError('');
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(''), 2000);
    } else {
      setCopyError('Could not copy automatically — please select and copy the text directly.');
    }
  };

  const handleTestAndSave = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testGeminiKey(keyInput);
    setTestResult(res);
    if (res.ok) {
      saveGeminiKey(keyInput);
      onGeminiKeyChange(keyInput.trim());
      setShowKeySteps(false);
    }
    setTesting(false);
  };

  const handleRemoveKey = () => {
    clearGeminiKey();
    setKeyInput('');
    onGeminiKeyChange('');
    setTestResult({
      ok: true,
      message: 'Key removed from this device. Free copy-paste prompts still work anytime!',
    });
  };

  return (
    <div className="space-y-6">
      {/* OPTIONAL PERSONAL AI KEY SECTION — Tier B when saved, Tier C expandable when not saved */}
      {geminiKey ? (
        <section className="rounded-2xl border border-stone-200 bg-stone-100/80 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-stone-900">
                  1-Tap Personal AI Active on this device
                </div>
                <div className="text-xs text-stone-600">
                  Auto-Fill is unlocked inside every item card, platform picker, and offer helper.
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('saved_key', geminiKey)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
              >
                {copiedId === 'saved_key' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-700" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedId === 'saved_key' ? 'Key Copied!' : 'Copy My Saved Key'}
              </button>
              <button
                type="button"
                onClick={() => setKeySectionOpen((v) => !v)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <span>Manage / Remove</span>
                {keySectionOpen ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {keySectionOpen && (
            <div className="space-y-3 border-t border-stone-200 pt-3">
              <div className="flex items-start gap-2.5 rounded-xl border border-stone-200 bg-white p-3 text-xs text-stone-700 leading-relaxed">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <div>
                  For your privacy and billing safety, your personal AI key stays private on this
                  device only—never stored on our servers. Your clothes, photos, and drafts sync
                  automatically! To use 1-tap AI on both PC and iPhone, tap{' '}
                  <strong>Copy My Saved Key</strong> and paste it once on the other device.
                </div>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
                  <input
                    type="password"
                    autoComplete="off"
                    placeholder="Paste a new Gemini API key to replace..."
                    value={keyInput}
                    onChange={(e) => setKeyInput(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleTestAndSave}
                    disabled={testing || !keyInput.trim()}
                    className="min-h-[40px] rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                  >
                    {testing ? 'Testing...' : 'Update & Test Key'}
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveKey}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove Key
                  </button>
                </div>
              </div>

              {testResult && (
                <div
                  className={`rounded-xl border p-3 text-xs font-medium ${
                    testResult.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-rose-200 bg-rose-50 text-rose-900'
                  }`}
                >
                  {testResult.message}
                </div>
              )}
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-2xl border border-stone-200 bg-stone-50/80 p-4 space-y-3">
          <button
            type="button"
            onClick={() => setKeySectionOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-3 text-left"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-stone-800">
                  Optional: Streamline With Your Own Free AI Key (2 min)
                </div>
                <div className="text-xs text-stone-500">
                  Not required — free copy-paste prompts below work forever. Expand only if you want
                  1-tap photo reading inside every item.
                </div>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700">
              {keySectionOpen ? (
                <>
                  Hide <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Set Up <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </span>
          </button>

          {keySectionOpen && (
            <div className="space-y-4 border-t border-stone-200 pt-4">
              {/* Privacy Reassurance */}
              <div className="flex items-start gap-2.5 rounded-xl border border-stone-200 bg-white p-3.5 text-xs text-stone-700 leading-relaxed">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <div>
                  <strong>Privacy &amp; PC + iPhone note:</strong> For your privacy and billing
                  safety, your personal AI key stays private on this device only—never stored on our
                  servers. Your clothes, photos, and drafts sync automatically! To use 1-tap AI on
                  both PC and iPhone, tap <strong>Copy My Saved Key</strong> once saved and paste it
                  once on the other device.
                </div>
              </div>

              {/* Click-by-Click Walkthrough */}
              <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
                <button
                  type="button"
                  onClick={() => setShowKeySteps(!showKeySteps)}
                  className="flex w-full items-center justify-between text-left text-xs font-bold uppercase tracking-wide text-stone-800"
                >
                  <span>Step-by-Step: How to Get Your Own Free Gemini API Key (~2 Minutes)</span>
                  <span className="text-emerald-800">
                    {showKeySteps ? 'Hide steps ▲' : 'Show steps ▼'}
                  </span>
                </button>

                {showKeySteps && (
                  <ol className="space-y-2 text-xs sm:text-sm text-stone-700 list-decimal pl-5">
                    <li>
                      <strong>Open Google AI Studio:</strong> Tap the button below to open{' '}
                      <a
                        href="https://aistudio.google.com/apikey"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-emerald-800 underline"
                      >
                        aistudio.google.com/apikey
                      </a>{' '}
                      in a new tab and sign in with your normal Google account.
                    </li>
                    <li>
                      <strong>Create your key:</strong> Click the blue{' '}
                      <strong>"Create API key"</strong> button (accept Google AI Studio's terms if
                      prompted). Light personal closet use fits inside Google's free tier with no
                      credit card required.
                    </li>
                    <li>
                      <strong>Copy the key:</strong> Click the <strong>Copy</strong> icon next to
                      the new key (a code starting with{' '}
                      <code className="rounded bg-stone-100 px-1 py-0.5 text-xs">AIza...</code>).
                    </li>
                    <li>
                      <strong>Paste &amp; Test below:</strong> Come back here, paste the key, and
                      tap <strong>Test &amp; Save Key</strong>.
                    </li>
                  </ol>
                )}

                <div className="pt-1">
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50/50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-50"
                  >
                    Open Google AI Studio (Get Key)
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              {/* Key Input & Actions */}
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
                  <input
                    type="password"
                    autoComplete="off"
                    placeholder="Paste your Gemini API key here (starts with AIza...)"
                    value={keyInput}
                    onChange={(e) => setKeyInput(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleTestAndSave}
                  disabled={testing || !keyInput.trim()}
                  className="min-h-[42px] rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  {testing ? 'Testing...' : 'Test & Save Key'}
                </button>
              </div>

              {testResult && (
                <div
                  className={`rounded-xl border p-3 text-xs font-medium ${
                    testResult.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-rose-200 bg-rose-50 text-rose-900'
                  }`}
                >
                  {testResult.message}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {copyError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          {copyError}
        </div>
      )}

      {/* PRIMARY SECTION: FREE COPY-PASTE AI PROMPTS LIBRARY */}
      <section className="space-y-3.5">
        <div>
          <h2 className="text-lg font-bold text-stone-950">
            Free Copy-Paste AI Prompts (Works With Any AI Chat)
          </h2>
          <p className="text-xs sm:text-sm text-stone-600">
            No key needed! Tap <strong>1-Tap Copy Prompt</strong> and paste straight into{' '}
            <a
              href="https://gemini.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-emerald-800 underline"
            >
              Gemini
            </a>
            ,{' '}
            <a
              href="https://chatgpt.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-emerald-800 underline"
            >
              ChatGPT
            </a>
            , or Claude.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {prompts.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-4 space-y-3"
            >
              <div className="space-y-1.5">
                <span className="inline-block rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-bold text-stone-700">
                  {p.badge}
                </span>
                <h3 className="text-sm font-bold text-stone-900">{p.title}</h3>
                <p className="text-xs text-stone-500">{p.when}</p>
                <pre className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl border border-stone-200 bg-stone-50 p-3 font-sans text-xs leading-relaxed text-stone-700">
                  {p.text}
                </pre>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(p.id, p.text)}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-stone-800"
              >
                {copiedId === p.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedId === p.id ? 'Copied — Ready to Paste!' : '1-Tap Copy Prompt'}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
