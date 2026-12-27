<div align="center">
  <img src="./src/assets/app-icon.png" width="96" alt="WuWa Gacha Export" />
  <h1>鸣潮抽卡记录导出工具 (WuWa Gacha Export)</h1>
  <p>纯本地的《鸣潮》国服 & 国际服唤取记录统计与导出桌面端（Windows / macOS / Linux）</p>
  <p><strong>简体中文</strong> | <a href="./docs/README_EN.md">English</a></p>
</div>

![主界面深色模式](./docs/images/dashboard-dark.png)

## 亮点功能

- **多方式一键获取**：自动定位并解密 v3.4+ 加密 `Client.log`、国服免客户端「云鸣潮」一键提取、手动粘贴链接与文件拖放导入。
- **深度保底分布 & 复刻分段统计**：覆盖国服 / 国际服全 13 种唤取类型、80/50 保底进度与 50/50 小保底不歪率；保底分布柱状图支持 **10 抽 / 5 抽粒度切换**、**最欧/中位/最非统计**、**软保底标线**与区间出货明细；内置 **v1.0–v4.0 卡池与复刻排期**，按期数/月份分段统计并完整还原跨期继承保底，点击期数可直达对应明细。
- **多账号档案 & 备份一键恢复**：顶部多账号弹出切换，支持自定义备注名与安全二次确认删除；每次同步、导入或删号前均自动留存写前滚动备份，支持手动创建快照与**一键无损恢复**（已删除账号也可随时找回）。
- **高清分享长图 & 多格式导出**：离线 Canvas 2D 渲染 **2x Retina 分享长图 PNG**（支持当前卡池 / 全卡池总览、暗/亮卡片主题、UID 隐私打码、一键保存与复制到剪贴板）；同时支持导出 **Excel (`.xlsx`)**、**原生备份 JSON** 与 **WuWa Tracker JSON**。
- **5 语种界面 & 超轻量体积**：内置简中 / 繁中 / English / 日本語 / 한국어（随系统自动切换），基于 Tauri v2 + Rust 构建，安装包约 5–10 MB。

## 界面预览

| 浅色模式 | 分享长图导出（2x Retina） | 多账号与备份一键恢复 |
| --- | --- | --- |
| ![浅色模式](./docs/images/dashboard-light.png) | ![分享长图导出](./docs/images/share-card-modal.png) | ![多账号与备份一键恢复](./docs/images/accounts-backups-modal.png) |

| 获取记录弹窗 | 多语言示例（日本語） |
| --- | --- |
| ![获取记录](./docs/images/fetch-modal.png) | ![日语模式](./docs/images/dashboard-ja.png) |

## 使用教程

从 [GitHub Releases](https://github.com/h-void/wuwa-gacha-export/releases) 下载对应系统安装包并打开，任选一种方式同步记录：

### 方式一：本地游戏日志读取（PC / macOS 推荐）
1. 启动《鸣潮》，进入游戏点击 **「唤取 → 唤取记录」** 并翻动 1 页（触发游戏刷新最新日志）。
2. 打开本工具，点击右上角 **「获取记录」**，确认自动识别到的 `Client.log` 后点击 **「开始拉取」**。
3. 同步完成后，点击 **「导出」** 可保存 Excel / JSON，点击 **「导出分享长图 (PNG)」** 可预览并保存/复制战绩长图；之后再抽卡直接点 **「快速更新」** 即可增量同步。

### 方式二：国服「云鸣潮」免安装提取
1. 点击 **「获取记录 → 云鸣潮（国服）→ 打开云鸣潮登录窗口」**。
2. 登录云鸣潮后，打开游戏内 **「工具 / 唤取 → 唤取记录」**，工具会自动捕获链接并开始同步。

### 方式三：手机端链接 / 文件拖放
- **手机端**：把获取到的唤取记录 URL 粘贴进 **「手动粘贴链接」** 标签页即可拉取。
- **快捷导入**：直接把 `Client.log`、本工具备份 JSON 或 WuWa Tracker JSON **拖进软件窗口**即可导入。

### 常见问题

- **提示「链接已过期」**：游戏内唤取链接有时效，回到游戏重新打开一次「唤取记录」后再拉取即可。
- **多账号切换、备注与误删恢复**：点击顶部账号下拉即可快速切换或进入 **「账号与备份管理」** 修改备注、创建手动快照、或从自动/删前备份一键恢复任意历史状态。
- **本地数据在哪**：点击顶部 **文件夹图标** 即可直达本地数据目录（包含账号记录、滚动备份与头像缓存）。

## 本地开发

需要 Node.js 24+、pnpm 12+、Rust（稳定版）：

```bash
pnpm install
pnpm tauri:dev      # 桌面端开发预览
pnpm check:all      # 类型检查 / Oxlint / Oxfmt / 单测 / 构建 / Rust 测试
pnpm tauri:build    # 打包桌面端安装包
```

## 致谢与声明

- 协议、卡池规则与数据互通参考：[hoyo-gacha-export](https://github.com/h-void/hoyo-gacha-export)、[GoneTone/wuthering-waves-convene-gacha-analyzer](https://github.com/GoneTone/wuthering-waves-convene-gacha-analyzer)、[juliy819/wuwa-gacha-tool](https://github.com/juliy819/wuwa-gacha-tool)、[Kirara02/solaris-record](https://github.com/Kirara02/solaris-record)、[WuWa Tracker](https://wuwatracker.com)；运行时官方头像按需拉取自库街区官方 WIKI / `nanoka.cc` / `encore.moe` 并本地缓存。
- 本项目为第三方开源工具，与 **库洛游戏（KURO GAMES）** 无关；仓库内不打包游戏美术素材，Licensed under [MIT](./LICENSE)。
