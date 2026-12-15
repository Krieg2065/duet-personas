<div align="center">

<img src="extension/icons/icon128.png" width="76" height="76" alt="Duet Personas icon" />

# Duet Personas

**Give some soul to Claude Duet.**

Turn Claude Duet’s enterprise Slack-style `#channels` into living, personified AI bots — inspired by Grok’s bot and OpenAI’s Dots — using Claude’s exact native dark palette and zero redesign bloat.

[![Manifest V3](https://img.shields.io/badge/Chrome%20Extension-Manifest%20V3-D87756?style=flat-square)](extension/manifest.json)
[![100% Local](https://img.shields.io/badge/Privacy-100%25%20Local-629A87?style=flat-square)](#privacy)
[![License: MIT](https://img.shields.io/badge/License-MIT-6A9ACC?style=flat-square)](LICENSE)

<br />

<img src="docs/screenshots/before-after.png" alt="Before and after comparison showing native Claude Duet channels transformed into Duet Personas bots" width="680" />

</div>

---

## Why I Built This

Claude Duet is great, but talking to your AI agents inside an enterprise Slack channel list feels strangely cold and mechanical. Every agent is reduced to a generic calendar, folder, or globe icon in a sidebar.

I wanted each Claude Duet agent to feel like a **personified bot** — closer to **Grok’s bot** or **OpenAI’s Dots** — with a face, a subtle presence, and a distinct personality, without fighting Claude’s own branding or cluttering the chat.

**Duet Personas** enhances Claude Duet’s native sidebar in-place. It keeps Claude’s exact 10 flat colors, native dark UI, drag-and-drop reordering, `Sessions` list, blue unread dots, account bar, and chat feed completely intact. **It simply gives some soul to Claude Duet.**

---

## In Action

### Personified Workspace & Top-Left Active Bot Header

Each channel gets an animated geometric Bot persona (or breathing Living Dot) in Claude’s native color palette, while `Everything` becomes your **Primary Orchestrator**. The active Bot also replaces the channel icon in the top-left chat header and tracks seamlessly when you hide or show the sidebar.

<p align="center">
  <img src="docs/screenshots/sidebar-personas.png" alt="Duet Personas running live inside Claude Duet dark workspace" width="100%" />
</p>

### Visual Bot Picker & Native “Create new Bot” Flow

Click the sliders icon on any agent — or click `+` → **New channel** inside Claude Duet — to pick from **13 animated geometric bot shapes + 2 living dot variants** and Claude’s **10 flat native colors** with instant live previews. Creating a Bot submits Claude’s native channel dialog under the hood and binds your chosen persona immediately.

<p align="center">
  <img src="docs/screenshots/create-bot-modal.png" alt="Create new Bot visual picker modal with 15 avatar shapes and 10 native Claude colors" width="100%" />
</p>

---

## Features

- **Personified Animated Bots & Living Dots:** 13 flat geometric bot silhouettes (staggered idle float, subtle glances & blinks, hover perk-up, working bounce) plus 2 breathing Living Dot styles.
- **Primary Orchestrator:** Promotes Claude Duet’s `Everything` view into your **Primary Orchestrator** at the top of the rail.
- **Claude’s Exact Native Palette (Zero Gradients):** Uses Claude Duet’s exact 10 flat channel colors and automatically inherits each channel’s existing color.
- **In-Place Native Enhancement:** Enhances Claude’s real sidebar DOM in-place — native **drag-and-drop reordering**, collapsible channel groups, **Sessions** section, **blue unread dots**, **Hide/Show sidebar**, and the native account bar all keep working naturally.
- **Native “New channel” → “Create new Bot”:** Intercepts Claude’s channel creation modal with a visual Bot studio and binds the persona on creation.
- **Quick Agent Switcher (`⌘K`) & Instant Native Toggle (`⌥P`):** Jump between bots from the keyboard or flip back to raw Claude Duet in one click.
- **Cross-Device Sync:** Automatic sync across signed-in Chrome profiles via `chrome.storage.sync`, plus an optional self-hosted Cloudflare Worker (`cloud-sync/`) for syncing across different Chromium browsers.

---

## Install in 20 Seconds

Works on **Chrome, Aside Browser, Arc, Brave, Edge, and Vivaldi**.

### Option A — Download Latest Release ZIP (Recommended)

1. Download the latest `duet-personas-extension-*.zip` from **[Releases](https://github.com/Krieg2065/duet-personas/releases/latest)** and unzip it.
2. Open `chrome://extensions` in your browser.
3. Toggle **Developer mode** ON (top-right).
4. Click **Load unpacked** and select the unzipped `extension` folder.
5. Open or reload **[`claude.ai/duet`](https://claude.ai/duet)**.

### Option B — Clone from GitHub

```bash
git clone https://github.com/Krieg2065/duet-personas.git
```

Then open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and select `duet-personas/extension`.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `⌘K` / `Ctrl+K` | Open Quick Agent Switcher |
| `⌥P` / `Alt+P` | Toggle between Duet Personas and native Claude Duet |
| `Esc` | Close Bot picker, Quick Switcher, or Settings |

---

## Multi-Device Sync (Optional Cloudflare Worker)

Personas sync automatically across the same Chrome profile via `chrome.storage.sync`. To sync across different browsers or accounts (e.g., Aside + Chrome, Mac + Windows), deploy the included zero-dependency worker in [`cloud-sync/`](cloud-sync/):

```bash
cd cloud-sync
npm install
npx wrangler kv namespace create PERSONAS_KV
# Paste the returned KV id into cloud-sync/wrangler.toml
npx wrangler secret put SYNC_TOKEN
npx wrangler deploy
```

Then click the **cloud icon** in the Duet Personas sidebar header, enter your Worker URL and `SYNC_TOKEN`, and click **Save Config → Sync Now**. Only persona metadata (names, shapes, colors, pins) is ever synced.

---

## Privacy

- **100% local in your browser.**
- **Zero telemetry, zero tracking, zero API keys.**
- **Never reads, modifies, or transmits your Claude credentials, cookies, or chat messages.**

---

## Development & Tests

```bash
node tests/run-tests.mjs
```

## Disclaimer

This is an independent, unofficial community extension for Claude Duet and is not affiliated with, endorsed by, or sponsored by Anthropic.
