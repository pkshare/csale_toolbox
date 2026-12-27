import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Copy,
  MessageSquareHeart,
  PackageCheck,
  Sparkles,
} from 'lucide-react';
import type { ClosetItem } from '../types';
import { buildOfferPrompt, calculatePlatformFees, copyToClipboard } from '../lib/resaleHelpers';
import { draftOfferRepliesWithGemini } from '../lib/geminiClient';
import { getFriendlyErrorMessage } from '../firebase';

export interface OfferWriteResult {
  ok: boolean;
  error?: string;
  needsSignIn?: boolean;
}

interface OffersAndShippingPanelProps {
  items: ClosetItem[];
  geminiKey: string;
  onMarkSold: (item: ClosetItem, soldPrice: number) => Promise<OfferWriteResult>;
  onOpenAISetup: () => void;
  onOpenItem: (item: ClosetItem) => void;
}

export const OffersAndShippingPanel: React.FC<OffersAndShippingPanelProps> = ({
  items,
  geminiKey,
  onMarkSold,
  onOpenAISetup,
  onOpenItem,
}) => {
  const { listedItems, inProgressItems, soldItems, defaultItemId } = useMemo(() => {
    const listed = items.filter((i) => i.status === 'listed');
    const inProg = items.filter((i) => i.status !== 'listed' && i.status !== 'sold');
    const sold = items.filter((i) => i.status === 'sold');
    const firstId = listed[0]?.id || inProg[0]?.id || sold[0]?.id || '';
    return {
      listedItems: listed,
      inProgressItems: inProg,
      soldItems: sold,
      defaultItemId: firstId,
    };
  }, [items]);

  const [selectedId, setSelectedId] = useState<string>(defaultItemId);
  const [offerAmount, setOfferAmount] = useState<string>('');
  const [buyerMessage, setBuyerMessage] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string>('');
  const [copyError, setCopyError] = useState<string>('');
  const [aiReply, setAiReply] = useState<string>('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [soldInput, setSoldInput] = useState('');
  const [soldSaving, setSoldSaving] = useState(false);
  const [soldBanner, setSoldBanner] = useState('');
  const [soldError, setSoldError] = useState('');

  // Keep selectedId valid if items change (e.g., item deleted or signed in)
  useEffect(() => {
    if (!selectedId || !items.some((i) => i.id === selectedId)) {
      setSelectedId(defaultItemId);
      setOfferAmount('');
      setBuyerMessage('');
      setAiReply('');
      setAiError('');
      setSoldInput('');
      setSoldBanner('');
      setSoldError('');
    }
  }, [items, selectedId, defaultItemId]);

  const item = items.find((i) => i.id === selectedId) || items.find((i) => i.id === defaultItemId);
  const rawOffer = Number(offerAmount);
  const offerNum = Number.isFinite(rawOffer) && rawOffer > 0 ? rawOffer : 0;
  const platform = item?.assignedPlatform || 'Poshmark';
  const offerMath = calculatePlatformFees(platform, offerNum);
  const floor = item?.floorPrice || 0;
  const target = item?.targetPrice || 0;
  const midpoint =
    offerNum > 0 && target > offerNum
      ? Math.max(floor || 0, Math.round((offerNum + target) / 2))
      : Math.max(floor, Math.round(target * 0.9));

  const itemLabel = item ? [item.brand, item.category].filter(Boolean).join(' ') || 'item' : 'item';
  const offerPhrase = offerNum > 0 ? `$${offerNum}` : 'that offer';
  const counterTarget = midpoint || floor || target;

  const instantReplies = item
    ? [
        {
          id: 'accept',
          title: offerNum > 0 ? `Option A · Warm Accept ($${offerNum})` : 'Option A · Warm Accept',
          fit:
            offerNum <= 0
              ? 'Enter the buyer’s offer above to fill the exact dollar amount'
              : floor > 0 && offerNum >= floor
                ? 'At or above your floor price!'
                : 'Use if you want a fast sale',
          text:
            offerNum > 0
              ? `Hi! Thank you so much for your offer on the ${itemLabel}. I'd be happy to accept $${offerNum} and get this packed up for you right away!`
              : `Hi! Thank you so much for your offer on the ${itemLabel}. I'd be happy to accept your offer and get this packed up for you right away!`,
        },
        {
          id: 'counter',
          title:
            counterTarget > 0
              ? `Option B · Friendly Counter ($${counterTarget})`
              : 'Option B · Friendly Counter',
          fit: 'Splits the difference politely',
          text:
            counterTarget > 0
              ? `Thanks so much for your interest! The lowest I can go on this ${item.category || 'piece'} right now is $${counterTarget} — I'd love to send it your way if that works for you!`
              : `Thanks so much for your interest! Would you be able to meet a little closer to my asking price on this ${item.category || 'piece'}? I'd love to send it your way if that works for you!`,
        },
        {
          id: 'decline',
          title: 'Option C · Polite Hold Firm',
          fit: 'Kind & leaves the door open',
          text: `Thank you so much for reaching out! I'm holding closer to my listed price on this one for now, so I'll have to pass on ${offerPhrase}, but please let me know if you'd like to bundle it with anything else!`,
        },
      ]
    : [];

  const handleSelectItem = (nextId: string) => {
    setSelectedId(nextId);
    setOfferAmount('');
    setBuyerMessage('');
    setAiReply('');
    setAiError('');
    setSoldInput('');
    setSoldBanner('');
    setSoldError('');
  };

  const handleCopy = async (id: string, text: string) => {
    setCopyError('');
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(''), 2000);
    } else {
      setCopyError('Could not copy automatically — please select and copy the text.');
    }
  };

  const handleAskAI = async () => {
    if (!item) return;
    if (!geminiKey) {
      onOpenAISetup();
      return;
    }
    setAiError('');
    setAiBusy(true);
    try {
      const reply = await draftOfferRepliesWithGemini(geminiKey, item, buyerMessage, offerAmount);
      setAiReply(reply);
    } catch (err) {
      setAiError(getFriendlyErrorMessage(err));
    } finally {
      setAiBusy(false);
    }
  };

  const handleConfirmSold = async () => {
    if (!item) return;
    setSoldError('');
    setSoldBanner('');

    const parsedInput = Number(soldInput);
    const finalPrice =
      Number.isFinite(parsedInput) && parsedInput > 0
        ? parsedInput
        : offerNum || item.targetPrice || 0;

    if (!finalPrice || finalPrice <= 0) {
      setSoldError('Enter the final sold price (greater than $0) before logging your sale.');
      return;
    }

    setSoldSaving(true);
    try {
      const res = await onMarkSold(item, finalPrice);
      if (!res.ok) {
        setSoldError(
          res.error || 'Could not log this sale yet. Sign in with Google and try again.'
        );
        return;
      }

      setSoldBanner(
        item.crossListPlatform
          ? `🎉 Marked ${item.itemCode} sold for $${finalPrice}! REMINDER: Delete your cross-listed copy on ${item.crossListPlatform} right away so it can't sell twice.`
          : `🎉 Celebrated & logged ${item.itemCode} as sold for $${finalPrice}!`
      );
      setSoldInput('');
    } catch (err) {
      setSoldError(getFriendlyErrorMessage(err));
    } finally {
      setSoldSaving(false);
    }
  };

  const formatOptionLabel = (it: ClosetItem) => {
    const soldTag = it.status === 'sold' ? '[Sold] ' : '';
    const title = [it.brand, it.category].filter(Boolean).join(' ') || 'Item';
    return `${soldTag}${it.itemCode} — ${title} (Ask: $${it.targetPrice || '?'} / Floor: $${it.floorPrice || '?'})`;
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
              <MessageSquareHeart className="h-3.5 w-3.5" />
              On-the-Go Offer &amp; Reply Coach
            </div>
            <h2 className="mt-1.5 text-lg font-bold text-stone-950">
              Answer Buyer Offers Without Stress
            </h2>
            <p className="text-xs sm:text-sm text-stone-600">
              Enter a buyer's offer or question from your selling app to check your real take-home
              math against your private floor price and copy a warm reply.
            </p>
          </div>
        </div>

        {!item ? (
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-600">
            Add at least one item in <strong>My Closet</strong> first, then come back here whenever
            a buyer messages or sends an offer!
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="offer-item-select" className="text-xs font-semibold text-stone-700">
                    Which Item?
                  </label>
                  <button
                    type="button"
                    onClick={() => onOpenItem(item)}
                    className="inline-flex items-center gap-0.5 text-xs font-semibold text-emerald-800 hover:underline"
                  >
                    <span>Open Item</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <select
                  id="offer-item-select"
                  value={item.id}
                  onChange={(e) => handleSelectItem(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-medium"
                >
                  {listedItems.length > 0 && (
                    <optgroup label="Listed Live">
                      {listedItems.map((it) => (
                        <option key={it.id} value={it.id}>
                          {formatOptionLabel(it)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {inProgressItems.length > 0 && (
                    <optgroup label="In Progress">
                      {inProgressItems.map((it) => (
                        <option key={it.id} value={it.id}>
                          {formatOptionLabel(it)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {soldItems.length > 0 && (
                    <optgroup label="Already Sold">
                      {soldItems.map((it) => (
                        <option key={it.id} value={it.id}>
                          {formatOptionLabel(it)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-stone-700">Buyer's Offer ($)</span>
                <input
                  type="number"
                  min={0}
                  placeholder="e.g. 34"
                  value={offerAmount}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '' || Number(val) >= 0) setOfferAmount(val);
                  }}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-semibold"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-stone-700">Buyer's Message (Optional)</span>
              <textarea
                rows={2}
                placeholder='e.g. "Would you take $34? Can you ship tomorrow?"'
                value={buyerMessage}
                onChange={(e) => setBuyerMessage(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </label>

            {copyError && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                {copyError}
              </div>
            )}

            {/* Instant Floor & Net Math */}
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5 sm:grid-cols-4">
              <div>
                <div className="text-[11px] text-stone-500">Your Asking Price</div>
                <div className="text-base font-bold text-stone-900">
                  {target > 0 ? `$${target}` : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-amber-900">Your Private Floor</div>
                <div className="text-base font-bold text-amber-900">
                  {floor > 0 ? `$${floor}` : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-stone-500">Net @ Buyer's Offer</div>
                <div className="text-base font-bold text-emerald-800">
                  {offerNum > 0 ? `$${offerMath.net.toFixed(2)}` : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-stone-500">Verdict</div>
                <div className="mt-1 text-xs font-bold text-stone-800">
                  {offerNum <= 0
                    ? 'Enter offer above'
                    : floor > 0 && offerNum >= floor
                      ? '✓ Above your floor!'
                      : floor > 0
                        ? `Below floor ($${floor - offerNum} shy)`
                        : 'Looks reasonable'}
                </div>
              </div>
            </div>

            {/* 3 Instant Copy-Paste Replies */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {instantReplies.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-col justify-between rounded-xl border border-stone-200 bg-[#faf8f5] p-3.5 space-y-2.5"
                >
                  <div>
                    <div className="text-xs font-bold text-stone-900">{r.title}</div>
                    <div className="text-[11px] text-emerald-800">{r.fit}</div>
                    <p className="mt-2 text-xs leading-relaxed text-stone-700">{r.text}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(r.id, r.text)}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
                  >
                    {copiedId === r.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedId === r.id ? 'Copied!' : '1-Tap Copy Reply'}
                  </button>
                </div>
              ))}
            </div>

            {/* Optional Custom AI / Copy Prompt Row */}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  handleCopy('offer_prompt', buildOfferPrompt(item, buyerMessage, offerAmount))
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
              >
                {copiedId === 'offer_prompt' ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedId === 'offer_prompt' ? 'Prompt Copied!' : 'Copy Free Offer Prompt'}
              </button>
              <button
                type="button"
                onClick={handleAskAI}
                disabled={aiBusy}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {aiBusy ? 'Drafting...' : geminiKey ? 'Custom AI Reply Drafts' : 'Add Optional AI Key'}
              </button>
            </div>

            {aiError && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                {aiError}
              </div>
            )}
            {aiReply && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs whitespace-pre-wrap leading-relaxed text-stone-800">
                {aiReply}
              </div>
            )}

            {/* Mark Sold & Cross-List Reminder */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
                <PackageCheck className="h-4 w-4" />
                <span>
                  {item.status === 'sold'
                    ? `${item.itemCode} is logged as Sold ($${item.soldPrice || 0}) — update final price?`
                    : 'Made a Sale? Log It Here!'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={0}
                  placeholder={`Sold price (e.g. ${offerNum || target || 40})`}
                  value={soldInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '' || Number(val) >= 0) {
                      setSoldInput(val);
                      setSoldError('');
                    }
                  }}
                  className="w-48 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-semibold"
                />
                <button
                  type="button"
                  onClick={handleConfirmSold}
                  disabled={soldSaving}
                  className="min-h-[42px] rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  {soldSaving ? 'Saving...' : `Mark ${item.itemCode} Sold 🎉`}
                </button>
              </div>
              {soldError && (
                <div
                  role="alert"
                  className="flex items-start gap-1.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <span>{soldError}</span>
                </div>
              )}
              {soldBanner && (
                <div className="rounded-xl border border-emerald-200 bg-white p-3 text-xs font-semibold text-emerald-900">
                  {soldBanner}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Packing & Shipping Quick Cheat Sheet */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3">
        <h3 className="text-sm font-bold text-stone-900">Quick Packing &amp; Weight Cheat Sheet</h3>
        <div className="grid grid-cols-1 gap-3 text-xs text-stone-700 sm:grid-cols-2">
          <div className="rounded-xl bg-stone-50 p-3.5 space-y-1">
            <div className="font-bold text-stone-900">Poly Mailer vs. Cardboard Box</div>
            <p>
              • <strong>Poly mailer:</strong> Tees, blouses, dresses, leggings, light sweaters (wrap
              inside a clean bag for rain protection).
            </p>
            <p>
              • <strong>Cardboard box:</strong> Shoes, boots, structured bags, wool coats (reusing
              clean Amazon boxes is fine—just cover old barcodes!).
            </p>
          </div>
          <div className="rounded-xl bg-stone-50 p-3.5 space-y-1">
            <div className="font-bold text-stone-900">Typical Weights (Always Round UP!)</div>
            <p>• Tee / blouse: 6–10 oz · Dress / light sweater: 12–16 oz</p>
            <p>• Jeans / hoodie: 1.2–2 lbs · Coat / boots: 2–4+ lbs</p>
            <p>
              • <em>Poshmark US covers up to 5 lbs flat rate automatically!</em>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
