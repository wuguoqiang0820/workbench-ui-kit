# `@wgq/workbench-ui` 其他项目接入指南

本指南说明如何在 **不增加 AI Agent 上下文（0 Skill、0 Prompt 注入）** 的前提下，通过 **按需/全量 CSS 导入 + 机械检查 CLI** 把整套多形态工作台风格复用到任意新项目。

---

## 核心原则

1. **导入代替口头描述**：按需导入 `workbench.css`、`layouts.css`、`components.css` 或直接导入 `all.css`，不要在每个仓库里重复手写侧边栏、明暗色值和移动端媒体查询。
2. **机械检查代替人工提醒**：把 `workbench-ui-lint` 接入 `npm test` 或 Git `pre-commit` 钩子；通过时静默无输出，违反规范（含拼错 `--wb-*` 变量名）时直接报精确 `file:line` 和规则名。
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

### 2. 导入样式（全量或按需）

完整多页工作台推荐直接导入 `all.css`：

```css
@import "@wgq/workbench-ui/all.css";
/* 若同时使用 Ant Design v5/v6，追加可选视觉桥接（含 Portal Drawer/Modal、内部 Table 与 .wb-row-* 行状态）： */
@import "@wgq/workbench-ui/adapters/antd.css";

/* 项目自有业务样式，仅消费 --wb-* 变量 */
.my-panel {
  background: var(--wb-card-bg);
  border: 1px solid var(--wb-card-border);
  border-radius: var(--wb-radius-lg);
}
```

轻量单页控制台仍可保持最小导入：

```css
@import "@wgq/workbench-ui/tokens.css";
@import "@wgq/workbench-ui/workbench.css";
```

如需右上角「浅色 / 深色」切换、「紧凑 / 舒适」密度切换、吸顶子页签自动偏移与无框架侧栏/浮层控制（全部自带官方 `.d.ts` 类型声明）：

```js
import { initThemeToggle } from '@wgq/workbench-ui/theme';
import { observeStickyOffsets } from '@wgq/workbench-ui/sticky';
import { initSidebar, initDensityToggle, bindOverlay, createToast } from '@wgq/workbench-ui/shell';

initThemeToggle({ storageKey: 'my_app_theme', button: document.getElementById('btn-theme') });
initDensityToggle({ storageKey: 'my_app_density', button: document.getElementById('btn-density') });
observeStickyOffsets({
  subtabsEl: document.querySelector('.wb-sticky-subtabs'),
  onChange: ({ tableOffset }) => { /* 传给表格 sticky={{ offsetHeader: tableOffset }} */ },
});
```

**深色模式防首屏白屏闪烁（FOUC Guard）**：在 HTML `<head>` 中紧贴 CSS 之前放一行同步脚本（也可通过 `getInitHeadSnippet()` 生成）：

```html
<script>(function(){try{var d=document.documentElement,t=localStorage.getItem("my_app_theme"),n=localStorage.getItem("my_app_density");if(t==="light"||t==="dark")d.dataset.theme=t;if(n==="compact"||n==="comfortable")d.dataset.density=n;}catch(e){}})();</script>
```

### 3. 一键接入硬性机械检查（零手动清单、零规则文案）

直接运行一键初始化命令（自动生成 6 行 glob 配置、挂载 `lint:ui` / `test` 与可选 Git `pre-commit` 门禁）：

```bash
npx workbench-ui-init --prefix my- --hook
```

生成的 `.workbench-ui.json` 自动使用 Glob 扫描（无需每加页面手动登记）：

```json
{
  "css": ["src/**/*.css"],
  "markup": ["index.html", "src/**/*.{tsx,jsx,html}"],
  "prefix": "my-",
  "strictColors": true
}
```

---

## 场景二：DeepSeek Harness (DSH) 插件项目（单文件内联 CSS）

DSH 客户端插件（`client.js`）通常是单文件打包，内部使用 `` const CSS = `...`; `` 内联样式。

```json
{
  "inlineJs": ["dsh/client.js"],
  "prefix": "my-",
  "ignoreClasses": [],
  "strictColors": false
}
```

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

非 Node 构建的项目通过 `workbench-ui-sync` 同步样式到静态目录（运行时零外部依赖）：

```bash
# 推荐：生成单个无 @import 的全量文件 workbench-all.css（含全部 7 种形态与扩展元素）
node /home/wuguoqiang/orca/projects/workbench-ui-kit/bin/workbench-ui-sync.mjs ./internal/web/static/vendor --bundle

# 或仅同步基础双文件（tokens.css + workbench.css）
node /home/wuguoqiang/orca/projects/workbench-ui-kit/bin/workbench-ui-sync.mjs ./internal/web/static/vendor

# 或按文件同步全套模块（tokens / workbench / layouts / components / all）
node /home/wuguoqiang/orca/projects/workbench-ui-kit/bin/workbench-ui-sync.mjs ./internal/web/static/vendor --all
```

在 HTML 中直接引入：

```html
<link rel="stylesheet" href="/vendor/workbench-all.css">
<link rel="stylesheet" href="/app.css">
```

---

## 场景四：Git `pre-commit` 与 AI Agent 零上下文约束

1. **在目标项目的 `package.json` / `Makefile` 里把 `workbench-ui-lint` 纳入 `test`**。
2. **可选：加装 Git `pre-commit` 钩子**（`.git/hooks/pre-commit`，赋予 `+x`）：

```bash
#!/usr/bin/env bash
set -euo pipefail
if git diff --cached --name-only | grep -qE '\.(css|html|jsx?|tsx?)$'; then
  node /home/wuguoqiang/orca/projects/workbench-ui-kit/bin/workbench-ui-lint.mjs --quiet
fi
```

---

## 7 种页面形态速查（可打开 `preview/showcase.html` 交互预览）

| 页面形态 | 核心类名骨架 | 典型场景 |
|---|---|---|
| 1. 顶栏居中型 | `.wb-shell` > `.wb-header` + `.wb-main` | 轻量单页控制台、DSH 插件、Go 运维工具 |
| 2. 左侧边栏 + 顶栏型 | `.wb-shell.is-sidebar` > `.wb-sidebar` + `.wb-content-wrap` | 多域后台工作台（232↔68px 折叠、`<=960px` 抽屉） |
| 3. 全幅画布 / GIS / IDE 型 | `.wb-content-wrap.is-fullwidth` + `.wb-canvas-page` + `.wb-inspector` | GIS 地图、流程图/大屏、左侧图层+右侧悬浮检视 |
| 4. 主从双栏 / 目录树型 | `.wb-split` / `.wb-split.is-narrow` + `.wb-split-list` / `.wb-tree-panel` | 数据字典、合同章节清单、左选右详配置器 |
| 5. 吸顶多页签详情工作台 | `.wb-detail-panel` > `.wb-detail-banner.has-sticky-tabs` + `.wb-sticky-subtabs` | 超长实体详情页（顶栏→子页签→表头三级吸顶） |
| 6. 全高终端 / 内嵌文档页 | `.wb-term-body.is-full` / `.wb-frame-wrap` > `.wb-frame` | SSE 实时日志流、Swagger API 文档与报表 iframe |
| 7. 居中聚焦页 & 纯 CSS 侧滑抽屉 | `.wb-center-page` > `.wb-center-card` / `.wb-drawer-mask` > `.wb-drawer` | 登录页、初始化向导、零依赖右侧详情抽屉 |

---

## 常用组件元素速查

| 分类 | 推荐类名 | 内置行为 |
|---|---|---|
| 顶栏复合作用域栏 | `.wb-scope-bar` > `.wb-mini-seg` + `.wb-scope-select` | 模式切换 + 多级筛选，窄屏自动折行撑满 |
| 顶部 4 格运行总览 | `.wb-hero-grid` > `.wb-hero-card` | PC 4 列 → 平板/手机 2×2 |
| 统计瓦片 / 对象卡片网格 | `.wb-tile-grid` > `.wb-tile` / `.wb-entity-grid` > `.wb-entity-card` | 6→3→2 列 / 4→2→1 列响应式可点选网格 |
| 横向胶囊 / 趋势 / 汇总条 | `.wb-pill-strip` / `.wb-trend-strip` / `.wb-filter-bar` | 多维筛选、年度趋势切换、命中汇总条 |
| 状态徽章与进度反馈 | `.wb-badge-btn` / `.wb-progress-banner` + `.wb-progress` / `.wb-status-matrix` | 状态与按钮解耦、实时任务进度横幅、完备度矩阵 |
| 详情检视与键值分组 | `.wb-mini-kpi-grid` / `.wb-kv-card` > `.wb-kv-head` + `.wb-kv-row` | 抽屉/检视器核心数值与分组属性表 |
| 媒体照片墙与附件列表 | `.wb-media-grid` > `.wb-media-card` / `.wb-file-list` > `.wb-file-item` | 5→3→2 列 4:3 裁切墙、附件下载列表 |
| 榜单、图例与图层开关 | `.wb-rank-list` / `.wb-legend` / `.wb-toggle-grid` > `.wb-toggle-chip` | TOP 热点榜、线/点图例色块、图层开关芯片 |
| 限高吸顶数据表 | `.wb-table-wrap.wb-scroll-table` > `.wb-table` (`.wb-row-active`) | 横滑 + 表头吸顶 + 激活行高亮 + 紧凑密度自适应 |
| 骨架屏与流程反馈 | `.wb-skeleton` / `.wb-timeline` / `.wb-steps` | 扫光占位、纵向时间线、步骤进度（支持减弱动效） |
| 折叠、分页与输入组 | `<details class="wb-collapse">` / `.wb-pager` / `.wb-breadcrumb` / `.wb-input-group` | 零 JS 折叠、分页条、面包屑、前后缀搜索框 |
| 弹窗与抽屉（PC/手机双态） | `.wb-modal-mask` > `.wb-modal` / `.wb-drawer-mask` > `.wb-drawer` | PC 居中弹窗/右侧抽屉 → 手机 Bottom Sheet / 全宽安全区 |

---

## 机械检查规则一览

| 规则 ID | 默认级别 | 检查内容 |
|---|---|---|
| `css/balanced-braces` | `error` | 花括号严格闭合（忽略注释与字符串） |
| `css/dual-theme-or-dsh-tokens` | `error` | 必须支持明暗双主题或使用 `--wb-*` / `--dsw-alias-*` |
| `css/color-mix-fallback` | `error` | 每条 `color-mix()` 前必须紧跟同名降级色声明 |
| `css/no-undefined-wb-tokens` | `error` | 校验所有 `var(--wb-*)` 引用均在 Token 文件中已定义（自动提示最接近的可用 Token） |
| `css/no-raw-colors` | `warn` (`--strict-colors` 升 `error`) | 业务选择器禁止硬编码 `#hex`/`rgb()`（自动提示对应的 `--wb-*` Token；`:root`、终端区、`color-mix` 降级行及 `/* wb-lint-ignore */` 例外） |
| `markup/no-inline-raw-colors` | `warn` (`--strict-colors` 升 `error`) | 禁止在 HTML/JSX/TSX 的内联 `style` 属性里写死 `#hex`/`rgb()` 色值 |
| `css/mobile-breakpoint` | `error` | 必须包含 `max-width <= 680px` 移动端断点（导入 `workbench.css` / `layouts.css` / `all.css` 自动满足） |
| `css/mobile-modal-bottom-sheet` | `error` | 存在弹窗时必须包含手机端 `align-items: flex-end` 与 `safe-area-inset-bottom` |
| `css/mobile-drawer-safe-area` | `error` | 存在侧滑抽屉时必须包含手机端 `safe-area-inset-bottom` 适配 |
| `css/mobile-input-zoom-guard` | `error` | 存在输入框时必须包含 `pointer: coarse` 下 `font-size: 16px` 防缩放规则 |
| `css/table-mobile-scroll` | `error` | 存在表格时必须包含 `overflow-x: auto` 容器与表头 `white-space: nowrap` |
| `css/no-undefined-prefixed-classes` | `error` | 配置 `--prefix` 时，HTML/JS 引用到的所有前缀类名必须在 CSS 中定义 |

### 单行豁免写法

```css
.brand-badge {
  background: #2563eb; /* wb-lint-ignore */
}
```
