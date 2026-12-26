# `@wgq/workbench-ui` 其他项目接入指南

本指南说明如何在 **不增加 AI Agent 上下文（0 Skill、0 Prompt 注入）** 的前提下，通过 **包链接 / Token 导入 + 机械检查 CLI** 把这套工作台风格复用到任意新项目。

---

## 核心原则

1. **导入代替口头描述**：直接导入 `tokens.css` 与 `workbench.css`，不要在每个仓库里重复手写一套明暗色值和移动端媒体查询。
2. **机械检查代替人工提醒**：把 `workbench-ui-lint` 接入 `npm test` 或 Git `pre-commit` 钩子；通过时静默无输出，违反规范时直接报精确 `file:line` 和规则名。
3. **一套 Token 通吃两种宿主**：
   - 在 **DSH 插件** 中运行时，`--wb-*` 自动优先读取 DSH 的 `--dsw-alias-*` 变量；
   - 在 **独立 Web 服务** 中运行时，自动回退到内置亮/暗主题（支持 `prefers-color-scheme` + `[data-theme]` 手动切换）。

---

## 场景一：Node / React / Vite / 原生 Web 前端项目

### 1. 通过本地 link 或 GitHub 仓库接入（无需发布 npm）

```bash
# 本机开发（软链，改一次所有项目立即生效）
pnpm add -D link:/home/wuguoqiang/orca/projects/workbench-ui-kit

# 跨机器 / GitHub CI（直接拉取 GitHub 仓库）
pnpm add -D github:wuguoqiang0820/workbench-ui-kit
# 或 npm
npm install --save-dev github:wuguoqiang0820/workbench-ui-kit
```

### 2. 导入 Token 与基础组件样式

在入口 CSS 或 JS 中按顺序导入：

```css
@import "@wgq/workbench-ui/tokens.css";
@import "@wgq/workbench-ui/workbench.css";

/* 项目自有业务样式，仅消费 --wb-* 变量 */
.my-panel {
  background: var(--wb-card-bg);
  border: 1px solid var(--wb-card-border);
  border-radius: var(--wb-radius-lg);
}
```

如需右上角「浅色 / 深色」切换按钮：

```js
import { initThemeToggle } from '@wgq/workbench-ui/theme';

initThemeToggle({
  storageKey: 'my_app_theme',
  button: document.getElementById('btn-theme-toggle'),
});
```

### 3. 接入机械检查

在项目根目录新建 `.workbench-ui.json`：

```json
{
  "tokens": ["node_modules/@wgq/workbench-ui/tokens.css"],
  "css": ["src/styles/app.css"],
  "markup": ["src/index.html", "src/App.tsx"],
  "prefix": "my-",
  "strictColors": true
}
```

在 `package.json` 中挂载：

```json
{
  "scripts": {
    "lint:ui": "workbench-ui-lint",
    "test": "npm run lint:ui && node --test"
  }
}
```

---

## 场景二：DeepSeek Harness (DSH) 插件项目（单文件内联 CSS）

DSH 客户端插件（`client.js`）通常是单文件打包，内部使用 `` const CSS = `...`; `` 内联样式。

### 1. 接入机械检查

在插件目录安装开发依赖或直接调用本机 CLI：

```bash
pnpm add -D link:/home/wuguoqiang/orca/projects/workbench-ui-kit
```

在项目根目录创建 `.workbench-ui.json`：

```json
{
  "inlineJs": ["dsh/client.js"],
  "prefix": "my-",
  "ignoreClasses": [],
  "strictColors": false
}
```

> 说明：`workbench-ui-lint` 会自动提取 `const CSS = \`...\``（或 `/* @workbench-css */ \`...\``），并在同一份 JS 的剩余代码中扫描所有以 `prefix` 开头的类名，防止漏定义样式类。

### 2. 在 `package.json` 测试中自动执行

```json
{
  "scripts": {
    "lint:ui": "workbench-ui-lint --quiet",
    "test": "npm run lint:ui && node --test dsh/tests/*.test.mjs"
  }
}
```

---

## 场景三：Go `//go:embed` / Rust / Python 等单二进制 Web 项目

非 Node 构建的项目可以通过 `workbench-ui-sync` 把 `tokens.css` 和 `workbench.css` 同步进静态资源目录（随二进制打包，运行时零外部依赖）：

### 1. 同步基础样式

```bash
node /home/wuguoqiang/orca/projects/workbench-ui-kit/bin/workbench-ui-sync.mjs ./internal/web/static/vendor
```

在 HTML 中引入：

```html
<link rel="stylesheet" href="/vendor/tokens.css">
<link rel="stylesheet" href="/vendor/workbench.css">
<link rel="stylesheet" href="/app.css">
```

### 2. 在 Makefile / CI 中做机械校验

```makefile
.PHONY: lint-ui sync-ui
sync-ui:
	node /home/wuguoqiang/orca/projects/workbench-ui-kit/bin/workbench-ui-sync.mjs ./internal/web/static/vendor

lint-ui:
	node /home/wuguoqiang/orca/projects/workbench-ui-kit/bin/workbench-ui-lint.mjs \
		--tokens ./internal/web/static/vendor/tokens.css \
		--css ./internal/web/static/app.css \
		--markup ./internal/web/static/index.html \
		--markup ./internal/web/static/app.js
```

---

## 场景四：Git `pre-commit` 与 AI Agent 零上下文约束

不需要写任何风格 Skill 或 System Prompt。只需以下两步即可让任何 Agent 自动遵守风格规范：

1. **在目标项目的 `package.json` / `Makefile` 里把 `workbench-ui-lint` 纳入 `test`**：Agent 每次改完前端跑测试时，如果违反规范会立刻收到精准报错行号并自动修正。
2. **可选：加装 Git `pre-commit` 钩子**（`.git/hooks/pre-commit`，赋予 `+x`）：

```bash
#!/usr/bin/env bash
set -euo pipefail
if git diff --cached --name-only | grep -qE '\.(css|html|jsx?|tsx?)$'; then
  node /home/wuguoqiang/orca/projects/workbench-ui-kit/bin/workbench-ui-lint.mjs --quiet
fi
```

---

## 常用组件骨架速查（使用 `workbench.css` 时）

| 组件 | 推荐类名 | 内置行为 |
|---|---|---|
| 顶部 4 格运行总览 | `.wb-hero-grid` > `.wb-hero-card` | PC 4 列 → 平板/手机 2×2，不挤出首屏 |
| 分段胶囊主导航 | `.wb-topbar` > `.wb-seg-tabs` > `.wb-seg-tab` | 手机端自动单行横向顺滑滚动 |
| 卡片与详情面板 | `.wb-card` / `.wb-detail-panel` + `.wb-detail-banner` | 自动继承明暗与 DSH 卡片边框色 |
| 下划线子标签 | `.wb-subtabs` > `.wb-subtab.is-active` | 手机端横滑不折行 |
| 多值溢出预览 | `.wb-chips` > `.wb-chip` + `.wb-chip.is-more` | 最多展示 2 枚胶囊 + `+N`，配合独立列表 Tab |
| 限高吸顶数据表 | `.wb-table-wrap.wb-scroll-table` > `.wb-table` | 横滑 + 表头吸顶防折字 |
| 开关与状态点 | `.wb-switch.is-on` / `.wb-dot.is-ok.is-pulse` | 无障碍 `role="switch"` + 呼吸绿点 |
| 深色代码终端框 | `.wb-term` > `.wb-term-bar` + `.wb-term-body` | 亮暗主题统一深色高对比 |
| 弹窗（PC/手机双态） | `.wb-modal-mask` > `.wb-modal` | PC 居中毛玻璃 → 手机自动 Bottom Sheet + 安全区 |

---

## 机械检查规则一览

| 规则 ID | 默认级别 | 检查内容 |
|---|---|---|
| `css/balanced-braces` | `error` | 花括号严格闭合（忽略注释与字符串） |
| `css/dual-theme-or-dsh-tokens` | `error` | 必须支持明暗双主题或使用 `--wb-*` / `--dsw-alias-*` |
| `css/color-mix-fallback` | `error` | 每条 `color-mix()` 前必须紧跟同名降级色声明 |
| `css/mobile-breakpoint` | `error` | 必须包含 `max-width <= 680px` 移动端断点（导入 `workbench.css` 自动满足） |
| `css/mobile-modal-bottom-sheet` | `error` | 存在弹窗时必须包含手机端 `align-items: flex-end` 与 `safe-area-inset-bottom` |
| `css/mobile-input-zoom-guard` | `error` | 存在输入框时必须包含 `pointer: coarse` 下 `font-size: 16px` 防缩放规则 |
| `css/table-mobile-scroll` | `error` | 存在表格时必须包含 `overflow-x: auto` 容器与表头 `white-space: nowrap` |
| `css/no-undefined-prefixed-classes` | `error` | 配置 `--prefix` 时，HTML/JS 引用到的所有前缀类名必须在 CSS 中定义 |
| `css/no-raw-colors` | `warn` (`--strict-colors` 升 `error`) | 业务选择器禁止硬编码 `#hex`/`rgb()`（`:root`、终端区、`color-mix` 降级行及 `/* wb-lint-ignore */` 例外） |

### 单行豁免写法

遇到确实需要自定义品牌装饰色的极少数规则，可在同行末尾添加注释：

```css
.brand-badge {
  background: #2563eb; /* wb-lint-ignore */
}
```
