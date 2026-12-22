# 星骸归航：STARFALL HOMECOMING

**简体中文** | [English](README.en.md)

[![Deploy Pages](https://github.com/lv5accelerator-xy/starfall-homecoming/actions/workflows/deploy-pages.yml/badge.svg?branch=main)](https://github.com/lv5accelerator-xy/starfall-homecoming/actions/workflows/deploy-pages.yml)

于群星废墟中拾起希望，在漫长航途中重建家园。以深空回收、舰队自动化、星港建设和主线故事为核心的中文挂机经营游戏。原生 HTML / CSS / JavaScript，无框架、无构建步骤，浏览器本地运行。

> 本作原名《星港拾荒者》，v3 起使用新名。旧版 v2 已退役，旧存档可在 v3 设置中继承。

**[▶ 在线试玩](https://lv5accelerator-xy.github.io/starfall-homecoming/)**

| 航站 | 远航 | 居民 |
| --- | --- | --- |
| ![航站：扫描信标与下一目标](docs/readme/home-1280.webp) | ![远航：航线与远征](docs/readme/voyage-1280.webp) | ![居民：星港住民与关系](docs/readme/residents-1280.webp) |

## 玩法

- **扫描与舰队**：扫描信标回收星尘，建造无人机、光帆、熔铸站和中继环四类设施，靠里程碑和研究提高产量。
- **航次路线**：每个航次在工业、回收、探索三条路线里选一条，决定偏重离线生产、手动扫描还是探索。
- **探索与舰装**：派船探索残骸和航道，带回样本，装配并升级五种舰装。
- **六章主线**：从一条没人接收的讯息开始，寻找失联的航站，最后在三个结局里选一个。故事由你选择，不会自动代选。
- **星港与居民**：修复归航星港，满足居民需求，推进长期工程，读居民来信。
- **长期远航**：三条航道各有不同的航行环境和补给安排，带回的记录收进档案陈列。
- **跃迁**：重置本轮生产换取星核，逐步解锁自动购买、预算与优先级、自动研究和重复派遣。
- **结局之后**：来港的船、潮汐、常客、星港年表和漂流委托会继续更新，没有期限。
- **云存档（可选）**：登录 Google 账号后可跨设备同步存档，也能提交反馈；不登录也能完整离线游玩。

## 当前版本

<!-- CURRENT_VERSION_START -->
**v3「拾荒航线」3.49.1「中继环行装调价」**
跃迁行装里，深空中继环的价格改为随数量上涨，一次最多带 80 艘，不再能靠带船净赚星核。详见 [3.49.1 更新记录](patch-notes/v3-3.49.1.md)。上一版 3.49.0「跃迁行装」让结局后的跃迁可以花星核带走一种船，见 [3.49.0 更新记录](patch-notes/v3-3.49.0.md)。

较早的 3.36.0「第一章提速」让第一章少跳一次，详见 [3.36.0 更新记录](patch-notes/v3-3.36.0.md)。

v3 是唯一的游戏入口：网站根地址和旧的 `v2.html` 都会进入 v3。旧版 **v2.3.0「归航之约」** 的源代码已从仓库移除，需要时可在 GitHub Releases 的历史归档中下载。
<!-- CURRENT_VERSION_END -->

完整更新记录见 [Patch Notes](patch-notes/README.md)；v0.25～v2.3 的版本摘要已移至 [版本摘要](docs/VERSION_HISTORY.md)。

## 本地运行

无需安装依赖：

```bash
git clone https://github.com/lv5accelerator-xy/starfall-homecoming.git
cd starfall-homecoming
python -m http.server 8000
```

随后打开 <http://localhost:8000/v3/>。直接双击 `v3/index.html` 也能运行核心游戏，但浏览器可能限制模块脚本或云端功能。

## 存档

- 进度自动保存在浏览器本地。每 5 分钟留一份备份，保留最近 3 份自动备份，另保留最近 3 份手动或恢复前的备份；支持 JSON 存档导入与导出。
- 页面转入后台时暂停视觉循环，返回后按真实时间差补算收益；离线收益最多结算 8 小时。
- Google 登录和 Firebase 云存档为可选功能，云服务不可用时不影响本地游戏。
- 新版本加载旧存档时自动补齐新增字段；v2 旧存档可在设置里继承。

## 仓库结构

| 路径 | 内容 |
| --- | --- |
| `site/index.html`、`site/v2.html` | 网站根地址和旧版地址，都转到 v3 |
| `v3/` | 新版「拾荒航线」入口与模块 |
| `firebase-config.js`、`firestore.rules`、`firebase/` | 登录、云存档、反馈及可选服务端聚合 |
| `assets/` | 压缩后的游戏贴图与原创背景音乐 |
| `tests/`、`scripts/` | 数值、浏览器与移动端回归，统一检查脚本 |
| `docs/` | 云端、运营、维护与验收文档，[文档索引](docs/README.md) |
| `patch-notes/` | 逐版更新记录（版本 ZIP 在 [GitHub Releases](https://github.com/lv5accelerator-xy/starfall-homecoming/releases)） |
| `.github/` | Pages 部署与 PR 检查工作流 |

## 开发与测试

维护工具需要 Node.js，不是游玩前提。[公开站点验收脚本](scripts/verify-public-v324.cjs)默认把截图和报告写入本地 `public-audit/`；该目录不入 Git，已归档的验收记录仍在 `docs/validation/`。

```bash
node scripts/check.cjs --quick  # 日常：语法、静态检查、纯 Node 测试与 1/8 的 v3 浏览器流程
node scripts/check.cjs          # 合并前：语法、静态检查与 tests/ 全部回归（需设置 CODEX_PLAYWRIGHT_PATH）
node tests/numeric-balance.test.js   # 只需 Node 的数值测试示例
node tests/browser-smoke.test.js     # 浏览器测试示例，需要 Playwright
```

- 静态检查需先 `npm install --no-save eslint@9.39.5 globals@17.14.0`（或设置 `CODEX_ESLINT_PATH`）；未安装时显示 `lint skipped`，不算通过，PR 检查会强制运行。
- 测试默认并行，`CHECK_JOBS` 控制并行数（`CHECK_JOBS=1` 为串行）；v3 浏览器测试按 `CHECK_V3_SHARDS` 分片，并核对 116 个流程恰好各跑一次。
- 可用 `CODEX_CHROMIUM_PATH` 指定浏览器；独立 WebKit 由原生浏览器流程和 `tests/v3-visual.test.js` 共同检查。

## 发布

推送到 `main` 后，[Deploy Pages](.github/workflows/deploy-pages.yml) 先补齐当前版本的历史 ZIP，全量测试通过后只发布游戏运行文件；历史 ZIP、测试和维护文档不进入公开网页。由 `GITHUB_TOKEN` 写入的归档提交不会再次触发工作流。

## 文档

- [文档索引](docs/README.md) · [新电脑维护交接](docs/MAINTENANCE.md) · [正式版发布检查清单](docs/RELEASE-CHECKLIST.md)
- [Firebase、账号与云存档](docs/FIREBASE-SETUP.txt) · [公告与玩家反馈](docs/COMMUNICATIONS-GUIDE.txt) · [赛季、Analytics 与安全聚合](docs/FIREBASE-SEASONS-ANALYTICS.md)
- [更新记录](patch-notes/README.md) · [版本摘要](docs/VERSION_HISTORY.md) · [历史版本下载](历史版本/README.md)

## 授权

背景音乐、美术与代码随项目发布，但仓库当前未附带开源许可证。仓库公开可见不代表内容可被任意复制、修改或再发布；如需使用，请先联系仓库所有者取得授权。
