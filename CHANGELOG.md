# Changelog

## 0.1.2 — 2026-12-17

### Fixed

- 修复暗色主题下启用的主按钮（如「还原」）白字白底的问题：主按钮不再硬编码 `#fff`，改用主题 token `--dsw-alias-label-primary-foreground`；暗色主题下按钮底色为浅色时文字自动变为深色。危险按钮悬停态同样改用该 token。

## 0.1.1 — 2026-12-17

### Fixed

- 归档后切换会话或刷新，设置页的已归档会话不再一直显示「打开中」。现在只有 `agent.status === 'running'` 才标记为运行中并阻止删除；仅驻留在 Host 中的空闲 Agent 不再阻止删除。
- 暗色模式下禁用按钮的文字改用 `--dsw-alias-label-secondary` 和显式背景，不再通过整体降低透明度导致文字看不清；移入回收站、还原、彻底删除等禁用状态在亮/暗主题下都保持可读。

## 0.1.0 — 2026-12-08

### Added

- 每个新根会话在工作区中创建 `YYYY-MM-DD-NN` 日期文件夹，序号按当天已有文件夹递增。
- 文件夹内写入 `.dsh-session-link`，记录 `sessionId`、工作区路径和创建时间。
- 通过会话级 system-prompt section 引导 Agent 将中间产物放入该文件夹。
- 设置页「会话工作区」列出已归档会话及其关联文件夹。
- 删除归档会话时，将会话日志和日期文件夹作为同一个回收站条目移入 `$DSH_HOME/.trash/workspace-sessions/`。
- `meta.json` 同时记录 `sessionOriginalPath` 与 `workspaceOriginalPath`，支持成对还原。
- 日期文件夹被手动删除时静默跳过，不阻断会话日志删除。
- 跨卷搬移自动退化为复制 + 删除。
- 检测到 `dsh-archive-trash` 同时启用时，提示二选一并暂停创建/删除。

### Thanks

- 特别感谢 [dsh-archive-trash](https://github.com/hongdougao111/dsh-archive-trash) 项目及其维护者提供的回收站设计启发。
