# 星骸归航 — 开发约定

- 原生 HTML/CSS/JavaScript，无框架、无构建步骤。v3（`/v3/`）是主游戏；根目录的 v2 已停止更新，只修会让旧存档读不出来的问题。v2/v3 的状态、存储、迁移和云端边界保持独立。
- 开始前读 README.md、HANDOFF.md、docs/v3-playable.md 和相关剧情说明，核对远端 main、开放 PR 和分支。
- 每次改动先跑 `node scripts/check.cjs --quick`；合并前跑无参数的 `node scripts/check.cjs`（需设置 CODEX_PLAYWRIGHT_PATH，lint 需 eslint@9.39.5 + globals@17.14.0）。Node 22 / Playwright 1.55.0 保持兼容。
- 在开发分支上工作并开草稿 PR；不得自行合并、发布，或修改生产 Firebase、玩家存档、仓库权限和部署配置，除非仓库所有者明确同意。
- 规则改动要覆盖旧档、有限数值、重复领奖、离线和非法状态。不能放宽断言来让测试通过；失败如实记录。
- 交接按 HANDOFF.md 的四项写，覆盖重写成一页：分支/提交/PR、跑了什么和结果、没跑什么及原因、下一步。
