# 发布前检查清单

这个目录是**上传版**，用于 GitHub 与 npm 发布。它和运行时包目录的内容一致，额外包含 `.gitignore`、GitHub Actions CI/发布工作流和本清单。

仓库地址：<https://github.com/Bluingstar/dsh-session-workspaces>

## 1. 仓库身份

`package.json` 已写入：

```json
{
  "repository": {
    "type": "git",
    "url": "git+https://github.com/Bluingstar/dsh-session-workspaces.git"
  },
  "homepage": "https://github.com/Bluingstar/dsh-session-workspaces#readme",
  "bugs": {
    "url": "https://github.com/Bluingstar/dsh-session-workspaces/issues"
  }
}
```

如果仓库改名，记得同步这三项。

## 2. 检查包名

```sh
npm view dsh-session-workspaces version
```

当前查询返回 404，名字大概率可用；发布前再确认一次。

如果之后改成 scope 包，例如 `@Bluingstar/dsh-session-workspaces`，必须同步三处，否则插件加载会失败：

1. `package.json` 的 `name`；
2. `cordis.patch.yml` 里 row 的 `name`；
3. `client.js` 里 `window.__ModuleLoader__.load({ id: ... })` 的 `id`。

## 3. 检查公开内容

- [ ] `README.md` 不含本机绝对路径、用户名或交付目录。
- [ ] `docs/DETAIL.md`、`THIRD_PARTY_NOTICES.md` 中的仓库链接正确。
- [ ] `LICENSE` 为 MIT。
- [ ] 特别鸣谢保留；如果未来复制了 `dsh-archive-trash` 的代码，必须补 MIT 版权声明和许可证全文。
- [ ] 没有提交 `node_modules/`、`.tgz`、`.zip`、测试临时目录或任何凭据。

## 4. 本地验证

```sh
node selftest.mjs
npm pack --dry-run
```

确认 `npm pack --dry-run` 的清单包含：`index.js`、`client.js`、`lib/`、`cordis.patch.yml`、`locale/*.json`、`docs/`、`icon.svg`、`README.md`、`LICENSE`、`THIRD_PARTY_NOTICES.md`、`CHANGELOG.md`。

再用干净 profile 从本地目录安装一次：

```sh
dsh plugin --profile desktop add D:\path\to\dsh-session-workspaces-upload
```

## 5. GitHub

如果还没推送最终版本：

```sh
git add .
git commit -m "Prepare npm release 0.1.0"
git push
```

如果仓库已经推好，只需确认 `main` 是最新版本。

## 6. npm 发布：方式 A（本地发布，最快）

```sh
cd D:\AgentWorkSpace\StandardIO\Delivery\dsh-session-workspaces-upload
npm login
npm publish --dry-run
npm publish
```

说明：

- 需要 npm 账号并完成邮箱验证；开了 2FA 会要求输入一次性验证码。
- `prepublishOnly` 会自动运行 `node selftest.mjs`，测试失败会阻止发布。
- 发布的是 `package.json` 的 `name` 和 `version`：当前为 `dsh-session-workspaces@0.1.0`。
- 发布后验证：

```sh
npm view dsh-session-workspaces version
dsh plugin --profile desktop add dsh-session-workspaces
```

## 7. npm 发布：方式 B（GitHub Actions 自动发布）

上传版已包含 `.github/workflows/publish.yml`，在 GitHub Release 发布时自动执行 `npm publish`。

启用步骤：

1. 在 npmjs.com → Access Tokens 生成一个可发布的 token。开了 2FA 的账号使用 **Automation** token。
2. 在 GitHub 仓库 **Settings → Secrets and variables → Actions → New repository secret** 添加：
   - Name: `NPM_TOKEN`
   - Value: 刚才生成的 token（不要提交到仓库，也不要发给别人）。
3. 推送最终代码，确认 `.github/workflows/publish.yml` 已在 `main`。
4. 创建 GitHub Release，tag 必须是 `v0.1.0`（与 `package.json` 的 `0.1.0` 一致）。
5. Actions 会先跑自检、校验 tag 与版本、再执行 `npm publish`。

也可以在 Actions 页面手动触发 `Publish to npm`（`workflow_dispatch`）。

## 8. 发布后

- 在 npm 页面确认版本、README、仓库链接、license。
- 用全新 profile 从 npm 安装一次，确认插件行和设置页正常。
- 如果删除/还原的即时刷新还没实测，先在干净 profile 里验证：归档 → 删除 → 看侧边栏；还原 → 看侧边栏。必要时再修 `api-session/removed` / `api-session/added` 或刷新逻辑。
- 后续每次发布：更新 `CHANGELOG.md` → 改版本号 → 跑自检 → 打 tag → GitHub Release（自动 npm publish）。
