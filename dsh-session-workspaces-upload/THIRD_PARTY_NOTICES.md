# 第三方致谢 / Third-party notices

## dsh-archive-trash

- 项目 / Project: <https://github.com/hongdougao111/dsh-archive-trash>
- 许可证 / License: MIT
- 关系 / Relationship: **设计启发，不包含其源代码 / design inspiration only; no source code is copied**

本插件的会话回收站设计（把目录移入 `$DSH_HOME/.trash/`、用 `meta.json` 记录 `originalPath`、再据此还原）受到 `dsh-archive-trash` 的启发。特别感谢该项目及其维护者。

`dsh-archive-trash` 明确只管理 `$DSH_HOME/sessions/`，不触碰工作目录；本插件因此选择独立实现，而不是修改原项目。两者使用不同的回收站目录和删除入口，同时启用时会提示二选一。

本仓库不包含 `dsh-archive-trash` 的源代码。若未来复制或实质性复用其任何代码，必须在本文件中保留其 MIT 版权声明和许可证全文，并在源文件头保留相应声明。

---

The trash design in this plugin — moving directories into `$DSH_HOME/.trash/`, recording `originalPath` in `meta.json`, and restoring from it — was inspired by `dsh-archive-trash`. Special thanks to that project and its maintainers.

This repository does not contain source code from `dsh-archive-trash`. If any of its code is copied or substantially reused in the future, its MIT copyright notice and the full license text must be retained here and in the relevant source headers.
