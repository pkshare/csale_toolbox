# csale_toolbox

An agent-based toolbox for selling used clothes online with as little friction as possible.

The agents are set up to handle two roles:
1. **Do the work where they can** — sort and prep photos, pick the right selling platforms, extract item details, write titles and descriptions, suggest pricing bands, and generate ready-to-paste or CSV-ready listings.
2. **Coach and guide the rest** — walk the seller through photography tips, measurements, shipping, pricing trade-offs, and platform posting steps whenever a human hand is needed.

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

## How This Repo Is Organized

- `agents/` — Role prompts and step-by-step workflows (intake, platform selector/router, photo check, listing writer, pricing helper, shipping coach)
- `templates/` — Blank measurement charts, listing formats, and CSV templates
- `scripts/` — Automation helpers (image resizing, batch export, renaming)
- `docs/` — Plain-English guides for getting started and using the chosen 1–3 platforms
- `AGENTS.md` — Core rules telling Antigravity agents how to behave in this workspace

> **Local-only folders (ignored by Git):** Drop raw clothing photos, personal inventory sheets, buyer messages, and `.env` API keys into local folders like `inbox_photos/`, `local_inventory/`, and `exports/` rather than committing them to GitHub.

## Quick Start

1. Clone this repository in Antigravity:
   `git clone https://github.com/pkshare/csale_toolbox.git`
2. Copy `.env.example` to `.env` if any scripts need API keys.
3. Create your local `inbox_photos/` folder and drop in photos or a quick list of the first batch of clothes.
4. Ask your agent to run the intake workflow: it will summarize the clothing mix, **recommend your 1–2 active platforms (max 3)** with a short plain-English explanation, and update the table above once you approve.
5. Follow the agent's coaching to finish measurements/photos, review draft listings, and post.
