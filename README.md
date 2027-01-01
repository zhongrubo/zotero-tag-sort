# Zotero Tag Sort

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](https://www.gnu.org/licenses/agpl-3.0)
[![Zotero 7+](https://img.shields.io/badge/Zotero-7%2B-red.svg)](https://www.zotero.org/)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey.svg)]()

给 Zotero 左侧边栏「标签筛选器」增加**排序下拉菜单**与**整洁表格化排版**的开源插件，
在完整保留原生筛选功能（勾选标签过滤文献）的前提下，提升标签的视觉区分度与排序管理体验。

An open-source Zotero plugin that adds a **sort dropdown** and a **clean, zebra-striped, table-like
layout** to the left-sidebar tag selector — while fully preserving native filtering (checking a
tag still filters items exactly as before).

---

## 功能特性 / Features

### 1. 斑马纹标签 / Zebra-striped tags

去掉标签线框，改为**浅灰色与白色交替**的整行斑马纹背景（侧边栏浅色主题为 `#f3f3f3` / `#ffffff`，
深色主题使用深灰交替色）。奇偶色按标签在排序后列表中的索引稳定分配，虚拟化列表滚动时
条纹不会跳变；选中标签保留 Zotero 原生选中样式，悬停反馈也保留。最大化页的斑马纹略浅一档：
浅色主题深色条为 `#f7f7f7`，深色主题深色条为 `#2f2f32`（侧边栏保持原值）。

The tag wireframe is replaced by alternating light-gray and white full-row zebra stripes
(`#f3f3f3` / `#ffffff` in light mode, with dark neutral stripes in dark mode). The parity
follows the sorted tag index, so it stays stable while scrolling a virtualized list; selected
tags keep Zotero's native selected style and hover feedback. The maximized overview uses a
slightly lighter dark stripe: `#f7f7f7` in light mode and `#2f2f32` in dark mode.

### 2. 排序下拉菜单 / Sort dropdown

在标签列表顶部（搜索/筛选区域上方）新增排序下拉菜单，提供三种维度、每种双向排序：

A dropdown is added at the top of the tag list (above the search/filter area):

| 维度 Dimension | 升序 Ascending | 降序 Descending |
| --- | --- | --- |
| 添加时间 Added time | 旧 → 新 (old → new) | 新 → 旧 (new → old) |
| 首字母 Name | A → Z | Z → A |
| 名称长度 Length | 短 → 长 (short → long) | 长 → 短 (long → short) |

选择后列表**实时重排**；排序偏好持久保存（`extensions.zotero-tag-sort.sortMode`），
切换文献库或重启 Zotero 后依然生效。

Selection re-sorts the list in real time. The preference is persisted and survives library
switches and Zotero restarts.

Zotero 11 的多个文库标签页各自拥有独立的排序栏、下拉菜单和取消选择按钮，排序与选择状态
互不干扰。在 Zotero 11 中，排序栏位于标签列表上方、原生筛选输入框仍保留在标签列表下方。

Each Zotero 11 library tab gets its own sort bar, menu, and clear-selection button, and the
native filter box stays below the tag list.

**排序的三个入口与职责 / Three sort entry points**

| 入口 | 作用范围 | 是否保存 | 说明 |
| --- | --- | --- | --- |
| 侧边栏「排序」 | 侧边栏标签列表 + 总览页的默认顺序 | 是（`sortMode`） | 基础排序；打开时勾选项表示当前模式 |
| 最大化页顶部「排序」 | 同上 | 是 | 与侧边栏共用同一个菜单和偏好，选择后两边同步 |
| 总览页列头「标签名称」「文献数量」 | 仅当前打开的总览页 | 否，临时 | 点击排序，再点切换升降序；不改变侧边栏顺序 |

当前排序状态：打开排序菜单时，当前基础排序带勾选标记；在总览页按列头排序时，当前排序列显示
方向箭头。按你的要求，状态行和按钮悬停提示中都不显示排序方式。重置方式有两种：在列头再次点击
切换方向，或在排序菜单底部点击 **「恢复默认排序（首字母 A → Z）」**（同时清除总览页的临时列排序）。

The sidebar Sort button and the overview's top Sort button share one persisted base order; the
overview column headers (Tag name / Items) apply a temporary sort to the open overview only.
The current base order is marked in the menu, and the active column shows a direction arrow.
Reset either by toggling a column header or by choosing **Reset to default order (A → Z)** at the
bottom of the Sort menu, which also clears the temporary column sort.

> **关于「添加时间」/ About “added time”**：Zotero 的标签数据表本身不存储标签创建时间戳。
> 本插件以随创建单调递增的 `tagID` 作为「添加时间」的近似代理（ID 越大越新）。
> 这是不引入额外数据即可获得的最可靠的创建顺序。
>
> Zotero's tag table stores no creation timestamp. This plugin uses the monotonic `tagID` as a
> proxy for creation order (higher ID = newer) — the most reliable ordering available without
> extra bookkeeping.

### 3. 最大化标签总览页 / Maximized tag overview

侧边栏顶部按 **「排序 → 取消选择 → 最大化」** 排列，三个按钮等宽；排序按钮在取消选择
按钮左侧。点击 **「最大化」** 按钮会在文献列表区域打开标签总览页（再次点击会还原）；
页面与文献列表区域同尺寸，并随该区域的宽度和高度自动调整，不固定宽度。
最大化时页面边框向外扩展 1px，覆盖文献列表的边缘与分隔线，只保留一条清晰边框。

总览页展示三列：

| 序号 | 标签名称 | 文献数量 |
| --- | --- | --- |
| 按当前显示顺序重新编号 | 标签名称 | 该标签在当前文库中关联的文献数（不含笔记、附件、批注和回收站条目） |

序号列不换行，列宽按序号位数自动调整（1 / 2 / 3 位序号约 34 / 40 / 48px）；标签名称与文献数量两列按比例填满剩余宽度。
The index column never wraps and sizes itself from the number of digits (about 34 / 40 / 48px for 1 / 2 / 3 digits); the tag-name and item-count columns share the remaining width proportionally.

列头分隔线可以直接拖动，交互与 Zotero 文献列表的列宽调节一致（1px 竖线、10px 拖拽热区、
`col-resize` 光标）；拖动时只改变相邻两列的宽度，总宽度保持不变，调整后的比例会自动保存
并在重新打开总览页后恢复。序号列可手动拖宽并保留；但不会窄到放不下完整序号。

Drag the header dividers to resize columns with the same UI as the item list (1px grip, 10px
hit area, `col-resize` cursor). Dragging changes the two adjacent columns only, keeps the
total width fixed, and persists the resulting proportions for the next time the page opens.
The index column can be widened manually and remembered, but never becomes too narrow to fit
the full index.

点击列头可按标签名称或文献数量排序，再次点击切换方向；**序号列只用于编号，不能排序**。
排序图标使用 Zotero 文献列表同款的 8px 箭头，只在当前排序列显示，升降序方向与文献列表一致。
三列表头居中，且**列名不加粗**（表头与列名按钮均为常规字重）；序号与文献数量列内容居中，标签名称列内容左对齐。总览页同样使用浅灰 / 白色斑马纹背景。

最大化页顶栏分为三块：左侧依次是 **「分栏」「排序」「取消选择」** 三个等宽、等高的图标按钮
（「分栏」「排序」点击后打开单选菜单，分栏可选 **自动** 或 **1–10 栏**）；右侧是 **搜索框** 与
**正方形圆角「关闭」** 按钮，两者位于同一行，搜索框紧邻关闭按钮左侧；中间顶部居中显示
**「标签数量」和纯数字**。数量、已选标签数与筛选后文献数合并在同一行，
用竖线分隔：**标签数量 826 | 已选 0 个标签 | 筛选后 37 篇**（记录加载时数量处显示「正在加载标签…」）。
窗口较窄时，这一整行会自动换到第二行居中。侧边栏的「排序」「取消选择」「最大化」三个按钮也等宽并都带图标。

The overview header has three zones: three equal-width icon buttons **Columns**, **Sort**, and
**Clear** on the left; a **search box** and a **rounded-square Close** button on the right, on the
same row with the search box immediately left of Close; and a centered one-line
summary: **Tag count 826 | 0 selected | 37 items after filtering** (the count shows
"Loading tags…" while loading). On narrow panes that whole line wraps to a second centered line.
The comma-separated status uses vertical bars, never middle dots. The sidebar Sort / Clear /
Maximize buttons are also equal-width and all have icons.

顶栏右侧、**关闭按钮左侧的搜索框**（输入框内左侧带放大镜搜索图标）：按标签名称做不区分大小写的包含匹配，输入后立即筛选总览页的行；
没有匹配时显示「没有匹配的标签」。搜索不改变已选标签、排序或列宽，清空搜索即恢复全部标签。
A **search box** in the header, immediately left of the Close button and with a magnifier icon inside on the left, filters the overview rows
by tag name (case-insensitive substring) as you type; with no match it shows “No matching
tags”. Searching keeps the selection, sort, and column widths, and clearing restores all tags.

**标签右键菜单 / Tag context menu**：在总览页右键任意标签（或聚焦标签行后按菜单键 / Shift+F10）可执行：
分配颜色、重命名标签、分割标签、删除标签；当已选多个标签时，右键其中一个已选标签还可
**批量删除所选的 N 个标签**（有确认提示）。右键菜单还提供 **显示自动标签** 与
**删除文献库中的自动标签…**：前者与 Zotero 原生 `tagSelector.showAutomatic` 偏好同步，
侧边栏与总览页一起显示/隐藏仅作为自动标签存在的标签；后者使用 Zotero 原生确认流程删除当前
文库中自动生成的标签。为标签分配颜色后，总览页在标签名称左侧显示对应颜色圆点。

Right-click any tag in the overview (or focus a row and press the Menu key / Shift+F10) for
Assign Color, Rename Tag, Split Tag, and Delete Tag. When multiple tags are selected, right-click
one of the selected tags to **delete all N selected tags** (with confirmation). The menu also
offers **Show automatic tags** (synced with Zotero's native preference and sidebar) and
**Delete automatic tags in library**. Assigned colors appear as a colored dot before the tag name.

标签名称列不显示复选框。标签名称保持单行，超出列宽时显示省略号，悬停或键盘聚焦时通过文字气泡显示完整名称。
点击标签行的任意位置即可选中 / 取消选中，也可以 Tab 聚焦后按 Enter / 空格切换；聚焦后还可用 ↑ / ↓ / Home / End 在行间移动；操作会与侧边栏标签筛选
同步；选中行的颜色和文字颜色与侧边栏的选中标签一致。标题栏的「取消选择」按钮可
一次清除全部已选标签。标题栏的「分栏」按钮支持 **1–10 栏**显示：多栏时按序号逐栏
填充，每栏都有自己的排序表头、可拖拽列宽和斑马纹背景。排序、选择和手动列宽在分栏切换后
保持不变。

Tag names stay on one line: overflowing text is truncated with an ellipsis, and hovering or
keyboard-focusing the row shows the full name in a tooltip. The tag-name column has no
checkboxes. Clicking anywhere on a tag row—or pressing Enter/Space after focusing it—toggles it in
sync with the sidebar tag filter, and selected rows use the same colors as selected sidebar tags.
The overview header's Clear button clears all selected tags. The Columns button offers
**1–10 columns**; rows fill in index order, and every column keeps its own
sortable header, resizable column widths, and zebra stripes. Sorting, selection, and resized
widths survive column-layout changes. **Auto** picks 1, 2, or 3 columns from the available
overview width (below 700px → 1, 700px and above → 2, 1000px and above → 3) and updates live as
the window or pane is resized; the Columns menu still offers 1–10 for manual control.

The sidebar top row has equal-width **Sort → Clear → Maximize** buttons, with Sort to the left
of Clear. **Maximize** opens (or restores) the tag overview in the item-list area. The page
matches that area's size and follows its width and height. It shows No., Tag name, and Items
columns. Click a column header to sort by name or item count (click again to reverse); the
index column is not sortable. The sorting arrow uses the same 8px chevron asset as Zotero's
item-list headers and appears only on the active column. The same zebra stripes are used.

### 4. 标签左对齐、表格化 / Left-aligned, table-like list

标签列表改为**单列**布局：每个标签独占一行、左对齐、行高一致、宽度统一，呈现类似表格的
整齐效果，不再因名称长短而参差不齐。

Tags are laid out in a single column: one tag per row, left-aligned, uniform row height and
width — a tidy, table-like list.

### 5. 原生风格与深色模式 / Native style & dark mode

所有新增 UI 均使用 Zotero 的设计令牌（`--fill-*`、`--color-*`、`--material-*`），
字体、字号、颜色、间距与原生一致，并随系统 / Zotero 主题自动切换浅色与深色。

All added UI uses Zotero design tokens and follows the app theme automatically.

### 6. 保留原生筛选 / Native filtering preserved

本插件**仅**对标签的展示与排序做优化。勾选标签过滤文献的交互、操作反馈与筛选逻辑均未改动。

This plugin **only** changes how tags are displayed and ordered. The filtering interaction,
feedback, and logic are untouched.

### 7. 设置页 / Settings page

在 Zotero「设置」中新增 **Zotero Tag Sort** 页面，集中提供：

- **默认排序**：与侧边栏 / 总览页的排序菜单共用 `sortMode`；改变后立即同步已打开的标签列表。
- **单列表格布局与斑马纹**开关（重启 Zotero 后生效）。
- **默认分栏**：自动（按宽度 1–3 栏）或 1–10 栏，改后立即应用到已打开的总览页。
- **自动适配序号列宽**：开启时按序号位数取宽；手动拖动序号列会自动切到手动宽度并保留。
- **恢复默认列宽**：只恢复 14 / 64 / 22 三列比例并恢复自动序号宽度；
  **恢复总览页默认布局**：另外把分栏恢复为 1 栏。均在重新打开最大化页后生效。
- **按钮显示**：分别控制侧边栏排序栏中的「排序」「取消选择」「最大化」按钮，改后立即生效。
- **启用插件功能（回退开关）**：关闭后立即恢复 Zotero 原生标签选择器并移除所有插件 UI，
  设置页仍可打开，再次勾选即可恢复。

设置页的视觉与交互参考翻译收藏插件的设置页规范：

- **不重复页面标题**：由 Zotero 设置面板注入插件名，页面内不再放同名 h1。
- **三个可折叠分组**：标签显示、最大化页、按钮显示；默认只展开第一组，折叠状态
  会记住（`collapsedPanels` 偏好），面板标题带图标与展开箭头。
- **统一的标签 / 控件 / 帮助三列网格**：每个选项右侧有圆形 `?` 按钮，点击打开带指向箭头的
  使用说明浮层；支持点击遮罩、关闭按钮、知道了按钮与 Esc 关闭，并处理焦点回到触发按钮。
- **胶囊开关**：所有布尔选项使用 24×15px 胶囊开关，带 `.is-on` 状态过渡；下拉框与按钮统一
  30px 高，恢复类按钮 128px 宽。
- **状态胶囊**：保存、重置与错误反馈显示在页面右上方；成功提示 4 秒后自动消失，错误保持。
- **浅色 / 深色主题**：使用独立的 `--zts-*` 设计令牌（背景、面板、边框、文字、强调色、控件底色），
  深色模式通过 `prefers-color-scheme: dark` 自动切换。
- 页面宽度始终填满设置内容区，不设固定最小 / 最大宽度。

The settings page follows the Translation Notebook settings-page conventions: no duplicated
page title, three collapsible panels (first expanded, state remembered), a three-column
label / control / help grid with circular `?` buttons that open anchored help popovers, pill
switches, compact 30px selects and buttons, a top-right transient status pill, and light/dark
`--zts-*` design tokens. The pane still fills the available settings width fluidly.

It exposes the default sort, table/zebra toggle, default column count (auto 1–3 or fixed 1–10),
automatic index width, reset default column widths, reset the whole overview layout, per-button
visibility, runtime diagnostics, and a fallback switch that restores Zotero's native tag selector.

---

## 截图 / Screenshots

![筛选工具栏](docs/screenshots/sort-dropdown2.png)

> 图片存放于 `docs/screenshots/` 目录。
> Screenshots live in the `docs/screenshots/` directory.

---

## 安装 / Installation

1. 在 [Releases](../../releases) 下载 `zotero-tag-sort.xpi`。
   Download `zotero-tag-sort.xpi` from [Releases](../../releases).
2. 打开 Zotero → 工具 → 插件（Add-ons）→ 右上角齿轮 → 「从文件安装附加组件…」，选择 `.xpi`。
   In Zotero: Tools → Add-ons → gear icon → “Install Add-on From File…” and pick the `.xpi`.

---

## 使用 / Usage

安装后，标签筛选器顶部会出现「排序」下拉菜单。点击即可选择排序方式；选择即时生效并自动记住。

After installation, a sort dropdown appears at the top of the tag selector. Pick a sort order;
it applies immediately and is remembered.

---

## 兼容性 / Compatibility

| 项 Item | 说明 Value |
| --- | --- |
| Zotero | 7.0 – 11.x（manifest 允许 `7.0` ~ `11.*`，已在 11.0 验证） |
| 平台 Platform | Windows / macOS / Linux |
| 性能 Performance | 排序 O(n log n)；总览页用 DocumentFragment 批量构建与事件委托；本机 10,000 标签打开约 0.18–0.23s（见性能基线） |
| 兼容层 Compat layer | Zotero DOM、标签选择器、模块加载路径、React fiber 与标签计数 SQL 集中在 `content/compat.js` |
| 回退开关 Fallback | 设置页「启用插件功能」可随时回到 Zotero 原生标签选择器 |

现有兼容路径面向 Zotero 7–10（`Zotero.TagSelector`）与 Zotero 11（`libraryViews` + 模块加载器）。
本次在 **Zotero 11.0** 上完成排序、列宽拖拽、选择筛选同步、1–10 栏、自动分栏、搜索、多文库标签页、
偏好迁移和回退开关的无头回归；**Zotero 7 没有在本机再次运行**，由 `tests/compat-static.js`
静态契约测试检查兼容层的 7/11 分支、模块归属和内部依赖集中情况。本机只安装了 Zotero 11.0。

The plugin keeps the compatibility path for Zotero 7.0.32 / 9.0.6 / 10.0.0 and was regression-tested
against Zotero 11.0. Zotero 7 was **not** re-run on this machine; `tests/compat-static.js` statically
verifies the 7/11 compatibility branches and that internal dependencies stay in the compat layer.

---

## 构建 / Building

生成 `.xpi`（需要 `zip`）：

```sh
./build.sh
```

产物位于 `zotero-tag-sort.xpi`。Windows 下可用任意 zip 工具把 `addon/` 目录内容打包为
`zotero-tag-sort.xpi`（注意 `manifest.json` 必须位于 zip 根目录）。

The output is `zotero-tag-sort.xpi`. On Windows, zip the contents of `addon/` into
`zotero-tag-sort.xpi` (note that `manifest.json` must be at the zip root).

---

## 项目结构 / Project structure

```text
addon/
  manifest.json              # 插件清单（含版本、兼容范围、update_url）
  bootstrap.js               # Zotero 7+ 引导入口
  prefs.js                   # 默认偏好
  preferences.xhtml         # Zotero 设置页（自适应宽度）
  preferences.js            # 设置页读写默认偏好
  preferences.css           # 设置页样式
  style.css                  # 斑马纹 / 排序条 / 表格化样式
  content/
    zotero-tag-sort.js       # 核心：窗口管理、标签选择器补丁、排序栏注入、回退开关
    prefs-store.js           # 偏好存储、schema 版本与迁移、观察者
    i18n.js                  # 本地化（zh / en）
    compat.js                # Zotero 兼容层（DOM / 标签选择器 / 模块加载 / SQL）
    sort.js                  # 排序状态、比较器、排序菜单、总览列头排序
    columns.js               # 自动 / 手动分栏、列宽与拖拽
    selection.js             # 选择与筛选数量同步、状态行
    overview.js              # 最大化总览页、搜索与表格渲染
  LICENSE                    # AGPL-3.0
build.sh                     # 打包脚本
tests/headless-regression.js  # Zotero 无头回归测试（需本机安装 Zotero）
tests/compat-static.js        # 兼容层 / 模块化静态契约测试
tests/performance-baseline.js # 1k / 5k / 10k 标签性能基线
tests/performance-baseline.json # 本机记录的基线结果
.github/workflows/release.yml  # 自动发布 CI
```

---

## 高级设置 / Advanced

| 偏好 Pref | 默认 Default | 说明 |
| --- | --- | --- |
| `extensions.zotero-tag-sort.sortMode` | `alpha-asc` | 排序模式 |
| `extensions.zotero-tag-sort.enableTableLayout` | `true` | 单列表格化布局开关 |
| `extensions.zotero-tag-sort.overviewColumnWidths` | `14,64,22` | 总览页列宽比例；序号列自动适配，标签名称、文献数量按比例分剩余宽度；也可拖动列头分隔线 |
| `extensions.zotero-tag-sort.overviewColumnCount` | `1` | 总览页分栏数量（1–10），也可在总览页标题栏的「分栏」按钮中切换 |
| `extensions.zotero-tag-sort.overviewIndexManualWidth` | `false` | 是否手动拖宽过序号列（拖拽序号列边界后自动设为 `true`） |
| `extensions.zotero-tag-sort.showSortButton` | `true` | 是否显示侧边栏「排序」按钮 |
| `extensions.zotero-tag-sort.showClearButton` | `true` | 是否显示侧边栏「取消选择」按钮 |
| `extensions.zotero-tag-sort.showShowAllButton` | `true` | 是否显示侧边栏「最大化」按钮 |
| `extensions.zotero-tag-sort.enabled` | `true` | 总开关 / 回退开关；`false` 时恢复 Zotero 原生标签选择器 |
| `extensions.zotero-tag-sort.prefSchemaVersion` | `0`（启动后迁移为 `2`） | 偏好 schema 版本；启动时自动把旧版本归一化到当前版本 |
| `extensions.zotero-tag-sort.collapsedPanels` | `["overview","buttons"]`（JSON 字符串） | 设置页中折叠的分组面板 |

可在 Zotero 的 `about:config` 中修改。
也可以在 Zotero「设置 → Zotero Tag Sort」中修改。Both can also be changed in
Zotero Settings → Zotero Tag Sort.

---

## 发布 / Release

插件 id 为 `zotero-tag-sort@zhongrubo.github.io`，自动更新地址指向 GitHub Releases 的
`update.json`。发布新版本只需推送一个 `v*` 标签，GitHub Actions 会自动打包 `.xpi`、
生成 `update.json` 并创建 Release。

The plugin id is `zotero-tag-sort@zhongrubo.github.io`, and the update URL points to the
GitHub Releases `update.json`. To release, push a `v*` tag — CI builds the `.xpi`,
generates `update.json`, and creates a Release automatically.

```sh
git tag v2.2.0
git push origin v2.2.0
```

---

## 自动化测试 / Tests

构建并运行无头 Zotero 回归测试（macOS 默认路径；其他平台用 `ZOTERO_BIN` 指定 Zotero 可执行文件）：

```sh
node tests/headless-regression.js   # 78 项无头运行时检查（需本机 Zotero）
node tests/compat-static.js         # 62 项兼容层 / 模块化静态检查
node tests/compat-contract.js       # 22 项 Zotero 7/10 与 Zotero 11 兼容层契约检查（无需 Zotero）
node tests/performance-baseline.js  # 1k / 5k / 10k 标签性能基线（需本机 Zotero）
```

无头回归覆盖：顶栏按钮与搜索框等高（28px）、侧边栏按钮、顶栏三区对齐、居中「标签数量」与筛选状态合并为一行、键盘选择与 ↑↓/Home/End 导航、右键标签菜单（颜色 / 重命名 / 分割 / 删除 / 批量删除、自动标签显示与删除）、颜色圆点、
列宽自动适配与拖拽（相邻列改变、总宽不变、偏好保存、重开恢复）、排序（列头升 / 降序、
重置菜单项、状态行不显示排序方式）、选择与筛选同步、搜索（匹配 / 空结果 / 清空恢复 / 保持选择）、
1–10 栏与自动分栏（随宽度 1 / 2 / 3 栏）、多文库标签页（每页独立排序栏、选择与总览）、
按钮显示实时切换、回退开关、兼容诊断、偏好 schema 迁移（非法值修复、幂等）。
`tests/compat-static.js` 检查所有 Zotero 内部依赖只出现在 `compat.js`、各模块职责归属、
bootstrap 加载顺序与设置页控件。设置 `KEEP_TEST_DIR=1` 可保留临时 profile 便于排查。
`tests/compat-contract.js` 用最小假 Zotero 对象分别模拟 Zotero 7–10（`Zotero.TagSelector` +
`ZoteroPane.tagSelector`）与 Zotero 11（`libraryViews` + 窗口模块加载器）两种内部形态。
性能基线的结果写入 `tests/performance-baseline.json` 并打印表格（按本机实际运行环境记录）。

### 性能基线 / Performance baseline

本机记录（macOS，darwin arm64，Zotero 11.0，插件 2.2.0；无头模式；每组两次测量，第二次为热态）：

| 标签数 | 打开总览（冷 / 热） | 按名称排序（热） | 按数量排序（热） | 搜索输入（热） | 切换 3 栏（热） |
| --- | --- | --- | --- | --- | --- |
| 1,000 | 59 / 50 ms | 10 ms | 6 ms | 2 ms | 43 ms |
| 5,000 | 120 / 110 ms | 29 ms | 19 ms | 4 ms | 141 ms |
| 10,000 | 227 / 177 ms | 65 ms | 38 ms | 8 ms | 290 ms |

打开耗时包含 SQL 计数、排序与行渲染；排序、搜索、分栏切换为同步交互耗时。不同机器与磁盘
会有差异，以 `node tests/performance-baseline.js` 在本机重新测量的结果为准。

---

## 许可证 / License

[AGPL-3.0](./LICENSE)

---

## 致谢 / Acknowledgements

- [Zotero](https://www.zotero.org/) 团队及其开源的标签选择器实现。
- 引导结构参考了 Zotero 官方的 [make-it-red](https://github.com/zotero/make-it-red) 示例与
  [zotero-plugin-template](https://github.com/windingwind/zotero-plugin-template)。

## 贡献 / Contributing

欢迎提交 Issue 与 Pull Request。详见 [CONTRIBUTING.md](./CONTRIBUTING.md) 与
[CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)。

Contributions are welcome. See [CONTRIBUTING.md](./CONTRIBUTING.md) and
[CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).

## 更新日志 / Changelog

见 [CHANGELOG.md](./CHANGELOG.md)。
See [CHANGELOG.md](./CHANGELOG.md).
