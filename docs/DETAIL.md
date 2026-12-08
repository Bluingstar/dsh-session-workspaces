# 会话工作区

## 一句话

新会话在工作区里获得一个 `YYYY-MM-DD-NN` 文件夹；删除归档会话时，会话日志和这个文件夹作为同一条记录进入 DSH 内部回收站，可以一起还原。

## 行为

- 会话开始时创建日期文件夹，写入 `.dsh-session-link`（记录 `sessionId`），并通过会话级 system-prompt section 引导 Agent 把中间产物放进去。
- 序号按工作区里当天已有文件夹递增；日期使用本机时区。
- 归档不触碰文件夹；只有设置页里对归档会话执行「移入回收站」才搬移。
- 回收站位于 `$DSH_HOME/.trash/workspace-sessions/`，`meta.json` 同时记录 `sessionOriginalPath` 与 `workspaceOriginalPath`。
- 日期文件夹被手动删除时，删除会话只搬日志并静默跳过文件夹。
- 跨盘（工作区与 `$DSH_HOME` 不同卷）自动使用复制 + 删除。
- 检测到 `dsh-archive-trash` 同时启用时，暂停创建与删除，并在设置页提示二选一。

## 入口

**设置 → 会话工作区**：已归档列表、回收站列表、移入回收站、还原、彻底删除、清空回收站。

## 限制

- 只删除归档会话；运行中/仍打开的会话拒绝删除。
- 还原要求原路径空闲；否则整条拒绝。
- 子会话（`parentSession` / `origin: 'subagent'`）默认不创建文件夹。
- 回收站不会自动清理。

## 与 dsh-archive-trash

两者不能同时启用。本插件使用独立回收站目录和独立删除入口，不基于 `dsh-archive-trash` 修改；同时开启时会提示二选一。

## 特别鸣谢

特别感谢 [dsh-archive-trash](https://github.com/hongdougao111/dsh-archive-trash) 项目及其维护者。本插件的回收站设计（移入 `$DSH_HOME/.trash/`、用 `meta.json` 记录 `originalPath` 并支持还原）受到该项目启发；本插件为独立实现，不复用其源码，也不修改其行为。

## 自检

```sh
node selftest.mjs
```
