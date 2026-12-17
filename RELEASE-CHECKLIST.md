# 发布前检查清单

这个目录是**上传版**，用于 GitHub 与 npm 发布。仓库地址：<https://github.com/Bluingstar/dsh-session-workspaces>

## 0.1.1 更新内容

- 已归档会话不再因为仍驻留在 Host 里的空闲 Agent 而显示「打开中」；只有 `agent.status === 'running'` 才标记为运行中并阻止删除。
- 暗色模式下禁用按钮改用显式文字色/背景色，不再整体降低透明度导致文字看不清。

## 发布前

```sh
node selftest.mjs
npm pack --dry-run
```

确认输出 `all 18 tests passed`，并确认 `package.json` 的版本为 `0.1.1`。

## GitHub

把更新后的文件同步到仓库并提交：

```sh
git add .
git commit -m "Release 0.1.1: fix archived running state and dark-mode disabled buttons"
git push
```

创建 tag 和 Release：

```sh
git tag v0.1.1
git push origin v0.1.1
```

`v0.1.1` 必须和 `package.json` 的 `0.1.1` 一致。

## npm 发布方式 A：GitHub Actions

仓库已配置 `.github/workflows/publish.yml`。在 GitHub 创建 `v0.1.1` Release 后，Actions 会自动跑自检并执行 `npm publish`。

也可以手动：**Actions → Publish to npm → Run workflow → main → Run**。

> 如果 npm 弹出 Staged Packages，去 npmjs.com 的 Staged Packages 页面用 2FA 批准 `0.1.1`。

## npm 发布方式 B：本地发布

```powershell
cd D:\AgentWorkSpace\StandardIO\Delivery\dsh-session-workspaces-upload
npm login
npm publish --dry-run
npm publish
```

## 发布后验证

```powershell
npm view dsh-session-workspaces version
dsh plugin --profile desktop add dsh-session-workspaces
```

然后实际验证：

1. 归档会话 → 切换会话 → 刷新设置页；应不再显示「打开中」。
2. 暗色模式下查看「移入回收站」「还原」「彻底删除」等禁用按钮，文字应清晰可见。
3. 运行中的会话仍应显示「运行中」并拒绝删除。
