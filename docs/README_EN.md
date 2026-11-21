<div align="center">
  <img src="../src/assets/app-icon.png" width="96" alt="WuWa Gacha Export" />
  <h1>WuWa Gacha Export</h1>
  <p>Zero-ban-risk local desktop convene exporter & analyzer for Wuthering Waves (CN & Global · Windows / macOS / Linux)</p>
  <p><a href="../README.md">简体中文</a> | <strong>English</strong></p>
</div>

![Dashboard Dark Mode](./images/dashboard-dark.png)

## Highlights

- **3 Easy Sync Methods**: Auto-detects & decodes v3.4+ XOR-encrypted `Client.log`, sandboxed Cloud WuWa WebView capture (CN), plus manual URL paste and drag-and-drop import.
- **All 13 Banner Types & Multi-UID**: Tracks CN & Global banners, 80/50 pity meters, 50/50 win rate, ECharts 6 visualizations, and dynamically cached official Resonator & Weapon portraits.
- **Lossless Local History & Exports**: Incremental sequence merge preserves records beyond the 180-day in-game limit; export to **Excel (`.xlsx`)**, **Native JSON**, or **WuWa Tracker JSON**.
- **5 Languages & Ultra-Light**: Built-in `zh-CN` / `zh-TW` / `en-US` / `ja-JP` / `ko-KR` with automatic OS detection, powered by Tauri v2 + Rust (~5–10 MB installer).

## Screenshots

| Light Mode | Fetch Modal | Multi-Language (Japanese) |
| --- | --- | --- |
| ![Light Mode](./images/dashboard-light.png) | ![Fetch Modal](./images/fetch-modal.png) | ![Japanese Mode](./images/dashboard-ja.png) |

## Quick Start Guide

Download the installer for your OS from [GitHub Releases](https://github.com/h-void/wuwa-gacha-export/releases), then sync using any of the options below:

### Option 1: Local Game Log (Recommended for PC / macOS)
1. Launch *Wuthering Waves*, open **Convene → Convene History**, and flip at least 1 page so the client writes a fresh URL to `Client.log`.
2. Open **WuWa Gacha Export**, click **Fetch Records**, confirm the detected `Client.log`, and click **Start Sync**.
3. Click **Export** to save as Excel or JSON; for future pulls, simply click **Quick Refresh**.

### Option 2: Cloud WuWa Capture (CN, No Game Install Needed)
1. Open **Fetch Records → Cloud WuWa (CN) → Open Cloud WuWa Window**.
2. Sign in and open **Tools / Convene → Convene History** inside the cloud client — the link is captured automatically.

### Option 3: Paste URL / Drag & Drop
- Paste a convene URL from mobile into the **Manual URL** tab, or drag & drop `Client.log` / backup JSON files directly onto the app window.

### Quick FAQ

- **"Link expired" error**: Reopen Convene History inside the game once, then sync again.
- **Multiple accounts / servers**: Switch accounts in-game and sync — each UID is stored separately in the top dropdown.
- **Where is my data stored?**: Click the **folder icon** in the top bar to open your local data & backup directory.

## Development

Requires Node.js 24+, pnpm 12+, and stable Rust:

```bash
pnpm install
pnpm tauri:dev      # Desktop dev preview
pnpm check:all      # TS 7 / Oxlint / Oxfmt / Vitest / Vite 8 / Rust tests
pnpm tauri:build    # Build native installers
```

## Credits & Disclaimer

- Informed by [hoyo-gacha-export](https://github.com/h-void/hoyo-gacha-export), [GoneTone/wuthering-waves-convene-gacha-analyzer](https://github.com/GoneTone/wuthering-waves-convene-gacha-analyzer), [juliy819/wuwa-gacha-tool](https://github.com/juliy819/wuwa-gacha-tool), [Kirara02/solaris-record](https://github.com/Kirara02/solaris-record), and [WuWa Tracker](https://wuwatracker.com); official portraits are fetched on demand into local cache from KuroBBS Wiki / `nanoka.cc` / `encore.moe`.
- Independent fan-made open-source tool, not affiliated with **KURO GAMES**. Zero game art is bundled in this repository; read-only log parsing only, zero ban risk. Licensed under [MIT](../LICENSE).
