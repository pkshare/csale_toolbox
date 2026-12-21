# csale_toolbox

An agent-based toolbox for selling used clothes online with as little friction as possible—and learning how agentic AI works along the way.

The agents are set up to handle two roles:
1. **Do the work where they can** — inspect photos, pick the right selling platforms, extract item details, resize and organize photo copies, write titles and descriptions, estimate pricing bands, and generate ready-to-paste or CSV-ready listings.
2. **Coach and guide the rest** — walk the seller through photography tips, measurements, shipping, pricing trade-offs, buyer offers, and platform posting steps whenever a human hand is needed.

---

## New Here? Start Here!

You do **not** need to know how to code or use GitHub commands to use this toolbox.

- Open [`docs/START_HERE.md`](docs/START_HERE.md) for a friendly 5-minute welcome guide.
- Open [`docs/build_walkthrough_player.html`](docs/build_walkthrough_player.html) in any web browser for an interactive, narrated walkthrough of how this toolbox was built and how each agent works.
- Check [`docs/DAILY_PROMPTS.md`](docs/DAILY_PROMPTS.md) for ready-to-paste everyday requests.
- Read [`docs/LEARN_AGENTIC_AI.md`](docs/LEARN_AGENTIC_AI.md) to learn how to tweak existing agents or invent brand-new ones in plain English.

---

## Platform Strategy (Simple First)

Rather than spreading listings everywhere, agents pick the best platforms for the actual clothes being sold—while keeping the setup lightweight:

* **Default target:** **1–2 active platforms**
* **Hard cap:** **3 platforms maximum** (if a new platform makes more sense later, it should replace one rather than add a 4th)
* **How agents decide:** When reviewing the initial batch of clothes (and periodically as inventory shifts), agents weigh brand/value tier, style and trend appeal, item condition, bundle potential, shipping weight, and seller effort/fees to recommend the strongest 1–2 platforms (plus an optional 3rd if needed).
* **Candidate pool:** General-purpose and clothing resale options such as eBay, Poshmark, Depop, Mercari, Vinted, or Facebook Marketplace (feel free to swap in regional equivalents).
* **Per-item routing:** Once the active platforms are chosen, agents assign each piece to the best-matching slot—and only cross-list when the expected upside justifies the extra work.

### Active Platform Slots

| Slot | Platform | Best Fit / Clothing Types | Status |
| :--- | :--- | :--- | :--- |
| **Primary (1)** | *TBD by agent* | Highest-volume or best overall fit for the closet | Pending initial inventory review |
| **Secondary (2)** | *TBD by agent* | Covers a distinct tier or style the primary slot misses | Optional — add if clearly worthwhile |
| **Overflow (3 max)** | *TBD by agent* | Only for niche, high-value, or bulky local-pickup items | Keep empty unless needed |

---

## How This Repo Is Organized

- `AGENTS.md` — The core rulebook Antigravity reads automatically every session (tone, privacy rules, autonomy boundaries, and platform guardrails).
- `.agents/skills/` — **6 specialist agent workflows** Antigravity automatically discovers and loads on demand:
  - `closet-intake` — Reviews your photos or rough notes and logs items into your private inventory sheet.
  - `platform-selector` — Picks your best 1–2 platforms (hard cap 3) based on your actual clothes.
  - `photo-coach` — Checks photos for missing angles/tags and preps clean web-ready copies.
  - `pricing-helper` — Estimates pricing bands, fees, net payout, and smart bundle ideas.
  - `listing-writer` — Generates ready-to-paste listings and platform CSVs in `exports/`.
  - `shipping-and-sales-coach` — Coaches you through posting, buyer offers, packing, and shipping.
- `templates/` — Blank inventory spreadsheet headers, flat-lay measurement cheat sheet, and listing format.
- `scripts/` — Safe automation helpers (`setup_local_folders.py` and `prep_photos.py`).
- `docs/` — Plain-English guides, copy-paste prompts, and the interactive narrated walkthrough player.

> **Your private data stays private (ignored by Git):** Raw clothing photos, resized copies, personal inventory sheets, buyer messages, ready-to-post exports, and `.env` API keys live in local-only folders (`inbox_photos/`, `processed_photos/`, `local_inventory/`, `exports/`, `private_data/`) and are never uploaded to GitHub.

---

## Quick Start (Zero Coding Needed)

1. Open **`https://github.com/pkshare/csale_toolbox`** in Antigravity (see [`docs/START_HERE.md`](docs/START_HERE.md) for literal click-by-click instructions).
2. In the Antigravity chat box, type:
   > *"Hi! Please set up my private local folders and walk me through starting my first batch of clothes, one step at a time."*
3. Drop photos of your first 5–10 items into `inbox_photos/` (or just type/dictate a quick list of what you have).
4. Ask Antigravity to run the intake workflow: it will summarize your clothing mix, **recommend your 1–2 active platforms (max 3)** in plain English, and update the table above once you approve.
5. Follow the agent's coaching to finish any needed measurements or photos, approve your prices, and copy-paste your ready-to-post listings!
