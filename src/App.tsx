import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowRight,
  Check,
  CloudOff,
  Download,
  ExternalLink,
  Layers,
  LogIn,
  LogOut,
  MessageSquareHeart,
  Monitor,
  Package,
  Plus,
  Shirt,
  Smartphone,
  Sparkles,
  Store,
} from 'lucide-react';
import {
  auth,
  db,
  getFriendlyErrorMessage,
  getStandaloneSignInUrl,
  handleFirestoreError,
  isEmbeddedPreview,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  DEFAULT_SETTINGS,
  EDITABLE_ITEM_FIELD_LABELS,
  MAX_PHOTOS,
  PHOTO_SLOT_FIELDS,
  STATUS_META,
  type ActiveNavTab,
  type ClosetItem,
  type ClosetSettings,
  type ItemStatus,
  type SaveState,
  type WorkspaceTab,
} from './types';
import {
  calculatePlatformFees,
  countFilledPhotos,
  exportItemsToCsv,
  findBundleCandidates,
  getActivePlatforms,
  getCoverPhoto,
  getNextItemCode,
  getPhotoSlots,
  getStepMissingFields,
  sanitizeItemPatch,
  sanitizeSettingsPatch,
} from './lib/resaleHelpers';
import { getSavedGeminiKey } from './lib/geminiClient';
import { ItemDrawer, type ItemWriteResult } from './components/ItemDrawer';
import { PlatformsPanel } from './components/PlatformsPanel';
import { PromptsAndAIPanel } from './components/PromptsAndAIPanel';
import { OffersAndShippingPanel } from './components/OffersAndShippingPanel';
import { NarratedCoachBar } from './components/NarratedCoachBar';

const DEMO_DISCLAIMER_NOTE =
  'Example item — sign in with Google and tap "+ Add Item" to save your real closet!';

const DEMO_SAMPLE_ITEM: ClosetItem = {
  id: 'demo-preview',
  ownerId: '',
  itemCode: 'ITEM-001',
  status: 'listing_ready',
  brand: 'Everlane',
  category: 'Cashmere Crewneck Sweater',
  size: 'M',
  color: 'Oatmeal Heather',
  material: '100% Grade-A Cashmere',
  condition: 'EUC',
  flawsNoted: '',
  measurements: 'Pit to pit: 19.5", Length: 24"',
  assignedPlatform: 'Poshmark',
  crossListPlatform: '',
  quickPrice: 38,
  targetPrice: 48,
  aimHighPrice: 58,
  floorPrice: 38,
  soldPrice: 0,
  titleDraft: 'Everlane 100% Cashmere Crewneck Sweater Oatmeal Heather Size M',
  descriptionDraft:
    'Soft, classic oatmeal heather crewneck sweater in excellent pre-loved condition.\n\nDetails:\n• Brand: Everlane\n• Size: M\n• Color: Oatmeal Heather\n• Material: 100% Grade-A Cashmere\n• Condition: EUC (no flaws noted)\n\nApproximate Flat-Lay Measurements:\n• Pit to pit: 19.5"\n• Length: 24"',
  tagsDraft: 'cashmere, everlane, minimalist, neutral sweater, quiet luxury, fall staple',
  packageType: 'Poly Mailer',
  estWeightOz: 11,
  photoChecks: ['front', 'back', 'brand_tag', 'care_tag'],
  photoThumbnails: [],
  photoSlot0: '',
  photoSlot1: '',
  photoSlot2: '',
  photoSlot3: '',
  notes: DEMO_DISCLAIMER_NOTE,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

function normalizeLoadedTab(rawTab: WorkspaceTab | undefined): ActiveNavTab {
  if (rawTab === 'platforms' || rawTab === 'offers' || rawTab === 'prompts') {
    return rawTab;
  }
  // Map legacy 'guide' or anything else cleanly to 'closet'
  return 'closet';
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [showOpenInBrowser, setShowOpenInBrowser] = useState(false);

  const [tab, setTab] = useState<ActiveNavTab>('closet');
  const [autoExpandKeySetup, setAutoExpandKeySetup] = useState(false);
  const [statusFilter, setStatusFilter] = useState<ItemStatus | 'all'>('all');
  const [items, setItems] = useState<ClosetItem[]>([]);
  const [settings, setSettings] = useState<ClosetSettings>({
    ...DEFAULT_SETTINGS,
    ownerId: '',
    updatedAt: '',
  });

  // Live item identity (replaces stale snapshot editingItem!)
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [unsavedDraftItem, setUnsavedDraftItem] = useState<ClosetItem | null>(null);
  const [drawerSessionKey, setDrawerSessionKey] = useState<string | null>(null);
  const [drawerInitialStep, setDrawerInitialStep] = useState<1 | 2 | 3>(1);
  const [drawerSaveState, setDrawerSaveState] = useState<SaveState>('saved');

  const [geminiKey, setGeminiKey] = useState<string>(() => getSavedGeminiKey());
  const [appError, setAppError] = useState('');
  const [starterPairBusy, setStarterPairBusy] = useState(false);

  const itemsRef = useRef<ClosetItem[]>(items);
  itemsRef.current = items;
  const legacyPhotoItemIdsRef = useRef<Set<string>>(new Set());
  const drawerOpenRef = useRef(false);
  drawerOpenRef.current = Boolean(editingItemId || unsavedDraftItem);
  const resumeRestoredRef = useRef(false);
  const authNoticeRef = useRef(authNotice);
  authNoticeRef.current = authNotice;

  // Auth listener + auth-gated Firestore listeners (never read Firestore when signed out!)
  useEffect(() => {
    let unsubItems: (() => void) | null = null;
    let unsubSettings: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      unsubItems?.();
      unsubSettings?.();
      unsubItems = null;
      unsubSettings = null;
      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser) {
        setItems([]);
        legacyPhotoItemIdsRef.current = new Set();
        setSettings({ ...DEFAULT_SETTINGS, ownerId: '', updatedAt: '' });
        resumeRestoredRef.current = false;
        // Close any open drawer cleanly on sign-out so no stale account data lingers
        setEditingItemId(null);
        setUnsavedDraftItem(null);
        setDrawerSessionKey(null);
        setDrawerSaveState('signed_out');
        return;
      }

      setAuthNotice('');
      setShowOpenInBrowser(false);
      setAppError('');

      const settingsRef = doc(db, 'closetSettings', currentUser.uid);
      unsubSettings = onSnapshot(
        settingsRef,
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as Partial<ClosetSettings>;
            const merged: ClosetSettings = {
              ...DEFAULT_SETTINGS,
              ...data,
              ownerId: currentUser.uid,
              updatedAt: data.updatedAt || new Date().toISOString(),
            };
            setSettings(merged);
            // Only restore lastTab on initial load AND never while a drawer is open!
            if (!resumeRestoredRef.current) {
              resumeRestoredRef.current = true;
              if (!drawerOpenRef.current && merged.lastTab) {
                setTab(normalizeLoadedTab(merged.lastTab));
              }
            }
          } else {
            resumeRestoredRef.current = true;
            setSettings({
              ...DEFAULT_SETTINGS,
              ownerId: currentUser.uid,
              displayName: currentUser.displayName?.split(' ')[0] || '',
              updatedAt: new Date().toISOString(),
            });
          }
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, `closetSettings/${currentUser.uid}`);
          } catch (wrapped) {
            setAppError(getFriendlyErrorMessage(wrapped));
          }
        }
      );

      const itemsQuery = query(
        collection(db, 'closetItems'),
        where('ownerId', '==', currentUser.uid)
      );
      unsubItems = onSnapshot(
        itemsQuery,
        (snap) => {
          const legacyIds = new Set<string>();
          const loaded: ClosetItem[] = snap.docs
            .map((d) => {
              const raw = d.data() as Partial<ClosetItem>;
              const hasExplicitSlots =
                raw.photoSlot0 !== undefined ||
                raw.photoSlot1 !== undefined ||
                raw.photoSlot2 !== undefined ||
                raw.photoSlot3 !== undefined;
              const slots = getPhotoSlots(raw);
              if (
                !hasExplicitSlots &&
                Array.isArray(raw.photoThumbnails) &&
                raw.photoThumbnails.length > 0
              ) {
                legacyIds.add(d.id);
              }
              return {
                ...(raw as Omit<ClosetItem, 'id'>),
                id: d.id,
                photoChecks: Array.isArray(raw.photoChecks) ? raw.photoChecks : [],
                photoThumbnails: Array.isArray(raw.photoThumbnails) ? raw.photoThumbnails : [],
                photoSlot0: slots[0],
                photoSlot1: slots[1],
                photoSlot2: slots[2],
                photoSlot3: slots[3],
              };
            })
            .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
          legacyPhotoItemIdsRef.current = legacyIds;
          setItems(loaded);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'closetItems');
          } catch (wrapped) {
            setAppError(getFriendlyErrorMessage(wrapped));
          }
        }
      );
    });

    return () => {
      unsubAuth();
      unsubItems?.();
      unsubSettings?.();
    };
  }, []);

  const ensureSignedIn = useCallback(async (): Promise<User | null> => {
    if (auth.currentUser) return auth.currentUser;
    setAuthNotice('');
    setShowOpenInBrowser(false);
    const res = await signInWithGoogle();
    if (!res.user) {
      if (res.errorMessage) setAuthNotice(res.errorMessage);
      if (res.needsExternalBrowser || isEmbeddedPreview()) setShowOpenInBrowser(true);
      return null;
    }
    return res.user;
  }, []);

  const handleSignInBoolean = useCallback(async (): Promise<boolean> => {
    const u = await ensureSignedIn();
    return Boolean(u);
  }, [ensureSignedIn]);

  // Partial settings write — NEVER spreads stale ...settings! Returns Promise<boolean>.
  const saveSettings = useCallback(
    async (partial: Partial<ClosetSettings>): Promise<boolean> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;
      const clean = sanitizeSettingsPatch(partial);
      try {
        await setDoc(
          doc(db, 'closetSettings', activeUser.uid),
          {
            ownerId: activeUser.uid,
            ...clean,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        return true;
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, `closetSettings/${activeUser.uid}`);
        } catch (wrapped) {
          setAppError(getFriendlyErrorMessage(wrapped));
        }
        return false;
      }
    },
    [ensureSignedIn]
  );

  const handleSelectTab = useCallback((nextTab: ActiveNavTab, expandAI = false) => {
    setTab(nextTab);
    setAutoExpandKeySetup(nextTab === 'prompts' ? expandAI : false);
    if (auth.currentUser) {
      setDoc(
        doc(db, 'closetSettings', auth.currentUser.uid),
        {
          ownerId: auth.currentUser.uid,
          lastTab: nextTab,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      ).catch(() => {});
    }
  }, []);

  const createNewItemDraft = useCallback((): ClosetItem => {
    const code = getNextItemCode(itemsRef.current);
    const activePlatforms = getActivePlatforms(settings);
    const now = new Date().toISOString();
    return {
      id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      ownerId: user?.uid || '',
      itemCode: code,
      status: 'intake_draft',
      brand: '',
      category: '',
      size: '',
      color: '',
      material: '',
      condition: 'EUC',
      flawsNoted: '',
      measurements: '',
      assignedPlatform: activePlatforms[0] || '',
      crossListPlatform: '',
      quickPrice: 0,
      targetPrice: 0,
      aimHighPrice: 0,
      floorPrice: 0,
      soldPrice: 0,
      titleDraft: '',
      descriptionDraft: '',
      tagsDraft: '',
      packageType: 'Poly Mailer',
      estWeightOz: 0,
      photoChecks: [],
      photoThumbnails: [],
      photoSlot0: '',
      photoSlot1: '',
      photoSlot2: '',
      photoSlot3: '',
      notes: '',
      createdAt: now,
      updatedAt: now,
    };
  }, [settings, user?.uid]);

  const openExistingItem = useCallback((item: ClosetItem, initialStep: 1 | 2 | 3 = 1) => {
    setDrawerInitialStep(initialStep);
    if (item.id === 'demo-preview') {
      setEditingItemId(null);
      setUnsavedDraftItem({ ...item });
      setDrawerSessionKey('demo-preview');
      return;
    }
    setUnsavedDraftItem(null);
    setEditingItemId(item.id);
    setDrawerSessionKey(item.id);
  }, []);

  const openNewItem = useCallback(() => {
    const fresh = createNewItemDraft();
    setDrawerInitialStep(1);
    setEditingItemId(null);
    setUnsavedDraftItem(fresh);
    setDrawerSessionKey(fresh.id);
  }, [createNewItemDraft]);

  const closeDrawer = useCallback(() => {
    setEditingItemId(null);
    setUnsavedDraftItem(null);
    setDrawerSessionKey(null);
    setDrawerSaveState(auth.currentUser ? 'saved' : 'signed_out');
  }, []);

  // CREATE handler (new doc or edited demo-preview) — NEVER closes the drawer!
  const handleCreateItem = useCallback(
    async (fullDraft: ClosetItem): Promise<ItemWriteResult> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) {
        return {
          ok: false,
          needsSignIn: true,
          error:
            authNoticeRef.current ||
            'Sign in with Google to save and sync your item across iPhone and PC.',
        };
      }

      const isDemo = fullDraft.id === 'demo-preview';
      const newId = isDemo
        ? `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
        : fullDraft.id;

      // Prevent duplicate itemCode collisions (e.g. from signed-out drafts or demo item)
      const existingCodes = new Set(itemsRef.current.map((i) => i.itemCode.toUpperCase()));
      const needsFreshCode =
        isDemo || !fullDraft.itemCode.trim() || existingCodes.has(fullDraft.itemCode.toUpperCase());
      const finalItemCode = needsFreshCode ? getNextItemCode(itemsRef.current) : fullDraft.itemCode;

      // Strip the demo disclaimer if saving an edited demo item
      const finalNotes =
        isDemo &&
        (fullDraft.notes === DEMO_DISCLAIMER_NOTE ||
          fullDraft.notes.startsWith('Example item — sign in with Google'))
          ? ''
          : fullDraft.notes;

      const now = new Date().toISOString();
      const slots = getPhotoSlots(fullDraft);
      const sanitized = sanitizeItemPatch({
        ...fullDraft,
        ownerId: activeUser.uid,
        itemCode: finalItemCode,
        notes: finalNotes,
        photoThumbnails: [],
        photoSlot0: slots[0],
        photoSlot1: slots[1],
        photoSlot2: slots[2],
        photoSlot3: slots[3],
        assignedPlatform:
          fullDraft.assignedPlatform || getActivePlatforms(settings)[0] || '',
        createdAt: isDemo ? now : fullDraft.createdAt || now,
        updatedAt: now,
      });

      const docData = {
        ownerId: activeUser.uid,
        itemCode: finalItemCode,
        status: sanitized.status || 'intake_draft',
        brand: sanitized.brand ?? '',
        category: sanitized.category ?? '',
        size: sanitized.size ?? '',
        color: sanitized.color ?? '',
        material: sanitized.material ?? '',
        condition: sanitized.condition || 'EUC',
        flawsNoted: sanitized.flawsNoted ?? '',
        measurements: sanitized.measurements ?? '',
        assignedPlatform: sanitized.assignedPlatform ?? '',
        crossListPlatform: sanitized.crossListPlatform ?? '',
        quickPrice: sanitized.quickPrice ?? 0,
        targetPrice: sanitized.targetPrice ?? 0,
        aimHighPrice: sanitized.aimHighPrice ?? 0,
        floorPrice: sanitized.floorPrice ?? 0,
        soldPrice: sanitized.soldPrice ?? 0,
        titleDraft: sanitized.titleDraft ?? '',
        descriptionDraft: sanitized.descriptionDraft ?? '',
        tagsDraft: sanitized.tagsDraft ?? '',
        packageType: sanitized.packageType ?? 'Poly Mailer',
        estWeightOz: sanitized.estWeightOz ?? 0,
        photoChecks: sanitized.photoChecks ?? [],
        photoThumbnails: [],
        photoSlot0: sanitized.photoSlot0 ?? '',
        photoSlot1: sanitized.photoSlot1 ?? '',
        photoSlot2: sanitized.photoSlot2 ?? '',
        photoSlot3: sanitized.photoSlot3 ?? '',
        notes: sanitized.notes ?? '',
        createdAt: sanitized.createdAt || now,
        updatedAt: now,
      };

      try {
        await setDoc(doc(db, 'closetItems', newId), docData);
        // Partial settings write: ONLY ownerId, lastItemId, updatedAt (never overwrite lastTab!)
        setDoc(
          doc(db, 'closetSettings', activeUser.uid),
          {
            ownerId: activeUser.uid,
            lastItemId: newId,
            updatedAt: now,
          },
          { merge: true }
        ).catch(() => {});

        // Switch smoothly from unsavedDraftItem → live editingItemId while keeping fallback draft until onSnapshot delivers newId
        if (drawerOpenRef.current) {
          setEditingItemId(newId);
          setUnsavedDraftItem({ ...docData, id: newId });
        }

        return {
          ok: true,
          itemId: newId,
          itemCode: finalItemCode,
          notes: docData.notes,
          updatedAt: now,
        };
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.CREATE, `closetItems/${newId}`);
        } catch (wrapped) {
          return { ok: false, error: getFriendlyErrorMessage(wrapped) };
        }
        return { ok: false, error: getFriendlyErrorMessage(err) };
      }
    },
    [ensureSignedIn, settings]
  );

  // FIELD-LEVEL PATCH handler (updateDoc — zero cross-device clobbering, NEVER closes drawer!)
  const handlePatchItem = useCallback(
    async (itemId: string, dirtyPatch: Partial<ClosetItem>): Promise<ItemWriteResult> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) {
        return {
          ok: false,
          needsSignIn: true,
          error:
            authNoticeRef.current ||
            'Sign in with Google to save and sync your changes.',
        };
      }

      const cleanPatch = sanitizeItemPatch(dirtyPatch);
      // Never touch immutable fields on updateDoc
      delete cleanPatch.ownerId;
      delete cleanPatch.createdAt;
      delete cleanPatch.id;

      // Atomic one-time migration for older items that only had photoThumbnails[]:
      // populate all 4 fixed photoSlot0..3 fields AND clear legacy photoThumbnails so no bytes are duplicated.
      const touchesPhotoSlot = PHOTO_SLOT_FIELDS.some((f) => f in cleanPatch);
      if (touchesPhotoSlot && legacyPhotoItemIdsRef.current.has(itemId)) {
        const existing = itemsRef.current.find((i) => i.id === itemId);
        if (existing) {
          const existingSlots = getPhotoSlots(existing);
          PHOTO_SLOT_FIELDS.forEach((f, idx) => {
            if (!(f in cleanPatch)) {
              cleanPatch[f] = existingSlots[idx];
            }
          });
          cleanPatch.photoThumbnails = [];
        }
      }

      // Strictly monotonic updatedAt so slight PC/iPhone clock skew never looks older than previous server state
      const prevUpdatedAt = itemsRef.current.find((i) => i.id === itemId)?.updatedAt || '';
      const prevMs = prevUpdatedAt ? Date.parse(prevUpdatedAt) : NaN;
      const nowMs = Number.isFinite(prevMs) ? Math.max(Date.now(), prevMs + 1) : Date.now();
      const now = new Date(nowMs).toISOString();

      try {
        await updateDoc(doc(db, 'closetItems', itemId), {
          ...cleanPatch,
          updatedAt: now,
        });

        if (touchesPhotoSlot) {
          legacyPhotoItemIdsRef.current.delete(itemId);
        }

        setDoc(
          doc(db, 'closetSettings', activeUser.uid),
          {
            ownerId: activeUser.uid,
            lastItemId: itemId,
            updatedAt: now,
          },
          { merge: true }
        ).catch(() => {});

        return { ok: true, itemId, updatedAt: now };
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, `closetItems/${itemId}`);
        } catch (wrapped) {
          return { ok: false, error: getFriendlyErrorMessage(wrapped) };
        }
        return { ok: false, error: getFriendlyErrorMessage(err) };
      }
    },
    [ensureSignedIn]
  );

  const handleDeleteItem = useCallback(
    async (itemId: string): Promise<ItemWriteResult> => {
      if (itemId === 'demo-preview' || !editingItemId) {
        closeDrawer();
        return { ok: true };
      }
      const activeUser = await ensureSignedIn();
      if (!activeUser) {
        return {
          ok: false,
          needsSignIn: true,
          error: authNoticeRef.current || 'Sign in with Google to delete items.',
        };
      }
      try {
        await deleteDoc(doc(db, 'closetItems', itemId));
        closeDrawer();
        return { ok: true };
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.DELETE, `closetItems/${itemId}`);
        } catch (wrapped) {
          return { ok: false, error: getFriendlyErrorMessage(wrapped) };
        }
        return { ok: false, error: getFriendlyErrorMessage(err) };
      }
    },
    [editingItemId, ensureSignedIn, closeDrawer]
  );

  // Used by OffersAndShippingPanel — uses field-level updateDoc and NEVER overwrites lastTab!
  const handleMarkSold = useCallback(
    async (item: ClosetItem, soldPrice: number): Promise<ItemWriteResult> => {
      if (item.id === 'demo-preview') {
        return handleCreateItem({
          ...item,
          status: 'sold',
          soldPrice,
        });
      }
      return handlePatchItem(item.id, {
        status: 'sold',
        soldPrice,
      });
    },
    [handleCreateItem, handlePatchItem]
  );

  const handleUseStarterPair = async () => {
    setStarterPairBusy(true);
    try {
      await saveSettings({
        primaryPlatform: 'Poshmark',
        secondaryPlatform: 'eBay',
        overflowPlatform: '',
      });
    } finally {
      setStarterPairBusy(false);
    }
  };

  // Live remote item derived directly from onSnapshot items[]
  const remoteEditingItem = useMemo(
    () => (editingItemId ? items.find((i) => i.id === editingItemId) ?? null : null),
    [editingItemId, items]
  );

  useEffect(() => {
    if (editingItemId && unsavedDraftItem && items.some((i) => i.id === editingItemId)) {
      setUnsavedDraftItem(null);
    }
  }, [editingItemId, unsavedDraftItem, items]);

  const drawerInitialDraft = remoteEditingItem || unsavedDraftItem;
  const isDrawerOpen = Boolean(drawerSessionKey && drawerInitialDraft);

  const visibleItems = user ? items : [DEMO_SAMPLE_ITEM];
  const filteredItems = useMemo(() => {
    if (statusFilter === 'all') return visibleItems;
    return visibleItems.filter((it) => it.status === statusFilter);
  }, [visibleItems, statusFilter]);

  const bundleGroups = useMemo(() => findBundleCandidates(visibleItems), [visibleItems]);
  const activePlatforms = getActivePlatforms(settings);

  const stats = useMemo(() => {
    const active = visibleItems.filter((i) => i.status !== 'sold');
    const sold = visibleItems.filter((i) => i.status === 'sold');
    const estPotential = active.reduce((sum, it) => {
      const { net } = calculatePlatformFees(it.assignedPlatform || 'Poshmark', it.targetPrice || 0);
      return sum + net;
    }, 0);
    const totalEarned = sold.reduce((sum, it) => sum + (it.soldPrice || 0), 0);
    return {
      total: visibleItems.length,
      activeCount: active.length,
      soldCount: sold.length,
      estPotential,
      totalEarned,
    };
  }, [visibleItems]);

  // 5-Milestone App Journey Computation
  const journey = useMemo(() => {
    const realItems = user ? items : [];
    const hasPlatforms = Boolean(settings.primaryPlatform.trim());
    const hasItems = realItems.length > 0;
    const hasPricedAndDrafted = realItems.some(
      (it) =>
        it.status === 'listing_ready' ||
        it.status === 'listed' ||
        it.status === 'sold' ||
        (it.targetPrice > 0 && Boolean(it.titleDraft.trim()))
    );
    const hasListed = realItems.some((it) => it.status === 'listed' || it.status === 'sold');
    const hasSold = realItems.some((it) => it.status === 'sold');

    const inProgressItem = realItems.find(
      (it) => it.status === 'intake_draft' || it.status === 'photos_ready' || it.status === 'priced'
    );
    const readyToPostItems = realItems.filter((it) => it.status === 'listing_ready');

    const milestones = [
      { id: 1, label: '1. Setup Platforms', done: hasPlatforms, tab: 'platforms' as ActiveNavTab },
      { id: 2, label: '2. Add Items', done: hasItems, tab: 'closet' as ActiveNavTab },
      { id: 3, label: '3. Price & Draft', done: hasPricedAndDrafted, tab: 'closet' as ActiveNavTab },
      { id: 4, label: '4. Post Live', done: hasListed, tab: 'closet' as ActiveNavTab },
      { id: 5, label: '5. Offers & Sold', done: hasSold, tab: 'offers' as ActiveNavTab },
    ];

    const currentStepId = !hasPlatforms
      ? 1
      : !hasItems
        ? 2
        : inProgressItem
          ? 3
          : readyToPostItems.length > 0
            ? 4
            : 5;

    return {
      milestones,
      currentStepId,
      hasPlatforms,
      hasItems,
      inProgressItem,
      readyToPostItems,
    };
  }, [items, settings.primaryPlatform, user]);

  // Sequential 4-Tab Navigation
  const navItems: Array<{ id: ActiveNavTab; label: string; short: string; icon: React.ReactNode }> = [
    { id: 'closet', label: 'My Closet', short: 'Closet', icon: <Shirt className="h-4 w-4" /> },
    { id: 'platforms', label: 'Platforms', short: 'Platforms', icon: <Store className="h-4 w-4" /> },
    {
      id: 'offers',
      label: 'Offers & Sold',
      short: 'Offers & Sold',
      icon: <MessageSquareHeart className="h-4 w-4" />,
    },
    { id: 'prompts', label: 'AI & Prompts', short: 'AI & Prompts', icon: <Sparkles className="h-4 w-4" /> },
  ];

  // App-level sync status indicator in top header
  const headerSyncState: SaveState = !user
    ? 'signed_out'
    : isDrawerOpen
      ? drawerSaveState
      : 'saved';

  const renderHeaderSyncPill = () => {
    if (headerSyncState === 'signed_out') {
      return (
        <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-stone-200 bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-600">
          Preview only
        </span>
      );
    }
    if (headerSyncState === 'saving') {
      return (
        <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
          <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse" />
          Syncing...
        </span>
      );
    }
    if (headerSyncState === 'dirty') {
      return (
        <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-950">
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          Unsaved edits
        </span>
      );
    }
    if (headerSyncState === 'offline_or_error') {
      return (
        <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-900">
          <CloudOff className="h-3 w-3" />
          Sync issue
        </span>
      );
    }
    return (
      <span
        className="hidden sm:inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-[11px] font-semibold text-emerald-800"
        title="Ready on your iPhone & PC"
      >
        <Check className="h-3 w-3" />
        Synced
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[#faf8f5] pb-24 text-stone-900 md:pb-10">
      {/* Slim Top App Header */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-800 text-white">
              <Shirt className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold tracking-tight text-stone-950 sm:text-base">
                {settings.displayName
                  ? `${settings.displayName}'s Closet Sale Toolbox`
                  : 'Closet Sale Toolbox'}
              </h1>
              <div className="flex items-center gap-1.5 text-[11px] text-stone-500">
                <Smartphone className="h-3 w-3" />
                <span>iPhone</span>
                <span>+</span>
                <Monitor className="h-3 w-3" />
                <span>PC</span>
                {activePlatforms.length > 0 && (
                  <span className="hidden sm:inline rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800">
                    {activePlatforms.join(' + ')}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {renderHeaderSyncPill()}
            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden md:inline max-w-[160px] truncate text-xs font-medium text-stone-600">
                  {user.email}
                </span>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void ensureSignedIn()}
                disabled={!authReady}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign in with Google</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 pt-4 sm:pt-5 md:grid-cols-12">
        {/* Desktop Sidebar */}
        <aside className="hidden md:col-span-3 md:block">
          <div className="sticky top-20 space-y-4">
            <nav className="rounded-2xl border border-stone-200 bg-white p-2 space-y-1">
              {navItems.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleSelectTab(n.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                    tab === n.id
                      ? 'bg-emerald-800 text-white shadow-xs'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  {n.icon}
                  <span>{n.label}</span>
                </button>
              ))}
            </nav>

            <button
              type="button"
              onClick={openNewItem}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 px-4 py-3 text-sm font-semibold text-white shadow-xs hover:bg-stone-800"
            >
              <Plus className="h-4 w-4" />
              Add New Item
            </button>

            <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2 text-xs text-stone-600">
              <div className="font-bold text-stone-900">Your Closet Snapshot</div>
              <div className="flex justify-between">
                <span>Active items</span>
                <strong className="text-stone-900">{stats.activeCount}</strong>
              </div>
              <div className="flex justify-between">
                <span>Est. net potential</span>
                <strong className="text-emerald-800">${stats.estPotential.toFixed(0)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Sold so far</span>
                <strong className="text-stone-900">
                  {stats.soldCount} (${stats.totalEarned.toFixed(0)})
                </strong>
              </div>
              <div className="flex justify-between border-t border-stone-100 pt-2">
                <span>AI Mode</span>
                <strong className={geminiKey ? 'text-emerald-800' : 'text-stone-700'}>
                  {geminiKey ? '1-Tap Key Active' : 'Free Copy-Paste'}
                </strong>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="space-y-4 sm:space-y-5 md:col-span-9 min-w-0">
          {/* Top Collapsible Narrated Co-Pilot Bar (Always reachable on PC & iPhone!) */}
          <NarratedCoachBar defaultExpanded={items.length === 0} activeTab={tab} />

          {/* Deferred Sign-In Welcome Banner (only when signed out) */}
          {authReady && !user && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-emerald-950">
                  Explore freely — sign in when you're ready to save &amp; sync
                </div>
                <p className="text-xs text-emerald-900">
                  Sign in with Google so your clothes, photos, prices, and progress stay saved
                  privately between your iPhone and PC.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void ensureSignedIn()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Sign in with Google
                </button>
                {showOpenInBrowser && (
                  <a
                    href={getStandaloneSignInUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-900"
                  >
                    Open in Browser to Sign In
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          )}

          {authNotice && !isDrawerOpen && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"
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

          {appError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900"
            >
              <span>{appError}</span>
              <button
                type="button"
                onClick={() => setAppError('')}
                className="font-bold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* ================= TAB 1: MY CLOSET ================= */}
          {tab === 'closet' && (
            <div className="space-y-5">
              {/* 5-Milestone App Journey Strip + Tier-A Active Next-Step Card */}
              <section className="space-y-3">
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {journey.milestones.map((m) => {
                    const isCurrent = m.id === journey.currentStepId;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          if (m.id === 1) handleSelectTab('platforms');
                          else if (m.id === 2 && !journey.hasItems) openNewItem();
                          else if (m.id === 5) handleSelectTab('offers');
                          else handleSelectTab(m.tab);
                        }}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                          isCurrent
                            ? 'border-2 border-emerald-700 bg-emerald-50 text-emerald-950 shadow-2xs'
                            : m.done
                              ? 'border border-stone-200 bg-stone-100/90 text-stone-600 hover:bg-stone-200/70'
                              : 'border border-stone-200 bg-stone-50/70 text-stone-400 hover:text-stone-600'
                        }`}
                      >
                        {m.done && <Check className="h-3.5 w-3.5 text-emerald-700" />}
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Tier-A Current Next-Step Card */}
                {!journey.hasPlatforms ? (
                  <div className="rounded-2xl border-2 border-emerald-700/80 bg-white p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 max-w-xl">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                        Next Step · Step 1 of 5
                      </div>
                      <h2 className="text-base font-bold text-stone-950">
                        Pick Your 1–2 Selling Platforms
                      </h2>
                      <p className="text-xs text-stone-600">
                        Keep life simple! Choose your primary selling app (like Poshmark for easy
                        flat-rate shipping) so every fee calculation and listing card is tailored.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSelectTab('platforms')}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-900"
                      >
                        <span>Choose Platforms</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={starterPairBusy}
                        onClick={() => void handleUseStarterPair()}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-50"
                      >
                        {starterPairBusy ? 'Saving...' : 'Use Starter Pair (Poshmark + eBay)'}
                      </button>
                    </div>
                  </div>
                ) : !journey.hasItems ? (
                  <div className="rounded-2xl border-2 border-emerald-700/80 bg-white p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 max-w-xl">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                        Next Step · Step 2 of 5
                      </div>
                      <h2 className="text-base font-bold text-stone-950">
                        Add Your First 5–10 Clothes
                      </h2>
                      <p className="text-xs text-stone-600">
                        Skip the whole closet on Day 1—log just 5 easy pieces to build quick
                        momentum. Snap photos on your iPhone or start typing right here.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openNewItem}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-900"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Add Your First Item</span>
                    </button>
                  </div>
                ) : journey.inProgressItem ? (
                  (() => {
                    const nextIt = journey.inProgressItem;
                    const missing = getStepMissingFields(nextIt);
                    const reqMissing = missing.all.filter((m) => m.required);
                    const targetStep: 1 | 2 | 3 =
                      missing.step1RequiredCount > 0
                        ? 1
                        : missing.step2RequiredCount > 0
                          ? 2
                          : 3;
                    const missingLabels = (reqMissing.length ? reqMissing : missing.all)
                      .slice(0, 3)
                      .map((m) => EDITABLE_ITEM_FIELD_LABELS[m.field])
                      .join(', ');
                    return (
                      <div className="rounded-2xl border-2 border-emerald-700/80 bg-white p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                            Next Up · Pick Up Where You Left Off
                          </div>
                          <div className="truncate text-base font-bold text-stone-950">
                            {nextIt.itemCode} ·{' '}
                            {[nextIt.brand, nextIt.category].filter(Boolean).join(' ') ||
                              'Draft Item'}
                          </div>
                          {missingLabels && (
                            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-950">
                              Missing: {missingLabels}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => openExistingItem(nextIt, targetStep)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-900"
                        >
                          <span>Continue {nextIt.itemCode}</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })()
                ) : journey.readyToPostItems.length > 0 ? (
                  <div className="rounded-2xl border-2 border-emerald-700/80 bg-white p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                        Next Step · Ready to Post Live
                      </div>
                      <h2 className="text-base font-bold text-stone-950">
                        {journey.readyToPostItems.length}{' '}
                        {journey.readyToPostItems.length === 1 ? 'item is' : 'items are'} ready to
                        copy &amp; post
                      </h2>
                      <p className="text-xs text-stone-600">
                        Open the ready-to-paste card for {journey.readyToPostItems[0].itemCode} and
                        paste straight into{' '}
                        {journey.readyToPostItems[0].assignedPlatform ||
                          activePlatforms[0] ||
                          'your selling app'}
                        .
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openExistingItem(journey.readyToPostItems[0], 3)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-900"
                    >
                      <span>Open Copy Card</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  /* Tier-B Quiet Status Strip when everything is listed/sold */
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-stone-100/80 px-4 py-3">
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-stone-700">
                      <Check className="h-4 w-4 text-emerald-700" />
                      <span>
                        All caught up! {stats.activeCount} listed active · {stats.soldCount} sold ($
                        {stats.totalEarned.toFixed(0)} earned)
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={openNewItem}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-emerald-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Next Batch
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectTab('offers')}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                      >
                        Check Offers
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-stone-950">My Closet Inventory</h2>
                  <p className="text-xs text-stone-500">
                    Tap any item to add up to 4 synced photos, calculate profit, or 1-tap copy into
                    your selling apps.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {visibleItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => exportItemsToCsv(visibleItems)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openNewItem}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800"
                  >
                    <Plus className="h-4 w-4" />
                    Add Item / Snap Photo
                  </button>
                </div>
              </div>

              {/* Smart Bundle Spotter */}
              {bundleGroups.length > 0 && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
                    <Layers className="h-4 w-4" />
                    <span>Smart Bundle Spotter — Save Time &amp; Shipping!</span>
                  </div>
                  {bundleGroups.map((g) => (
                    <p key={g.size} className="text-xs text-amber-900">
                      You have <strong>{g.items.length} lower-priced Size {g.size} items</strong> (
                      {g.items.map((i) => i.itemCode).join(', ')}) — grouping them into one bundle
                      listing saves shipping for buyers and cuts your work in half!
                    </p>
                  ))}
                </div>
              )}

              {/* Stage Filter Strip */}
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    statusFilter === 'all'
                      ? 'bg-stone-900 text-white'
                      : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  All ({visibleItems.length})
                </button>
                {(Object.keys(STATUS_META) as ItemStatus[]).map((st) => {
                  const count = visibleItems.filter((i) => i.status === st).length;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        statusFilter === st
                          ? 'bg-stone-900 text-white'
                          : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      {STATUS_META[st].short} ({count})
                    </button>
                  );
                })}
              </div>

              {/* Items Grid */}
              {filteredItems.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center space-y-3">
                  <Package className="mx-auto h-8 w-8 text-stone-400" />
                  <div className="text-sm font-bold text-stone-900">No items in this stage yet</div>
                  <p className="mx-auto max-w-sm text-xs text-stone-500">
                    Tap <strong>Add Item / Snap Photo</strong> to log your first piece—even a quick
                    brand and size note is enough to start!
                  </p>
                  <button
                    type="button"
                    onClick={openNewItem}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
                  >
                    <Plus className="h-4 w-4" />
                    Add Your First Item
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {filteredItems.map((it) => {
                    const isSold = it.status === 'sold';
                    const { net } = calculatePlatformFees(
                      it.assignedPlatform || 'Poshmark',
                      it.targetPrice || 0
                    );
                    const missing = getStepMissingFields(it);
                    const reqMissing = missing.all.filter((m) => m.required);
                    const photoCount = countFilledPhotos(it);
                    const coverPhoto = getCoverPhoto(it);

                    const initialOpenStep: 1 | 2 | 3 =
                      isSold || it.status === 'listed' || it.status === 'listing_ready'
                        ? 3
                        : missing.step1RequiredCount > 0
                          ? 1
                          : missing.step2RequiredCount > 0
                            ? 2
                            : 3;

                    return (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => openExistingItem(it, initialOpenStep)}
                        className={`group flex gap-3.5 rounded-2xl border p-3.5 text-left transition ${
                          isSold
                            ? 'border-stone-200/80 bg-stone-100/75 text-stone-500 opacity-85 hover:opacity-100'
                            : 'border-stone-200 bg-white hover:border-emerald-500 hover:shadow-sm'
                        }`}
                      >
                        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-stone-200 bg-stone-100 flex items-center justify-center">
                          {coverPhoto ? (
                            <img
                              src={coverPhoto}
                              alt={it.itemCode}
                              className={`h-full w-full object-cover ${isSold ? 'grayscale-[30%]' : ''}`}
                            />
                          ) : (
                            <Shirt className="h-7 w-7 text-stone-300" />
                          )}
                          <span className="absolute bottom-1 right-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {photoCount}/{MAX_PHOTOS}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-stone-500">
                              {it.itemCode}
                              {it.id === 'demo-preview' ? ' (Sample)' : ''}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${STATUS_META[it.status].color}`}
                            >
                              {STATUS_META[it.status].short}
                            </span>
                          </div>

                          <div
                            className={`truncate text-sm font-bold ${
                              isSold
                                ? 'text-stone-600'
                                : 'text-stone-950 group-hover:text-emerald-900'
                            }`}
                          >
                            {[it.brand, it.category].filter(Boolean).join(' ') || 'Untitled Item'}
                          </div>

                          <div className="truncate text-xs text-stone-500">
                            {[it.size && `Size ${it.size}`, it.color, it.condition]
                              .filter(Boolean)
                              .join(' · ') || 'Tap to add details'}
                          </div>

                          {/* Exact Missing-Requirement Badge or Clear Status Action */}
                          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 text-xs">
                            <span className="font-medium text-stone-500">
                              {[it.assignedPlatform, it.crossListPlatform].filter(Boolean).join(' + ') ||
                                'No platform'}
                            </span>

                            {isSold ? (
                              <span className="font-semibold text-stone-600">
                                Sold ${it.soldPrice || it.targetPrice || 0}
                              </span>
                            ) : reqMissing.length > 0 ? (
                              <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
                                Needs:{' '}
                                {reqMissing
                                  .slice(0, 2)
                                  .map((m) => EDITABLE_ITEM_FIELD_LABELS[m.field])
                                  .join(', ')}
                                {reqMissing.length > 2 ? ` +${reqMissing.length - 2}` : ''}
                              </span>
                            ) : it.status === 'listed' ? (
                              <span className="font-bold text-teal-800">
                                Listed · ${it.targetPrice} (net ~${net.toFixed(0)})
                              </span>
                            ) : (
                              <span className="font-bold text-emerald-800">
                                Ready to Copy &amp; Post →
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ================= TAB 2: PLATFORMS ================= */}
          {tab === 'platforms' && (
            <PlatformsPanel
              settings={settings}
              items={visibleItems}
              geminiKey={geminiKey}
              onSaveSettings={saveSettings}
              onOpenAISetup={() => handleSelectTab('prompts', true)}
              authNotice={authNotice}
              showOpenInBrowser={showOpenInBrowser}
            />
          )}

          {/* ================= TAB 3: OFFERS & SOLD ================= */}
          {tab === 'offers' && (
            <OffersAndShippingPanel
              items={visibleItems}
              geminiKey={geminiKey}
              onMarkSold={handleMarkSold}
              onOpenAISetup={() => handleSelectTab('prompts', true)}
              onOpenItem={(item) => openExistingItem(item, 2)}
            />
          )}

          {/* ================= TAB 4: AI & PROMPTS ================= */}
          {tab === 'prompts' && (
            <PromptsAndAIPanel
              items={visibleItems}
              settings={settings}
              geminiKey={geminiKey}
              onGeminiKeyChange={setGeminiKey}
              autoExpandKeySetup={autoExpandKeySetup}
            />
          )}
        </main>
      </div>

      {/* iPhone / Mobile 4-Tab Bottom Navigation */}
      <nav className="safe-pb fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 backdrop-blur md:hidden">
        <div className="grid grid-cols-4 px-1 pt-1.5">
          {navItems.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => handleSelectTab(n.id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[10px] font-semibold ${
                tab === n.id ? 'text-emerald-800' : 'text-stone-500'
              }`}
            >
              {n.icon}
              <span className="truncate">{n.short}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Guided Item Drawer (Live synced PC ↔ iPhone!) */}
      {isDrawerOpen && drawerInitialDraft && drawerSessionKey && (
        <ItemDrawer
          key={drawerSessionKey}
          initialDraft={drawerInitialDraft}
          remoteItem={remoteEditingItem}
          isPersisted={Boolean(editingItemId)}
          isSignedIn={Boolean(user)}
          settings={settings}
          geminiKey={geminiKey}
          initialStep={drawerInitialStep}
          authNotice={authNotice}
          showOpenInBrowser={showOpenInBrowser}
          onCreateItem={handleCreateItem}
          onPatchItem={handlePatchItem}
          onDelete={handleDeleteItem}
          onSignIn={handleSignInBoolean}
          onSaveStateChange={setDrawerSaveState}
          onClose={closeDrawer}
          onOpenAISetup={() => {
            closeDrawer();
            handleSelectTab('prompts', true);
          }}
        />
      )}
    </div>
  );
}
