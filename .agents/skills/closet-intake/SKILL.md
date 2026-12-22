---
name: closet-intake
description: Intake a new batch of used clothes from photos in inbox_photos/ or a rough list/voice note. Sets up private local folders if missing, assigns item IDs, extracts visible clothing details without guessing, logs rows into local_inventory/inventory.csv, and recommends the next step.
---

# Closet Intake Skill

Use this skill whenever the user is starting a fresh batch of clothes—whether from photos dropped into `inbox_photos/` or a rough list typed/dictated in chat.

## Step 1: Make Sure Private Local Folders Are Ready

1. Check whether `inbox_photos/`, `processed_photos/`, `local_inventory/`, `exports/`, and `local_inventory/inventory.csv` exist.
2. If any are missing, run:
   ```bash
   python3 scripts/setup_local_folders.py
   ```
   *(If Python is not installed on the user's computer, create those folders directly and copy `templates/inventory_template.csv` to `local_inventory/inventory.csv` without ever overwriting an existing tracker.)*

## Step 2: Gather & Group the Batch

- **If photos were dropped into `inbox_photos/`:**
  - List the files (and any subfolders). If photos are grouped in subfolders (e.g., `inbox_photos/blue_jacket/`), treat each subfolder as one item.
  - If loose photos are mixed together in `inbox_photos/`, inspect them and propose how they group into individual garments (ask the user to confirm if two shots might be different items).
- **If a rough list was pasted or dictated instead of photos:**
  - Work straight from those notes! Don't require photos before doing a quick closet overview and platform recommendation.

## Step 3: Extract What's Clearly Visible (Never Guess!)

For each item, assign the next sequential ID (`ITEM-001`, `ITEM-002`, etc.) and capture:

| Field | Guidance |
| :--- | :--- |
| **Brand** | Exact label name if visible; otherwise mark `Needs check`. |
| **Category / Type** | Specific style (e.g., *high-rise straight jeans*, *merino crewneck sweater*, *midi wrap dress*). |
| **Size** | Tag size as written (plus gender/fit if obvious). |
| **Color / Pattern** | Plain buyer-friendly terms (e.g., *heather oatmeal*, *navy floral*). |
| **Condition Tier** | `NWT` (New With Tags), `NWOT` (New Without Tags), `EUC` (Excellent Used), `GUC` (Good Used), or `Fair` (visible wear/flaw). |
| **Flaws Noted** | Anything visible (pilling, snag, faint mark, missing button) — if unsure whether something is lint/shadow vs. a flaw, flag it as a question! |
| **Season & Bundle Potential** | Note whether it's seasonal (e.g., winter wool coat) or a good candidate to bundle with similar items of the same size. |

## Step 4: Log to `local_inventory/inventory.csv`

- Append each new item as a row with `status = intake_draft` (matching the columns in `templates/inventory_template.csv`).
- Leave `assigned_platform`, `target_price`, and `floor_price` blank until those steps are approved.

## Step 5: Friendly Summary & Next Step

Present a clean, easy-to-scan table of the batch (ID, Item, Size, Condition, Quick Question if needed).
- Ask at most **2–3 quick clarifying questions** at a time (e.g., *"Quick check on ITEM-002: is that tiny spot near the cuff lint or a faint stain?"*).
- Suggest the next step:
  - **If `README.md` still shows `*TBD by agent*` for active platforms:** Recommend running **`platform-selector`** next to lock in the best 1–2 platforms before writing listings.
  - **If platforms are already chosen:** Recommend **`photo-coach`** (if photos need review/resizing) or **`pricing-helper`** (if photos are ready).
