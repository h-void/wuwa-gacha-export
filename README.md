# 鸣潮抽卡记录导出工具 (WuWa Gacha Export)

中文 | [English](./docs/README_EN.md)

一款开源、纯本地存储的《鸣潮》（Wuthering Waves，国服 & 国际服）唤取（抽卡）记录导出与统计桌面工具，基于 **Tauri v2 + Rust + React 19 + Vite 8 + Tailwind CSS v4** 构建，原生支持 **Windows**、**macOS** 与 **Linux**，安装包仅约 **5–10 MB**，冷启动毫秒级。

## 核心特性

- **原生 Rust 引擎解析 v3.4+ 加密日志**：自动定位 Windows（原生注册表 API / 运行中进程 / 官服 / Steam / WeGame / Epic）、macOS（App Store 容器与 `Library/Client`）与 Linux 日志路径，内置 v3.4+ `Client.log` XOR 解密与旧版明文双模式兼容。
- **国服「云鸣潮」安全一键提取**：独立系统 WebView 窗口登录国服云鸣潮，零远程 IPC 暴露，打开「工具 → 唤取记录」自动捕获链接并同步。
- **手动粘贴与原生拖放导入**：粘贴移动端/PC 端唤取记录链接，或直接将 `Client.log` / JSON 备份文件拖入应用窗口。
- **完整 5 语种多语言支持**：支持 **简体中文**、**繁體中文**、**English**、**日本語**、**한국어**，首次启动自动匹配操作系统语言；覆盖全部前端界面、后端进度与报错提示、全部 13 卡池官方译名、物品类别及 Excel 导出表头与备注（角色/武器名称原样保留官方接口返回结果，零硬编码）。
- **国服 & 国际服全 13 卡池覆盖**：完整支持角色活动、武器活动、常驻、新手、新手自选、感恩定向、新旅（角色/武器）、联动（角色/武器）、忆旅（角色/武器）共 13 种 `cardPoolType`。
- **无唯一 ID 精准增量合并**：采用语言无关指纹 `(time, resourceId, qualityLevel, count)` + 锚点序列对齐 + SCS 兜底与多重数封顶，不会误删同十连内的重复三星武器，切换游戏语言或跨 180 天断档也能保留本地历史。
- **完整统计与可视化**：80/50 抽保底进度条、5★ 软保底热度提示、限定角色 50/50 小保底不歪率（自动排除大保底分母）、平均出金/平均 UP 抽数、星声消耗、ECharts 6 星级与抽数分布图、带角色/武器头像的 5★ 出金时间线与可搜索筛选明细表。
- **官方角色与武器头像动态缓存**：运行时优先从**库洛官方库街区图鉴（`api.kurobbs.com` / `prod-alicdn-community.kurobbs.com`）**拉取官方共鸣者与武器头像（国内直连免代理），并按 `resourceId` 自动降级回退至官方客户端解包贴图源（`static.nanoka.cc` / `api-v2.encore.moe`）以覆盖国际服全语种；本地持久化缓存并校验图片魔数，仓库内零硬编码角色名与游戏素材。
- **多格式导出与互通**：
  - **Excel (`.xlsx`)**：纯 Rust `rust_xlsxwriter` 生成，包含总览统计表、按卡池分 Sheet（含星级着色、保底内抽数、歪/大保底标注）以及 `rawData` 原始表。
  - **原生 JSON 备份**（`wuwa-gacha-export-v1`，向下兼容 `kuro-gacha-export-v1`）与 **WuWa Tracker JSON 双向互通**（自动处理 `UTC ↔ CST (UTC+8)` 时区换算）。

## 技术栈

| 层级 | 技术选型 |
| --- | --- |
| 桌面壳与后端 | **Tauri v2** + **Rust 2024**（`wuwa-core` / `tokio` / `reqwest` rustls / `rust_xlsxwriter`） |
| 前端界面 | **React 19.3** + **Tailwind CSS v4**（Oxide）+ **ECharts 6** + **lucide-react** |
| 构建与工具链 | **pnpm 12** + **Vite 8**（Rolldown）+ **TypeScript 7 (`tsgo`)** + **Oxlint (`tsgolint`)** + **Oxfmt** + **Vitest 5** |

## 使用说明

1. 从 [GitHub Releases](https://github.com/h-void/wuwa-gacha-export/releases) 下载对应系统安装包并启动。
2. 点击顶部 **「获取记录」**，任选以下方式之一：
   - **本地日志（推荐）**：先在游戏中打开「唤取 → 唤取记录」，回到工具点击「开始拉取」。
   - **云鸣潮（国服免安装）**：点击「打开云鸣潮登录窗口」，登录后点击「工具 → 唤取记录」，工具将自动捕获链接并同步。
   - **手动粘贴 / 拖放**：粘贴唤取记录链接，或直接将 `Client.log` / JSON 备份拖进窗口。
3. 顶部下拉框支持多 UID 账号管理；点击 **「导出」** 可保存为 Excel、原生备份 JSON 或 WuWa Tracker JSON。

## 开发指南

```bash
# 安装依赖
pnpm install

# 桌面端开发模式（热更新）
pnpm tauri:dev

# 全量校验（TS7 类型检查 + Oxlint 类型感知检查 + Oxfmt + Vitest + Vite 8 构建 + Rust 核心单测）
pnpm check:all

# 构建桌面端安装包
pnpm tauri:build
```

## 致谢

本项目核心代码（Rust 引擎、Tauri v2 后端与 React 19 前端）均为独立实现，协议规范、卡池规则与数据互通参考了以下开源项目与公开数据服务：

- [h-void/hoyo-gacha-export](https://github.com/h-void/hoyo-gacha-export) — 同源抽卡导出工具理念（零硬编码角色名、保留官方 API 原名）与 Excel 导出结构参考
- [GoneTone/wuthering-waves-convene-gacha-analyzer](https://github.com/GoneTone/wuthering-waves-convene-gacha-analyzer) — 鸣潮官方唤取 API 协议、全 13 卡池规则、序列增量合并思路及 `encore.moe` 路径回退经验参考
- [juliy819/wuwa-gacha-tool](https://github.com/juliy819/wuwa-gacha-tool) — 国服 v3.4+ `Client.log` XOR 解密机制、云鸣潮隔离窗口捕获思路、5 个常驻五星数字 ID 与 `static.nanoka.cc` 官方客户端贴图规范参考
- [Kirara02/solaris-record](https://github.com/Kirara02/solaris-record) & [WuWa Tracker](https://wuwatracker.com) — 保底统计口径、`encore.moe` OpenAPI 字段结构与 WuWa Tracker JSON 双向互通格式参考
- [库街区《鸣潮》官方 WIKI](https://wiki.kurobbs.com/mc/home)、[nanoka.cc](https://ww.nanoka.cc) & [encore.moe](https://encore.moe) — 运行时官方共鸣者/武器头像按需拉取与本地缓存数据源

## 版权与免责声明

- 本项目为第三方开源工具，与 **库洛游戏（KURO GAMES）** 无任何官方隶属、赞助或背书关系。
- 《鸣潮》（Wuthering Waves）及相关角色/武器名称、商标与运行时动态缓存的官方头像素材版权均归 **库洛游戏** 所有；本代码仓库**不包含任何游戏解包美术资源**，所有头像仅在用户本地运行时按需缓存用于个人唤取记录展示。
- 本工具全程采用只读本地日志解析、隔离网页登录及官方公开唤取查询接口，不读取游戏内存、不注入进程、不修改游戏客户端文件；请勿向他人泄露个人的唤取记录链接（含临时鉴权参数）。

## License

[MIT](./LICENSE)
