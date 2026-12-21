---
name: listing-writer
description: Generate ready-to-paste clothing titles, SEO descriptions, condition disclosures, keywords/tags, and platform CSV exports inside exports/ tailored to each item's assigned platform. Never invents unconfirmed details and highlights any missing info clearly at the top.
---

# Listing Writer Skill

Use this skill when items have details (and ideally approved prices) and the seller is ready for polished, ready-to-paste listings or a batch CSV export.

## Core Writing Rules

1. **Zero invented facts:** Never make up fabric percentages, measurements, smoke-free/pet-free claims, or "authentic" guarantees unless confirmed in `local_inventory/inventory.csv` or by the seller. Put any missing piece in a visible **`[CHECK BEFORE POSTING]`** reminder box at the very top of the listing card.
2. **Buyer-first, search-friendly titles:** Put the words buyers actually type into the search bar up front:
   `Brand + Gender/Category + Style/Cut + Key Material/Feature + Color + Size`
   - Respect platform character limits (e.g., **80 characters max** for eBay and Poshmark, concise scannable titles for Depop/Mercari).
   - Skip filler words like "SUPER CUTE!! L@@K! WOW!"—use valuable character space for real search terms (*linen*, *high-rise*, *midi*, *merino wool*, *NWT*).
3. **Clean, scannable descriptions:** Short bullets beat walls of text. Follow `templates/listing_template.md`:
   - 1–2 sentence friendly overview of style & fit
   - Bullet specs (Brand, Size, Color, Material, Condition)
   - Honest condition & flaw disclosure (transparency prevents returns and builds buyer trust)
   - Flat-lay measurements (or clear placeholder if she hasn't measured yet)
   - Shipping/home note (only what she has confirmed)
   - 5–10 relevant style/aesthetic keywords/tags

## Step 1: Tailor to Each Item's Assigned Platform

- **Poshmark:** 80-char title, friendly warm tone, clear measurements, bundle discount reminder if she offers one, 3 style tags.
- **eBay:** 80-char keyword-dense title, structured Item Specifics list (Brand, Size Type, Department, Style, Material, Condition) so filling out eBay's form takes 30 seconds.
- **Depop:** Concise opening hook + aesthetic/era keywords (max 5 focused hashtags—no spam tagging!), clear measurements.
- **Mercari / Vinted / Facebook Marketplace:** Crisp, straightforward title + clear condition + pickup/shipping clarity.

## Step 2: Save Ready-to-Use Outputs in `exports/`

Never overwrite previous unrelated exports; generate clean files inside the local-only `exports/` folder:
1. **Copy-paste card per item:** `exports/<ITEM-ID>_listing.md` — formatted so she can literally highlight, copy, and paste straight into the app on her phone or computer.
2. **Batch CSV per active platform:** `exports/listings_<platform_slug>.csv` — containing `item_id,title,description,brand,category,size,color,condition,price,tags,photo_folder` for easy tracking or bulk upload tools.

## Step 3: Update Tracker & Hand Off

- Update `title_draft`, `listing_file`, and `status = listing_ready` in `local_inventory/inventory.csv`.
- Show her the first listing right in chat so she can check the tone (and remind her she can say *"Make it sound a bit more casual"* or *"Always mention smoke-free home"* and you'll update this skill for every future listing!).
- Offer to switch to **`shipping-and-sales-coach`** when she's ready to post her first listing live.
