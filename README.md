# csale_toolbox
# csale_toolbox

An agent-based toolbox for selling used clothes online with as little friction as possible.

The agents are set up to handle two roles:
1. **Do the work where they can** — sort and prep photos, write titles/descriptions, estimate pricing bands, extract item details, and generate ready-to-paste or CSV-ready listings.
2. **Coach and guide the rest** — walk the seller through photography tips, measurements, shipping, pricing trade-offs, and platform posting steps whenever a human hand is needed.

## How This Repo Is Organized

- `agents/` — Role prompts and step-by-step workflows (intake, photo check, listing writer, pricing helper, shipping coach)
- `templates/` — Blank measurement charts, listing formats, and CSV templates
- `scripts/` — Automation helpers (image resizing, batch export, renaming)
- `docs/` — Plain-English guides for getting started and using each platform
- `AGENTS.md` — Core rules telling Antigravity agents how to behave in this workspace

> **Local-only folders (ignored by Git):** Drop raw clothing photos, personal inventory sheets, buyer messages, and `.env` API keys into local folders like `inbox_photos/`, `local_inventory/`, and `exports/` rather than committing them to GitHub.

## Quick Start

1. Clone this repository in Antigravity:
   `git clone https://github.com/pkshare/csale_toolbox.git`
2. Copy `.env.example` to `.env` if any scripts need API keys.
3. Create your local `inbox_photos/` folder and drop in photos of the first item (or batch).
4. Ask your agent to run the intake workflow and coach you through pricing and posting.

## Current Target Platforms

- [ ] Platform 1 (e.g., eBay / Poshmark / Depop / Mercari / Vinted / FB Marketplace)
- [ ] Platform 2
