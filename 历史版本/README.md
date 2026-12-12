# 历史版本

v0.1.0 至 v2.3.0 的 75 个版本 ZIP 已移出仓库，改为在 GitHub Release 下载：

**[历史版本归档 v0.1.0–v2.3.0](https://github.com/lv5accelerator-xy/starfall-homecoming/releases/tag/archive-v0.1.0-v2.3.0)**

- 文件名改为英文（`star-scavenger-v版本号.zip`），每个文件的说明标签保留原中文文件名。
- `star-scavenger-v2.3.0.zip` 是 v2 最终集成版本；带 `-docs` 的是文档存档，不是可运行版本。
- 移出前的 ZIP 仍在 git 历史里，可用 `git show <提交>:历史版本/<文件名>` 取回。

## 以后的版本

仓库不再提交 ZIP（`.gitignore` 已忽略本目录下的 `*.zip`）。需要留档时：

1. 用 `scripts/archive-stage.ps1` 或 `git archive` 在本地生成 ZIP；
2. 在 GitHub 上为该版本建一个 Release，把 ZIP 作为附件上传。

不要用旧客户端覆盖新存档。
