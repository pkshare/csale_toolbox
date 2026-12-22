# Learn Agentic AI (As You Sell Your Clothes!)

You already know how to use regular AI chat—you ask a question, it gives an answer, and next week you have to re-explain all your preferences all over again.

**Agentic AI** is the next step up. Instead of just chatting, an agent has:
1. **Persistent Rules** (it remembers how you work across every session),
2. **Modular Skills** (specialist playbooks it loads only when needed), and
3. **Real Tools** (files, templates, and safe scripts it actually reads, edits, and runs for you).

Here is how those exact building blocks work right inside `pkshare/csale_toolbox`.

---

## The 4 Building Blocks in This Toolbox

### 1. Rules (`AGENTS.md`) — The "Employee Handbook"
Antigravity reads `AGENTS.md` automatically at the start of every session.
- **What goes here:** Things that should *always* be true—your coaching tone, privacy rules, the 1–2 (max 3) platform cap, and the **Autonomy Boundary** (what the AI does automatically vs. what requires your "yes").
- **Why it matters:** You never have to re-paste *"Don't use jargon, don't invent fabric content, and ask before setting prices."*

### 2. Skills (`.agents/skills/<name>/SKILL.md`) — "Specialist Hats"
If you tried to cram photo tips, pricing math, listing SEO, and shipping rules into one giant 20-page prompt, the AI would get distracted and forget details.
Instead, Antigravity uses **Progressive Disclosure**:
- At the start of a chat, Antigravity only reads the short 2-line `description` at the top of each skill.
- When you say *"Help me price these 5 sweaters,"* Antigravity puts on **only** the `pricing-helper` hat and loads its full playbook!

### 3. Templates (`templates/`) — Consistent Formats
Templates (`inventory_template.csv`, `measurements_guide.md`, `listing_template.md`) give the AI a clean blueprint so every listing card and spreadsheet column stays tidy and predictable.

### 4. Deterministic Scripts (`scripts/`) — Exact, Repeatable Work
AI models are wonderful at judgment, writing, and coaching—but tiny Python scripts are faster and 100% reliable at mechanical chores like resizing 30 photos to 1600px JPEG or creating 5 folders without typos. Pairing **AI judgment + safe scripts** is a superpower of agentic systems!

---

## How to Become an Agent Builder (In 4 Simple Steps)

You don't need to write a single line of code to design and upgrade your own agents. Just follow this loop every time you work on a batch of clothes:

1. **Run:** Use a skill on 3–5 real items.
2. **Notice:** Spot one small friction point (e.g., *"It forgot to mention my dog-friendly home"* or *"I wish it gave me 3 title choices instead of 1"*).
3. **Refine in Plain English:** Tell Antigravity:
   - *"Update `AGENTS.md` so you always..."* (if it applies to **everything**), OR
   - *"Update `.agents/skills/listing-writer/SKILL.md` so you always..."* (if it applies to **one job**).
4. **Save:** Ask Antigravity to save your improvement to GitHub so your toolbox keeps getting smarter every session!

---

## Fun "Level 2" Skills You Can Invent Next

Once you've sold your first batch, try asking Antigravity to help you build a brand-new skill from scratch! Here are 3 fun ideas:

- **`stale-listing-coach`:** Scans your `local_inventory/inventory.csv` for items listed more than 14 days ago without selling, and suggests a fresh cover photo, title tweak, bundle idea, or 10% price drop.
- **`seasonal-priority-planner`:** Looks at what's still unlisted and tells you which pieces to list *this week* based on the upcoming season (e.g., swim/linen in spring, coats/cashmere in fall).
- **`closet-profit-report`:** Summarizes how much money you've earned so far, your fastest-selling brands, and your average payout per item—pure motivation!

To build any of them, just say:
> *"Teach me how to create a new Antigravity skill called `stale-listing-coach` inside `.agents/skills/`. Ask me 3 quick questions about how I want it to work, draft the `SKILL.md` file, and explain each part in plain English."*
