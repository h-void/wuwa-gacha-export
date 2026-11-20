# Kuro Gacha Export

[中文](../README.md) | English

An open-source, 100% local desktop exporter and analyzer for Kuro Games gacha history (HTTP-API titles), built with Electron, Vue 3, Vite, ECharts, and ExcelJS for **Windows**, **macOS**, and **Linux**.

Currently ships with full support for **Wuthering Waves** (CN & Global servers) on top of a modular multi-game adapter registry (`src/games/registry.ts`) ready for future Kuro Games titles with HTTP gacha APIs.

## Features

- **Wuthering Waves v3.4+ XOR Log Decryption**: Automatically locates `Client.log` across Windows (Registry, running process, official/Steam/WeGame/Epic), macOS (App Store container & `~/Library/Client`), and Linux, decoding both v3.4+ XOR-obfuscated logs and legacy plaintext logs.
- **Built-in Cloud WuWa Capture (CN)**: Sign in through an embedded window without installing the game client — open Tools → Convene History to auto-capture the URL on Windows, macOS, or Linux.
- **Paste URL & Drag-and-Drop**: Paste convene links from mobile/PC, or drag & drop `Client.log` or JSON backup files directly onto the app window.
- **All 13 Banner Types (`cardPoolType` 1–13)**: Covers Featured, Weapon, Standard, Beginner (50 pity), Beginner's Choice, Giveback Custom, New Voyage, Collab, and Reverb banners across CN (`aki-game2.com`) and Global (`aki-game2.net`).
- **Lossless ID-less Sequence Merging**: Uses language-agnostic `(time, resourceId, qualityLevel, count)` fingerprints with contiguous anchor alignment, SCS gap fallback, multiplicity capping (preserving duplicate 3★ weapons in the same 10-pull), and synthetic-ID healing.
- **Rich Local Analytics**: Live 5★/4★ pity meters, 50/50 win rate (excluding guaranteed hits from the denominator), average pulls per 5★ and per limited UP, Astrite spent, ECharts rarity & pity distribution charts, and searchable pull history.
- **Multi-Format Export & Import**:
  - **Excel (`.xlsx`)**: Summary dashboard sheet, styled per-banner sheets, and lossless `rawData`.
  - **Native JSON Backup** (`kuro-gacha-export-v1`) and **WuWa Tracker JSON** bidirectional import/export with automatic `UTC ↔ CST (UTC+8)` conversion.

## Development

```bash
npm install
npm run dev
npm run typecheck
npm test
npm run build:app
```

## License

[MIT](../LICENSE)
