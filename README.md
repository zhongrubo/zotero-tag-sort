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

去掉标签线框，改为**浅灰色与白色交替**的整行斑马纹背景（浅色主题为 `#f3f3f3` / `#ffffff`，
深色主题使用深灰交替色）。奇偶色按标签在排序后列表中的索引稳定分配，虚拟化列表滚动时
条纹不会跳变；选中标签保留 Zotero 原生选中样式，悬停反馈也保留。

The tag wireframe is replaced by alternating light-gray and white full-row zebra stripes
(`#f3f3f3` / `#ffffff` in light mode, with dark neutral stripes in dark mode). The parity
follows the sorted tag index, so it stays stable while scrolling a virtualized list; selected
tags keep Zotero's native selected style and hover feedback.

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
三列表头居中；序号与文献数量列内容居中，标签名称列内容左对齐。总览页同样使用浅灰 / 白色斑马纹背景。

最大化页顶栏分为三块：左侧依次是 **「分栏」「排序」「取消选择」** 三个等宽、等高的图标按钮
（「分栏」「排序」点击后打开单选菜单，分栏可选 **1–10 栏**）；右侧是 **正方形圆角「关闭」**
按钮；中间顶部居中显示 **「标签数量」和纯数字**（字号、字重、颜色相同），下面一行是实时状态：
**当前排序 · 已选标签数 · 筛选后文献数**。窗口较窄时，数量与状态行会自动换到第二行居中。
侧边栏的「排序」「取消选择」「最大化」三个按钮也等宽并都带图标。

The overview header has three zones: three equal-width icon buttons **Columns**, **Sort**, and
**Clear** on the left; a **rounded-square Close** button on the right; and **Tag count** with its
plain number centered at the top, followed by a live status line showing the active sort,
selected tag count, and filtered item count. Menu buttons open radio menus (Columns offers
**1–10 columns**). On narrow panes the count/status row wraps to a second centered line.
The sidebar Sort / Clear / Maximize buttons are also equal-width and all have icons.

标签名称列不显示复选框。标签名称保持单行，超出列宽时显示省略号，悬停或键盘聚焦时通过文字气泡显示完整名称。
点击标签行的任意位置即可选中 / 取消选中，也可以 Tab 聚焦后按 Enter / 空格切换；操作会与侧边栏标签筛选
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
widths survive column-layout changes.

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

在 Zotero「设置」中新增 **Zotero Tag Sort** 页面，可配置默认排序和单列表格布局 / 斑马纹开关。
设置页宽度始终填满设置内容区，不设固定的最小或最大宽度；设置窗口缩窄时，设置行会自动换行。
设置页的 **「恢复总览页默认布局」** 按钮可一键恢复默认列宽、自动序号宽度和 1 栏默认显示。

The **Zotero Tag Sort** page in Zotero Settings exposes the default sort mode and the
single-column layout / zebra toggle. Its width always fills the Settings content column with no
fixed min/max width, and rows wrap when the Settings window is narrowed.
Its **Restore default overview layout** button resets column widths, automatic index sizing,
and the one-column default.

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
| 性能 Performance | 排序为 O(n log n) 且使用原生排序器，500+ 标签保持流畅 |

本插件已针对 Zotero 7.0.32 / 9.0.6 / 10.0.0 的标签选择器内部结构，并在 Zotero 11.0 中完成
排序、单列布局、筛选、取消选择与多文库标签页的回归验证。

The plugin keeps the verified tag-selector compatibility path for Zotero 7.0.32, 9.0.6, and
10.0.0, and was regression-tested against Zotero 11.0.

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
    zotero-tag-sort.js       # 核心逻辑（注入 UI + 补丁 + 排序）
  LICENSE                    # AGPL-3.0
build.sh                     # 打包脚本
tests/headless-regression.js  # Zotero 无头回归测试（需本机安装 Zotero）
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
git tag v1.9.1
git push origin v1.9.1
```

---

## 自动化测试 / Tests

构建并运行无头 Zotero 回归测试（macOS 默认路径；其他平台用 `ZOTERO_BIN` 指定 Zotero 可执行文件）：

```sh
node tests/headless-regression.js
```

测试覆盖侧边栏按钮、顶栏三区对齐、居中标签数量、实时筛选状态、键盘选择、列宽自动适配、
10 栏菜单、文字气泡等核心交互。设置 `KEEP_TEST_DIR=1` 可保留临时 profile 便于排查。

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
