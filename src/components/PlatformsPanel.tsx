import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Pencil,
  Save,
  Sparkles,
  Store,
} from 'lucide-react';
import { CANDIDATE_PLATFORMS, type ClosetItem, type ClosetSettings } from '../types';
import {
  buildPlatformSelectorPrompt,
  copyToClipboard,
  getActivePlatforms,
} from '../lib/resaleHelpers';
import { recommendPlatformsWithGemini } from '../lib/geminiClient';
import { getFriendlyErrorMessage, getStandaloneSignInUrl } from '../firebase';
import { PoshmarkExtensionCard } from './PoshmarkExtensionCard';
import { VintedExtensionCard } from './VintedExtensionCard';

type SettingsFieldKey =
  | 'primaryPlatform'
  | 'secondaryPlatform'
  | 'overflowPlatform'
  | 'shippingPreference'
  | 'homeNote'
  | 'displayName';

interface PlatformsPanelProps {
  settings: ClosetSettings;
  items: ClosetItem[];
  geminiKey: string;
  onSaveSettings: (partial: Partial<ClosetSettings>) => Promise<boolean>;
  onOpenAISetup: () => void;
  authNotice?: string;
  showOpenInBrowser?: boolean;
}

export const PlatformsPanel: React.FC<PlatformsPanelProps> = ({
  settings,
  items,
  geminiKey,
  onSaveSettings,
  onOpenAISetup,
  authNotice,
  showOpenInBrowser,
}) => {
  const isConfigured = Boolean(settings.primaryPlatform.trim());

  const [primary, setPrimary] = useState(settings.primaryPlatform);
  const [secondary, setSecondary] = useState(settings.secondaryPlatform);
  const [overflow, setOverflow] = useState(settings.overflowPlatform);
  const [shipPref, setShipPref] = useState(settings.shippingPreference);
  const [homeNote, setHomeNote] = useState(settings.homeNote);
  const [displayName, setDisplayName] = useState(settings.displayName);

  // Track which local fields have unsaved user edits so remote snapshots (e.g. iPhone tab switch) never wipe typing
  const dirtyFieldsRef = useRef<Set<SettingsFieldKey>>(new Set());

  const [isEditing, setIsEditing] = useState<boolean>(() => !Boolean(settings.primaryPlatform.trim()));
  const [showCompare, setShowCompare] = useState<boolean>(() => !Boolean(settings.primaryPlatform.trim()));

  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copyError, setCopyError] = useState('');
  const [aiAdvice, setAiAdvice] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');

  // Selectively sync incoming settings ONLY for fields not locally dirty
  useEffect(() => {
    const dirty = dirtyFieldsRef.current;
    if (!dirty.has('primaryPlatform')) setPrimary(settings.primaryPlatform);
    if (!dirty.has('secondaryPlatform')) setSecondary(settings.secondaryPlatform);
    if (!dirty.has('overflowPlatform')) setOverflow(settings.overflowPlatform);
    if (!dirty.has('shippingPreference')) setShipPref(settings.shippingPreference);
    if (!dirty.has('homeNote')) setHomeNote(settings.homeNote);
    if (!dirty.has('displayName')) setDisplayName(settings.displayName);
  }, [settings]);

  // If settings load asynchronously and user hasn't started editing yet, align collapsed state
  useEffect(() => {
    if (dirtyFieldsRef.current.size === 0) {
      if (isConfigured) {
        setIsEditing(false);
        setShowCompare(false);
      } else {
        setIsEditing(true);
        setShowCompare(true);
      }
    }
  }, [isConfigured]);

  const markDirty = (field: SettingsFieldKey) => {
    dirtyFieldsRef.current.add(field);
    setSaveError('');
  };

  const resetToSaved = () => {
    dirtyFieldsRef.current.clear();
    setPrimary(settings.primaryPlatform);
    setSecondary(settings.secondaryPlatform);
    setOverflow(settings.overflowPlatform);
    setShipPref(settings.shippingPreference);
    setHomeNote(settings.homeNote);
    setDisplayName(settings.displayName);
    setSaveError('');
  };

  const handleSave = async () => {
    setSaveError('');
    setSavedToast(false);

    if (!primary.trim() && (secondary.trim() || overflow.trim())) {
      setSaveError(
        'Pick a Slot 1 (Primary) platform first before choosing a Secondary or Overflow platform.'
      );
      return;
    }

    setSaving(true);
    try {
      const cleanSecondary = secondary === primary ? '' : secondary;
      const cleanOverflow =
        overflow === primary || overflow === cleanSecondary ? '' : overflow;

      const ok = await onSaveSettings({
        displayName: displayName.trim(),
        primaryPlatform: primary.trim(),
        secondaryPlatform: cleanSecondary.trim(),
        overflowPlatform: cleanOverflow.trim(),
        shippingPreference: shipPref,
        homeNote: homeNote.trim(),
      });

      if (!ok) {
        setSaveError(
          authNotice ||
            'Sign in with Google to save and sync your platform setup across your iPhone and PC.'
        );
        return;
      }

      dirtyFieldsRef.current.clear();
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 3000);
      if (primary.trim()) {
        setIsEditing(false);
        setShowCompare(false);
      }
    } catch (err) {
      setSaveError(getFriendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleQuickSmartPick = () => {
    markDirty('primaryPlatform');
    markDirty('secondaryPlatform');
    markDirty('overflowPlatform');
    if (shipPref === 'easiest_flat_rate') {
      setPrimary('Poshmark');
      setSecondary('eBay');
      setOverflow('');
    } else {
      setPrimary('eBay');
      setSecondary('Poshmark');
      setOverflow('');
    }
  };

  const handleAskAI = async () => {
    if (!geminiKey) {
      onOpenAISetup();
      return;
    }
    setAiError('');
    setAiBusy(true);
    try {
      const text = await recommendPlatformsWithGemini(geminiKey, items, {
        ...settings,
        shippingPreference: shipPref,
      });
      setAiAdvice(text);
    } catch (err) {
      setAiError(getFriendlyErrorMessage(err));
    } finally {
      setAiBusy(false);
    }
  };

  const handleCopyPrompt = async () => {
    setCopyError('');
    const ok = await copyToClipboard(
      buildPlatformSelectorPrompt(items, { ...settings, shippingPreference: shipPref })
    );
    if (ok) {
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 2000);
    } else {
      setCopyError('Could not copy automatically — please try again in your browser.');
    }
  };

  const activeList = getActivePlatforms(settings);
  const shipSummary =
    settings.shippingPreference === 'easiest_flat_rate'
      ? 'Easiest Flat-Rate'
      : 'Weigh for Max Payout';

  return (
    <div className="space-y-5">
      {/* TIER B: Collapsed Quiet Summary Strip when already configured */}
      {isConfigured && !isEditing ? (
        <section className="rounded-2xl border border-stone-200/90 bg-stone-100/80 px-4 py-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-stone-800">
                  <span>Active Platforms: {activeList.join(' + ')}</span>
                  <span className="text-xs font-normal text-stone-500">
                    · Shipping: {shipSummary}
                  </span>
                </div>
                <div className="truncate text-xs text-stone-600">
                  {settings.homeNote
                    ? `Home Note: "${settings.homeNote}"`
                    : 'No default listing footer set yet (optional)'}
                  {settings.displayName ? ` · Name: ${settings.displayName}` : ''}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {savedToast && (
                <span className="text-xs font-semibold text-emerald-700">Saved &amp; synced ✓</span>
              )}
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Setup
              </button>
            </div>
          </div>
        </section>
      ) : (
        /* TIER A: Expanded Setup Form (first-time prominent border, or editing mode) */
        <section
          className={`rounded-2xl bg-white p-5 space-y-4 ${
            !isConfigured
              ? 'border-2 border-emerald-700/80 shadow-sm'
              : 'border border-stone-200'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
                <Store className="h-3.5 w-3.5" />
                Simple First Strategy
              </div>
              <h2 className="mt-1.5 text-lg font-bold text-stone-950">
                Your Active Selling Platforms (1–2 Default, Hard Cap 3)
              </h2>
              <p className="text-xs sm:text-sm text-stone-600">
                Spreading listings everywhere creates headaches. Pick your best 1–2 platforms based
                on your clothes—and replace a slot later rather than ever adding a 4th.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
              >
                {copiedPrompt ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedPrompt ? 'Copied Prompt!' : 'Copy Free AI Prompt'}
              </button>
              <button
                type="button"
                onClick={handleAskAI}
                disabled={aiBusy}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-stone-900 px-3 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {aiBusy ? 'Analyzing...' : geminiKey ? 'Ask My AI to Pick' : 'Add Optional AI Key'}
              </button>
            </div>
          </div>

          {copyError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              {copyError}
            </div>
          )}

          {/* Shipping Effort Preference */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                markDirty('shippingPreference');
                setShipPref('easiest_flat_rate');
              }}
              className={`rounded-xl border p-3.5 text-left transition ${
                shipPref === 'easiest_flat_rate'
                  ? 'border-emerald-700 bg-emerald-50/70'
                  : 'border-stone-200 hover:bg-stone-50'
              }`}
            >
              <div className="text-xs font-bold text-stone-900">Easiest Shipping First</div>
              <div className="mt-0.5 text-xs text-stone-600">
                Prefer flat-rate prepaid labels (no weighing packages on a scale).
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                markDirty('shippingPreference');
                setShipPref('max_payout_weigh');
              }}
              className={`rounded-xl border p-3.5 text-left transition ${
                shipPref === 'max_payout_weigh'
                  ? 'border-emerald-700 bg-emerald-50/70'
                  : 'border-stone-200 hover:bg-stone-50'
              }`}
            >
              <div className="text-xs font-bold text-stone-900">Maximize Take-Home Payout</div>
              <div className="mt-0.5 text-xs text-stone-600">
                Happy to weigh packages on a kitchen scale for lower selling fees.
              </div>
            </button>
          </div>

          {aiError && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
              {aiError}
            </div>
          )}

          {aiAdvice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs leading-relaxed whitespace-pre-wrap text-stone-800">
              <div className="mb-1.5 font-bold text-emerald-950">AI Platform Recommendation:</div>
              {aiAdvice}
            </div>
          )}

          {/* 3 Active Platform Slots */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="block space-y-1.5 rounded-xl border-2 border-emerald-200 bg-emerald-50/30 p-3.5">
              <span className="text-xs font-bold uppercase tracking-wide text-emerald-900">
                Slot 1 · Primary (Required)
              </span>
              <select
                value={primary}
                onChange={(e) => {
                  const nextPrimary = e.target.value;
                  markDirty('primaryPlatform');
                  setPrimary(nextPrimary);
                  if (secondary && secondary === nextPrimary) {
                    markDirty('secondaryPlatform');
                    setSecondary('');
                  }
                  if (overflow && overflow === nextPrimary) {
                    markDirty('overflowPlatform');
                    setOverflow('');
                  }
                }}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-medium"
              >
                <option value="">Choose Primary...</option>
                {CANDIDATE_PLATFORMS.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
              <span className="block text-[11px] text-stone-500">
                Best overall home for most of your closet.
              </span>
            </label>

            <label className="block space-y-1.5 rounded-xl border border-stone-200 bg-stone-50/60 p-3.5">
              <span className="text-xs font-bold uppercase tracking-wide text-stone-700">
                Slot 2 · Secondary (Optional)
              </span>
              <select
                value={secondary}
                onChange={(e) => {
                  const nextSec = e.target.value;
                  markDirty('secondaryPlatform');
                  setSecondary(nextSec);
                  if (overflow && overflow === nextSec) {
                    markDirty('overflowPlatform');
                    setOverflow('');
                  }
                }}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-medium"
              >
                <option value="">Keep empty (1 platform only)</option>
                {CANDIDATE_PLATFORMS.filter((p) => p.name !== primary).map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
              <span className="block text-[11px] text-stone-500">
                Covers a different tier or brand style Slot 1 misses.
              </span>
            </label>

            <label className="block space-y-1.5 rounded-xl border border-stone-200 bg-stone-50/60 p-3.5">
              <span className="text-xs font-bold uppercase tracking-wide text-stone-500">
                Slot 3 · Overflow (Max 3 Ever)
              </span>
              <select
                value={overflow}
                onChange={(e) => {
                  markDirty('overflowPlatform');
                  setOverflow(e.target.value);
                }}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-medium"
              >
                <option value="">Leave empty (recommended)</option>
                {CANDIDATE_PLATFORMS.filter((p) => p.name !== primary && p.name !== secondary).map(
                  (p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  )
                )}
              </select>
              <span className="block text-[11px] text-stone-500">
                Only for bulky local pickup (coats, boots, bundles).
              </span>
            </label>
          </div>

          {/* Personalization & Default Home Note */}
          <div className="grid grid-cols-1 gap-3 border-t border-stone-100 pt-4 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-stone-700">
                Your First Name (Optional Greeting)
              </span>
              <input
                type="text"
                maxLength={80}
                placeholder="e.g. GG"
                value={displayName}
                onChange={(e) => {
                  markDirty('displayName');
                  setDisplayName(e.target.value);
                }}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-stone-700">
                Confirmed Default Listing Footer
              </span>
              <input
                type="text"
                maxLength={240}
                placeholder="e.g. From a smoke-free home. Ships next business day!"
                value={homeNote}
                onChange={(e) => {
                  markDirty('homeNote');
                  setHomeNote(e.target.value);
                }}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </label>
          </div>

          {saveError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
            >
              <span className="inline-flex items-start gap-1.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>{saveError}</span>
              </span>
              {showOpenInBrowser && (
                <a
                  href={getStandaloneSignInUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold underline"
                >
                  Open in Browser to Sign In
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={handleQuickSmartPick}
              className="min-h-[40px] rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Suggest Starter Pair for Me
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {isConfigured && (
                <button
                  type="button"
                  onClick={() => {
                    resetToSaved();
                    setIsEditing(false);
                  }}
                  className="min-h-[40px] rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Approve & Save Platforms'}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Optional PC Chrome Helpers (1-Click Poshmark & Vinted Photos + Text Fill) */}
      <PoshmarkExtensionCard
        usesPoshmark={
          activeList.length === 0 ||
          activeList.some((p) => p.toLowerCase().includes('poshmark'))
        }
      />
      <VintedExtensionCard
        usesVinted={activeList.some((p) => p.toLowerCase().includes('vinted'))}
      />

      {/* Collapsible 6-Platform Comparison Disclosure */}
      <section className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4 space-y-3">
        <button
          type="button"
          onClick={() => setShowCompare((v) => !v)}
          className="flex w-full items-center justify-between gap-2 text-left"
        >
          <div>
            <div className="text-sm font-bold text-stone-800">Compare All 6 Platforms</div>
            <div className="text-xs text-stone-500">
              Fees, shipping ease, and which clothes sell best on each app
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700">
            {showCompare ? (
              <>
                Hide <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                Compare All 6 Platforms <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </span>
        </button>

        {showCompare && (
          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-3">
            {CANDIDATE_PLATFORMS.map((p) => {
              const isSelected = [primary, secondary, overflow].includes(p.name);
              return (
                <div
                  key={p.id}
                  className={`rounded-2xl border p-4 transition ${
                    isSelected ? 'border-emerald-500 bg-emerald-50/40' : 'border-stone-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-stone-900">{p.name}</h3>
                    {isSelected && (
                      <span className="rounded-full bg-emerald-800 px-2 py-0.5 text-[10px] font-bold text-white">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs font-medium text-emerald-900">{p.tagline}</p>
                  <div className="mt-2.5 space-y-1 text-xs text-stone-600">
                    <div>
                      <strong>Best for:</strong> {p.bestFor}
                    </div>
                    <div>
                      <strong>Fees:</strong> {p.feeSummary}
                    </div>
                    <div>
                      <strong>Shipping:</strong> {p.shippingEase}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
