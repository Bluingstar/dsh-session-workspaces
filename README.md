# dsh-session-workspaces

> 给每个会话一个自己的日期文件夹；删除归档会话时，把会话日志和这个文件夹一起送进 DSH 内部回收站，还能一起捡回来。

仓库：<https://github.com/Bluingstar/dsh-session-workspaces>

## 它解决什么

DeepSeek Harness 里同一个工作区下的多个会话共用一个 cwd。会话一多，工作区根目录就会散落草稿、导出、临时脚本，难以分清哪个文件属于哪个会话，也无从清理。

DSH 的「归档」只是隐藏会话：日志仍留在 `$DSH_HOME/sessions/`，工作区文件原地不动。官方没有「删除会话」，更没有把会话的产物一起收走。

这个插件补上两件事：

1. **新会话落地即有专属文件夹**：在工作区里创建 `2026-12-08-01` 这样的日期文件夹，写入 `.dsh-session-link`，并通过系统提示词引导 Agent 把本次会话的中间产物都放进去。
2. **删除归档会话时成对搬移**：把会话日志目录和对应日期文件夹作为**同一个回收站条目**移入 `$DSH_HOME/.trash/workspace-sessions/`，`meta.json` 同时记录两者的 `originalPath`，还原时一起回到原位。

归档动作本身不碰日期文件夹。归档就是归档，只有主动「删除」才搬文件夹。

## 功能

- **日期文件夹**：`YYYY-MM-DD-NN`，序号按工作区里当天已有文件夹递增；日期按本机时区。
- **轻量元数据**：文件夹内 `.dsh-session-link` 记录 `sessionId`、工作区路径和创建时间。
- **提示词注入**：会话级 system-prompt section 告诉 Agent 中间产物写入该文件夹，不要散落在工作区根目录。
- **只删归档会话**：设置页只列出已归档会话，未归档会话不会被误删。
- **一个条目管两半**：会话日志与日期文件夹一起移动，一起还原；`meta.json` 同时保存两个原路径。
- **内部回收站**：`$DSH_HOME/.trash/workspace-sessions/`，不是操作系统回收站。
- **跨盘可用**：工作区在 D:、DSH 在 C: 时，`rename` 会失败，插件自动退化为复制 + 删除原目录。
- **手动删了文件夹也不报错**：找不到日期文件夹时只搬会话日志，静默跳过文件夹（返回结果里带跳过计数，不弹错误）。
- **索引丢失可自愈**：插件自己的索引只是加速器；每次都会校验文件夹和 `.dsh-session-link`，索引没了就扫描工作区重新认领。
- **中英双语**，跟随 DSH 界面语言；只用 `--dsw-alias-*` 主题 token。

## 它不做什么

- **不碰归档**：不监听归档事件，不修改归档集合以外的行为；归档不会移动任何工作区文件。
- **不删除未归档会话**：删除入口只处理归档会话；仍在运行（`running`）的会话也会拒绝。已归档但只空闲驻留在 Host 里的 Agent 不阻止删除。
- **不清理没有关联文件夹的旧会话的文件夹**：旧会话本来就没有文件夹，删除时只搬日志。
- **不接管子会话**：`parentSession` / `origin: 'subagent'` 的会话默认不创建文件夹（避免为每个子 Agent 制造目录）；它们的日志仍可随归档删除。
- **不重写会话持久化后端的 cwd 编码**：按 `sessionId` 反查日志目录。

## 安装

### 本地目录（推荐用于交付包）

1. 下载或克隆本仓库，记住插件目录（包含 `package.json` 的那一层）。
2. 打开 **设置 → 插件 → + 添加插件**。
3. 粘贴该目录的绝对路径。
4. 安装后重启 DSH（桌面端重开应用），Host 半边与设置页才会完整上线。

也可以使用 CLI：

```sh
# 在插件目录的上一级执行
dsh plugin --profile desktop add ./dsh-session-workspaces

# 发布到 npm 后
dsh plugin --profile desktop add dsh-session-workspaces
```

把 `desktop` 换成 `web` 可安装到 Web profile。

### 升级 / 卸载

- 升级：用同目录重新安装，或替换 `node_modules/dsh-session-workspaces` 后重载。
- 卸载：**设置 → 插件**里移除。已经创建的日期文件夹不会被自动删除；回收站里的条目也不会自动清空。

## 使用

1. 正常新建会话。会话开始时，工作区里出现 `2026-12-08-01/`，里面有 `.dsh-session-link`，Agent 的提示词里也会出现这个路径。
2. 会话过程中，Agent 被引导把草稿、导出、临时文件放进该文件夹。
3. 不需要这个会话时，先在侧边栏归档。
4. 打开 **设置 → 会话工作区**，在「已归档」里勾选会话 → **移入回收站**。
   - 会话日志与日期文件夹一起搬走；Host 会补发 `api-session/removed`，正常情况下无需重启即可从侧边栏消失。若页面未刷新，重载一次即可。
   - 如果日期文件夹已被你手动删除，只搬会话日志，不报错。
5. 后悔了：切到「回收站」→ 勾选 → **还原**。会话日志和文件夹回到 `meta.json` 记录的原路径。
6. 确定不要了：**彻底删除** 或 **清空回收站**。

> 还原后的会话会重新出现在侧边栏（未归档状态）：Host 会补发 `api-session/added`，正常情况下无需重启；若页面未刷新，重载一次即可。删除时已把它从归档集合移除，所以还原后是未归档状态；希望继续保持归档，可在还原后再次归档。

## 目录布局

```text
<workspace>/
├── 2026-12-08-01/
│   ├── .dsh-session-link          # { version, sessionId, workspace, createdAt }
│   └── ...                        # 本会话的中间产物
└── 2026-12-08-02/
    └── .dsh-session-link

$DSH_HOME/
├── sessions/<encoded-cwd>/<sessionId>/session.v4.jsonl.zstd
├── .dsh-session-workspaces/index.json      # sessionId -> folder 的加速索引
└── .trash/workspace-sessions/<entryId>/
    ├── meta.json
    ├── payload/session/...                 # 原会话日志目录
    └── payload/workspace/...               # 原日期文件夹（没有则为空）
```

`meta.json` 形如：

```json
{
  "version": 1,
  "entryId": "1796729670106-0-session-...",
  "sessionId": "session-...",
  "title": "会话标题",
  "cwd": "D:\\AgentWorkSpace\\demo",
  "createdAt": 1796729000000,
  "deletedAt": 1796729670106,
  "sessionOriginalPath": "C:\\Users\\me\\.dsh\\sessions\\--D-demo--\\session-...",
  "workspaceOriginalPath": "D:\\AgentWorkSpace\\demo\\2026-12-08-01",
  "workspaceFolder": "2026-12-08-01"
}
```

`sessionOriginalPath` 和 `workspaceOriginalPath` 是还原的唯一依据，**不要手工改回收站里的 meta.json 或条目名**。`workspaceOriginalPath` 为 `null` 表示删除时没有可搬移的日期文件夹。

## 与 dsh-archive-trash 的关系

`dsh-archive-trash` 明确只管理 `$DSH_HOME/sessions/`，不碰工作目录。本插件参考了它的回收站思路（rename 到 `.trash`、`meta.json` 记录 `originalPath`、支持还原），但删除入口、回收站目录和文件夹逻辑都是独立实现：

- 回收站根目录不同：`$DSH_HOME/.trash/workspace-sessions/`，不会和 `.trash/sessions/` 混在一起。
- 只删归档会话，不抢「任意会话行上删除」的入口。

**两者不能同时启用**：它们都提供会话删除入口，同时开启会出现两个删除按钮，而且用 `dsh-archive-trash` 删除不会搬日期文件夹，会留下孤儿目录。插件启动时会通过 Host 的 `pluginManager` 检测 `dsh-archive-trash`：

- 检测到同时启用 → 在设置页显示红色提示，并且**暂停创建文件夹和删除**，直到你停用其中一个。
- 停用后无需改配置，下一次操作会自动恢复。

## 本地 API

Host 注册 `POST /dsh-session-workspaces`，body 为 `{ action, ... }`：

| action | 参数 | 作用 |
| --- | --- | --- |
| `list` | — | 返回 `{ items, trash, conflict, missingRegistry, prunedOrphans }` |
| `delete` | `sessionIds: string[]` 或 `all: true` | 只对归档会话生效；会话日志 + 日期文件夹一起入回收站 |
| `restore` | `entryIds: string[]` | 还原会话日志 + 日期文件夹；目标占用则整条拒绝 |
| `purge` | `entryIds: string[]`（空数组 = 清空） | 彻底删除回收站条目 |

批量上限 2000 条，超出会截断并返回 `truncated: true`。

请求经过同源/回环信任栅栏：跨站标记、不同源 `Origin` 一律拒绝；非回环地址交给宿主 `connection.requestRejection`（若可用），否则拒绝。

## 自检

不触碰真实 `$DSH_HOME`，在临时目录搭一套假会话/工作区布局，直接调用库函数和 Host 插件入口：

```sh
node selftest.mjs
```

覆盖：

- 日期文件夹命名、按天递增、跨天重置；
- 创建文件夹 + `.dsh-session-link` + 索引；
- 并发创建不撞名；
- 删除：会话日志与文件夹成对入回收站，`meta.json` 同时记录两个原路径；
- 还原：成对回到原位；
- 日期文件夹缺失：只搬会话日志，静默跳过；
- 目标被占用：还原拒绝且不做半截操作；
- 彻底删除；
- 与 `dsh-archive-trash` 冲突时暂停创建/删除；
- `session/created` + `agent/created` 的提示词注入。

## 限制

- **工作区目录必须是已存在目录**。cwd 不存在时不会创建文件夹。
- **日期文件夹固定在会话开始时的目录**。会话中途切换 cwd 不会迁移或重建文件夹；提示词仍指向开始时创建的那个文件夹。
- **会话运行中不能删**。归档会话如果仍在运行（`agent.status === 'running'`），会提示先停止；仅仅仍驻留在 Host 里的空闲 Agent 不再误标为「打开中」，也不会阻止删除。
- **还原是整条原子操作**。目标路径已被占用时整条拒绝；需要先挪走占用者。日期文件夹的父目录（工作区）不存在时，还原会重新创建该父目录。
- **跨盘搬移需要复制整个日期文件夹**，大目录会慢；这是 `rename` 的物理限制。
- **索引是加速器**：如果索引文件丢失，插件会扫描工作区里的日期文件夹并按 `.dsh-session-link` 认领；若链接文件也被删掉，只能当作「没有文件夹」处理。
- **不会自动清理**：回收站不会按时间自动清空，需要手动「彻底删除」或「清空回收站」。

## 特别鸣谢

特别感谢 [dsh-archive-trash](https://github.com/hongdougao111/dsh-archive-trash) 项目及其维护者。

本插件的回收站设计——把目录移入 `$DSH_HOME/.trash/`、用 `meta.json` 记录 `originalPath`、再据此还原——受到该项目的启发。它也明确声明自己只管理 `$DSH_HOME/sessions/`、不碰工作目录，这正是本插件选择独立实现而不是直接修改它的原因。

需要说明的是：**本插件没有复用 `dsh-archive-trash` 的源码，也不修改它的行为**。两者的回收站目录（`.trash/workspace-sessions/` 与 `.trash/sessions/`）、删除入口和职责边界相互独立；同时启用时会提示二选一。如果你只需要删除会话日志、不需要搬移工作区文件夹，直接使用原项目即可。

感谢 `dsh-archive-trash` 为 DSH 社区提供了一个清晰、可还原的会话回收站思路。

## License

MIT
