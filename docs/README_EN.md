<div align="center">
  <img src="../src/assets/app-icon.png" width="96" alt="WuWa Gacha Export" />
  <h1>WuWa Gacha Export</h1>
  <p>Local desktop convene exporter & analyzer for Wuthering Waves (CN & Global · Windows / macOS / Linux)</p>
  <p><a href="../README.md">简体中文</a> | <strong>English</strong></p>
</div>

![Dashboard Dark Mode](./images/dashboard-dark.png)

## Highlights

- **3 Easy Sync Methods**: Auto-detects & decodes v3.4+ XOR-encrypted `Client.log`, sandboxed Cloud WuWa WebView capture (CN), plus manual URL paste and drag-and-drop import.
- **Deep Pity & Banner/Rerun Analytics**: Covers all 13 CN & Global banner types, 80/50 pity meters, and 50/50 win rate. Includes an upgraded ECharts 6 pity distribution bar chart (**10-pull / 5-pull toggle**, **min / median / max**, **soft-pity marker**, and hit-list tooltips) plus **v1.0–v4.0 banner & rerun phase segmentation** with true carried pity and click-to-filter history.
- **Multi-Account Profiles & One-Click Backup Restore**: Top-bar account switcher popover with custom aliases and safe two-step deletion; automatic rolling pre-write snapshots before every sync/import/delete, manual snapshots, and **one-click restore** (including recovering previously deleted accounts).
- **Shareable Long-Image PNG & Multi-Format Export**: Built-in offline Canvas 2D **2x Retina share card** generator (current pool or all-pools overview, dark/light card themes, UID privacy mask, Save PNG & Copy Image), plus **Excel (`.xlsx`)**, **Native JSON**, and **WuWa Tracker JSON** export.
- **5 Languages & Ultra-Light**: Built-in `zh-CN` / `zh-TW` / `en-US` / `ja-JP` / `ko-KR` with automatic OS detection, powered by Tauri v2 + Rust (~5–10 MB installer).

## Screenshots

| Light Mode | Shareable Long-Image Export | Multi-Account & One-Click Backup Restore |
| --- | --- | --- |
| ![Light Mode](./images/dashboard-light.png) | ![Share Card Modal](./images/share-card-modal.png) | ![Accounts & Backups Modal](./images/accounts-backups-modal.png) |

| Fetch Modal | Multi-Language (Japanese) |
| --- | --- |
| ![Fetch Modal](./images/fetch-modal.png) | ![Japanese Mode](./images/dashboard-ja.png) |

## Quick Start Guide

Download the installer for your OS from [GitHub Releases](https://github.com/h-void/wuwa-gacha-export/releases), then sync using any of the options below:

### Option 1: Local Game Log (Recommended for PC / macOS)
1. Launch *Wuthering Waves*, open **Convene → Convene History**, and flip at least 1 page so the client writes a fresh URL to `Client.log`.
2. Open **WuWa Gacha Export**, click **Fetch Records**, confirm the detected `Client.log`, and click **Start Sync**.
3. Click **Export** to save Excel or JSON, or click **Export Share Card (PNG)** to preview and save/copy a high-DPI summary card; for future pulls, simply click **Quick Refresh**.

### Option 2: Cloud WuWa Capture (CN, No Game Install Needed)
1. Open **Fetch Records → Cloud WuWa (CN) → Open Cloud WuWa Window**.
2. Sign in and open **Tools / Convene → Convene History** inside the cloud client — the link is captured automatically.

### Option 3: Paste URL / Drag & Drop
- Paste a convene URL from mobile into the **Manual URL** tab, or drag & drop `Client.log` / backup JSON files directly onto the app window.

### Quick FAQ

- **"Link expired" error**: Reopen Convene History inside the game once, then sync again.
- **Multiple accounts, aliases & backup restore**: Open the top account dropdown to switch UIDs or open **Accounts & Backups** to edit aliases, take manual snapshots, or restore any auto/manual/pre-delete snapshot with one click.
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
- Independent fan-made open-source tool, not affiliated with **KURO GAMES**. Zero game art is bundled in this repository. Licensed under [MIT](../LICENSE).
