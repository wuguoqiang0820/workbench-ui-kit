# `@wgq/workbench-ui`

零依赖、零 LLM 上下文占用的工作台 UI Token、响应式基础样式包与机械检查 CLI。

一套样式同时兼容 **独立 Web 控制台（自动明暗双主题 + 手动切换）** 与 **DeepSeek Harness (DSH) 插件（自动桥接 `--dsw-alias-*`）**，并通过机械检查器 `workbench-ui-lint` 在测试 / 提交阶段强制守住桌面端 + 手机端体验底线。

## 包含内容

- **`tokens.css`**：亮/暗双套基础调色板 + DSH `--dsw-alias-*` 自动桥接语义变量（`--wb-*`）+ 高对比深色终端变量。
- **`workbench.css`**：通用工作台骨架与响应式原语（4 格运行总览条、分段胶囊导航、下划线子标签、溢出胶囊列表 + 表头吸顶滚动表、深色终端框、PC 居中弹窗 / 手机底部抽屉 Bottom Sheet、防手机聚焦缩放规则）。
- **`lib/theme.js`**：极简零依赖明暗主题切换器与溢出列表切片工具。
- **`workbench-ui-lint`**：毫秒级零依赖机械检查 CLI（支持独立 CSS、JS 内联 CSS、`.workbench-ui.json` 与 `--json` / `--quiet`）。
- **`workbench-ui-sync`**：一键同步 `tokens.css` / `workbench.css` 到 Go `//go:embed`、Rust、Python 等非 Node 项目。

## 快速开始

详细多场景接入步骤请见 [docs/ADOPTION_GUIDE.md](./docs/ADOPTION_GUIDE.md)。

```bash
# 运行本包自检与单元测试
npm test && npm run lint:self
```
