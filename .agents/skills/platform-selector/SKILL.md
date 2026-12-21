---
name: platform-selector
description: Evaluate the seller's clothing mix and recommend the best 1–2 active resale platforms (strict hard cap of 3 ever). Explains trade-offs in plain English, waits for approval, updates the Active Platform Slots table in README.md, and routes items in local_inventory/inventory.csv.
---

# Platform Selector & Router Skill

Use this skill after the first intake batch (or whenever the seller asks which apps/websites to sell on, or wants to revisit her platform mix).

## Non-Negotiable Strategy Rules

- **Default target:** **1–2 active platforms.** Keep life simple!
- **Hard cap:** **3 platforms maximum—ever.**
- **Replace, never expand:** If a better platform emerges later, propose *swapping out* an existing slot rather than adding a 4th.
- **No unnecessary cross-listing:** Assign every item to its single best active slot. Only suggest cross-listing a piece to a second active platform when expected profit (e.g., higher-value brand or slow niche item) clearly justifies the extra effort.

## Step 1: Analyze the Closet Mix

Read `local_inventory/inventory.csv` (or summarize the seller's rough closet description) across 6 dimensions:
1. **Brand & Value Tier:** Everyday mall brands vs. mid-tier contemporary (e.g., Madewell, Everlane, Lululemon, Patagonia) vs. designer/vintage.
2. **Style & Trend Appeal:** Classic/workwear, streetwear/Y2K/vintage, athletic/outdoor, or casual basics.
3. **Condition & Price Range:** Under $20 basics (better bundled!) vs. $25–$80 sweet spot vs. $100+ statement items.
4. **Shipping Weight:** Lightweight tops/dresses vs. heavy coats, boots, or denim bundles.
5. **Seller Effort Preference:** Ask 1 quick question if unknown: *"Do you prefer the absolute easiest shipping (one flat-rate label, zero weighing) or maximizing payout even if you weigh packages on a kitchen scale?"*
6. **Location / Region:** Confirm country/region (default US unless told otherwise) so platform choices match local availability.

## Step 2: Score the Candidate Pool

Evaluate realistic options (do not pitch obscure apps unless uniquely suited):
- **Poshmark** — Easiest shipping (flat-rate label up to 5 lbs), great for women's mid-tier/contemporary/activewear and bundles; higher flat fee (~20% over $15), rewards occasional sharing/offers.
- **eBay** — Huge search-driven buyer base, great for specific brands, menswear, shoes, outdoor gear, vintage, and higher-ticket items; lower fees (~13–15%), requires weighing packages for accurate shipping.
- **Depop** — Strong for trendy, Y2K, vintage, streetwear, and Gen-Z/younger aesthetics; lightweight checkout, strong styling/aesthetic photo expectations.
- **Mercari** — Good general-purpose backup for casual basics, quick-turn household/apparel mixes, and lightweight items with straightforward shipping tiers.
- **Vinted** — Strong in Europe/UK and solid for lower-priced everyday staples where buyers pay shipping/protection fees.
- **Facebook Marketplace / Local Buy-Sell** — Ideal **Overflow (Slot 3)** ONLY for bulky coats, boots, or big same-size closet lots where shipping isn't worth it.

## Step 3: Present a Crisp Recommendation (Wait for Approval!)

Show a short plain-English recommendation table:

| Slot | Recommended Platform | Why It Fits *Your* Clothes | Trade-off to Know |
| :--- | :--- | :--- | :--- |
| **Primary (1)** | ... | ... | ... |
| **Secondary (2)** | *(Optional)* | ... | ... |
| **Overflow (3 max)** | *(Keep empty unless clearly needed)* | ... | ... |

Also include 2–3 short bullets on **which platforms we are skipping and why** (e.g., *"Skipping Depop for now because most pieces are classic workwear/contemporary rather than Y2K/streetwear—no need to learn another app."*).

**Pause here and ask:** *"Does this 1–2 platform setup feel right to you, or would you like to swap anything before I lock it in?"*

## Step 4: Apply After Explicit Approval

Once the seller approves:
1. Update the **Active Platform Slots** table in `README.md` with the approved platforms, best-fit notes, and `Active` status.
2. Fill in `assigned_platform` (and `cross_list_platform` only where truly worthwhile) for each item in `local_inventory/inventory.csv`.
3. Remind her that updating `README.md` is a shared toolbox improvement you can save to GitHub whenever she's ready (while `inventory.csv` stays private).
