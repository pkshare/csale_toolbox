export type ItemStatus =
  | 'intake_draft'
  | 'photos_ready'
  | 'priced'
  | 'listing_ready'
  | 'listed'
  | 'sold';

export type ConditionTier = 'NWT' | 'NWOT' | 'EUC' | 'GUC' | 'Fair';

/**
 * Active top-level navigation tabs in the 4-tab workflow.
 */
export type ActiveNavTab = 'closet' | 'platforms' | 'offers' | 'prompts';

/**
 * Persisted tab values (retains 'guide' for backward compatibility with existing user docs).
 */
export type WorkspaceTab = ActiveNavTab | 'guide';

/**
 * Live cross-device save & sync status for the drawer and app header.
 */
export type SaveState = 'signed_out' | 'saved' | 'dirty' | 'saving' | 'offline_or_error';

export const MAX_PHOTOS = 4;

export const PHOTO_SLOT_FIELDS = [
  'photoSlot0',
  'photoSlot1',
  'photoSlot2',
  'photoSlot3',
] as const;

export type PhotoSlotField = (typeof PHOTO_SLOT_FIELDS)[number];

export interface PhotoSlotMeta {
  index: 0 | 1 | 2 | 3;
  field: PhotoSlotField;
  number: number;
  role: string;
  shortLabel: string;
  tip: string;
}

export const PHOTO_SLOTS: readonly PhotoSlotMeta[] = [
  {
    index: 0,
    field: 'photoSlot0',
    number: 1,
    role: 'Cover',
    shortLabel: '1 · Cover',
    tip: 'Best full front shot',
  },
  {
    index: 1,
    field: 'photoSlot1',
    number: 2,
    role: 'Back',
    shortLabel: '2 · Back',
    tip: 'Full back view',
  },
  {
    index: 2,
    field: 'photoSlot2',
    number: 3,
    role: 'Brand Tag',
    shortLabel: '3 · Brand Tag',
    tip: 'Brand & size label',
  },
  {
    index: 3,
    field: 'photoSlot3',
    number: 4,
    role: 'Care Tag / Flaw',
    shortLabel: '4 · Care / Flaw',
    tip: 'Fabric tag or close-up detail',
  },
] as const;

export const PHOTO_CHECK_IDS = [
  'front',
  'back',
  'brand_tag',
  'care_tag',
  'flaws',
  'measurements',
] as const;

export type PhotoCheckId = (typeof PHOTO_CHECK_IDS)[number];

export const CHECKLIST_STEP_IDS = [
  'platforms_picked',
  'home_note_set',
  'first_item_added',
  'first_item_priced',
  'first_item_listed',
  'first_sale_recorded',
  'guide_completed',
  'ai_key_checked',
] as const;

export type ChecklistStepId = (typeof CHECKLIST_STEP_IDS)[number];

export const VALID_CONDITIONS: readonly ConditionTier[] = [
  'NWT',
  'NWOT',
  'EUC',
  'GUC',
  'Fair',
] as const;

export const VALID_STATUSES: readonly ItemStatus[] = [
  'intake_draft',
  'photos_ready',
  'priced',
  'listing_ready',
  'listed',
  'sold',
] as const;

export interface ClosetSettings {
  ownerId: string;
  displayName: string;
  primaryPlatform: string;
  secondaryPlatform: string;
  overflowPlatform: string;
  shippingPreference: 'easiest_flat_rate' | 'max_payout_weigh';
  homeNote: string;
  lastTab: WorkspaceTab;
  lastItemId: string;
  checklistDone: string[];
  updatedAt: string;
}

export interface ClosetItem {
  id: string;
  ownerId: string;
  itemCode: string;
  status: ItemStatus;
  brand: string;
  category: string;
  size: string;
  color: string;
  material: string;
  condition: ConditionTier;
  flawsNoted: string;
  measurements: string;
  assignedPlatform: string;
  crossListPlatform: string;
  quickPrice: number;
  targetPrice: number;
  aimHighPrice: number;
  floorPrice: number;
  soldPrice: number;
  titleDraft: string;
  descriptionDraft: string;
  tagsDraft: string;
  packageType: string;
  estWeightOz: number;
  photoChecks: string[];
  /** Legacy array kept for seamless migration of earlier items; canonical photos live in photoSlot0..3 */
  photoThumbnails: string[];
  photoSlot0: string;
  photoSlot1: string;
  photoSlot2: string;
  photoSlot3: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export const EDITABLE_ITEM_FIELDS = [
  'status',
  'brand',
  'category',
  'size',
  'color',
  'material',
  'condition',
  'flawsNoted',
  'measurements',
  'assignedPlatform',
  'crossListPlatform',
  'quickPrice',
  'targetPrice',
  'aimHighPrice',
  'floorPrice',
  'soldPrice',
  'titleDraft',
  'descriptionDraft',
  'tagsDraft',
  'packageType',
  'estWeightOz',
  'photoChecks',
  'photoSlot0',
  'photoSlot1',
  'photoSlot2',
  'photoSlot3',
  'notes',
] as const;

export type EditableItemField = (typeof EDITABLE_ITEM_FIELDS)[number];

export const EDITABLE_ITEM_FIELD_LABELS: Record<EditableItemField, string> = {
  status: 'Stage',
  brand: 'Brand',
  category: 'Category',
  size: 'Size',
  color: 'Color',
  material: 'Fabric / Material',
  condition: 'Condition',
  flawsNoted: 'Flaws Noted',
  measurements: 'Measurements',
  assignedPlatform: 'Selling Platform',
  crossListPlatform: 'Cross-List Platform',
  quickPrice: 'Quick Sale Price',
  targetPrice: 'Asking Price',
  aimHighPrice: 'Aim High Price',
  floorPrice: 'Floor Price',
  soldPrice: 'Sold Price',
  titleDraft: 'Listing Title',
  descriptionDraft: 'Listing Description',
  tagsDraft: 'Keywords / Tags',
  packageType: 'Package Type',
  estWeightOz: 'Shipping Weight',
  photoChecks: 'Photo Checklist',
  photoSlot0: 'Photo 1 · Cover',
  photoSlot1: 'Photo 2 · Back',
  photoSlot2: 'Photo 3 · Brand Tag',
  photoSlot3: 'Photo 4 · Care / Flaw',
  notes: 'Private Notes',
};

export interface StepMissingTarget {
  step: 1 | 2 | 3;
  field: EditableItemField;
  label: string;
  required: boolean;
}

export interface StepMissingFieldsResult {
  step1: StepMissingTarget[];
  step2: StepMissingTarget[];
  step3: StepMissingTarget[];
  all: StepMissingTarget[];
  requiredCount: number;
  step1RequiredCount: number;
  step2RequiredCount: number;
  step3RequiredCount: number;
}

export interface PlatformInfo {
  id: string;
  name: string;
  tagline: string;
  bestFor: string;
  feeSummary: string;
  shippingEase: string;
  titleLimit: number;
  appTip: string;
}

export const CANDIDATE_PLATFORMS: PlatformInfo[] = [
  {
    id: 'Poshmark',
    name: 'Poshmark',
    tagline: 'Easiest flat-rate shipping up to 5 lbs',
    bestFor: "Women's contemporary, activewear, shoes, and same-size bundles",
    feeSummary: '$2.95 flat under $15 · 20% on $15+',
    shippingEase: 'Easiest (prepaid label, no weighing needed under 5 lbs)',
    titleLimit: 80,
    appTip: 'Open Poshmark app → tap Sell → upload photos → paste Title & Description.',
  },
  {
    id: 'eBay',
    name: 'eBay',
    tagline: 'Huge search-driven buyer base & lower fees',
    bestFor: 'Specific brands, shoes, outdoor gear, vintage, menswear, $50+ items',
    feeSummary: '~13.6% + $0.40 per order',
    shippingEase: 'Moderate (weigh item + mailer on a kitchen scale)',
    titleLimit: 80,
    appTip: 'Open eBay app → Selling → List an item → paste 80-char Title & Specs.',
  },
  {
    id: 'Depop',
    name: 'Depop',
    tagline: 'Trend-forward, vintage & Y2K fashion crowd',
    bestFor: 'Y2K, streetwear, vintage denim, curated aesthetic pieces',
    feeSummary: '0% selling fee (US/UK) + ~3.3% + $0.45 payment processing',
    shippingEase: 'Easy (built-in parcel size tiers)',
    titleLimit: 80,
    appTip: 'Open Depop app → Sell → add photos → paste Description & up to 5 hashtags.',
  },
  {
    id: 'Mercari',
    name: 'Mercari',
    tagline: 'Simple general-purpose backup for basics',
    bestFor: 'Casual staples, everyday tops, activewear, quick-turn closet items',
    feeSummary: '~10% selling fee (varies slightly by category/promo)',
    shippingEase: 'Easy (choose weight bracket label)',
    titleLimit: 80,
    appTip: 'Open Mercari app → Sell → upload photos → paste Title, Description & Tags.',
  },
  {
    id: 'Vinted',
    name: 'Vinted',
    tagline: 'Buyer pays fees — great for everyday staples',
    bestFor: 'Lower-priced everyday wear, bundles, and casual basics (especially UK/EU)',
    feeSummary: '0% seller fee (buyer pays Buyer Protection + shipping)',
    shippingEase: 'Easy (Small / Medium / Large parcel tiers)',
    titleLimit: 80,
    appTip: 'Open Vinted app → Sell → upload photos → paste Title & Description.',
  },
  {
    id: 'Facebook Marketplace',
    name: 'Facebook Marketplace',
    tagline: 'Best Overflow slot for bulky local pickup',
    bestFor: 'Heavy winter coats, boots, or big same-size closet lots (no shipping!)',
    feeSummary: '0% for local cash/Venmo pickup',
    shippingEase: 'No shipping — local porch or public meetup',
    titleLimit: 90,
    appTip: 'Open Facebook app → Marketplace → Sell → Item → paste Title & Description.',
  },
];

export const STATUS_META: Record<
  ItemStatus,
  { label: string; short: string; color: string; nextHint: string }
> = {
  intake_draft: {
    label: '1. Intake Draft',
    short: 'Intake',
    color: 'bg-amber-100 text-amber-900 border-amber-200',
    nextHint: 'Snap photos & check tags',
  },
  photos_ready: {
    label: '2. Photos Ready',
    short: 'Photos Ready',
    color: 'bg-sky-100 text-sky-900 border-sky-200',
    nextHint: 'Set asking & floor price',
  },
  priced: {
    label: '3. Priced',
    short: 'Priced',
    color: 'bg-violet-100 text-violet-900 border-violet-200',
    nextHint: 'Draft ready-to-paste listing',
  },
  listing_ready: {
    label: '4. Ready to Post',
    short: 'Ready to Post',
    color: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    nextHint: 'Copy & paste into selling app',
  },
  listed: {
    label: '5. Listed Live',
    short: 'Listed',
    color: 'bg-teal-100 text-teal-900 border-teal-200',
    nextHint: 'Answer offers or mark sold',
  },
  sold: {
    label: '6. Sold!',
    short: 'Sold',
    color: 'bg-stone-200 text-stone-800 border-stone-300',
    nextHint: 'Pack, ship & celebrate',
  },
};

export const PHOTO_CHECKLIST: Array<{ id: PhotoCheckId; label: string; tip: string }> = [
  { id: 'front', label: 'Hero Front Shot', tip: 'Full garment straight-on near a bright window' },
  { id: 'back', label: 'Full Back Shot', tip: 'Shows back seams, zippers, or pockets' },
  { id: 'brand_tag', label: 'Brand & Size Tag', tip: 'Sharp close-up so buyers trust sizing' },
  { id: 'care_tag', label: 'Fabric / Care Tag', tip: 'Natural fibers (linen, wool, silk) boost price!' },
  { id: 'flaws', label: 'Details & Any Flaws', tip: 'Honest close-up of pilling, marks, or hardware' },
  { id: 'measurements', label: 'Measurements Noted', tip: 'Lay flat or snap tape measure across garment' },
];

export const DEFAULT_SETTINGS: Omit<ClosetSettings, 'ownerId' | 'updatedAt'> = {
  displayName: '',
  primaryPlatform: '',
  secondaryPlatform: '',
  overflowPlatform: '',
  shippingPreference: 'easiest_flat_rate',
  homeNote: '',
  lastTab: 'closet',
  lastItemId: '',
  checklistDone: [],
};
