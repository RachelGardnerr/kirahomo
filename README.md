<div align="center">

<img src="./public/favicon.svg" width="84" height="84" alt="KiraHomo Logo" />

# KiraHomo ✨

**二次元风格 Mihomo (Clash.Meta) Web 控制面板**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-%E5%9C%A8%E7%BA%BF%E9%A2%84%E8%A7%88-ff4d9d?style=for-the-badge&logo=githubpages&logoColor=white)](https://rachelgardnerr.github.io/kirahomo/)
[![Latest Release](https://img.shields.io/github/v/release/RachelGardnerr/kirahomo?style=for-the-badge&color=38bdf8&label=Release)](https://github.com/RachelGardnerr/kirahomo/releases/latest)
[![AI Generated](https://img.shields.io/badge/AI%20Generated-Antigravity-a78bfa?style=for-the-badge&logo=sparkles&logoColor=white)](#-ai-生成声明)
[![React 19](https://img.shields.io/badge/React-19-38bdf8?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-60a5fa?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite 6](https://img.shields.io/badge/Vite-6-646cff?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-34d399?style=for-the-badge)](./LICENSE)

*星夜观测站 × 樱花晴空 × Live2D 看板娘 × 星轨拓扑 · 桌面与手机全端适配的 Mihomo 面板*

### 🌐 在线预览地址

👉 **[https://rachelgardnerr.github.io/kirahomo/](https://rachelgardnerr.github.io/kirahomo/)** 👈

<sub>打开即可体验内置「次元演示空间」全功能（支持 Live2D 互动、双语语音播报、星轨拓扑与 6 套二次元主题切换），也可直接连接本机 <code>127.0.0.1:9090</code> 或 HTTPS 后端。</sub>

</div>

---

## 🤖 AI 生成声明

> **特别说明：本项目（包括前端架构设计、全部 TypeScript / React / CSS 代码、二次元主题视觉插画、看板娘立绘以及本文档）均由 AI 助手生成与迭代完善。**
>
> - 本面板为纯静态前端 Web 应用，所有请求均直接在你的浏览器与你指定的 Mihomo External Controller 之间通信，**不经过任何第三方中转服务器**，也不会收集或上传你的订阅链接、节点信息与访问密钥（`secret`）。
> - 使用前建议按需审阅代码，并在公网暴露 Mihomo 控制端口时务必设置高强度 `secret` 与访问控制。

---

## ✨ 功能特性

### 🎨 二次元美学与个性化
- **六套精选二次元主题（配专属主题粒子特效）**：
  - 🌌 **星夜观测站 (`starlight`)**：深靛星穹未来都市天台背景 + 樱花星尘粒子
  - 🌸 **樱花晴空 (`sakura`)**：清新晴空云海樱花矢量插画 + 粉嫩飘樱粒子
  - 🩵 **蔚蓝海风 (`miku-breeze`)**：学园晴海青绿冰透浅色玻璃 + 漂浮气泡与音符 ♪
  - 🌅 **黄昏恋歌 (`sunset-vermilion`)**：逢魔时刻暮紫晚霞彗星插画 + 金辉星瓣
  - 🍵 **抹茶和风 (`matcha-kyoto`)**：京都青竹和纸护眼浅绿玻璃 + 飘落竹叶
  - 🍓 **电波甜莓 (`cyber-berry`)**：赛博洋红霓虹暗夜风 + 电波菱晶星芒
- **双擎高颜值二次元看板娘 (`Kira` & 真 Live2D)**：
  - **2.5D 多表情精绘亚克力立牌（默认）**：基于像素级同位精绘多表情原画（日常 / 害羞弯月笑 / 语音张口），零延迟自然眨眼、语音真实唇动同步、柔和阻尼 3D 视差光晕与呼吸浮动，支持摸头、戳猫耳耳机和点击互动触发害羞笑脸与爱心/音符粒子！
  - **真 Live2D 骨骼模型 (`Cubism WebGL`)**：支持在看板娘工具条或设置页一键切换至真正的 Cubism 3/4 WebGL 骨骼模型（内置 3 款精选开源模型并支持填入自定义 `.model3.json` 链接，离线时自动优雅回退）。
- **二次元双语语音播报系统**：基于浏览器原生 Web Speech API（零外部依赖、零隐私泄露），支持**软萌中文**与**日系萌音（日本語专属二次元台词）**，可自由微调音调（Pitch）与语速（Rate），在切换节点、测速、切换模式、更新订阅与摸头互动时自动语音反馈。
- **二次元美学工坊**：支持上传本地图片自定义背景壁纸与立绘头像，滑块实时调节毛玻璃不透明度与背景高斯模糊度。

### ⚡ 完整 Mihomo (Clash.Meta) 核心控制
- **星穹概览**：Rule / Global / Direct 代理模式一键切换、实时上下行速率平滑波形面积图、活跃连接与内核内存监控、主力策略通道速览、机场订阅流量进度条、一键维护工具箱。
- **代理节点**：策略组展开/折叠、点击切换出口节点、单节点与整组并发测速、延迟分级染色、按延迟排序、仅看可用、标准/紧凑卡片切换。
- **星轨节点拓扑图 (`Topology`)**：可视化展示 `本地核心 → 分流策略星云 → 远端出口星辰` 三层星轨光路，实时流光粒子随流量速度流动，支持「全策略星轨图」与「实时活跃光路」切换，点击节点可直接在图内切换路由或发射延迟测速脉冲。
- **独立订阅管理 (`Subscriptions`)**：专门分离外部机场订阅（自动过滤 Mihomo 的 `Compatible` 内联规则引用组并修复零值时间戳），展示流量配额进度、上传/下载明细、到期剩余天数、一键全部更新、健康检查及节点列表展开查看。
- **活跃连接 (`Connections`)**：实时计算每个连接的单连接上下行速率、彩色代理链路面包屑、点击展开连接元数据与完整进程路径、暂停刷新与单条/全部断开。
- **独立分流规则 (`Rules`)**：将「分流规则表」与「规则集合 (`Rule Providers`)」分标签独立展示，支持关键词搜索、规则类型/行为过滤与一键全部更新规则集。
- **实时日志终端 (`Logs`)**：WebSocket 实时推送日志、按级别（DEBUG / INFO / WARN / ERROR）过滤、暂停滚动、清空与 `.log` 导出。
- **内核热配置 & 多后端管理**：支持热修改代理模式、日志等级、Allow LAN、IPv6、TUN 开关；支持重载配置、清 Fake-IP / DNS 缓存、更新 GEO 数据库、重启核心；支持多后端切换与 URL 查询参数自动连接，内置零配置**次元演示空间 (Demo Mode)**。
- **手机端原生体验**：移动端自动切换底部导航栏（含全面屏 `safe-area` 适配），「活跃连接」与「分流规则」自动切换为免横向滚动的卡片视图，看板娘默认防遮挡收缩。

---

## 🚀 在 Mihomo 中远程拉取（推荐）

本仓库同时通过 **GitHub Releases (`dist.zip`)** 与 **`gh-pages` 分支** 自动分发已编译好的静态面板产物，供 Mihomo 通过 `external-ui-url` 直接远程拉取并解压使用。

在你的 Mihomo `config.yaml` 中添加以下配置：

```yaml
# 开放局域网监听（如需手机访问，请使用 0.0.0.0:9090）
external-controller: 0.0.0.0:9090
secret: "your-strong-secret"

# 方式一（推荐）：拉取 GitHub Releases 最新稳定构建包 dist.zip
external-ui: ui
external-ui-name: kirahomo
external-ui-url: "https://github.com/RachelGardnerr/kirahomo/releases/latest/download/dist.zip"

# 方式二：拉取随 main 实时构建的 gh-pages 分支压缩包
# external-ui-url: "https://github.com/RachelGardnerr/kirahomo/archive/refs/heads/gh-pages.zip"
```

> **提示**：
> - 推荐使用 **`releases/latest/download/dist.zip`** 或 **`gh-pages.zip`**（已编译静态产物），不要填写 `main.zip`（源码分支）。
> - 在面板「内核与主题 → 更新 KiraHomo 面板」中支持调用 Mihomo 原生 `POST /upgrade/ui` 一键热更新。
> - 如果服务器直连 GitHub 较慢，可在 `external-ui-url` 前加上你信任的 GitHub 下载加速前缀（例如 `https://ghfast.top/https://github.com/RachelGardnerr/kirahomo/releases/latest/download/dist.zip`）。
> - 在线预览（GitHub Pages）：`https://rachelgardnerr.github.io/kirahomo/`
> - 启动或重启 Mihomo 后，浏览器访问 `http://127.0.0.1:9090/ui/kirahomo/`（若未设置 `external-ui-name` 则访问 `http://127.0.0.1:9090/ui/`）即可打开面板。
> - 也支持通过 URL 参数自动填入后端连接信息：
>   `http://127.0.0.1:9090/ui/kirahomo/?host=127.0.0.1&port=9090&secret=your-strong-secret`

---

## 🛠️ 本地开发与手动打包

环境要求：Node.js `>= 20`

```bash
# 1. 克隆源码仓库
git clone https://github.com/RachelGardnerr/kirahomo.git
cd kirahomo

# 2. 安装依赖
npm install

# 3. 启动本地开发服务器
npm run dev

# 4. 打包生产静态文件（输出至 dist/，已配置 base: './' 相对路径）
npm run build
```

手动部署时，只需将 `dist/` 目录内的全部文件复制到 Mihomo 配置中的 `external-ui` 目录即可。

---

## 📂 项目目录结构

```text
├── .github/workflows/deploy.yml   # 自动构建并发布静态产物到 gh-pages 分支
├── public/
│   ├── favicon.svg                # 二次元星芒猫耳图标
│   └── assets/                    # 6 套主题二次元壁纸与 Kira 看板娘立绘
├── src/
│   ├── components/                # Live2D 互动舞台、看板娘、六主题粒子、波形图、后端弹窗
│   ├── context/                   # MihomoContext 全局状态、实时流与语音联动
│   ├── pages/                     # 概览 / 节点 / 星轨拓扑 / 订阅 / 连接 / 规则 / 日志 / 配置
│   ├── services/                  # Mihomo HTTP+WS 客户端、双语语音引擎 & 演示模拟器
│   ├── styles/anime.css           # 六套二次元主题、Live2D 动效与全端响应式样式
│   ├── types/mihomo.ts            # Mihomo RESTful API 与主题/语音类型定义
│   └── utils/format.ts            # 流量、延迟、时间及 Compatible 过滤工具
└── vite.config.ts                 # 相对路径 (base: './') 打包配置
```

---

## 📄 开源协议

本项目基于 [MIT License](./LICENSE) 开源。再次提醒：本项目由 AI 生成，欢迎自由 Fork、定制壁纸主题与二次开发！
