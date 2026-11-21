# WuWa Gacha Export

[中文](../README.md) | English

An open-source, 100% local desktop convene history exporter and analyzer for **Wuthering Waves** (CN & Global servers), powered by **Tauri v2 + Rust + React 19 + Vite 8 (Rolldown) + Tailwind CSS v4 + TypeScript 7 (`tsgo`) + Oxc** for **Windows**, **macOS**, and **Linux**.

## Features

- **Native Rust v3.4+ XOR Log Decryption**: Automatically locates `Client.log` across Windows (native Registry API, running process, official/Steam/WeGame/Epic), macOS (App Store container & `~/Library/Client`), and Linux, decoding both v3.4+ XOR-obfuscated logs and legacy plaintext logs.
- **Sandboxed Cloud WuWa Capture (CN)**: Sign in through a dedicated WebView window with zero remote IPC exposure — open Tools → Convene History to auto-capture the URL on Windows, macOS, or Linux.
- **Paste URL & Native Drag-and-Drop**: Paste convene links from mobile/PC, or drag & drop `Client.log` or JSON backup files directly onto the app window.
- **Complete 5-Language Localization**: Supports **简体中文**, **繁體中文**, **English**, **日本語**, and **한국어** with automatic OS locale detection on first launch — covering all UI views, backend progress/error messages, all 13 official banner names, Resonator/Weapon types, and exported Excel workbooks (item names are preserved directly from Kuro's official API without hardcoding).
- **All 13 Banner Types (`cardPoolType` 1–13)**: Covers Featured, Weapon, Standard, Beginner (50 pity), Beginner's Choice, Giveback Custom, New Voyage, Collab, and Reverb banners across CN (`aki-game2.com`) and Global (`aki-game2.net`).
- **Lossless ID-less Sequence Merging**: Uses language-agnostic `(time, resourceId, qualityLevel, count)` fingerprints with contiguous anchor alignment, SCS gap fallback, multiplicity capping (preserving duplicate 3★ weapons in the same 10-pull), and synthetic-ID healing.
- **Rich Local Analytics**: Live 5★/4★ pity meters, 50/50 win rate (excluding guaranteed hits from the denominator), average pulls per 5★ and per limited UP, Astrite spent, ECharts 6 rarity & pity distribution charts, 5★ portrait timeline, and searchable pull history with item avatars.
- **Official Resonator & Weapon Avatars**: Fetches official portraits on demand from **Kuro Games' official KuroBBS Wiki CDN** (`api.kurobbs.com` / `prod-alicdn-community.kurobbs.com`) first, seamlessly falling back to official client-extracted texture mirrors (`static.nanoka.cc` and `api-v2.encore.moe`) by numeric `resourceId` for all Global languages, with magic-byte validation and local disk caching (zero hardcoded character names or bundled game art).
- **Multi-Format Export & Import**:
  - **Excel (`.xlsx`)**: Native Rust `rust_xlsxwriter` generator producing a styled Summary dashboard, per-banner sheets, and lossless `rawData`.
  - **Native JSON Backup** (`wuwa-gacha-export-v1`, backward-compatible with `kuro-gacha-export-v1`) and **WuWa Tracker JSON** bidirectional import/export with automatic `UTC ↔ CST (UTC+8)` conversion.

## Download

Download the latest native installer (~5–10 MB) for Windows, macOS, or Linux from [GitHub Releases](https://github.com/h-void/wuwa-gacha-export/releases).

## Development

```bash
pnpm install
pnpm tauri:dev
pnpm check:all
pnpm tauri:build
```

## Acknowledgements

All core Rust, Tauri v2, and React 19 code is implemented from scratch; game protocols, banner rules, and interoperability formats were informed by the following open-source projects and public data sources:

- [h-void/hoyo-gacha-export](https://github.com/h-void/hoyo-gacha-export) — Zero-hardcoded-character-name philosophy and Excel export structure
- [GoneTone/wuthering-waves-convene-gacha-analyzer](https://github.com/GoneTone/wuthering-waves-convene-gacha-analyzer) — Convene API protocol, all 13 banner rules, ID-less merge strategy, and `encore.moe` fallback handling
- [juliy819/wuwa-gacha-tool](https://github.com/juliy819/wuwa-gacha-tool) — CN v3.4+ `Client.log` XOR decoding, Cloud WuWa capture approach, 5 standard 5★ numeric IDs, and `static.nanoka.cc` client texture conventions
- [Kirara02/solaris-record](https://github.com/Kirara02/solaris-record) & [WuWa Tracker](https://wuwatracker.com) — Pity/50-50 calculation rules, `encore.moe` OpenAPI schema, and WuWa Tracker JSON format
- [KuroBBS Official Wuthering Waves Wiki](https://wiki.kurobbs.com/mc/home), [nanoka.cc](https://ww.nanoka.cc) & [encore.moe](https://encore.moe) — On-demand runtime sources for official Resonator & Weapon portraits

## Disclaimer

- This is an independent, fan-made open-source project and is not affiliated with, endorsed by, or sponsored by **KURO GAMES**.
- *Wuthering Waves* and all related character/weapon names, trademarks, and dynamically cached official portraits are the property of **KURO GAMES**. This repository bundles zero game art assets; official portraits are cached locally at runtime solely for personal convene visualization.
- Read-only local log decoding and official convene endpoints only — no memory reading, no process injection, and no game file modification. Never share your personal convene URL containing temporary auth tokens.

## License

[MIT](../LICENSE)
