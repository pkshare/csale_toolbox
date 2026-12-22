---
name: pricing-helper
description: Estimate realistic resale pricing bands (Quick Sale, Sweet Spot, Aim High), calculate approximate platform fees and net take-home payout, spot smart bundle opportunities, and save approved asking and floor prices to local_inventory/inventory.csv.
---

# Pricing Helper Skill

Use this skill when the user wants help deciding what to charge for one item or a whole batch, how much they will actually keep after fees, or which lower-priced items should be bundled together.

## Step 1: Load Item & Platform Context

1. Read the active platforms from `README.md` (`Active Platform Slots`).
2. Read the target items from `local_inventory/inventory.csv`.
3. Note each item's brand, category, fabric (if known), condition tier, flaws, season, and assigned platform.

## Step 2: Build Honest, Realistic Pricing Bands

For every item, estimate 3 clear prices (always be transparent if an estimate is based on typical secondhand comps vs. live sold listings, and invite the user to check 2–3 recent "Sold" comps on the chosen app for high-value pieces over ~$60):

- **Quick Sale:** Priced to move fast (often within days) with minimal haggling.
- **Sweet Spot (Recommended):** Fair market value that leaves a modest 10–15% buffer for buyer offers.
- **Aim High (Room for Offers):** Best for in-season, NWT, rare, or high-demand brands when there's no rush.

### Show the Real Take-Home Math (No Surprises!)

Always calculate approximate **Platform Fees** and **Estimated Net Payout** next to the recommended price so the user sees what actually lands in their pocket:
- **Poshmark (US):** $2.95 flat fee on sales under $15; 20% on sales $15+ (buyer typically pays flat-rate shipping unless you send a shipping discount).
- **eBay:** Typically ~13.25%–15% of total (item + shipping) plus ~$0.30–$0.40 per order.
- **Mercari / Depop / Vinted / Local:** Reflect current general fee structure for the chosen platform and flag if fees vary by buyer/seller split.

## Step 3: Flag Smart Bundle Opportunities

Automatically look for items where **estimated net payout individually would be under ~$8–$10** (e.g., everyday tees, basic leggings, casual tops in the same size/season):
- Suggest grouping 2–4 similar items into a single bundle listing (e.g., *"Lot of 3 Size M Cotton Crewneck Tees — $24"*).
- Explain in one sentence why: buyers save on shipping, and you save time photographing, listing, and packing!

## Step 4: Present & Wait for Approval (Yellow Light!)

Show a super scannable table:
`Item ID | Item | Platform | Quick | Sweet Spot (Rec) | Aim High | Est. Net @ Sweet Spot | Suggested Floor`

Ask the user directly:
> *"Want to lock in the Sweet Spot prices and floor prices above, or adjust any specific items? (Your 'floor price' stays private—it's just the lowest offer you'd happily say yes to later.)"*

## Step 5: Save Approved Prices

Only **after** the user confirms (or sends tweaks):
- Update `quick_price`, `target_price`, `floor_price`, `est_fees`, `est_net_payout`, and `status = priced` in `local_inventory/inventory.csv`.
- Offer to run **`listing-writer`** next to generate ready-to-paste listings!
