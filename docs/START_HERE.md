# Start Here — Your 5-Minute Welcome to `csale_toolbox`

Welcome! This toolbox is built to take the tedious, repetitive parts out of selling your used clothes online—while keeping **you 100% in charge** of your prices, photos, and what goes live.

You do **not** need to know how to code, install Python, open PowerShell, or memorize GitHub commands. You just talk to Antigravity in plain English.

---

## First: What Is Backed Up on GitHub vs. What Stays Private?

Your toolbox uses a private GitHub repository (`pkshare/csale_toolbox`) to store your reusable AI instructions and templates—**without** ever uploading your personal clothing photos, price sheets, or buyer information.

| Stored in Your Private GitHub Toolbox | 100% Private & Local-Only (NEVER Uploaded) |
| :--- | :--- |
| Agent rules (`AGENTS.md`) | Your raw photos (`inbox_photos/`) |
| Specialist agent skills (`.agents/skills/`) | Your resized photo copies (`processed_photos/`) |
| Blank templates (`templates/`) | Your personal inventory & prices (`local_inventory/`) |
| Helper scripts (`scripts/`) | Your ready-to-post listings (`exports/`) |
| Plain-English guides (`docs/`) | Buyer messages, addresses, or keys (`private_data/`, `.env`) |

**Built-in safety guarantees:**
- Original photos in `inbox_photos/` are **never** edited or deleted.
- Nothing is **ever** posted live or sent to a buyer without you reviewing and clicking send yourself.
- You cannot accidentally "break" the toolbox—GitHub keeps a complete history of every change.

---

## Your First 5 Steps to Selling Batch #1

Pick just **5–10 garments** to start (don't try to do your whole closet on Day 1!).

### 1. Say Hello & Set Up Your Private Folders
Open `pkshare/csale_toolbox` in Antigravity and paste this into the chat:
> *"Hi! I'm brand new to Antigravity and ready to sell my first batch of clothes. Please set up my private folders for me, and tell me what to do next in plain English—one small step at a time."*

### 2. Share Your First Batch of Clothes
Choose whichever feels easiest:
- **Photo way:** Drop photos of 5–10 items into your `inbox_photos/` folder (one subfolder per item, like `inbox_photos/blue_sweater/`, makes it extra tidy—or just drop them in and let the agent sort them).
- **Quick-list way (no photos yet!):** Just type or dictate a rough list right into the chat (e.g., *"I have 2 pairs of Madewell jeans size 28, an Everlane cashmere sweater size M, a Patagonia fleece..."*).

### 3. Let the Agent Pick Your Best 1–2 Platforms (Max 3 Ever)
Ask Antigravity:
> *"Please run my closet intake and recommend the best 1–2 selling platforms (max 3) for these clothes. Explain the pros and cons in plain English and wait for my OK before locking them in."*

### 4. Photo Check, Pricing & Ready-to-Paste Listings
Once you approve your 1–2 platforms, Antigravity will:
1. Check your photos for any quick high-value missing shots (like a fabric/care tag) and make clean, web-sized copies in `processed_photos/`.
2. Suggest **Quick Sale**, **Sweet Spot**, and **Aim High** prices plus your **estimated take-home after fees**—and wait for your OK.
3. Generate clean copy-paste listing cards inside `exports/` (one file per item, plus a spreadsheet CSV).

### 5. Post, Respond to Offers & Ship With a Coach
When you're ready to post your first item—or when a buyer sends an offer—just tell Antigravity! It will walk you through every tap and draft polite replies for you to approve.

---

## Want an Interactive Narrated Walkthrough?

Open **`docs/build_walkthrough_player.html`** in your web browser for a step-by-step narrated tour you can pause and explore at your own pace!

And whenever you want copy-paste prompts for everyday tasks, open [`docs/DAILY_PROMPTS.md`](DAILY_PROMPTS.md).
