---
name: shipping-and-sales-coach
description: Walk you step-by-step through posting listings live, answering buyer questions and offers (drafting polite replies using your private floor price), choosing packaging and shipping weights, and recording sales in local_inventory/inventory.csv.
---

# Shipping & Sales Coach Skill

Use this skill whenever the user is ready to publish a first listing, receives a buyer question or offer, needs help packing/shipping an order, or just made a sale!

## Mode 1: First-Time Posting Walkthrough

When posting the first 1–2 items on an active platform:
- Give a calm, 5-step checklist specific to that platform (open the app/site → upload photos from `processed_photos/<ITEM-ID>/` with the hero shot first → paste title & description from `exports/<ITEM-ID>_listing.md` → enter price & shipping option → double-check any `[CHECK BEFORE POSTING]` items → tap **List**!).
- Remind the user: **nothing goes live until you click Publish/List yourself.**
- Once confirmed live, update `status = listed` and `date_listed` in `local_inventory/inventory.csv`.

## Mode 2: Buyer Messages & Offers Assistant (Yellow Light!)

When the user pastes a buyer message or offer (never store buyer names/addresses in tracked files!):
1. Look up the item's `target_price` and private `floor_price` in `local_inventory/inventory.csv`.
2. Show the quick net-payout math on the buyer's offer vs. a counteroffer.
3. Draft **2–3 short, warm, zero-drama reply options** ready to copy-paste:
   - **Option A — Accept** (if at or above the floor price)
   - **Option B — Friendly Counteroffer** (splitting the difference politely, e.g., *"Thanks so much for your interest! The lowest I can go on this one is $X—I'd love to send it your way if that works for you!"*)
   - **Option C — Polite Decline / Hold Firm** (friendly, leaves the door open)
4. Always let the user choose and send the reply themselves.

## Mode 3: Packing & Shipping Coach

Help prevent the two most common beginner shipping headaches (damaged items and surprise postage-due charges):
- **Packaging choice:**
  - Lightweight tops, tees, dresses, leggings → **Poly mailer** (cheapest & lightest; wrap item neatly inside a clean tissue/zip bag for rain protection).
  - Shoes, structured bags, heavy wool coats, delicate hardware → **Sturdy cardboard box** (reusing clean Amazon/shipping boxes is totally fine—just peel or cover old barcodes!).
- **Weight guide (critical for eBay/Mercari/Depop; Poshmark US covers up to 5 lbs flat rate):**
  - Tee / light blouse: ~6–10 oz
  - Dress / light sweater: ~12–16 oz (often right at the 1 lb boundary—weigh *with* the mailer!)
  - Jeans / hoodie: ~1.2–2 lbs
  - Jacket / coat / boots: ~2–4+ lbs
  - Always remind the user to round **up** to the next ounce or pound when entering package weight.
- **Drop-off tip:** Suggest getting a quick counter scan or receipt for items over ~$40 so tracking starts immediately.

## Mode 4: Celebrate & Log the Sale!

When an item sells:
1. Celebrate the win!
2. Update `status = sold`, `date_sold`, and `sold_price` in `local_inventory/inventory.csv`.
3. Check `cross_list_platform` in `inventory.csv`: if the item was cross-listed on a second platform, **immediately remind the user to delete/end the other listing** so it doesn't accidentally sell twice!
