import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudOff,
  Copy,
  Download,
  ExternalLink,
  ImagePlus,
  LogIn,
  Puzzle,
  RefreshCw,
  Ruler,
  Share,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  CANDIDATE_PLATFORMS,
  EDITABLE_ITEM_FIELDS,
  EDITABLE_ITEM_FIELD_LABELS,
  MAX_PHOTOS,
  PHOTO_CHECKLIST,
  PHOTO_SLOTS,
  PHOTO_SLOT_FIELDS,
  STATUS_META,
  type ClosetItem,
  type ClosetSettings,
  type ConditionTier,
  type EditableItemField,
  type ItemStatus,
  type PhotoSlotField,
  type PhotoSlotMeta,
  type SaveState,
  type StepMissingTarget,
} from '../types';
import {
  buildAutoDescription,
  buildAutoTitle,
  buildItemPrompt,
  calculatePlatformFees,
  canShareImageFiles,
  compressImageToDataUrl,
  copyToClipboard,
  countFilledPhotos,
  deepEqual,
  downloadAllItemPhotos,
  downloadSinglePhoto,
  getActivePlatforms,
  getFilledPhotoEntries,
  getMeasurementHints,
  getPhotoSlots,
  getPlatformCreateUrl,
  getPlatformTitleLimit,
  getStepMissingFields,
  shareItemPhotos,
  validateThumbnailsBudget,
} from '../lib/resaleHelpers';
import { analyzeItemWithGemini } from '../lib/geminiClient';
import { getFriendlyErrorMessage, getStandaloneSignInUrl } from '../firebase';
import { CameraCaptureModal } from './CameraCaptureModal';
import { PoshmarkExtensionCard } from './PoshmarkExtensionCard';
import { VintedExtensionCard } from './VintedExtensionCard';
import {
  sendItemToPoshmarkExtension,
  subscribeExtensionDetected,
} from '../lib/poshmarkExtension';
import {
  sendItemToVintedExtension,
  subscribeVintedExtensionDetected,
} from '../lib/vintedExtension';

function isMobileCameraDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod|Android|Mobile/i.test(ua)) return true;
  // iPadOS reports Macintosh in UA with multi-touch points
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return true;
  return false;
}

export interface ItemWriteResult {
  ok: boolean;
  itemId?: string;
  itemCode?: string;
  notes?: string;
  updatedAt?: string;
  error?: string;
  needsSignIn?: boolean;
}

export interface ItemDrawerProps {
  initialDraft: ClosetItem;
  remoteItem: ClosetItem | null;
  isPersisted: boolean;
  isSignedIn: boolean;
  settings: ClosetSettings;
  geminiKey: string;
  initialStep?: 1 | 2 | 3;
  authNotice?: string;
  showOpenInBrowser?: boolean;
  onCreateItem: (fullDraft: ClosetItem) => Promise<ItemWriteResult>;
  onPatchItem: (itemId: string, dirtyPatch: Partial<ClosetItem>) => Promise<ItemWriteResult>;
  onDelete: (itemId: string) => Promise<ItemWriteResult>;
  onSignIn: () => Promise<boolean>;
  onSaveStateChange?: (state: SaveState) => void;
  onClose: () => void;
  onOpenAISetup: () => void;
}

const CONDITIONS: ConditionTier[] = ['NWT', 'NWOT', 'EUC', 'GUC', 'Fair'];
const STATUSES: ItemStatus[] = [
  'intake_draft',
  'photos_ready',
  'priced',
  'listing_ready',
  'listed',
  'sold',
];

const NUMERIC_FIELDS = new Set<EditableItemField>([
  'quickPrice',
  'targetPrice',
  'aimHighPrice',
  'floorPrice',
  'soldPrice',
  'estWeightOz',
]);

const PHOTO_SLOT_FIELD_SET = new Set<EditableItemField>(PHOTO_SLOT_FIELDS);
const RECENT_ECHO_TTL_MS = 30_000;

function prevStatusBeforePriced(status: ItemStatus): boolean {
  return status === 'intake_draft' || status === 'photos_ready';
}

function clampNonNegative(val: number): number {
  if (!Number.isFinite(val) || val < 0) return 0;
  return val;
}

function formatConflictPreview(field: EditableItemField, value: unknown): string {
  if (PHOTO_SLOT_FIELD_SET.has(field)) {
    return typeof value === 'string' && value.startsWith('data:image/')
      ? 'a different photo'
      : 'empty slot (removed)';
  }
  if (field === 'photoChecks' && Array.isArray(value)) {
    return `${value.length}/6 shots checked`;
  }
  if (typeof value === 'number') {
    if (field === 'estWeightOz') return `${value} oz`;
    return `$${value}`;
  }
  const str = String(value ?? '').trim();
  if (!str) return '(cleared)';
  return str.length > 72 ? `"${str.slice(0, 72)}..."` : `"${str}"`;
}

export const ItemDrawer: React.FC<ItemDrawerProps> = ({
  initialDraft,
  remoteItem,
  isPersisted,
  isSignedIn,
  settings,
  geminiKey,
  initialStep = 1,
  authNotice,
  showOpenInBrowser,
  onCreateItem,
  onPatchItem,
  onDelete,
  onSignIn,
  onSaveStateChange,
  onClose,
  onOpenAISetup,
}) => {
  const [draft, setDraft] = useState<ClosetItem>(() => {
    const slots = getPhotoSlots(initialDraft);
    return {
      ...initialDraft,
      photoSlot0: slots[0],
      photoSlot1: slots[1],
      photoSlot2: slots[2],
      photoSlot3: slots[3],
    };
  });
  const [step, setStep] = useState<1 | 2 | 3>(initialStep);
  const [step3Target, setStep3Target] = useState<'primary' | 'crosslist'>(() =>
    initialDraft.status === 'listed' && initialDraft.crossListPlatform.trim()
      ? 'crosslist'
      : 'primary'
  );
  const [saveState, setSaveState] = useState<SaveState>(() =>
    isSignedIn ? 'saved' : 'signed_out'
  );
  const [saveError, setSaveError] = useState<string>('');
  const [syncToast, setSyncToast] = useState<string>('');
  const [remoteConflicts, setRemoteConflicts] = useState<
    Partial<Record<EditableItemField, unknown>>
  >({});
  const [remotelyDeleted, setRemotelyDeleted] = useState(false);

  const [uploadingSlot, setUploadingSlot] = useState<number | 'multi' | null>(null);
  const uploadingPhoto = uploadingSlot !== null;
  const [cameraModalSlot, setCameraModalSlot] = useState<0 | 1 | 2 | 3 | null>(null);
  const useDesktopCameraModal = useMemo(() => !isMobileCameraDevice(), []);
  const supportsPhotoShare = useMemo(() => canShareImageFiles(), []);
  const [extensionVersion, setExtensionVersion] = useState<string>('');
  const [sendingToPoshmark, setSendingToPoshmark] = useState(false);
  const [vintedExtensionVersion, setVintedExtensionVersion] = useState<string>('');
  const [sendingToVinted, setSendingToVinted] = useState(false);
  const [exportingPhotos, setExportingPhotos] = useState(false);
  const [photoExportNotice, setPhotoExportNotice] = useState('');
  const [photoNotice, setPhotoNotice] = useState('');

  useEffect(() => {
    const unsubPosh = subscribeExtensionDetected((ver) => {
      setExtensionVersion(ver);
    });
    const unsubVinted = subscribeVintedExtensionDetected((ver) => {
      setVintedExtensionVersion(ver);
    });
    return () => {
      unsubPosh();
      unsubVinted();
    };
  }, []);
  const [showPhotoChecklist, setShowPhotoChecklist] = useState<boolean>(
    () => initialDraft.photoChecks.length < 4
  );
  const [showStageOverride, setShowStageOverride] = useState(false);

  const [aiBusy, setAiBusy] = useState(false);
  const [aiNotice, setAiNotice] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [pendingGuardAction, setPendingGuardAction] = useState<null | 'close' | 'ai_setup'>(null);

  // Sync engine refs (always fresh inside async callbacks & event listeners)
  const draftRef = useRef<ClosetItem>(draft);
  const dirtyFieldsRef = useRef<Set<EditableItemField>>(new Set());
  const inFlightRef = useRef<Map<EditableItemField, unknown>>(new Map());
  const recentlySentRef = useRef<
    Map<EditableItemField, Array<{ value: unknown; expiresAt: number }>>
  >(new Map());
  const lastConfirmedWriteAtRef = useRef<Map<EditableItemField, string>>(new Map());
  const activeFieldRef = useRef<EditableItemField | null>(null);
  const creatingPromiseRef = useRef<Promise<ItemWriteResult> | null>(null);
  const inFlightFlushPromiseRef = useRef<Promise<ItemWriteResult> | null>(null);
  const lastServerRef = useRef<ClosetItem | null>(remoteItem);
  const seenRemoteSnapshotRef = useRef<boolean>(Boolean(remoteItem));
  const debounceTimerRef = useRef<number | null>(null);
  const syncToastTimerRef = useRef<number | null>(null);

  const isPersistedRef = useRef(isPersisted);
  isPersistedRef.current = isPersisted || isPersistedRef.current;
  const isSignedInRef = useRef(isSignedIn);
  isSignedInRef.current = isSignedIn;
  const persistedIdRef = useRef<string>(remoteItem?.id || initialDraft.id);
  if (remoteItem?.id) {
    persistedIdRef.current = remoteItem.id;
  }
  const remotelyDeletedRef = useRef(remotelyDeleted);
  remotelyDeletedRef.current = remotelyDeleted;
  const saveStateRef = useRef(saveState);
  saveStateRef.current = saveState;

  const flushingRef = useRef(false);
  const pendingFlushAgainRef = useRef(false);
  const prevSignedInRef = useRef(isSignedIn);

  const recordRecentlySent = useCallback((field: EditableItemField, val: unknown) => {
    const now = Date.now();
    const queue = (recentlySentRef.current.get(field) || []).filter(
      (entry) => entry.expiresAt > now
    );
    queue.push({ value: val, expiresAt: now + RECENT_ECHO_TTL_MS });
    if (queue.length > 12) queue.shift();
    recentlySentRef.current.set(field, queue);
  }, []);

  // Keep recently-sent echoes alive for 30s (Firestore emits both optimistic + confirmed snapshots!)
  const hasRecentlySent = useCallback((field: EditableItemField, serverVal: unknown): boolean => {
    const now = Date.now();
    const queue = recentlySentRef.current.get(field);
    if (!queue || queue.length === 0) return false;
    const fresh = queue.filter((entry) => entry.expiresAt > now);
    recentlySentRef.current.set(field, fresh);
    return fresh.some((entry) => deepEqual(entry.value, serverVal));
  }, []);

  // Refs for Step 3 jump-to-field focus
  const fieldRefs = useRef<Partial<Record<EditableItemField, HTMLElement | null>>>({});

  const setFieldRef =
    (field: EditableItemField) => (el: HTMLElement | null) => {
      fieldRefs.current[field] = el;
    };

  const showSyncToast = useCallback((msg: string) => {
    setSyncToast(msg);
    if (syncToastTimerRef.current !== null) {
      window.clearTimeout(syncToastTimerRef.current);
    }
    syncToastTimerRef.current = window.setTimeout(() => {
      setSyncToast('');
      syncToastTimerRef.current = null;
    }, 4200);
  }, []);

  useEffect(() => {
    onSaveStateChange?.(saveState);
  }, [saveState, onSaveStateChange]);

  // Core single-flight flush (creates doc once, then patches ONLY dirty keys via updateDoc)
  const flushNow = useCallback(
    async (opts?: { allowSignInPrompt?: boolean; forceCreate?: boolean }): Promise<ItemWriteResult> => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      if (!isSignedInRef.current) {
        if (!opts?.allowSignInPrompt) {
          setSaveState('signed_out');
          return { ok: false, needsSignIn: true };
        }
        const signedIn = await onSignIn();
        if (!signedIn) {
          setSaveState('signed_out');
          return {
            ok: false,
            needsSignIn: true,
            error: 'Sign in with Google to save and sync your edits.',
          };
        }
        isSignedInRef.current = true;
      }

      // Never race two initial creates
      if (creatingPromiseRef.current) {
        await creatingPromiseRef.current;
      }

      // Wait for an in-flight write to finish, then flush any remaining dirty edits before resolving!
      if (flushingRef.current && inFlightFlushPromiseRef.current) {
        pendingFlushAgainRef.current = true;
        const firstRes = await inFlightFlushPromiseRef.current;
        if (!firstRes.ok) return firstRes;
        if (dirtyFieldsRef.current.size === 0 && !opts?.forceCreate && !remotelyDeletedRef.current) {
          return firstRes;
        }
        return flushNow(opts);
      }

      const hasDirtyFields = dirtyFieldsRef.current.size > 0;
      const shouldForceCreate = Boolean(opts?.forceCreate) || remotelyDeletedRef.current;
      if (!hasDirtyFields && !shouldForceCreate) {
        setSaveState('saved');
        setSaveError('');
        return { ok: true, itemId: persistedIdRef.current };
      }

      flushingRef.current = true;
      setSaveState('saving');
      setSaveError('');

      const runFlush = async (): Promise<ItemWriteResult> => {
        try {
          const currentDraft = draftRef.current;
          const sentSnapshot = new Map<EditableItemField, unknown>();
          inFlightRef.current = sentSnapshot;

          let result: ItemWriteResult;

          if (!isPersistedRef.current || remotelyDeletedRef.current) {
            for (const k of EDITABLE_ITEM_FIELDS) {
              sentSnapshot.set(k, currentDraft[k]);
              recordRecentlySent(k, currentDraft[k]);
            }
            const p = onCreateItem(currentDraft);
            creatingPromiseRef.current = p;
            result = await p;
            creatingPromiseRef.current = null;

            if (!result.ok) {
              setSaveState(result.needsSignIn ? 'signed_out' : 'offline_or_error');
              if (result.error) setSaveError(result.error);
              return result;
            }

            isPersistedRef.current = true;
            setRemotelyDeleted(false);
            remotelyDeletedRef.current = false;

            const newId = result.itemId || persistedIdRef.current;
            persistedIdRef.current = newId;
            const updatedLocal: ClosetItem = {
              ...draftRef.current,
              id: newId,
              ...(result.itemCode ? { itemCode: result.itemCode } : {}),
              ...(result.notes !== undefined ? { notes: result.notes } : {}),
            };
            draftRef.current = updatedLocal;
            setDraft(updatedLocal);
            if (result.notes !== undefined) {
              recordRecentlySent('notes', result.notes);
            }

            // Clear dirty flag only for fields whose values didn't change while write was in flight
            for (const k of EDITABLE_ITEM_FIELDS) {
              if (result.updatedAt) {
                lastConfirmedWriteAtRef.current.set(k, result.updatedAt);
              }
              if (deepEqual(draftRef.current[k], sentSnapshot.get(k))) {
                dirtyFieldsRef.current.delete(k);
              }
            }
          } else {
            const patch: Partial<ClosetItem> = {};
            for (const k of Array.from(dirtyFieldsRef.current)) {
              const val = currentDraft[k];
              (patch as Record<string, unknown>)[k] = val;
              sentSnapshot.set(k, val);
              recordRecentlySent(k, val);
            }

            if (Object.keys(patch).length === 0) {
              setSaveState('saved');
              return { ok: true, itemId: persistedIdRef.current };
            }

            result = await onPatchItem(persistedIdRef.current, patch);

            if (!result.ok) {
              setSaveState(result.needsSignIn ? 'signed_out' : 'offline_or_error');
              if (result.error) setSaveError(result.error);
              return result;
            }

            // NOTE: Never mutate lastServerRef here — only onSnapshot updates lastServerRef!
            // Record our confirmed write timestamp per field so pre-write snapshots never revert it.
            for (const [k, sentVal] of sentSnapshot.entries()) {
              if (result.updatedAt) {
                lastConfirmedWriteAtRef.current.set(k, result.updatedAt);
              }
              if (deepEqual(draftRef.current[k], sentVal)) {
                dirtyFieldsRef.current.delete(k);
              }
            }
          }

          inFlightRef.current = new Map();

          if (dirtyFieldsRef.current.size > 0) {
            setSaveState('dirty');
            debounceTimerRef.current = window.setTimeout(() => {
              void flushNow();
            }, 250);
          } else {
            setSaveState('saved');
            setSaveError('');
          }

          return { ok: true, itemId: persistedIdRef.current };
        } catch (err) {
          const msg = getFriendlyErrorMessage(err);
          setSaveState('offline_or_error');
          setSaveError(msg);
          return { ok: false, error: msg };
        } finally {
          inFlightRef.current = new Map();
          flushingRef.current = false;
          inFlightFlushPromiseRef.current = null;
          if (
            pendingFlushAgainRef.current &&
            dirtyFieldsRef.current.size > 0 &&
            isSignedInRef.current
          ) {
            pendingFlushAgainRef.current = false;
            window.setTimeout(() => {
              void flushNow();
            }, 60);
          } else {
            pendingFlushAgainRef.current = false;
          }
        }
      };

      const flushPromise = runFlush();
      inFlightFlushPromiseRef.current = flushPromise;
      return flushPromise;
    },
    [onCreateItem, onPatchItem, onSignIn, recordRecentlySent]
  );

  // Auto-flush pending edits as soon as the user completes Google Sign-In
  useEffect(() => {
    const wasSignedIn = prevSignedInRef.current;
    prevSignedInRef.current = isSignedIn;
    if (!wasSignedIn && isSignedIn) {
      if (dirtyFieldsRef.current.size > 0) {
        void flushNow();
      } else {
        setSaveState('saved');
      }
    } else if (wasSignedIn && !isSignedIn) {
      setSaveState('signed_out');
    }
  }, [isSignedIn, flushNow]);

  // Live remote merge from onSnapshot (zero-clobber PC ↔ iPhone!)
  useEffect(() => {
    if (!remoteItem) {
      // Only flag remotely deleted if we actually saw the doc on the server before it disappeared
      if (seenRemoteSnapshotRef.current && isPersistedRef.current) {
        setRemotelyDeleted(true);
        remotelyDeletedRef.current = true;
      }
      return;
    }

    seenRemoteSnapshotRef.current = true;

    if (remotelyDeletedRef.current) {
      setRemotelyDeleted(false);
      remotelyDeletedRef.current = false;
    }

    const prevServer = lastServerRef.current;
    if (!prevServer) {
      lastServerRef.current = remoteItem;
      return;
    }

    // Never process an older/out-of-order snapshot that lags behind what we already saw
    if (
      prevServer.updatedAt &&
      remoteItem.updatedAt &&
      remoteItem.updatedAt < prevServer.updatedAt
    ) {
      return;
    }

    const autoMergedPatch: Partial<ClosetItem> = {};
    const autoMergedFields: EditableItemField[] = [];
    const newConflicts: Partial<Record<EditableItemField, unknown>> = {};
    const resolvedConflictFields: EditableItemField[] = [];

    for (const field of EDITABLE_ITEM_FIELDS) {
      const serverVal = remoteItem[field];
      const prevServerVal = prevServer[field];
      const localVal = draftRef.current[field];

      // Whenever server matches our local screen, any earlier conflict on this field is resolved!
      if (deepEqual(localVal, serverVal)) {
        resolvedConflictFields.push(field);
        continue;
      }

      if (deepEqual(serverVal, prevServerVal)) continue;

      // Ignore any snapshot predating our own confirmed write on this exact field
      const confirmedWriteAt = lastConfirmedWriteAtRef.current.get(field);
      if (confirmedWriteAt && remoteItem.updatedAt && remoteItem.updatedAt < confirmedWriteAt) {
        continue;
      }

      // Ignore echoes of values this device recently sent (covers optimistic + server ack snapshots)
      if (hasRecentlySent(field, serverVal)) continue;

      // Never raise a conflict while this exact field is mid-upload from this device
      if (inFlightRef.current.has(field)) continue;

      const isLocallyDirty =
        dirtyFieldsRef.current.has(field) || activeFieldRef.current === field;

      if (isLocallyDirty) {
        newConflicts[field] = serverVal;
      } else {
        (autoMergedPatch as Record<string, unknown>)[field] = serverVal;
        autoMergedFields.push(field);
        resolvedConflictFields.push(field);
      }
    }

    lastServerRef.current = remoteItem;

    if (autoMergedFields.length > 0) {
      const mergedDraft: ClosetItem = {
        ...draftRef.current,
        ...autoMergedPatch,
        updatedAt: remoteItem.updatedAt || draftRef.current.updatedAt,
      };
      draftRef.current = mergedDraft;
      setDraft(mergedDraft);

      const mergedPhotoFields = autoMergedFields.filter((f) => PHOTO_SLOT_FIELD_SET.has(f));
      if (mergedPhotoFields.length > 0 && mergedPhotoFields.length === autoMergedFields.length) {
        if (mergedPhotoFields.length === 1) {
          showSyncToast(
            `Synced ${EDITABLE_ITEM_FIELD_LABELS[mergedPhotoFields[0]]} from your other device`
          );
        } else {
          showSyncToast(`Synced ${mergedPhotoFields.length} photo updates from your other device`);
        }
      } else {
        const labels = autoMergedFields
          .slice(0, 2)
          .map((f) => EDITABLE_ITEM_FIELD_LABELS[f])
          .join(', ');
        showSyncToast(`Synced update from your other device (${labels})`);
      }
    }

    if (Object.keys(newConflicts).length > 0 || resolvedConflictFields.length > 0) {
      setRemoteConflicts((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const f of resolvedConflictFields) {
          if (f in next) {
            delete next[f];
            changed = true;
          }
        }
        for (const [f, val] of Object.entries(newConflicts) as Array<
          [EditableItemField, unknown]
        >) {
          if (!deepEqual(next[f], val)) {
            next[f] = val;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
  }, [remoteItem, showSyncToast, hasRecentlySent]);

  // Lifecycle flushes: visibilitychange (iPhone lock/app switch), pagehide, beforeunload, online retry
  useEffect(() => {
    const handleVisibility = () => {
      if (
        document.visibilityState === 'hidden' &&
        isSignedInRef.current &&
        dirtyFieldsRef.current.size > 0
      ) {
        void flushNow();
      }
    };

    const handlePageHide = () => {
      if (isSignedInRef.current && dirtyFieldsRef.current.size > 0) {
        void flushNow();
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const s = saveStateRef.current;
      const hasUnsaved =
        s === 'dirty' ||
        s === 'saving' ||
        s === 'offline_or_error' ||
        (!isSignedInRef.current && dirtyFieldsRef.current.size > 0);
      if (hasUnsaved) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    const handleOnline = () => {
      if (saveStateRef.current === 'offline_or_error' && isSignedInRef.current) {
        void flushNow();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('online', handleOnline);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('online', handleOnline);
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      if (syncToastTimerRef.current !== null) {
        window.clearTimeout(syncToastTimerRef.current);
      }
    };
  }, [flushNow]);

  // Central field update helper with dirty tracking + debounced or immediate flush
  const updateFields = useCallback(
    (partial: Partial<ClosetItem>, mode: 'debounced' | 'immediate') => {
      const normalized: Partial<ClosetItem> = { ...partial };

      for (const k of Object.keys(normalized) as EditableItemField[]) {
        if (NUMERIC_FIELDS.has(k) && normalized[k] !== undefined) {
          (normalized as Record<string, unknown>)[k] = clampNonNegative(Number(normalized[k]));
        }
      }

      const prev = draftRef.current;
      const next: ClosetItem = { ...prev, ...normalized };

      // Clear crossListPlatform automatically if assignedPlatform changes to match it
      if (
        normalized.assignedPlatform !== undefined &&
        next.assignedPlatform.trim() &&
        next.crossListPlatform.trim().toLowerCase() ===
          next.assignedPlatform.trim().toLowerCase()
      ) {
        next.crossListPlatform = '';
        normalized.crossListPlatform = '';
      }

      draftRef.current = next;
      setDraft(next);
      setErrorMsg('');

      const touchedKeys: EditableItemField[] = [];
      for (const k of Object.keys(normalized) as EditableItemField[]) {
        if ((EDITABLE_ITEM_FIELDS as readonly string[]).includes(k)) {
          dirtyFieldsRef.current.add(k);
          touchedKeys.push(k);
        }
      }

      // A deliberate new edit on this device supersedes any older conflict banner for that same field
      if (touchedKeys.length > 0) {
        setRemoteConflicts((prevConflicts) => {
          let changed = false;
          const copy = { ...prevConflicts };
          for (const k of touchedKeys) {
            if (k in copy) {
              delete copy[k];
              changed = true;
            }
          }
          return changed ? copy : prevConflicts;
        });
      }

      if (!isSignedInRef.current) {
        setSaveState('signed_out');
        return;
      }

      setSaveState('dirty');
      setSaveError('');

      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      if (mode === 'immediate') {
        void flushNow();
      } else {
        debounceTimerRef.current = window.setTimeout(() => {
          debounceTimerRef.current = null;
          void flushNow();
        }, 800);
      }
    },
    [flushNow]
  );

  // Conflict resolution actions
  const acceptRemoteField = (field: EditableItemField) => {
    const remoteVal = remoteConflicts[field];
    if (remoteVal === undefined) return;
    const next: ClosetItem = {
      ...draftRef.current,
      [field]: remoteVal,
    };
    draftRef.current = next;
    setDraft(next);
    dirtyFieldsRef.current.delete(field);
    setRemoteConflicts((prev) => {
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
    if (dirtyFieldsRef.current.size === 0 && isSignedInRef.current && isPersistedRef.current) {
      setSaveState('saved');
    }
  };

  const keepMineField = (field: EditableItemField) => {
    setRemoteConflicts((prev) => {
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
    dirtyFieldsRef.current.add(field);
    if (isSignedInRef.current) {
      void flushNow();
    }
  };

  // Focus & Blur helpers for text/number inputs
  const fieldFocusProps = (field: EditableItemField) => ({
    onFocus: () => {
      activeFieldRef.current = field;
    },
    onBlur: () => {
      if (activeFieldRef.current === field) {
        activeFieldRef.current = null;
      }
      if (isSignedInRef.current && dirtyFieldsRef.current.size > 0) {
        void flushNow();
      }
    },
  });

  // Navigation guard for Close / Set Up AI Key
  const requestGuardedAction = async (action: 'close' | 'ai_setup') => {
    const hasLocalDirty = dirtyFieldsRef.current.size > 0;
    const isUnsignedDraft = !isSignedInRef.current && hasLocalDirty;

    if (isUnsignedDraft || saveStateRef.current === 'offline_or_error' || remotelyDeletedRef.current) {
      setPendingGuardAction(action);
      return;
    }

    if (isSignedInRef.current && hasLocalDirty) {
      const res = await flushNow();
      if (!res.ok) {
        setPendingGuardAction(action);
        return;
      }
    }

    if (action === 'close') onClose();
    else onOpenAISetup();
  };

  const handleGuardSaveAndProceed = async () => {
    const action = pendingGuardAction;
    if (!action) return;
    const res = await flushNow({ allowSignInPrompt: true });
    if (res.ok) {
      setPendingGuardAction(null);
      if (action === 'close') onClose();
      else onOpenAISetup();
    }
  };

  const handleGuardDiscard = () => {
    const action = pendingGuardAction;
    setPendingGuardAction(null);
    if (action === 'close') onClose();
    else if (action === 'ai_setup') onOpenAISetup();
  };

  // Derived platform & calculation values
  const activePlatforms = getActivePlatforms(settings);
  const baseChoices = activePlatforms.length
    ? activePlatforms
    : CANDIDATE_PLATFORMS.map((p) => p.name);

  // Preserve orphaned platform options if user previously chose a platform that was later replaced
  const assignedPlatformChoices = useMemo(() => {
    const list = [...baseChoices];
    if (draft.assignedPlatform && !list.includes(draft.assignedPlatform)) {
      list.push(draft.assignedPlatform);
    }
    return list;
  }, [baseChoices, draft.assignedPlatform]);

  const crossListChoices = useMemo(() => {
    const list = baseChoices.filter((p) => p !== draft.assignedPlatform);
    if (
      draft.crossListPlatform &&
      draft.crossListPlatform !== draft.assignedPlatform &&
      !list.includes(draft.crossListPlatform)
    ) {
      list.push(draft.crossListPlatform);
    }
    return list;
  }, [baseChoices, draft.assignedPlatform, draft.crossListPlatform]);

  const selectedPlatform = draft.assignedPlatform || activePlatforms[0] || 'Poshmark';
  const hasCrossList = Boolean(draft.crossListPlatform.trim());
  const effectiveStep3Target: 'primary' | 'crosslist' =
    step3Target === 'crosslist' && hasCrossList ? 'crosslist' : 'primary';
  const postingPlatform =
    effectiveStep3Target === 'crosslist' ? draft.crossListPlatform.trim() : selectedPlatform;
  const platformInfo = CANDIDATE_PLATFORMS.find((p) => p.name === postingPlatform);
  const platformCreateUrl = getPlatformCreateUrl(postingPlatform);
  const titleLimit = getPlatformTitleLimit(postingPlatform);
  const feeMath = calculatePlatformFees(selectedPlatform, draft.targetPrice || 0);
  const floorMath = calculatePlatformFees(selectedPlatform, draft.floorPrice || 0);
  const measurementHints = getMeasurementHints(draft.category);
  const stepMissing = useMemo(() => getStepMissingFields(draft), [draft]);
  const filledPhotoEntries = useMemo(() => getFilledPhotoEntries(draft), [draft]);
  const floorExceedsTarget =
    draft.floorPrice > 0 && draft.targetPrice > 0 && draft.floorPrice > draft.targetPrice;

  // Clipboard helper (iOS Safari safe)
  const handleCopy = async (label: string, text: string) => {
    setErrorMsg('');
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(label);
      window.setTimeout(() => setCopiedKey(''), 2000);
    } else {
      setErrorMsg('Could not copy automatically — please select and copy the text.');
    }
  };

  // Step 3 Photo Handoff Helpers (PC Downloads + iPhone Share Sheet -> Save Images)
  const handleDownloadAllPhotos = async () => {
    if (exportingPhotos || filledPhotoEntries.length === 0) return;
    setExportingPhotos(true);
    setPhotoExportNotice('');
    setErrorMsg('');
    try {
      const count = await downloadAllItemPhotos(draftRef.current);
      if (count > 0) {
        setPhotoExportNotice(
          `Downloaded ${count} photo${count === 1 ? '' : 's'} to your Downloads folder (${filledPhotoEntries[0]?.filename}${count > 1 ? ' …' : ''}). Drag them straight onto ${postingPlatform}!`
        );
      } else {
        setErrorMsg('Could not download photos — try tapping Save on an individual photo below.');
      }
    } finally {
      setExportingPhotos(false);
    }
  };

  const handleSharePhotos = async () => {
    if (exportingPhotos || filledPhotoEntries.length === 0) return;
    setExportingPhotos(true);
    setPhotoExportNotice('');
    setErrorMsg('');
    try {
      const res = await shareItemPhotos(draftRef.current);
      if (res.ok) {
        setPhotoExportNotice(
          `Ready! Tap "Save ${filledPhotoEntries.length} Image${filledPhotoEntries.length === 1 ? '' : 's'}" to drop them at the top of your Photos library for ${postingPlatform}.`
        );
      } else if (!res.cancelled && res.message) {
        setPhotoExportNotice(res.message);
      }
    } finally {
      setExportingPhotos(false);
    }
  };

  const handleDownloadOnePhoto = (dataUrl: string, filename: string) => {
    setErrorMsg('');
    const ok = downloadSinglePhoto(dataUrl, filename);
    if (ok) {
      setPhotoExportNotice(`Saved ${filename} to your Downloads.`);
    } else {
      setErrorMsg('Could not download that photo right now.');
    }
  };

  const handleSendToPoshmarkExtension = async () => {
    if (sendingToPoshmark) return;
    setSendingToPoshmark(true);
    setPhotoExportNotice('');
    setErrorMsg('');
    try {
      const res = await sendItemToPoshmarkExtension(draftRef.current);
      if (res.ok) {
        setPhotoExportNotice(
          'Sent to Poshmark! On the new Poshmark tab, click "Fill Photos & Text Into Poshmark", choose your dropdowns + Original Price, and click List yourself.'
        );
      } else {
        setErrorMsg(
          res.error ||
            'Could not send to the Poshmark Chrome Helper. Refresh this tab and try again.'
        );
      }
    } finally {
      setSendingToPoshmark(false);
    }
  };

  const handleSendToVintedExtension = async () => {
    if (sendingToVinted) return;
    setSendingToVinted(true);
    setPhotoExportNotice('');
    setErrorMsg('');
    try {
      const res = await sendItemToVintedExtension(draftRef.current);
      if (res.ok) {
        setPhotoExportNotice(
          'Sent to Vinted! On the new Vinted tab, click "Fill Photos & Text Into Vinted", choose your Category / Brand / Size / Condition / Parcel Size, and click Upload yourself.'
        );
      } else {
        setErrorMsg(
          res.error ||
            'Could not send to the Vinted Chrome Helper. Refresh this tab and try again.'
        );
      }
    } finally {
      setSendingToVinted(false);
    }
  };

  // Fixed 4-Slot Photo Handlers — each slot (0..3) stays pinned in place and syncs independently!
  const processPhotoFiles = async (
    fileArray: File[],
    targetSlotIdx?: 0 | 1 | 2 | 3
  ) => {
    if (!fileArray.length || uploadingPhoto) return;

    setErrorMsg('');
    setPhotoNotice('');
    setUploadingSlot(targetSlotIdx !== undefined ? targetSlotIdx : 'multi');

    try {
      const currentSlots = getPhotoSlots(draftRef.current);

      if (targetSlotIdx !== undefined) {
        const compressed = await compressImageToDataUrl(fileArray[0]);
        const nextSlots = [...currentSlots] as [string, string, string, string];
        nextSlots[targetSlotIdx] = compressed;

        const budget = validateThumbnailsBudget(nextSlots);
        if (!budget.ok) {
          setErrorMsg(budget.error || 'That photo is too large to sync.');
          return;
        }

        const slotMeta = PHOTO_SLOTS[targetSlotIdx];
        const slotField: PhotoSlotField = PHOTO_SLOT_FIELDS[targetSlotIdx];
        const filledCount = nextSlots.filter(Boolean).length;
        const nextStatus =
          draftRef.current.status === 'intake_draft' && filledCount >= 2
            ? 'photos_ready'
            : draftRef.current.status;

        updateFields(
          {
            [slotField]: compressed,
            ...(nextStatus !== draftRef.current.status ? { status: nextStatus } : {}),
          },
          'immediate'
        );
        setPhotoNotice(`Saved to Slot ${slotMeta.number} (${slotMeta.role}).`);
      } else {
        const emptyIndices = ([0, 1, 2, 3] as const).filter((i) => !currentSlots[i]);
        if (emptyIndices.length === 0) {
          setErrorMsg(
            'All 4 synced photo slots are full. Tap Replace or Remove on any slot to swap a photo.'
          );
          return;
        }

        const toProcess = fileArray.slice(0, emptyIndices.length);
        const skippedCount = fileArray.length - toProcess.length;
        const nextSlots = [...currentSlots] as [string, string, string, string];
        const patch: Partial<ClosetItem> = {};

        for (let i = 0; i < toProcess.length; i += 1) {
          const targetIdx = emptyIndices[i];
          const compressed = await compressImageToDataUrl(toProcess[i]);
          nextSlots[targetIdx] = compressed;
          patch[PHOTO_SLOT_FIELDS[targetIdx]] = compressed;
        }

        const budget = validateThumbnailsBudget(nextSlots);
        if (!budget.ok) {
          setErrorMsg(budget.error || 'Photos exceed the fast cross-device sync limit.');
          return;
        }

        const filledCount = nextSlots.filter(Boolean).length;
        if (draftRef.current.status === 'intake_draft' && filledCount >= 2) {
          patch.status = 'photos_ready';
        }

        updateFields(patch, 'immediate');

        if (skippedCount > 0) {
          setPhotoNotice(
            `Filled ${toProcess.length} empty slot${toProcess.length === 1 ? '' : 's'} — skipped ${skippedCount} extra because each item holds up to ${MAX_PHOTOS} synced thumbnails.`
          );
        } else {
          setPhotoNotice(
            `Added ${toProcess.length} photo${toProcess.length === 1 ? '' : 's'} into your empty slots.`
          );
        }
      }
    } catch (err) {
      setErrorMsg(getFriendlyErrorMessage(err));
    } finally {
      setUploadingSlot(null);
    }
  };

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    targetSlotIdx?: 0 | 1 | 2 | 3
  ) => {
    const fileArray = e.target.files ? Array.from(e.target.files) : [];
    // CRITICAL for iOS Safari: reset value immediately so retaking/re-picking image.jpg always fires onChange
    e.target.value = '';
    await processPhotoFiles(fileArray, targetSlotIdx);
  };

  // Swap Slot idx <-> Slot 1 (Cover) WITHOUT shifting any other slots!
  const handleMakeCover = (idx: 0 | 1 | 2 | 3) => {
    if (idx === 0) return;
    const currentSlots = getPhotoSlots(draftRef.current);
    const chosen = currentSlots[idx];
    if (!chosen) return;
    const prevCover = currentSlots[0];
    const targetField: PhotoSlotField = PHOTO_SLOT_FIELDS[idx];

    updateFields(
      {
        photoSlot0: chosen,
        [targetField]: prevCover,
      },
      'immediate'
    );
    setPhotoNotice(
      prevCover
        ? `Swapped Slot ${idx + 1} with Slot 1 (Cover) — other slots stayed put.`
        : `Moved Slot ${idx + 1} into Slot 1 (Cover) — other slots stayed put.`
    );
  };

  // Clear ONLY this slot — NEVER shifts or moves your other photos!
  const handleRemovePhoto = (idx: 0 | 1 | 2 | 3) => {
    const currentSlots = getPhotoSlots(draftRef.current);
    if (!currentSlots[idx]) return;
    const slotMeta = PHOTO_SLOTS[idx];
    const slotField: PhotoSlotField = PHOTO_SLOT_FIELDS[idx];
    updateFields({ [slotField]: '' }, 'immediate');
    setPhotoNotice(
      `Removed Slot ${slotMeta.number} (${slotMeta.role}) — your other photos stayed in their slots.`
    );
  };

  const togglePhotoCheck = (id: string) => {
    const prev = draftRef.current.photoChecks;
    const exists = prev.includes(id);
    const next = exists ? prev.filter((c) => c !== id) : [...prev, id];
    updateFields({ photoChecks: next }, 'immediate');
    if (next.length >= 4 && !exists) {
      setShowPhotoChecklist(false);
    }
  };

  const handleGenerateLocalDraft = (advanceToPost = true) => {
    const d = draftRef.current;
    const title = buildAutoTitle(d, getPlatformTitleLimit(d.assignedPlatform || selectedPlatform));
    const desc = buildAutoDescription(d, settings.homeNote);
    const tags = [d.brand, d.category, d.color, d.material, 'preloved', 'classic']
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 7)
      .join(', ');

    const patch: Partial<ClosetItem> = {
      titleDraft: title || d.titleDraft,
      descriptionDraft: desc || d.descriptionDraft,
      tagsDraft: d.tagsDraft || tags,
      ...(d.targetPrice > 0 && d.status !== 'listed' && d.status !== 'sold'
        ? { status: 'listing_ready' as ItemStatus }
        : {}),
    };
    updateFields(patch, 'immediate');
    if (advanceToPost) setStep(3);
  };

  const handleRunAI = async () => {
    if (!geminiKey) {
      void requestGuardedAction('ai_setup');
      return;
    }
    setErrorMsg('');
    setAiNotice('');
    setAiBusy(true);
    try {
      const res = await analyzeItemWithGemini(geminiKey, draftRef.current, settings);
      const prev = draftRef.current;
      const patch: Partial<ClosetItem> = {
        brand: res.brand || prev.brand,
        category: res.category || prev.category,
        size: res.size || prev.size,
        color: res.color || prev.color,
        material: res.material || prev.material,
        condition: res.condition || prev.condition,
        flawsNoted: res.flawsNoted !== undefined ? res.flawsNoted : prev.flawsNoted,
        quickPrice:
          typeof res.quickPrice === 'number' && res.quickPrice > 0
            ? Math.round(res.quickPrice)
            : prev.quickPrice,
        targetPrice:
          typeof res.targetPrice === 'number' && res.targetPrice > 0
            ? Math.round(res.targetPrice)
            : prev.targetPrice,
        aimHighPrice:
          typeof res.aimHighPrice === 'number' && res.aimHighPrice > 0
            ? Math.round(res.aimHighPrice)
            : prev.aimHighPrice,
        floorPrice:
          typeof res.floorPrice === 'number' && res.floorPrice > 0
            ? Math.round(res.floorPrice)
            : prev.floorPrice,
        titleDraft: res.titleDraft ? res.titleDraft.slice(0, 140) : prev.titleDraft,
        descriptionDraft: res.descriptionDraft || prev.descriptionDraft,
        tagsDraft: res.tagsDraft || prev.tagsDraft,
        packageType: res.packageType || prev.packageType,
        estWeightOz:
          typeof res.estWeightOz === 'number' && res.estWeightOz > 0
            ? Math.round(res.estWeightOz)
            : prev.estWeightOz,
      };
      updateFields(patch, 'immediate');
      setAiNotice(
        res.coachingNote ||
          'AI drafted your details, pricing bands, and listing copy—review everything below!'
      );
    } catch (err) {
      setErrorMsg(getFriendlyErrorMessage(err));
    } finally {
      setAiBusy(false);
    }
  };

  const handleMarkListedLive = () => {
    updateFields({ status: 'listed' }, 'immediate');
    setActionNotice(
      isSignedInRef.current
        ? `Marked ${draftRef.current.itemCode} as Listed Live on ${selectedPlatform}!`
        : 'Marked Listed Live in preview — sign in to save & sync.'
    );
    window.setTimeout(() => setActionNotice(''), 4000);
  };

  const handleDeleteClick = async () => {
    if (!window.confirm(`Delete ${draft.itemCode} from your closet tracker?`)) return;
    setDeleting(true);
    setErrorMsg('');
    try {
      const res = await onDelete(persistedIdRef.current);
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not delete this item right now.');
      }
    } catch (err) {
      setErrorMsg(getFriendlyErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const jumpToField = (target: StepMissingTarget) => {
    setStep(target.step);
    window.setTimeout(() => {
      const el = fieldRefs.current[target.field];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if ('focus' in el && typeof el.focus === 'function') {
          el.focus();
        }
      }
    }, 60);
  };

  // Helper to render inline conflict banner right above any conflicted text/number field
  // Keep Mine is ALWAYS the primary button so a quick tap never wipes out your latest edits!
  const renderConflict = (field: EditableItemField) => {
    if (!(field in remoteConflicts)) return null;
    const remoteVal = remoteConflicts[field];
    return (
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-950">
        <span>
          Other device has:{' '}
          <strong>{formatConflictPreview(field, remoteVal)}</strong>
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => keepMineField(field)}
            className="rounded-md bg-emerald-800 px-2.5 py-0.5 font-semibold text-white hover:bg-emerald-900"
          >
            Keep Mine
          </button>
          <button
            type="button"
            onClick={() => acceptRemoteField(field)}
            className="rounded-md border border-amber-400 bg-white px-2 py-0.5 font-semibold text-amber-950 hover:bg-amber-100"
          >
            Switch to Other Device
          </button>
        </div>
      </div>
    );
  };

  // Per-slot photo conflict card with visual thumbnail preview so you NEVER guess blindly!
  const renderPhotoSlotConflict = (slot: PhotoSlotMeta) => {
    if (!(slot.field in remoteConflicts)) return null;
    const remoteVal = remoteConflicts[slot.field];
    const remoteImg = typeof remoteVal === 'string' && remoteVal.startsWith('data:image/') ? remoteVal : '';

    return (
      <div className="border-t border-amber-300 bg-amber-50 p-2 space-y-1.5 text-left">
        <div className="flex items-center gap-2">
          {remoteImg ? (
            <img
              src={remoteImg}
              alt={`Other device ${slot.shortLabel}`}
              className="h-9 w-9 shrink-0 rounded-md border border-amber-300 object-cover"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-dashed border-amber-400 bg-white text-[9px] font-bold text-amber-800">
              Empty
            </div>
          )}
          <div className="min-w-0 text-[10px] leading-tight text-amber-950">
            <div className="font-bold">Different on other device</div>
            <div className="text-amber-800">
              {remoteImg ? 'Preview shown on left' : 'Removed on other device'}
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => keepMineField(slot.field)}
            className="w-full rounded-md bg-emerald-800 px-2 py-1 text-[10px] font-semibold text-white hover:bg-emerald-900"
          >
            Keep This Photo
          </button>
          <button
            type="button"
            onClick={() => acceptRemoteField(slot.field)}
            className="w-full rounded-md border border-amber-400 bg-white px-2 py-1 text-[10px] font-semibold text-amber-950 hover:bg-amber-100"
          >
            {remoteImg ? 'Use Other Photo' : 'Clear Slot Instead'}
          </button>
        </div>
      </div>
    );
  };

  // Header sync status pill
  const renderSyncPill = () => {
    if (saveState === 'signed_out') {
      return (
        <button
          type="button"
          onClick={() => void flushNow({ allowSignInPrompt: true })}
          className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-200"
          title="Sign in with Google so edits sync between iPhone and PC"
        >
          <LogIn className="h-3 w-3 text-emerald-800" />
          <span>Preview only · Sign in to sync</span>
        </button>
      );
    }
    if (saveState === 'saving') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
          <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse" />
          <span>Saving &amp; syncing...</span>
        </span>
      );
    }
    if (saveState === 'dirty') {
      return (
        <button
          type="button"
          onClick={() => void flushNow()}
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
          title="Saves your latest changes from this device up to the cloud"
        >
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          <span>Saving soon · Save now</span>
        </button>
      );
    }
    if (saveState === 'offline_or_error') {
      return (
        <button
          type="button"
          onClick={() => void flushNow()}
          className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-900 hover:bg-rose-100"
        >
          <CloudOff className="h-3 w-3" />
          <span>Not saved yet — Retry</span>
        </button>
      );
    }
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-800"
        title="Ready on your iPhone & PC"
      >
        <Check className="h-3 w-3" />
        <span>All changes saved &amp; synced</span>
      </span>
    );
  };

  const photoSlots = getPhotoSlots(draft);
  const filledPhotoCount = countFilledPhotos(draft);
  const remainingPhotoSlots = Math.max(0, MAX_PHOTOS - filledPhotoCount);
  const firstEmptySlotIdx = photoSlots.findIndex((s) => !s);
  const isOverTitleLimit = draft.titleDraft.length > titleLimit;

  const missingSummaryText = useMemo(() => {
    const reqs = stepMissing.all.filter((m) => m.required);
    if (reqs.length === 0) return '';
    return `Needs: ${reqs
      .slice(0, 2)
      .map((r) => EDITABLE_ITEM_FIELD_LABELS[r.field])
      .join(', ')}${reqs.length > 2 ? ` +${reqs.length - 2}` : ''}`;
  }, [stepMissing]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]">
      <div className="relative flex h-full w-full max-w-2xl flex-col bg-[#faf8f5] shadow-2xl">
        {/* Sticky Drawer Header */}
        <div className="border-b border-stone-200 bg-white px-4 py-3 sm:px-6 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="rounded-md bg-stone-100 px-2 py-0.5 font-mono text-xs font-semibold text-stone-700">
                {draft.itemCode}
                {draft.id === 'demo-preview' ? ' · Sample' : ''}
              </span>
              {renderSyncPill()}
            </div>

            <button
              type="button"
              onClick={() => void requestGuardedAction('close')}
              aria-label="Close item editor"
              className="rounded-xl border border-stone-200 bg-white p-2 text-stone-600 hover:bg-stone-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="truncate text-base font-bold text-stone-950">
              {[draft.brand, draft.color, draft.category].filter(Boolean).join(' ') ||
                'New Closet Item'}
            </h2>

            <div className="flex items-center gap-1.5">
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${STATUS_META[draft.status].color}`}
              >
                {STATUS_META[draft.status].short}
              </span>
              <button
                type="button"
                onClick={() => setShowStageOverride((v) => !v)}
                className="inline-flex items-center gap-0.5 rounded-lg px-1.5 py-0.5 text-[11px] font-medium text-stone-500 hover:bg-stone-100 hover:text-stone-800"
              >
                <span>Stage</span>
                <ChevronDown className="h-3 w-3" />
              </button>
            </div>
          </div>

          {showStageOverride && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2">
              <span className="text-xs font-medium text-stone-600">
                Manually change item stage:
              </span>
              <select
                aria-label="Change item stage"
                value={draft.status}
                onChange={(e) => {
                  const nextStatus = e.target.value as ItemStatus;
                  updateFields({ status: nextStatus }, 'immediate');
                  if (nextStatus === 'sold') {
                    setStep(2);
                    setShowStageOverride(false);
                  }
                }}
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-800"
              >
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* 3-Step Progress Stepper */}
        <div className="grid grid-cols-3 gap-1.5 border-b border-stone-200 bg-stone-100/80 px-3 py-2 sm:px-6">
          {(
            [
              {
                num: 1 as const,
                label: '1. Photos & Details',
                short: '1. Photos',
                missingCount: stepMissing.step1RequiredCount,
                done: stepMissing.step1RequiredCount === 0,
              },
              {
                num: 2 as const,
                label: '2. Price & Profit',
                short: '2. Pricing',
                missingCount: stepMissing.step2RequiredCount,
                done: stepMissing.step2RequiredCount === 0,
              },
              {
                num: 3 as const,
                label: '3. Copy & Post',
                short: '3. Copy & Post',
                missingCount: stepMissing.step3RequiredCount,
                done:
                  stepMissing.step3RequiredCount === 0 &&
                  (draft.status === 'listed' ||
                    draft.status === 'sold' ||
                    Boolean(draft.titleDraft.trim() && draft.descriptionDraft.trim())),
              },
            ]
          ).map((s) => {
            const isActive = step === s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num)}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-white text-emerald-900 shadow-xs ring-2 ring-emerald-700/70'
                    : 'text-stone-600 hover:bg-white/60 hover:text-stone-900'
                }`}
              >
                {s.done && !isActive && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700" />}
                <span className="truncate hidden sm:inline">{s.label}</span>
                <span className="truncate sm:hidden">{s.short}</span>
                {s.missingCount > 0 && (
                  <span className="shrink-0 rounded-full bg-amber-100 border border-amber-300 px-1.5 py-0.2 text-[10px] font-bold text-amber-950">
                    {s.missingCount} left
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {/* Surface sign-in / auth issues cleanly INSIDE drawer */}
          {authNotice && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
            >
              <span>{authNotice}</span>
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

          {/* Remotely deleted notice */}
          {remotelyDeleted && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
            >
              <span>This item was removed on another device. Keep a fresh copy in your closet?</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void flushNow({ allowSignInPrompt: true, forceCreate: true })}
                  className="rounded-lg bg-emerald-800 px-3 py-1 font-semibold text-white hover:bg-emerald-900"
                >
                  Re-save Item
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-stone-300 bg-white px-3 py-1 font-semibold text-stone-700"
                >
                  Close
                </button>
              </div>
            </div>
          )}

          {/* Live sync toast from other device */}
          {syncToast && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
              <RefreshCw className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
              <span>{syncToast}</span>
            </div>
          )}

          {/* Save error banner (plain English only) */}
          {saveError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900"
            >
              <span className="inline-flex items-start gap-1.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{saveError}</span>
              </span>
              <button
                type="button"
                onClick={() => void flushNow({ allowSignInPrompt: true })}
                className="rounded-lg bg-rose-800 px-3 py-1 font-semibold text-white hover:bg-rose-900"
              >
                Retry Save
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {actionNotice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
              ✓ {actionNotice}
            </div>
          )}

          {/* Compact 1-Row AI Helper Strip */}
          <div className="rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-700">
                AI Helper for {draft.itemCode}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCopy('item_prompt', buildItemPrompt(draft, settings))}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1 text-xs font-semibold text-stone-800 hover:bg-stone-100"
                >
                  {copiedKey === 'item_prompt' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedKey === 'item_prompt' ? 'Prompt Copied!' : 'Copy Free AI Prompt'}
                </button>
                <button
                  type="button"
                  onClick={handleRunAI}
                  disabled={aiBusy}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-800 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {aiBusy
                    ? 'Inspecting...'
                    : geminiKey
                      ? 'Auto-Fill With AI'
                      : 'Set Up Optional AI Key'}
                </button>
              </div>
            </div>
            {aiNotice && (
              <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                {aiNotice}
              </p>
            )}
          </div>

          {/* ================= STEP 1: PHOTOS & DETAILS ================= */}
          {step === 1 && (
            <div className="space-y-4">
              {/* Explicit 4-Slot Photo Grid (Fixed slots — deleting never shifts other photos!) */}
              <div
                ref={setFieldRef('photoSlot0')}
                tabIndex={-1}
                className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-stone-950">
                      Reference Photos ({filledPhotoCount} of {MAX_PHOTOS} slots used ·{' '}
                      {remainingPhotoSlots} remaining)
                    </h3>
                    <p className="mt-0.5 text-xs text-stone-500">
                      Each slot stays fixed in place and syncs at sharp listing quality (~1080px),
                      so you can download or save them straight to {selectedPlatform} on Step 3.
                      Want 5–16 shots? Snap them in your iPhone Camera app first and add your top 4
                      via Library.
                    </p>
                  </div>

                  {remainingPhotoSlots >= 2 && (
                    <label
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 ${
                        uploadingPhoto ? 'pointer-events-none opacity-50' : 'cursor-pointer'
                      }`}
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>
                        {uploadingSlot === 'multi'
                          ? 'Processing...'
                          : `Fill Empty Slots (up to ${remainingPhotoSlots})`}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={uploadingPhoto}
                        className="hidden"
                        onChange={(e) => void handlePhotoUpload(e)}
                      />
                    </label>
                  )}
                </div>

                {photoNotice && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-950">
                    {photoNotice}
                  </div>
                )}

                {/* 4 Fixed-Position Visual Cards */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {PHOTO_SLOTS.map((slot) => {
                    const src = photoSlots[slot.index];
                    const isNextEmpty = !src && slot.index === firstEmptySlotIdx;
                    const isSlotBusy = uploadingSlot === slot.index;

                    if (src) {
                      return (
                        <div
                          key={slot.field}
                          className="flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-stone-50"
                        >
                          <div className="relative aspect-square bg-stone-100">
                            <img
                              src={src}
                              alt={`${draft.itemCode} ${slot.shortLabel}`}
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute left-1.5 top-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              {slot.shortLabel}
                            </span>
                            {isSlotBusy && (
                              <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-[11px] font-bold text-white">
                                Updating...
                              </div>
                            )}
                          </div>

                          {renderPhotoSlotConflict(slot)}

                          {/* Always-visible touch-friendly controls for iPhone & PC */}
                          <div className="grid grid-cols-2 gap-1 p-1.5 bg-white border-t border-stone-200">
                            {useDesktopCameraModal ? (
                              <>
                                <button
                                  type="button"
                                  disabled={uploadingPhoto}
                                  onClick={() => setCameraModalSlot(slot.index)}
                                  className="inline-flex min-h-[30px] items-center justify-center gap-1 rounded-lg bg-stone-900 px-1.5 py-1 text-[11px] font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                                >
                                  <Camera className="h-3 w-3" />
                                  <span>Snap</span>
                                </button>
                                <label
                                  className={`inline-flex min-h-[30px] items-center justify-center rounded-lg border border-stone-200 bg-stone-50 px-1.5 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-100 ${
                                    uploadingPhoto ? 'pointer-events-none opacity-50' : 'cursor-pointer'
                                  }`}
                                >
                                  <span>File</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    disabled={uploadingPhoto}
                                    className="hidden"
                                    onChange={(e) => void handlePhotoUpload(e, slot.index)}
                                  />
                                </label>
                                <button
                                  type="button"
                                  disabled={uploadingPhoto}
                                  onClick={() => handleRemovePhoto(slot.index)}
                                  className={`${
                                    slot.index > 0 ? 'col-span-1' : 'col-span-2'
                                  } inline-flex min-h-[28px] items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-1.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50`}
                                >
                                  Remove
                                </button>
                                {slot.index > 0 && (
                                  <button
                                    type="button"
                                    disabled={uploadingPhoto}
                                    onClick={() => handleMakeCover(slot.index)}
                                    className="inline-flex min-h-[28px] items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-1.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                                  >
                                    <Star className="h-3 w-3" />
                                    <span>Cover</span>
                                  </button>
                                )}
                              </>
                            ) : (
                              <>
                                <label
                                  className={`inline-flex min-h-[30px] items-center justify-center rounded-lg border border-stone-200 bg-stone-50 px-1.5 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-100 ${
                                    uploadingPhoto ? 'pointer-events-none opacity-50' : 'cursor-pointer'
                                  }`}
                                >
                                  <span>Replace</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    disabled={uploadingPhoto}
                                    className="hidden"
                                    onChange={(e) => void handlePhotoUpload(e, slot.index)}
                                  />
                                </label>
                                <button
                                  type="button"
                                  disabled={uploadingPhoto}
                                  onClick={() => handleRemovePhoto(slot.index)}
                                  className="inline-flex min-h-[30px] items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-1.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                                >
                                  Remove
                                </button>
                                {slot.index > 0 && (
                                  <button
                                    type="button"
                                    disabled={uploadingPhoto}
                                    onClick={() => handleMakeCover(slot.index)}
                                    className="col-span-2 inline-flex min-h-[28px] items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-1.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                                  >
                                    <Star className="h-3 w-3" />
                                    <span>Swap to Cover</span>
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={slot.field}
                        className={`flex flex-col justify-between overflow-hidden rounded-xl border-2 border-dashed text-center ${
                          isNextEmpty
                            ? 'border-emerald-500 bg-emerald-50/35'
                            : 'border-stone-200 bg-stone-50/60'
                        }`}
                      >
                        <div className="space-y-0.5 px-2.5 pt-3 pb-1">
                          <div className="text-[11px] font-bold text-stone-800">
                            Slot {slot.number} of {MAX_PHOTOS}
                          </div>
                          <div className="text-xs font-semibold text-emerald-900">{slot.role}</div>
                          <div className="text-[10px] text-stone-500">
                            {isSlotBusy ? 'Compressing photo...' : slot.tip}
                          </div>
                        </div>

                        {renderPhotoSlotConflict(slot)}

                        <div className="mt-2 grid grid-cols-2 gap-1.5 p-2.5 pt-1">
                          {useDesktopCameraModal ? (
                            <button
                              type="button"
                              disabled={uploadingPhoto}
                              onClick={() => setCameraModalSlot(slot.index)}
                              className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg bg-stone-900 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                            >
                              <Camera className="h-3 w-3" />
                              <span>Snap</span>
                            </button>
                          ) : (
                            <label
                              className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg bg-stone-900 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-stone-800 ${
                                uploadingPhoto ? 'pointer-events-none opacity-50' : 'cursor-pointer'
                              }`}
                            >
                              <Camera className="h-3 w-3" />
                              <span>Snap</span>
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                disabled={uploadingPhoto}
                                className="hidden"
                                onChange={(e) => void handlePhotoUpload(e, slot.index)}
                              />
                            </label>
                          )}
                          <label
                            className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-stone-800 hover:bg-stone-100 ${
                              uploadingPhoto ? 'pointer-events-none opacity-50' : 'cursor-pointer'
                            }`}
                          >
                            <ImagePlus className="h-3 w-3" />
                            <span>{useDesktopCameraModal ? 'File' : 'Library'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploadingPhoto}
                              className="hidden"
                              onChange={(e) => void handlePhotoUpload(e, slot.index)}
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Collapsible 6-Shot Photo Coach Checklist */}
                <div className="border-t border-stone-100 pt-2.5">
                  {renderConflict('photoChecks')}
                  <button
                    type="button"
                    onClick={() => setShowPhotoChecklist((v) => !v)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                      draft.photoChecks.length >= 4
                        ? 'border border-emerald-200 bg-emerald-50/70 text-emerald-900'
                        : 'border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {draft.photoChecks.length >= 4 && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                      )}
                      <span>
                        6-Shot Photo Checklist ({draft.photoChecks.length}/6 done) — track all 6+
                        full-res shots in your iPhone Photos app
                      </span>
                    </span>
                    {showPhotoChecklist ? (
                      <ChevronUp className="h-4 w-4 shrink-0" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0" />
                    )}
                  </button>

                  {showPhotoChecklist && (
                    <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {PHOTO_CHECKLIST.map((shot) => {
                        const checked = draft.photoChecks.includes(shot.id);
                        return (
                          <button
                            key={shot.id}
                            type="button"
                            onClick={() => togglePhotoCheck(shot.id)}
                            className={`flex items-start gap-2 rounded-xl border p-2 text-left transition ${
                              checked
                                ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950'
                                : 'border-stone-200 bg-stone-50/50 text-stone-700 hover:bg-stone-100'
                            }`}
                          >
                            <CheckCircle2
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                checked ? 'text-emerald-700' : 'text-stone-300'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold">{shot.label}</div>
                              <div className="text-[11px] text-stone-500">{shot.tip}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Garment Details */}
              <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
                <h3 className="text-sm font-bold text-stone-950">
                  Garment Details (Only Confirmed Facts — Never Guess)
                </h3>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    {renderConflict('brand')}
                    <label className="block space-y-1">
                      <span className="flex items-center justify-between text-xs font-medium text-stone-700">
                        <span>Brand</span>
                        {!draft.brand.trim() && (
                          <span className="text-[10px] font-semibold text-amber-800">
                            Required to post
                          </span>
                        )}
                      </span>
                      <input
                        ref={setFieldRef('brand')}
                        type="text"
                        maxLength={80}
                        placeholder="e.g. Madewell, Everlane, Patagonia"
                        value={draft.brand}
                        {...fieldFocusProps('brand')}
                        onChange={(e) => updateFields({ brand: e.target.value }, 'debounced')}
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="space-y-1">
                    {renderConflict('category')}
                    <label className="block space-y-1">
                      <span className="flex items-center justify-between text-xs font-medium text-stone-700">
                        <span>Category / Style</span>
                        {!draft.category.trim() && (
                          <span className="text-[10px] font-semibold text-amber-800">
                            Required to post
                          </span>
                        )}
                      </span>
                      <input
                        ref={setFieldRef('category')}
                        type="text"
                        maxLength={80}
                        placeholder="e.g. Crewneck Sweater, High-Rise Jeans"
                        value={draft.category}
                        {...fieldFocusProps('category')}
                        onChange={(e) => updateFields({ category: e.target.value }, 'debounced')}
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="space-y-1">
                    {renderConflict('size')}
                    <label className="block space-y-1">
                      <span className="flex items-center justify-between text-xs font-medium text-stone-700">
                        <span>Tag Size</span>
                        {!draft.size.trim() && (
                          <span className="text-[10px] font-semibold text-amber-800">
                            Required to post
                          </span>
                        )}
                      </span>
                      <input
                        ref={setFieldRef('size')}
                        type="text"
                        maxLength={40}
                        placeholder="e.g. M, 28, Women's 8"
                        value={draft.size}
                        {...fieldFocusProps('size')}
                        onChange={(e) => updateFields({ size: e.target.value }, 'debounced')}
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="space-y-1">
                    {renderConflict('color')}
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-stone-700">Color / Pattern</span>
                      <input
                        ref={setFieldRef('color')}
                        type="text"
                        maxLength={60}
                        placeholder="e.g. Oatmeal Heather, Navy Floral"
                        value={draft.color}
                        {...fieldFocusProps('color')}
                        onChange={(e) => updateFields({ color: e.target.value }, 'debounced')}
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="space-y-1">
                    {renderConflict('material')}
                    <label className="block space-y-1">
                      <span className="flex items-center justify-between text-xs font-medium text-stone-700">
                        <span>Fabric / Care Tag</span>
                        <span className="text-[10px] text-stone-400">Value booster</span>
                      </span>
                      <input
                        ref={setFieldRef('material')}
                        type="text"
                        maxLength={120}
                        placeholder="e.g. 100% Cashmere, 98% Cotton"
                        value={draft.material}
                        {...fieldFocusProps('material')}
                        onChange={(e) => updateFields({ material: e.target.value }, 'debounced')}
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="space-y-1">
                    {renderConflict('condition')}
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-stone-700">Condition Tier</span>
                      <select
                        ref={setFieldRef('condition')}
                        value={draft.condition}
                        onChange={(e) =>
                          updateFields({ condition: e.target.value as ConditionTier }, 'immediate')
                        }
                        className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                      >
                        {CONDITIONS.map((c) => (
                          <option key={c} value={c}>
                            {c === 'NWT'
                              ? 'NWT (New With Tags)'
                              : c === 'NWOT'
                                ? 'NWOT (New Without Tags)'
                                : c === 'EUC'
                                  ? 'EUC (Excellent Used)'
                                  : c === 'GUC'
                                    ? 'GUC (Good Used)'
                                    : 'Fair (Visible Wear / Flaw)'}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>

                <div className="space-y-1">
                  {renderConflict('flawsNoted')}
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-stone-700">
                      Honest Flaw Notes (if any)
                    </span>
                    <input
                      ref={setFieldRef('flawsNoted')}
                      type="text"
                      maxLength={400}
                      placeholder="e.g. Light pilling near cuffs; tiny faint spot on hem (leave blank if clean)"
                      value={draft.flawsNoted}
                      {...fieldFocusProps('flawsNoted')}
                      onChange={(e) => updateFields({ flawsNoted: e.target.value }, 'debounced')}
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                    />
                  </label>
                </div>

                {/* Flat-Lay Measurements Helper */}
                <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                  {renderConflict('measurements')}
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-950">
                    <Ruler className="h-3.5 w-3.5" />
                    <span>
                      Quick Flat-Lay Measurements (lay flat, seam-to-seam, unstretched)
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {measurementHints.map((h) => (
                      <span
                        key={h}
                        className="rounded-md border border-amber-200 bg-white px-2 py-0.5 text-[11px] text-stone-700"
                      >
                        {h}
                      </span>
                    ))}
                  </div>
                  <textarea
                    ref={setFieldRef('measurements')}
                    rows={2}
                    maxLength={400}
                    placeholder='e.g. Pit to pit: 19", Length: 24"'
                    value={draft.measurements}
                    {...fieldFocusProps('measurements')}
                    onChange={(e) => updateFields({ measurements: e.target.value }, 'debounced')}
                    className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                {/* Private Notes */}
                <div className="space-y-1">
                  {renderConflict('notes')}
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-stone-600">
                      Private Notes (never shown to buyers)
                    </span>
                    <textarea
                      ref={setFieldRef('notes')}
                      rows={2}
                      maxLength={1000}
                      placeholder="e.g. Stored in hall closet bin #2; check zipper before shipping"
                      value={draft.notes}
                      {...fieldFocusProps('notes')}
                      onChange={(e) => updateFields({ notes: e.target.value }, 'debounced')}
                      className="w-full rounded-xl border border-stone-200 bg-stone-50/60 px-3 py-2 text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* ================= STEP 2: PRICE & PROFIT ================= */}
          {step === 2 && (
            <div className="space-y-4">
              {/* Sold Item Box when status === 'sold' */}
              {draft.status === 'sold' && (
                <div className="rounded-2xl border-2 border-emerald-600/80 bg-emerald-50/60 p-4 space-y-3">
                  <div className="text-sm font-bold text-emerald-950">
                    🎉 Sold Item Record
                  </div>
                  {renderConflict('soldPrice')}
                  <label className="block space-y-1 max-w-xs">
                    <span className="text-xs font-semibold text-emerald-900">
                      Final Sold Price ($)
                    </span>
                    <input
                      ref={setFieldRef('soldPrice')}
                      type="number"
                      min={0}
                      placeholder="Enter final sale price"
                      value={draft.soldPrice || ''}
                      {...fieldFocusProps('soldPrice')}
                      onChange={(e) =>
                        updateFields({ soldPrice: clampNonNegative(Number(e.target.value)) }, 'debounced')
                      }
                      className="w-full rounded-xl border border-emerald-400 bg-white px-3 py-2 text-sm font-bold text-emerald-950"
                    />
                  </label>
                  {draft.crossListPlatform && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-950">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <span>
                        Reminder: Delete your cross-listed copy on{' '}
                        <strong>{draft.crossListPlatform}</strong> right away so it can't sell twice!
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-4">
                <h3 className="text-sm font-bold text-stone-950">
                  Platform Routing &amp; Take-Home Calculator
                </h3>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    {renderConflict('assignedPlatform')}
                    <label className="block space-y-1">
                      <span className="flex items-center justify-between text-xs font-semibold text-stone-800">
                        <span>Assigned Platform (Best Single Fit)</span>
                        {!draft.assignedPlatform && (
                          <span className="text-[10px] font-semibold text-amber-800">Required</span>
                        )}
                      </span>
                      <select
                        ref={setFieldRef('assignedPlatform')}
                        value={draft.assignedPlatform}
                        onChange={(e) =>
                          updateFields({ assignedPlatform: e.target.value }, 'immediate')
                        }
                        className="w-full rounded-xl border-2 border-emerald-600/70 bg-white px-3 py-2 text-sm font-semibold"
                      >
                        <option value="">Choose platform...</option>
                        {assignedPlatformChoices.map((p) => {
                          const isOrphan = activePlatforms.length > 0 && !activePlatforms.includes(p);
                          return (
                            <option key={p} value={p}>
                              {isOrphan ? `${p} (Previously selected)` : p}
                            </option>
                          );
                        })}
                      </select>
                    </label>
                  </div>

                  <div className="space-y-1">
                    {renderConflict('crossListPlatform')}
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-stone-600">
                        Cross-List (Optional — high-value only)
                      </span>
                      <select
                        ref={setFieldRef('crossListPlatform')}
                        value={draft.crossListPlatform}
                        onChange={(e) => {
                          const nextCross = e.target.value;
                          updateFields({ crossListPlatform: nextCross }, 'immediate');
                          if (nextCross && draftRef.current.status === 'listed') {
                            setStep3Target('crosslist');
                          } else if (!nextCross) {
                            setStep3Target('primary');
                          }
                        }}
                        className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">None (keep life simple!)</option>
                        {crossListChoices.map((p) => {
                          const isOrphan = activePlatforms.length > 0 && !activePlatforms.includes(p);
                          return (
                            <option key={p} value={p}>
                              {isOrphan ? `${p} (Previously selected)` : p}
                            </option>
                          );
                        })}
                      </select>
                    </label>
                    {draft.crossListPlatform && (
                      <button
                        type="button"
                        onClick={() => {
                          setStep3Target('crosslist');
                          setStep(3);
                        }}
                        className="mt-1 inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-900 hover:bg-teal-100"
                      >
                        <span>Go Post on {draft.crossListPlatform}</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* 3 Price Bands + Private Floor */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="space-y-1">
                    {renderConflict('quickPrice')}
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-stone-600">Quick Sale ($)</span>
                      <input
                        ref={setFieldRef('quickPrice')}
                        type="number"
                        min={0}
                        value={draft.quickPrice || ''}
                        {...fieldFocusProps('quickPrice')}
                        onChange={(e) =>
                          updateFields(
                            { quickPrice: clampNonNegative(Number(e.target.value)) },
                            'debounced'
                          )
                        }
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-semibold"
                      />
                    </label>
                  </div>

                  <div className="space-y-1">
                    {renderConflict('targetPrice')}
                    <label className="block space-y-1">
                      <span className="text-xs font-bold text-emerald-900">Asking Price ($)</span>
                      <input
                        ref={setFieldRef('targetPrice')}
                        type="number"
                        min={0}
                        placeholder="Required"
                        value={draft.targetPrice || ''}
                        {...fieldFocusProps('targetPrice')}
                        onChange={(e) => {
                          const nextTarget = clampNonNegative(Number(e.target.value));
                          updateFields(
                            {
                              targetPrice: nextTarget,
                              ...(prevStatusBeforePriced(draftRef.current.status) && nextTarget > 0
                                ? { status: 'priced' as ItemStatus }
                                : {}),
                            },
                            'debounced'
                          );
                        }}
                        className="w-full rounded-xl border-2 border-emerald-700 bg-emerald-50/40 px-3 py-2 text-sm font-bold text-emerald-950"
                      />
                    </label>
                  </div>

                  <div className="space-y-1">
                    {renderConflict('aimHighPrice')}
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-stone-600">Aim High ($)</span>
                      <input
                        ref={setFieldRef('aimHighPrice')}
                        type="number"
                        min={0}
                        value={draft.aimHighPrice || ''}
                        {...fieldFocusProps('aimHighPrice')}
                        onChange={(e) =>
                          updateFields(
                            { aimHighPrice: clampNonNegative(Number(e.target.value)) },
                            'debounced'
                          )
                        }
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-semibold"
                      />
                    </label>
                  </div>

                  <div className="space-y-1">
                    {renderConflict('floorPrice')}
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-amber-900">
                        Private Floor ($)
                      </span>
                      <input
                        ref={setFieldRef('floorPrice')}
                        type="number"
                        min={0}
                        placeholder="Min OK"
                        value={draft.floorPrice || ''}
                        {...fieldFocusProps('floorPrice')}
                        onChange={(e) =>
                          updateFields(
                            { floorPrice: clampNonNegative(Number(e.target.value)) },
                            'debounced'
                          )
                        }
                        className="w-full rounded-xl border border-amber-400 bg-amber-50/40 px-3 py-2 text-sm font-semibold text-amber-950"
                      />
                    </label>
                  </div>
                </div>

                {floorExceedsTarget && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <span>
                      Your private floor price (<strong>${draft.floorPrice}</strong>) is higher than
                      your asking price (<strong>${draft.targetPrice}</strong>). Lower your floor or
                      raise your asking price so offer math stays helpful.
                    </span>
                  </div>
                )}

                {/* Live Take-Home Summary Box */}
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5 sm:grid-cols-3">
                  <div>
                    <div className="text-[11px] font-medium text-stone-500">
                      Est. Fees ({selectedPlatform})
                    </div>
                    <div className="text-lg font-bold text-stone-800">
                      ${feeMath.fees.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-emerald-800">
                      Est. Take-Home @ Asking
                    </div>
                    <div className="text-lg font-bold text-emerald-800">
                      ${feeMath.net.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-amber-900">
                      Take-Home @ Floor Price
                    </div>
                    <div className="text-lg font-bold text-amber-900">
                      {draft.floorPrice > 0 ? `$${floorMath.net.toFixed(2)}` : '—'}
                    </div>
                  </div>
                  <div className="sm:col-span-3 text-xs text-stone-500">{feeMath.note}</div>
                </div>

                {draft.targetPrice > 0 && feeMath.net < 10 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                    <strong>Bundle tip:</strong> Because net take-home is under $10, consider
                    grouping this with 1–2 other similar-size basics so shipping doesn't eat your
                    profit!
                  </div>
                )}

                {/* Shipping Weight & Packaging (Secondary) */}
                <div className="grid grid-cols-1 gap-3 border-t border-stone-100 pt-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    {renderConflict('packageType')}
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-stone-600">Packaging Type</span>
                      <select
                        ref={setFieldRef('packageType')}
                        value={draft.packageType}
                        onChange={(e) =>
                          updateFields({ packageType: e.target.value }, 'immediate')
                        }
                        className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="Poly Mailer">Poly Mailer (tops, dresses, jeans)</option>
                        <option value="Cardboard Box">Cardboard Box (shoes, coats, bags)</option>
                        <option value="Local Pickup">Local Pickup (no shipping)</option>
                      </select>
                    </label>
                  </div>
                  <div className="space-y-1">
                    {renderConflict('estWeightOz')}
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-stone-600">
                        Est. Weight (oz — round up!)
                      </span>
                      <input
                        ref={setFieldRef('estWeightOz')}
                        type="number"
                        min={0}
                        placeholder="e.g. 12 for top, 24 for jeans"
                        value={draft.estWeightOz || ''}
                        {...fieldFocusProps('estWeightOz')}
                        onChange={(e) =>
                          updateFields(
                            { estWeightOz: clampNonNegative(Number(e.target.value)) },
                            'debounced'
                          )
                        }
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= STEP 3: COPY & POST ================= */}
          {step === 3 && (
            <div className="space-y-4">
              {/* Cross-list delist warning if marked sold */}
              {draft.status === 'sold' && draft.crossListPlatform && (
                <div className="flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-semibold text-amber-950">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <span>
                    Sold item reminder: Delete your cross-listed copy on{' '}
                    <strong>{draft.crossListPlatform}</strong> right away so it can't sell twice!
                  </span>
                </div>
              )}

              {/* Interactive Check Before Posting Box */}
              {stepMissing.all.length > 0 ? (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wide text-amber-950">
                    Check Before Posting — Tap Any Item to Fix
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {stepMissing.all.map((target) => (
                      <button
                        key={`${target.step}-${target.field}`}
                        type="button"
                        onClick={() => jumpToField(target)}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                          target.required
                            ? 'border border-amber-400 bg-white text-amber-950 hover:bg-amber-100'
                            : 'border border-amber-200 bg-amber-100/70 text-amber-900 hover:bg-amber-100'
                        }`}
                      >
                        <span>{target.label}</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>All listing details checked — ready to copy &amp; paste!</span>
                </div>
              )}

              {/* Step 3 Platform Switcher when Cross-List is enabled (e.g. Primary: Poshmark + Cross-List: Vinted) */}
              {hasCrossList && (
                <div className="rounded-2xl border border-stone-200 bg-white p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-stone-800">
                      Choose which platform you&apos;re posting to right now:
                    </span>
                    <span className="text-[11px] text-stone-500">
                      Switch anytime — both stay saved
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setStep3Target('primary')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                        effectiveStep3Target === 'primary'
                          ? 'bg-emerald-800 text-white shadow-xs'
                          : 'border border-stone-300 bg-stone-50 text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      <span>Primary · {selectedPlatform}</span>
                      {draft.status === 'listed' && (
                        <span
                          className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                            effectiveStep3Target === 'primary'
                              ? 'bg-white/20 text-white'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          Listed ✓
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep3Target('crosslist')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                        effectiveStep3Target === 'crosslist'
                          ? 'bg-teal-700 text-white shadow-xs'
                          : 'border border-teal-300 bg-teal-50/70 text-teal-950 hover:bg-teal-100'
                      }`}
                    >
                      <span>Cross-List · {draft.crossListPlatform}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* PC 1-Click Poshmark Chrome Helper Banner (when posting to Poshmark on PC/Mac) */}
              {useDesktopCameraModal && postingPlatform.toLowerCase().includes('poshmark') && (
                extensionVersion ? (
                  <div className="rounded-2xl border-2 border-emerald-700/80 bg-emerald-50/70 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                          <Puzzle className="h-4 w-4 text-emerald-700" />
                          <span>Fastest PC Option · Poshmark Chrome Helper Ready</span>
                        </div>
                        <p className="text-xs text-emerald-900">
                          Sends your {filledPhotoEntries.length} photo
                          {filledPhotoEntries.length === 1 ? '' : 's'}, title, description, brand,
                          and asking price straight into Poshmark.com—then lets you review and click{' '}
                          <strong>List</strong> yourself.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={sendingToPoshmark}
                        onClick={() => void handleSendToPoshmarkExtension()}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-emerald-900 disabled:opacity-50"
                      >
                        <Puzzle className="h-4 w-4" />
                        <span>
                          {sendingToPoshmark
                            ? 'Opening Poshmark...'
                            : 'Send Photos & Text to Poshmark →'}
                        </span>
                      </button>
                    </div>
                    {photoExportNotice && photoExportNotice.startsWith('Sent to Poshmark') && (
                      <div className="rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-medium text-emerald-950">
                        ✓ {photoExportNotice}
                      </div>
                    )}
                  </div>
                ) : (
                  <PoshmarkExtensionCard usesPoshmark compact />
                )
              )}

              {/* PC 1-Click Vinted Chrome Helper Banner (when posting to Vinted on PC/Mac) */}
              {useDesktopCameraModal && postingPlatform.toLowerCase().includes('vinted') && (
                vintedExtensionVersion ? (
                  <div className="rounded-2xl border-2 border-teal-700/80 bg-teal-50/70 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-950">
                          <Puzzle className="h-4 w-4 text-teal-700" />
                          <span>Fastest PC Option · Vinted Chrome Helper Ready</span>
                        </div>
                        <p className="text-xs text-teal-900">
                          Sends your {filledPhotoEntries.length} photo
                          {filledPhotoEntries.length === 1 ? '' : 's'}, title, description, and
                          asking price straight into Vinted—then lets you pick your dropdowns and
                          click <strong>Upload</strong> yourself.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={sendingToVinted}
                        onClick={() => void handleSendToVintedExtension()}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-50"
                      >
                        <Puzzle className="h-4 w-4" />
                        <span>
                          {sendingToVinted
                            ? 'Opening Vinted...'
                            : 'Send Photos & Text to Vinted →'}
                        </span>
                      </button>
                    </div>
                    {photoExportNotice && photoExportNotice.startsWith('Sent to Vinted') && (
                      <div className="rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-medium text-teal-950">
                        ✓ {photoExportNotice}
                      </div>
                    )}
                  </div>
                ) : (
                  <VintedExtensionCard usesVinted compact />
                )
              )}

              {/* 1. Photos to Upload to Poshmark / Vinted / eBay / Selling App */}
              <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-stone-950">
                      1. Photos to Upload to {postingPlatform} ({filledPhotoEntries.length} ready)
                    </h3>
                    <p className="mt-0.5 text-xs text-stone-500">
                      {!useDesktopCameraModal && supportsPhotoShare
                        ? `Tap "Save / Share to iPhone" → choose "Save Images" so they sit at the top of your iPhone Photos, then pick them in the ${postingPlatform} app.`
                        : `Click "Download All Photos" to save them into your Downloads folder, then open ${postingPlatform} and drag them straight onto your listing.`}
                    </p>
                  </div>

                  {platformCreateUrl && (
                    <a
                      href={platformCreateUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-100"
                    >
                      <span>Open {postingPlatform}</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                {filledPhotoEntries.length > 0 ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      {!useDesktopCameraModal && supportsPhotoShare ? (
                        <>
                          <button
                            type="button"
                            disabled={exportingPhotos}
                            onClick={() => void handleSharePhotos()}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                          >
                            <Share className="h-4 w-4" />
                            <span>
                              {exportingPhotos
                                ? 'Preparing...'
                                : `Save / Share ${filledPhotoEntries.length} Photo${filledPhotoEntries.length === 1 ? '' : 's'} to iPhone`}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={exportingPhotos}
                            onClick={() => void handleDownloadAllPhotos()}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Download Files</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={exportingPhotos}
                            onClick={() => void handleDownloadAllPhotos()}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                          >
                            <Download className="h-4 w-4" />
                            <span>
                              {exportingPhotos
                                ? 'Downloading...'
                                : `Download All ${filledPhotoEntries.length} Photo${filledPhotoEntries.length === 1 ? '' : 's'}`}
                            </span>
                          </button>
                          {supportsPhotoShare && (
                            <button
                              type="button"
                              disabled={exportingPhotos}
                              onClick={() => void handleSharePhotos()}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                            >
                              <Share className="h-3.5 w-3.5" />
                              <span>Share</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    {photoExportNotice && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-950">
                        ✓ {photoExportNotice}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {filledPhotoEntries.map((entry) => (
                        <div
                          key={entry.slotIndex}
                          className="overflow-hidden rounded-xl border border-stone-200 bg-stone-50"
                        >
                          <div className="relative aspect-square bg-stone-100">
                            <img
                              src={entry.dataUrl}
                              alt={`${draft.itemCode} ${entry.label}`}
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute left-1.5 top-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              {entry.label}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDownloadOnePhoto(entry.dataUrl, entry.filename)}
                            className="flex w-full items-center justify-center gap-1 border-t border-stone-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
                          >
                            <Download className="h-3 w-3" />
                            <span>Save JPG</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-3 py-2.5 text-xs text-stone-600">
                    <span>
                      No photos synced in this item yet—you can add up to 4 on Step 1, or pick
                      photos directly from your iPhone Photos when posting.
                    </span>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="shrink-0 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-800 hover:bg-stone-100"
                    >
                      Add Photos on Step 1
                    </button>
                  </div>
                )}
              </div>

              {/* 2. Ready-to-Paste Listing Text Card */}
              <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-stone-950">
                      2. Copy &amp; Paste Into {postingPlatform}
                    </h3>
                    <p className="text-xs text-stone-500">
                      {platformInfo?.appTip ||
                        'Copy each block below and paste straight into your selling app.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleGenerateLocalDraft(false)}
                    className="min-h-[38px] rounded-xl border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100"
                  >
                    Build From My Details
                  </button>
                </div>

                {/* Title Block */}
                <div className="space-y-1.5">
                  {renderConflict('titleDraft')}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        isOverTitleLimit ? 'text-rose-700' : 'text-stone-700'
                      }`}
                    >
                      Title ({draft.titleDraft.length}/{titleLimit} chars
                      {isOverTitleLimit ? ` — ${draft.titleDraft.length - titleLimit} over limit` : ''})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy('title', draft.titleDraft)}
                      disabled={!draft.titleDraft}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-40"
                    >
                      {copiedKey === 'title' ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                      {copiedKey === 'title' ? 'Copied Title!' : '1-Tap Copy Title'}
                    </button>
                  </div>
                  <input
                    ref={setFieldRef('titleDraft')}
                    type="text"
                    maxLength={140}
                    placeholder="Brand + Style + Material + Color + Size"
                    value={draft.titleDraft}
                    {...fieldFocusProps('titleDraft')}
                    onChange={(e) => updateFields({ titleDraft: e.target.value }, 'debounced')}
                    className={`w-full rounded-xl border px-3 py-2.5 text-sm font-medium focus:outline-none ${
                      isOverTitleLimit
                        ? 'border-rose-400 bg-rose-50/40 focus:border-rose-600'
                        : 'border-stone-300 focus:border-emerald-700'
                    }`}
                  />
                </div>

                {/* Description Block */}
                <div className="space-y-1.5">
                  {renderConflict('descriptionDraft')}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-stone-700">Description</span>
                    <button
                      type="button"
                      onClick={() => handleCopy('desc', draft.descriptionDraft)}
                      disabled={!draft.descriptionDraft}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-40"
                    >
                      {copiedKey === 'desc' ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                      {copiedKey === 'desc' ? 'Copied Description!' : '1-Tap Copy Description'}
                    </button>
                  </div>
                  <textarea
                    ref={setFieldRef('descriptionDraft')}
                    rows={7}
                    maxLength={4000}
                    placeholder="Clean bullet details, honest condition notes, and flat-lay measurements..."
                    value={draft.descriptionDraft}
                    {...fieldFocusProps('descriptionDraft')}
                    onChange={(e) =>
                      updateFields({ descriptionDraft: e.target.value }, 'debounced')
                    }
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm leading-relaxed focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                {/* Keywords / Tags Block */}
                <div className="space-y-1.5">
                  {renderConflict('tagsDraft')}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-stone-700">
                      Keywords / Style Tags
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy('tags', draft.tagsDraft)}
                      disabled={!draft.tagsDraft}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-40"
                    >
                      {copiedKey === 'tags' ? (
                        <Check className="h-4 w-4 text-emerald-700" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                      {copiedKey === 'tags' ? 'Copied Tags!' : '1-Tap Copy Tags'}
                    </button>
                  </div>
                  <input
                    ref={setFieldRef('tagsDraft')}
                    type="text"
                    maxLength={400}
                    placeholder="e.g. cashmere, minimalist, quiet luxury, workwear, fall sweater"
                    value={draft.tagsDraft}
                    {...fieldFocusProps('tagsDraft')}
                    onChange={(e) => updateFields({ tagsDraft: e.target.value }, 'debounced')}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3 text-xs text-stone-500">
                  <span>
                    Nothing ever posts automatically — once you paste and post in{' '}
                    <strong>{postingPlatform}</strong>,{' '}
                    {draft.status === 'listed'
                      ? 'your listing is tracked as live!'
                      : 'tap Mark Listed Live ✓ below!'}
                  </span>
                  {!hasCrossList && (
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="font-semibold text-teal-800 underline hover:text-teal-950"
                    >
                      + Add Cross-List Platform (Step 2)
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Bottom Action Bar (Never slams drawer shut unexpectedly!) */}
        <div className="safe-pb border-t border-stone-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : 1))}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleDeleteClick()}
                  disabled={deleting}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{deleting ? 'Deleting...' : 'Delete'}</span>
                </button>
              )}

              {missingSummaryText && (
                <span className="hidden sm:inline truncate rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900">
                  {missingSummaryText}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {step === 1 && (
                <button
                  type="button"
                  onClick={() => {
                    if (isSignedInRef.current && dirtyFieldsRef.current.size > 0) {
                      void flushNow();
                    }
                    setStep(2);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-900"
                >
                  <span>Next: Price &amp; Profit</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}

              {step === 2 && (
                <button
                  type="button"
                  onClick={() => {
                    if (!draftRef.current.titleDraft.trim() || !draftRef.current.descriptionDraft.trim()) {
                      handleGenerateLocalDraft(true);
                    } else {
                      if (isSignedInRef.current && dirtyFieldsRef.current.size > 0) {
                        void flushNow();
                      }
                      setStep(3);
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-900"
                >
                  <span>Build &amp; Preview Listing</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}

              {step === 3 &&
                (draft.status !== 'listed' && draft.status !== 'sold' ? (
                  <button
                    type="button"
                    onClick={handleMarkListedLive}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-900"
                  >
                    <Check className="h-4 w-4" />
                    <span>Mark Listed Live ✓</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void requestGuardedAction('close')}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-stone-800"
                  >
                    <Check className="h-4 w-4" />
                    <span>Done · Back to Closet</span>
                  </button>
                ))}
            </div>
          </div>
        </div>

        {/* Unsaved-Changes Navigation Guard Modal */}
        {pendingGuardAction && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="unsaved-guard-title"
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
          >
            <div className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-5 shadow-xl space-y-4">
              <div className="space-y-1">
                <h3 id="unsaved-guard-title" className="text-base font-bold text-stone-950">
                  You have unsaved edits
                </h3>
                <p className="text-xs text-stone-600 leading-relaxed">
                  {!isSignedIn
                    ? 'Sign in with Google first to save and sync your changes across your iPhone and PC, or discard them to leave.'
                    : 'Your latest edits have not finished syncing yet. Save & sync first so nothing gets lost?'}
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => void handleGuardSaveAndProceed()}
                  className="min-h-[44px] w-full rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900"
                >
                  Save &amp; Sync First
                </button>
                <button
                  type="button"
                  onClick={() => setPendingGuardAction(null)}
                  className="min-h-[40px] w-full rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                >
                  Keep Editing
                </button>
                <button
                  type="button"
                  onClick={handleGuardDiscard}
                  className="min-h-[40px] w-full rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                >
                  Discard Edits
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Live PC Webcam Capture Modal */}
        {cameraModalSlot !== null && (
          <CameraCaptureModal
            slot={PHOTO_SLOTS[cameraModalSlot]}
            onCapture={async (file) => {
              const targetSlot = cameraModalSlot;
              setCameraModalSlot(null);
              await processPhotoFiles([file], targetSlot);
            }}
            onPickFileInstead={async (file) => {
              const targetSlot = cameraModalSlot;
              setCameraModalSlot(null);
              await processPhotoFiles([file], targetSlot);
            }}
            onClose={() => setCameraModalSlot(null)}
          />
        )}
      </div>
    </div>
  );
};
