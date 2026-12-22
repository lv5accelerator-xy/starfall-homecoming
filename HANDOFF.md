# 交接（一页）

只写**现在**的状态，每次交接覆盖重写，不往下追加。旧交接在 git 历史里（`git log -p -- CODEX_HANDOFF.md`）。

## 现在

- 更新：2026-12-22
- 主入口：v3《星骸归航》`3.49.2`。网站根地址和旧的 `/v2.html` 都转到 `/v3/`；旧版 v2.3.0 已退役，源代码已移出仓库，旧存档在 v3 设置里继承（本机和云端）。
- 本次交接（3.49.2 熔铸站行装调价）：分支 `claude/gracious-thompson-jwts57`，草稿 PR 待仓库所有者审核；3.49.1 和焦点测试修复已合并（PR 107、108）。全量 `node scripts/check.cjs` 通过；CI 首次失败是云端测试的竞态（自动存档落在“已同步”和比对之间），已改为比对时暂停该设备的时钟，断言没放宽；本地没有 WebKit，由 PR 的 CI 跑。下一步：审核合并。
- 云功能：v3 只有云存档。v3 读取旧云存档仍用 Firestore 的旧集合，规则里这部分要保留。
- 进行中：结局后第三段「常客船」（3.42.0），会一直持续。数据在 `v3/data.js` 的 `REGULARS`，记录存 `continuation.regulars`，五道潮都过去才创建。前面两段：「来港的船」（`HARBOR_SHIPS`，`continuation.ships`）和「潮汐回来了」（`TIDES`，`continuation.tides`）。小助手小拾（3.40.0，3.43.0 跟上结局后的船、潮汐和常客）：逻辑在 `v3/helper.js`，台词在 `v3/data.js` 的 `HELPER`，记录存本机 `stellarOutpostIdle_v3_helper`，不进存档；加新时刻时不用担心老玩家被补话，`known` 会把早已走过的时刻直接记为说过。真人试玩先暂停（2026-12-16 仓库所有者决定）；反馈表（`feedback`）和一键评分（`quickFeedback`）仍在线上。
- 跃迁行装（3.49.0，3.49.1 中继环、3.49.2 熔铸站调价）：`v3/data.js` 的 `JUMP_KEEP_CORES` 和 `JUMP_KEEP_SCALE`（按数量加价：熔铸站最多带 100 艘，中继环最多带 80 艘），`v3/engine-missions.js` 的 `jumpKeepOffer` 和 `prestige(s, { keep })`。选择只在页面变量 `jumpKeep` 里，不进存档。改价格时跑 v3-quality 的 v3.49、v3.49.1 和 v3.49.2 平衡测试：每种船都要更快开局，但都不能净赚星核。
- 港口公告板（3.48.0）：结局后的漂流委托，数据在 `v3/data.js` 的 `DRIFT_KINDS`、`DRIFT_NOTES`，规则在 `v3/engine-port.js`（`updateDrift`、`drift`、`claimDrift`），存 `continuation.drift`。进度是现在的累计数减挂出时的起点；抽签只用委托编号，不动 `s.rng`。加新条件就在 `DRIFT_KINDS` 加一项，并在 `driftCount`、`driftKinds` 里接上。
- 星港年表（3.47.0）：结局后的主线，数据在 `v3/data.js` 的 `ANNALS` 和 `ANNAL_GOALS`，规则在 `v3/engine-port.js`（`annals`、`claimAnnal`），只存 `continuation.annals.claimed`。进度全部现算自已有累计数（`annalCount`），奖励只加 `cores`。以后加新的后期玩法，可以在 `ANNAL_GOALS` 加一种条件、在 `ANNALS` 末尾加卷。首页卡片是 `annalsCard()`，在下一个目标下面。
- 后期收拢（3.46.0）：结局后首页的街区、值班记录和纪念陈列收在 `homeMore()` 的「星港近况」里；居民页的来港的船、潮汐和回响做完后用 `.done-fold` 收成一行。新加后期系统时，做完的状态也照这个办法收起，目标说明写「做完能得到什么」，条款数字留在面板里。
- 归航简报的故事（3.45.0）：句子在 `v3/data.js` 的 `RETURN_STORY`，`v3/engine-goals.js` 的 `returnStory(s, report)` 按报告挑开头、最多两件事和一句泊位等待，只读不写；`{time}` 由 `v3/app.js` 的 `showReturn` 填。加新事件时把句子加进 `RETURN_STORY`，并在 `returnStory` 的事件列表里排好位置。
- 星核装扮（3.44.0）：星港和三项工程都建完后，星核用来换外观。数据在 `v3/data.js` 的 `WARDROBE`，规则在 `v3/engine-port.js`，记录存 `continuation.wardrobe`，第一次换装扮才创建。只扣 `cores`，产量加成按 `totalCores` 算（系数 `CORE_BOOST`），所以装扮不影响数值。配色写在 `<html data-palette>`，样式在 `v3/blueprint.css` 末尾；新加配色要同时覆盖图纸变量和 `depth.css` 的 `--chrome`、`--rail`、`--hair`。
- 引擎已拆分（玩法不变）：`v3/engine.js` 只装配并给出对外接口，规则在 `engine-core`、`engine-story`、`engine-missions`、`engine-voyages`、`engine-port`、`engine-goals`、`engine-save` 七个文件里，按这个顺序装进同一个内部对象 `X`。同一文件里的函数直接调用，别的文件里的写成 `X.名字`；新增要跨文件用的函数，记得加进本文件末尾的 `Object.assign(X, …)`。新文件要加到 `v3/index.html`，并放在 `engine.js` 前面。
- 下一步：待定。Firebase 规则自动发布暂缓（2026-12-17 仓库所有者决定）：要先在 GitHub 加 `FIREBASE_RULES_SERVICE_ACCOUNT` 密钥，之后合并删 v2 排行榜规则的 PR 顺便验证。
- 已知小问题：部署 Firestore 规则的工作流一直失败，原因是 GitHub 里没设 `FIREBASE_RULES_SERVICE_ACCOUNT` 密钥；规则目前由仓库所有者在控制台手动发布。改 firestore.rules 里的上限或评分时刻时，tests/v3-rules-mirror.test.js 会提醒同步游戏代码。v3 新增脚本只需加到 v3/index.html，检查和 lint 会自动读取。

## 检查

| 什么时候 | 命令 | 内容 |
| --- | --- | --- |
| 日常每次改动 | `node scripts/check.cjs --quick` | 语法、lint、全部纯 Node 测试、1/8 的 v3 浏览器流程 |
| 合并前 | `node scripts/check.cjs` | 全部，含 v3 浏览器测试的所有分片；PR 的 CI 也会跑全量和 WebKit |

没有 Playwright 时 `--quick` 会标出“浏览器 SKIPPED”，这不算通过。

## 交接时写什么

1. 分支、最后的提交、PR 链接。
2. 跑了哪个检查、结果（通过 / 失败的条目）。
3. 没跑或跳过的，以及原因。
4. 下一步和卡住的地方。

不需要逐条列出用例数、耗时和截图；失败时贴关键日志即可。
