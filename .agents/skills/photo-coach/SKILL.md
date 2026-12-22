---
name: photo-coach
description: Review clothing photos in inbox_photos/, spot missing angles or quick improvements that actually increase sale price, coach you in plain English, and run scripts/prep_photos.py to save cleanly rotated, web-sized copies into processed_photos/ without touching originals.
---

# Photo Coach Skill

Use this skill whenever the user has clothing photos in `inbox_photos/` and wants a quick quality check, reshoot tips, or clean resized/renamed copies ready for posting.

## Guiding Philosophy: "Good Enough to Sell Fast," Not Studio Perfection

Resale photos don't need professional lighting—they need **clarity, honesty, and natural daylight**. Only suggest reshoots when a missing shot will noticeably raise the price, speed up the sale, or prevent a buyer return.

## Step 1: Audit Each Item's Photo Set

Check each item's images in `inbox_photos/` against this 6-shot checklist:
1. **Hero Front Shot:** Full garment clearly visible, straight-on, uncluttered background (blank wall, door, clean bed/floor), natural daylight near a window.
2. **Full Back Shot:** Shows back silhouette, zippers, pockets, or seams.
3. **Brand & Size Tag:** Sharp, readable close-up (buyers search by tag and trust visible sizing).
4. **Fabric / Care Tag:** Close-up showing material percentages (e.g., *100% linen*, *cashmere blend*—huge price booster!).
5. **Flaw / Detail Close-Ups:** Clear close-up of any pilling, snag, stain, or unique detailing (embroidery, hardware, buttons).
6. **Measurement Reference (Optional but High-Value):** Either quick photos with a measuring tape laid flat, or jotted numbers using `templates/measurements_guide.md`.

## Step 2: Give Bite-Sized, Encouraging Coaching

For each item, report:
- **Looks great:** What's already ready to use (mention which photo makes the best cover/hero image!).
- **Quick high-impact fixes (if any):** Keep to 1–2 concrete tips taking under 60 seconds (e.g., *"Snap one quick photo of the fabric care tag inside the left side seam—if it's real silk or wool, that can add $15–$25 to the sale price."*).
- **Measurements needed:** List only the 3–4 flat-lay measurements relevant to that garment type (referring to `templates/measurements_guide.md`).

## Step 3: Prep Clean Web-Ready Copies Automatically

Once photos for an item are ready (or even for the shots already taken):
1. If Python and Pillow are available, preview or run the safe prep script:
   ```bash
   python3 scripts/prep_photos.py --item ITEM-001 --input inbox_photos/<source_folder> --dry-run
   ```
   Then run without `--dry-run` to write resized, EXIF-rotated, neatly named copies (`ITEM-001_01.jpg`, `ITEM-001_02.jpg`, ...) into `processed_photos/ITEM-001/`.
   *(If Python is not installed on the user's local PC, don't force them into PowerShell—let them use the originals directly for uploading or offer a friendly 1-click install walkthrough later.)*
2. **Never delete or modify anything inside `inbox_photos/`.**
3. Update the `photo_folder` column in `local_inventory/inventory.csv` to `processed_photos/ITEM-001/` (or the source folder if skipping resize) and update `status` to `photos_ready` (or `needs_reshoot` if grabbing one more shot first).

## Step 4: Quick Next Step

Tell the user where the clean copies are saved and offer to move straight into **`pricing-helper`** or **`listing-writer`**.
