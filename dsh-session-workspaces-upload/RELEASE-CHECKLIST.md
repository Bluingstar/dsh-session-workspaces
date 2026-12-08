# 发布前检查清单

这个目录是**上传版**，用于 GitHub 与 npm 发布。它和运行时包目录的内容一致，额外包含 `.gitignore`、GitHub Actions CI 和本清单。

> 下面的 `<your-account>` 需要替换成你的 GitHub 用户名；替换完成后再 commit / publish。

## 1. 先补齐仓库身份

`package.json` 目前没有写死仓库地址，发布前补上你自己的：

```json
{
  "repository": {
    "type": "git",
    "url": "git+https://github.com/<your-account>/dsh-session-workspaces.git"
  },
  "homepage": "https://github.com/<your-account>/dsh-session-workspaces#readme",
  "bugs": {
    "url": "https://github.com/<your-account>/dsh-session-workspaces/issues"
  }
}
```

也可以补 `"author": "..."`。这些字段不是运行必需，但 npm 页面和 provenance 会用到。

## 2. 检查包名

```sh
npm view dsh-session-workspaces version
```

- 返回 404：名字大概率可用（发布前再确认一次）。
- 已被占用：改用 scope 包，例如 `@your-name/dsh-session-workspaces`。

**如果改名或加 scope，必须同步三处**，否则插件加载会失败：

1. `package.json` 的 `name`；
2. `cordis.patch.yml` 里 row 的 `name`；
3. `client.js` 里 `window.__ModuleLoader__.load({ id: ... })` 的 `id`。

## 3. 检查公开内容

- [ ] `README.md` 不含本机绝对路径、用户名或交付目录。
- [ ] `docs/DETAIL.md`、`THIRD_PARTY_NOTICES.md` 中的仓库链接正确。
- [ ] `LICENSE` 为 MIT，版权行可按需要修改。
- [ ] 特别鸣谢保留；如果未来复制了 `dsh-archive-trash` 的代码，必须补 MIT 版权声明和许可证全文。
- [ ] 没有提交 `node_modules/`、`.tgz`、`.zip`、测试临时目录或任何凭据。

## 4. 本地验证

在仓库根目录执行：

```sh
node selftest.mjs
npm pack --dry-run
```

`npm pack --dry-run` 会按 `package.json` 的 `files` 列出实际发布内容。确认包含：

- `index.js`、`client.js`、`lib/`
- `cordis.patch.yml`
- `locale/*.json`
- `docs/`、`icon.svg`
- `README.md`、`LICENSE`
- `THIRD_PARTY_NOTICES.md`、`CHANGELOG.md`

然后用一个干净 profile 从本地目录安装一次，确认插件行、设置页和新会话文件夹都正常。

## 5. GitHub

```sh
git init
git add .
git commit -m "Initial release: dsh-session-workspaces 0.1.0"
git tag v0.1.0
git remote add origin https://github.com/<your-account>/dsh-session-workspaces.git
git push -u origin main --tags
```

建议在 GitHub Release 中附上 `npm pack` 生成的 `.tgz`，不要把压缩包提交进仓库。

## 6. npm

```sh
npm login
npm publish --dry-run
npm publish
```

- 发布前确认 `private` 不是 `true`。
- scope 包使用 `npm publish --access public`。
- 发布后再次用全新 profile 从 npm 安装一次：

```sh
dsh plugin --profile desktop add dsh-session-workspaces
```

## 7. 版本与变更

- 版本号遵循 semver。
- 每次发布同步更新 `CHANGELOG.md` 和 git tag。
- `prepublishOnly` 已配置为运行 `node selftest.mjs`，测试失败会阻止发布。
