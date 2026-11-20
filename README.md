# 库洛抽卡记录导出工具 (Kuro Gacha Export)

中文 | [English](./docs/README_EN.md)

一款开源、纯本地存储的库洛游戏抽卡（唤取）记录导出与统计桌面工具，支持 **Windows**、**macOS** 与 **Linux**。

当前已完整支持 **《鸣潮》（Wuthering Waves，国服 & 国际服）**，底层采用插件化多游戏 HTTP 适配器架构（`src/games/registry.ts`），未来库洛上线提供官方 HTTP 抽卡记录接口的新游（如《代号：NAMI》等）时可直接扩展接入。

## 核心特性

- **原生适配鸣潮 v3.4+ 加密日志**：自动定位 Windows（注册表 / 运行中进程 / 官服 / Steam / WeGame / Epic）、macOS（App Store 容器与 `Library/Client`）与 Linux 日志路径，内置 v3.4+ `Client.log` XOR 解密与旧版明文双模式兼容。
- **国服「云鸣潮」一键提取**：内置独立浏览窗口，无需本地安装游戏本体，全平台登录后打开「工具 → 唤取记录」自动捕获链接。
- **支持手动粘贴与拖拽导入**：粘贴移动端/PC 端唤取记录链接，或直接将 `Client.log` / JSON 备份文件拖入应用窗口。
- **国服 & 国际服全 13 卡池覆盖**：完整支持角色活动、武器活动、常驻、新手、新手自选、感恩定向、新旅（角色/武器）、联动（角色/武器）、忆旅（角色/武器）共 13 种 `cardPoolType`。
- **无唯一 ID 精准增量合并**：采用语言无关指纹 `(time, resourceId, qualityLevel, count)` + 锚点序列对齐 + SCS 兜底与多重数封顶，不会误删同十连内的重复三星武器，切换游戏语言或跨 180 天断档也能保留本地历史。
- **完整统计与可视化**：80/50 抽保底进度条、5★ 软保底热度提示、限定角色 50/50 小保底不歪率（自动排除大保底分母）、平均出金/平均 UP 抽数、星声消耗、ECharts 星级与抽数分布图、可搜索筛选明细表。
- **多格式导出与互通**：
  - **Excel (`.xlsx`)**：包含总览统计表、按卡池分 Sheet（含星级着色、保底内抽数、歪/大保底标注）以及 `rawData` 原始表。
  - **原生 JSON 备份**（`kuro-gacha-export-v1`）与 **WuWa Tracker JSON 双向互通**（自动处理 `UTC ↔ CST (UTC+8)` 时区换算）。

## 使用说明

1. 从 [GitHub Releases](https://github.com/h-void/kuro-gacha-export/releases) 下载对应系统安装包并启动。
2. 点击顶部 **「获取记录」**，任选以下方式之一：
   - **本地日志（推荐）**：先在游戏中打开「唤取 → 唤取记录」，回到工具点击「开始拉取」。
   - **云鸣潮（国服免安装）**：点击「打开云鸣潮登录窗口」，登录后点击「工具 → 唤取记录」，工具将自动捕获链接并同步。
   - **手动粘贴 / 拖放**：粘贴唤取记录链接，或直接将 `Client.log` / JSON 备份拖进窗口。
3. 顶部下拉框支持多 UID 账号管理；点击 **「导出」** 可保存为 Excel、原生备份 JSON 或 WuWa Tracker JSON。

## 开发指南

```bash
# 安装依赖
npm install

# 开发模式
npm run dev

# 类型检查与单元测试
npm run typecheck
npm test

# 构建渲染与主进程产物
npm run build:app

# 打包桌面端安装包
npm run build:win
npm run build:mac
npm run build:linux
```

## 致谢

- [hoyo-gacha-export](https://github.com/h-void/hoyo-gacha-export) — 同源多游戏抽卡导出工具设计参考
- [GoneTone/wuthering-waves-convene-gacha-analyzer](https://github.com/GoneTone/wuthering-waves-convene-gacha-analyzer) — 鸣潮 API 协议、13 卡池规则与序列合并算法参考
- [juliy819/wuwa-gacha-tool](https://github.com/juliy819/wuwa-gacha-tool) — 国服 v3.4+ 日志解码、云鸣潮提取与常驻五星 ID 参考
- [Kirara02/solaris-record](https://github.com/Kirara02/solaris-record) & [WuWa Tracker](https://wuwatracker.com) — 保底规则与 JSON 互通格式参考

## License

[MIT](./LICENSE)
