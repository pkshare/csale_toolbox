# Start Here — Your 5-Minute Welcome to `csale_toolbox`

Welcome! This toolbox is built to take the tedious, repetitive parts out of selling used clothes online—while letting **you stay 100% in charge** of prices, photos, and what goes live.

You do **not** need to know how to code, use a terminal, or memorize GitHub commands. You just talk to Antigravity in plain English.

---

## First: What Stays Private vs. What Is Shared?

You and your friend share this toolbox (`pkshare/csale_toolbox`) so you can both improve the AI agents together—**without** ever sharing your personal closet photos or buyer information.

| Shared on GitHub (both of you see & improve) | 100% Private on Your Side (NEVER uploaded) |
| :--- | :--- |
| Agent rules (`AGENTS.md`) | Your raw photos (`inbox_photos/`) |
| Specialist agent skills (`.agents/skills/`) | Your resized photos (`processed_photos/`) |
| Blank templates (`templates/`) | Your personal inventory & prices (`local_inventory/`) |
| Helper scripts (`scripts/`) | Your ready-to-post listings (`exports/`) |
| Plain-English guides (`docs/`) | Buyer messages, addresses, or keys (`private_data/`, `.env`) |

**Built-in safety guarantees:**
- Original photos in `inbox_photos/` are **never** edited or deleted.
- Nothing is **ever** posted live or sent to a buyer without you reviewing and clicking send yourself.
- You cannot accidentally "break" the toolbox—GitHub keeps a complete history of every change.

---

## Your First 5 Steps to Selling Batch #1

Pick just **5–10 garments** to start (don't try to do the whole closet on Day 1!).

### 1. Say Hello & Set Up Your Private Folders
Open `pkshare/csale_toolbox` in Antigravity and paste this into the chat:
> *"Hi! I'm brand new to Antigravity and ready to sell my first batch of clothes. Please run our folder setup script so my private folders are ready, and tell me what to do next in plain English."*

### 2. Share Your First Batch of Clothes
Choose whichever feels easiest:
- **Photo way:** Drop photos of 5–10 items into the `inbox_photos/` folder (one subfolder per item, like `inbox_photos/blue_sweater/`, makes it extra tidy—or just drop them in and let the agent sort them).
- **Quick-list way (no photos yet!):** Just type or dictate a rough list right into the chat (e.g., *"I have 2 pairs of Madewell jeans size 28, an Everlane cashmere sweater size M, a Patagonia fleece..."*).

### 3. Let the Agent Pick Your Best 1–2 Platforms (Max 3 Ever)
Ask Antigravity:
> *"Please run our closet intake and recommend the best 1–2 selling platforms (max 3) for these clothes. Explain the pros and cons in plain English and wait for my OK before locking them in."*

### 4. Photo Check, Pricing & Ready-to-Paste Listings
Once you approve your 1–2 platforms, Antigravity will:
1. Check your photos for any quick high-value missing shots (like a fabric/care tag) and make clean, web-sized copies in `processed_photos/`.
2. Suggest **Quick Sale**, **Sweet Spot**, and **Aim High** prices plus your **estimated take-home after fees**—and wait for your OK.
3. Generate clean copy-paste listing cards inside `exports/` (one file per item, plus a spreadsheet CSV).

### 5. Post, Respond to Offers & Ship With a Coach
When you're ready to post your first item—or when a buyer sends an offer—just tell Antigravity! It will walk you through every tap and draft polite replies for you to approve.

---

## Want to Watch How All of This Was Built?

Open **`docs/build_walkthrough_player.html`** in your browser for an interactive, narrated step-by-step replay showing every file in this toolbox and what it does!

And whenever you want copy-paste prompts for everyday tasks, open [`docs/DAILY_PROMPTS.md`](DAILY_PROMPTS.md).
