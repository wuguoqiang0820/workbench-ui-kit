# `@wgq/workbench-ui`

零依赖、零 LLM 上下文占用的多形态工作台 UI Token、响应式页面布局库、扩展组件样式与机械检查 CLI。

一套样式同时兼容 **独立 Web 工作台（自动明暗双主题 + 手动切换）** 与 **DeepSeek Harness (DSH) 插件（自动桥接 `--dsw-alias-*`）**，覆盖 **7 种页面形态** 与全套数据工作台元素，并通过 `workbench-ui-lint` 在测试 / 提交阶段强制守住桌面端 + 手机端体验底线。

## 模块结构

- **`tokens.css`**：亮/暗双套调色板（含 `--wb-surface-3`、`--wb-radius-full`、侧栏/顶栏尺寸变量与 `[data-density="compact"]` 紧凑密度变量）+ DSH `--dsw-alias-*` 自动桥接语义变量（`--wb-*`）+ 高对比深色终端变量。
- **`workbench.css`**：核心工作台基础原语（顶栏居中壳、4 格运行总览、分段胶囊导航、下划线子标签、卡片/紧凑面板、溢出胶囊、限高吸顶表、表单、按钮梯度、徽章、深色终端、PC 弹窗 / 手机 Bottom Sheet）。
- **`layouts.css`**：多形态页面布局库：
  1. **左侧边栏 + 顶栏壳**（232px ↔ 68px 折叠 + `<=960px` 移动滑出抽屉）
  2. **全幅画布 / GIS / IDE 视口壳**（顶控制条 + 左侧图层栏 + 中央画布 + 右侧悬浮检视器 `.wb-inspector`）
  3. **主从双栏与树形目录**（`.wb-split` / `.wb-split-list` / `.wb-tree-panel`）
  4. **吸顶多页签详情工作台**（`.wb-sticky-subtabs` 联动 `--wb-header-h`）
  5. **内嵌文档 / iframe 工具页**（`.wb-frame-wrap` + 暗色反色）
  6. **纯 CSS 右侧滑出抽屉**（`.wb-drawer-mask` + `.wb-drawer`，四档宽度 + 手机全宽安全区）
  7. **居中聚焦页**（`.wb-center-page` + `.wb-center-card`，用于登录/向导）
- **`components.css`**：扩展工作台设计元素（顶栏复合作用域条、6 列统计瓦片网格、4 列对象卡片网格、横向胶囊筛选条、趋势胶囊、筛选汇总条、可点击状态徽章、后台任务进度横幅与细进度条、状态完备度矩阵、迷你 KPI、键值属性分组卡、5 列 4:3 照片墙、附件文件列表、排名热点榜、图例色块、图层开关芯片、版本模板对比卡、骨架屏、时间线、步骤条、纯 CSS `<details>` 折叠面板、分页条、面包屑、带前后缀输入框）。
- **`all.css`**：一行导入全量样式（`tokens.css` + `workbench.css` + `layouts.css` + `components.css`）。
- **`adapters/antd.css`**：可选 Ant Design v5/v6 → `--wb-*` 视觉与吸顶表格桥接（原生覆盖 `document.body` Portal 弹层及内部表格与 `.wb-row-active`/`.wb-row-selected`/`.wb-row-clickable` 行状态，零运行时依赖、零 `!important`）。
- **`lib/theme.js` / `lib/sticky.js` / `lib/shell.js`（均含官方 `.d.ts` 类型声明）**：零依赖明暗主题切换器、紧凑密度切换、深色模式防白屏闪烁（FOUC Guard）、侧栏/抽屉/弹窗/Toast 轻交互助手、`ResizeObserver` 吸顶高度测量助手。
- **`preview/showcase.html`**：零构建交互式规范预览页（直接用浏览器打开即可体验全部 7 种页面形态、侧栏折叠、舒适/紧凑密度、明暗主题与全套元素）。
- **`workbench-ui-init` / `workbench-ui-lint` / `workbench-ui-sync`**：一键零规则文案解耦接入 CLI、原生支持 Glob 与 JSX 内联色检测 + 相似 Token 修复建议的毫秒级机械检查器、以及支持 `--all` / `--bundle` / `--antd` 的静态同步工具。

## 快速开始

详细多场景接入步骤与完整类名速查请见 [docs/ADOPTION_GUIDE.md](./docs/ADOPTION_GUIDE.md)。

```bash
# 运行本包自检与单元测试
npm test && npm run lint:self
```
