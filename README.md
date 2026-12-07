# Duet Personas

> **Unofficial Chrome / Chromium extension for [Claude Duet](https://claude.ai/duet)** — gives your Claude Duet channels animated geometric Bot personas and living dots while keeping Claude's exact original colors, native top navigation bar, account selector footer, and chat feed completely untouched.

100% local in your browser. Zero tracking, zero API keys, and never reads or transmits your chat messages.

---

## Features

- **Primary Orchestrator + Animated Bot Roster:** Styles `Everything` (`/duet`) as your **Primary Orchestrator** and replaces Slack-style channel icons with animated geometric Bot characters (staggered idle float/tilt, eye glances + blinks, hover perk-up, working bounce) or breathing Living Dots.
- **Claude's Exact Native Palette (Zero Gradients):** Uses Claude Duet's exact 10 flat channel colors and automatically honors each channel's existing color.
- **Visual Bot Picker & Native "Create new Bot" Flow:** Customize any persona — or click `+ → New channel` — with a visual 3×5 grid of live mini-previews (13 geometric bot shapes + 2 living dot variants) and Claude's 10 flat circular color swatches.
- **Top-Left Header Bot Icon Swap:** Replaces only the active channel icon next to the channel name dropdown in the chat header, tracking seamlessly when you hide/show the sidebar.
- **Native Claude UI Preserved:** Keeps Claude Duet's native top bar, `Hide/Show sidebar` toggle, native account footer, messages, mascot, and composer 100% untouched.
- **Quick Agent Switcher (`⌘K`) & Instant Native Toggle (`⌥P`):** Jump between agents instantly or toggle back to raw Claude Duet with one click.
- **Multi-Device Persona Sync:** Uses `chrome.storage.sync` automatically across signed-in Chrome profiles, plus an optional self-hosted Cloudflare Worker (`cloud-sync/`) for syncing across different browsers/devices (Chrome, Arc, Brave, Aside, Edge).

---

## Install in 20 Seconds (Any Desktop Chromium Browser)

Works on **Chrome, Aside Browser, Arc, Brave, Edge, and Vivaldi**.

### Option A — Download Release ZIP (No Git needed)
1. Download **`duet-personas-extension-v1.0.0.zip`** from the [Latest Release](https://github.com/Krieg2065/duet-personas/releases/latest) and unzip it.
2. Open `chrome://extensions` in your browser.
3. Turn **Developer mode** ON (top-right).
4. Click **Load unpacked** and select the unzipped `extension` folder.
5. Open or reload [`https://claude.ai/duet`](https://claude.ai/duet).

### Option B — Clone from GitHub
```bash
git clone https://github.com/Krieg2065/duet-personas.git
```
Then load `duet-personas/extension` via `chrome://extensions` → **Developer mode** → **Load unpacked**.

---

## Using on Multiple Devices

1. Install the extension on each desktop browser (Option A or B above).
2. **Syncing personas automatically:**
   - **Same Chrome Google account:** Personas sync automatically via `chrome.storage.sync`.
   - **Different browsers or accounts (e.g. Aside + Chrome, Mac + Windows):** Deploy the optional free Cloudflare Worker in `cloud-sync/`:

```bash
cd cloud-sync
npm install
npx wrangler kv namespace create PERSONAS_KV
# Paste the returned KV id into wrangler.toml
npx wrangler secret put SYNC_TOKEN
npx wrangler deploy
```

Then click the **cloud icon** in the Duet Personas sidebar header, paste your Worker URL (`https://duet-personas-sync.<you>.workers.dev`) and `SYNC_TOKEN`, and click **Save Config → Sync Now** on both devices. Only persona metadata (names, shapes, colors, pins) is synced—never cookies or messages.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `⌘K` / `Ctrl+K` | Open Quick Agent Switcher |
| `⌥P` / `Alt+P` | Toggle between Duet Personas and native Claude Duet |
| `Esc` | Close Bot picker, Quick Switcher, or Settings |

---

## Run Tests

```bash
node tests/run-tests.mjs
```

## Disclaimer

This is an independent, unofficial community extension and is not affiliated with, endorsed by, or sponsored by Anthropic.
