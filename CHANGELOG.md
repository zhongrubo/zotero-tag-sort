# 更新日志 / Changelog

本项目所有值得注意的变更都会记录在此。格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本遵循[语义化版本](https://semver.org/lang/zh-CN/)。

## [2.2.0] - 2026-12-28

### 新增 / Added

- **设置页 UI 全面重做**：对齐翻译收藏插件的设置页规范——无重复 h1；四个可折叠分组
  （标签显示 / 最大化页 / 按钮显示，折叠状态持久化）；统一的“标签 / 控件 / 帮助”
  三列网格；每个选项右侧的圆形 `?` 按钮打开锚定式使用说明浮层（支持遮罩、关闭按钮、知道了、
  Esc、Tab 焦点约束与焦点恢复）；布尔选项改为 24×15px 胶囊开关；下拉框与按钮统一 30px 高；
  状态反馈移到页面右上角胶囊并在 4 秒后自动清除成功提示；使用独立的浅色 / 深色 `--zts-*`
  设计令牌（深色模式随系统自动切换）。
  Rebuilt the settings page to follow the Translation Notebook conventions: no duplicated title,
  four collapsible panels with persisted state, a label/control/help grid, anchored `?` help
  popovers, pill switches, compact 30px selects/buttons, a transient top-right status pill, and
  light/dark `--zts-*` design tokens.
- **按钮右对齐**：设置页中的操作按钮（恢复默认列宽、恢复总览页默认布局）在控件列内右对齐，紧邻帮助
  按钮左侧；与参考插件的按钮行布局一致。
  Row action buttons (reset column widths, reset overview layout, refresh diagnostics) are
  right-aligned within the control column, immediately before the help column.
- **移除诊断信息卡片**：设置页不再显示诊断信息面板，分组面板由四个减少为三个，默认折叠
  偏好同步移除 `diagnostics`；核心的兼容诊断 API 仍保留供回归测试使用。
  Removed the diagnostics card from the settings page (three panels now) and dropped
  `diagnostics` from the default collapsed-panel preference.
- **最大化页斑马纹调浅**：总览页的深色斑马纹比侧边栏略浅一档（浅色 `#f7f7f7`，深色 `#2f2f32`）；
  侧边栏保持原色。
  The overview's darker zebra stripe is one step lighter than the sidebar's (`#f7f7f7` in light
  mode, `#2f2f32` in dark mode); the sidebar is unchanged.
- **测试**：静态契约测试扩展到 62 项，新增设置页面板数量、胶囊开关、帮助浮层、无重复标题、
  深色模式令牌与按钮右对齐检查。
  Expanded the static contract test to 62 checks, covering the settings-page panels, switches,
  help popover, title rule, dark-mode tokens, and right-aligned row buttons.

## [2.1.1] - 2026-12-28

### 修复 / Fixed

- 最大化页顶部操作栏统一高度：顶部「分栏」「排序」「取消选择」「关闭」按钮与搜索框统一为
  28px 高（原先左侧按钮实际渲染为 25px，搜索框与关闭按钮为 28px），通过共享 CSS 变量
  `--zotero-tag-sort-control-height` 统一控制，并补充自动化高度检查。
  Unified the overview header control height: Columns / Sort / Clear / Close and the search box
  are all 28px high (the left buttons previously rendered at 25px while the search box and Close
  were 28px), driven by the shared `--zotero-tag-sort-control-height` variable and covered by a
  new regression check.

## [2.1.0] - 2026-12-28

### 新增 / Added

- **标签右键菜单**：在最大化标签总览页右键标签（或聚焦后按菜单键 / Shift+F10），可以：
  分配颜色、重命名标签、分割标签、删除标签；已选多个标签时，右键其中一个已选标签还可
  **批量删除所选的 N 个标签**（删除前会确认）。颜色、重命名与分割复用 Zotero 原生对话框。
  Added a tag context menu in the maximized overview (right-click, or Menu key / Shift+F10)
  with Assign Color, Rename Tag, Split Tag, Delete Tag, and batch deletion of the selected tags
  when multiple tags are selected (with confirmation).
- **自动标签**：右键菜单可切换「显示自动标签」（与 Zotero 原生 `tagSelector.showAutomatic`
  偏好同步，侧边栏与总览页一起显示/隐藏仅作为自动标签存在的标签），并可删除当前文库中
  自动生成的标签（使用 Zotero 原生确认流程）。
  Added Show automatic tags (synced with Zotero's native preference and sidebar) and
  Delete automatic tags in library to the context menu.
- **颜色显示**：为标签分配颜色后，总览页在标签名称左侧显示对应颜色圆点；删除标签或清除颜色后同步更新。
  Assigned tag colors are now shown as a colored dot before the tag name in the overview.
- **测试**：无头回归扩展到 77 项，新增右键菜单、批量删除、自动标签显示/隐藏、自动标签删除、
  颜色圆点与原生操作分发测试；静态契约测试增加到 54 项。
  Expanded the headless regression suite to 77 checks and the static contract test to 54 checks.

### 搜索、自动分栏与工程化 / Search, columns, and engineering

- **总览页搜索框**：按标签名称不区分大小写查找，实时过滤行，无匹配时显示提示；搜索保持已选标签、
  排序与列宽，清空即恢复全部标签。搜索输入使用输入事件与 DocumentFragment 重绘。
  Added a tag-name search box to the overview with live filtering, an empty state, preserved
  selection/sort/widths, and DocumentFragment rendering. The search box now sits in the overview
  header on the same row as the Close button, immediately to its left, with a magnifier icon
  inside the box. Overview column headers are no longer bold (regular 400 weight).
- **自动分栏**：分栏菜单新增「自动」，根据总览页宽度选择 1–3 栏（<700px → 1，≥700px → 2，
  ≥1000px → 3），并随窗口/面板尺寸实时重算；仍保留手动 1–10 栏。
  Added automatic 1–3 column layout driven by the overview width, updating live on resize, while
  keeping manual 1–10 columns.
- **排序重置与心智模型**：排序菜单底部新增「恢复默认排序（首字母 A → Z）」，同时清除列头的
  临时排序；列头排序仍是仅作用于当前总览页的临时排序，菜单勾选项表示保存的基础排序。
  Added an explicit reset-sort menu item; documented that column-header sort is temporary while
  the shared Sort menu is the persisted base order.
- **设置项扩展**：默认分栏、自动适配序号列宽、恢复默认列宽、三个侧边栏按钮的显示开关、
  诊断信息（版本 / schema / 当前设置 / 兼容层探测 / 补丁状态）与「启用插件功能」回退开关。
  Added default columns, automatic index-width toggle, reset default column widths, per-button
  visibility, diagnostics, and an enable/disable fallback switch to the settings pane.
- **偏好 schema 版本与迁移**：新增 `prefSchemaVersion`（当前为 2），启动时自动修复非法排序、
  列宽比例、越界分栏数等旧值；迁移幂等。所有偏好读写集中在 `prefs-store.js`。
  Added a versioned preference schema with idempotent startup migration and a single storage module.
- **模块化拆分**：核心、偏好存储、本地化、兼容层、排序、分栏、选择同步、查看器分别拆成独立文件；
  Zotero DOM / 标签选择器 / 模块加载路径 / React fiber / 标签计数 SQL 依赖集中到 `compat.js`。
  Split the plugin into core, prefs, i18n, compat, sort, columns, selection, and overview modules,
  with all Zotero-internal dependencies in the compat layer.
- **测试与基线**：无头回归从 27 项扩展到 65 项（排序、列宽拖拽、选择筛选同步、1–10 栏、
  自动分栏、多文库标签页、按钮显示、回退开关、偏好迁移、搜索）；新增 50 项兼容/架构静态测试、
  22 项 Zotero 7–10 / 11 假对象契约测试；新增 1,000 / 5,000 / 10,000 标签的性能基线脚本与记录
  （本机 Zotero 11.0，10,000 标签打开总览热态约 169ms，名称排序约 61ms，搜索约 8ms）。
  Expanded the headless regression suite from 27 to 65 checks, added a 50-check static compat
  contract test and a 22-check fake-object Zotero 7–10/11 compat contract test, and added a
  1k/5k/10k performance baseline script and recorded results.

### 重构 / Refactor

- 清理未使用的方法、常量、本地化字符串与 CSS 选择器（如未使用的排序提示文案、旧补丁状态标记、
  无对应样式的多栏类名切换）；把列宽解析合并为共享函数，设置页的偏好保存逻辑改为统一的
  `savePref()` helper，行为保持不变。
  Removed unused methods, constants, i18n strings, and CSS selectors; shared column-width parsing
  and unified settings-pane saves behind a small helper. No user-visible behavior change.

### 变更 / Changed

- 顶栏把「标签数量 + 数字」与「已选标签数」「筛选后文献数」合并为同一行，用竖线分隔：
  `标签数量 826 | 已选 0 个标签 | 筛选后 37 篇`；窄窗口时整行换到第二行。
  The header shows tag count, selected tags, and filtered items on one pipe-separated line.
- 排序方式只通过排序菜单勾选项和列头方向箭头体现；状态行、排序按钮文字与悬停提示都不再显示排序方式。
  Sort mode is shown only by the menu check mark and the active column arrow — never in the
  status line or button tooltips.
- 键盘导航增强：总览页标签行聚焦后支持 ↑ / ↓ / Home / End 在行间移动（Enter / 空格仍切换选择）。
  Added Arrow / Home / End focus navigation between overview tag rows (Enter/Space still toggles).

## [1.9.2] - 2026-12-28

### 改进 / Improved

- 最大化页顶部的状态行不再显示「排序：首字母 A → Z」等排序信息，只保留已选标签数和
  筛选后的文献数。
  Removed the sort-mode prefix from the overview status line; it now shows only the selected
  tag count and the filtered item count.

## [1.9.1] - 2026-12-28

### 修复 / Fixed

- 最大化标签总览页的边框向外扩展 1px，覆盖文献列表区域的边缘与分隔线，消除底部和左右
  边框叠加后变粗的问题，只显示一条边框。
  Expanded the overview border by 1px so it covers the item-list edges/splitters; the doubled
  thick border at the bottom, left, and right is gone and only a single border remains.

## [1.9.0] - 2026-12-28

### 改进 / Improved

- 最大化标签总览页顶栏重新分区：左侧依次为「分栏」「排序」「取消选择」三个等宽图标按钮，
  右侧为正方形圆角「关闭」按钮，中间顶部居中显示「标签数量」和实时状态；窄窗口时数量行
  自动换到第二行。实时状态包含当前排序、已选标签数以及筛选后的文献数。
  Reorganized the overview header: Columns, Sort, and Clear are equal-width icon buttons on the
  left; Close is a rounded square on the right; Tag count and live status are centered. The live
  status shows the active sort, selected tag count, and filtered item count.
- 标签行可用键盘聚焦，按 Enter / 空格即可选择或取消选择；长标签在悬停或聚焦时都会通过
  文字气泡显示完整名称。文档还补充了自动化回归测试脚本。
  Tag rows are keyboard-focusable (Enter/Space toggles selection), and truncated names show a
  full-text tooltip on hover or focus. Added an automated headless regression test script.
- 「文献数量」口径明确为当前文库中含该标签的普通文献条目，不计入笔记、附件、批注和回收站条目。
  "Items" now means bibliographic items carrying the tag in the current library, excluding
  notes, attachments, annotations, and trashed items.
- Zotero 设置页新增「恢复总览页默认布局」按钮，可恢复默认列宽、自动序号宽度与 1 栏显示。
  Added a Restore default overview layout button in Zotero Settings for column widths,
  automatic index sizing, and the one-column default.

## [1.8.2] - 2026-12-28

### 改进 / Improved

- 「显示全部」总览页的序号列不允许换行，列宽会根据最大序号的位数自动调整
  （1 / 2 / 3 位序号约 34 / 40 / 48px）。手动拖宽序号列后会保留用户宽度，但不会窄到
  放不下完整序号；窗口或分栏变化时会重新适配。
  The overview index column no longer wraps and sizes itself from the number of digits
  (about 34 / 40 / 48px for 1 / 2 / 3 digits). A manually widened index column is remembered
  but can never become narrower than the full index requires; it re-fits on window or column changes.

## [1.8.1] - 2026-12-28

### 改进 / Improved

- 「显示全部」总览页的标签名称保持单行显示，不再换行；超出标签列宽度时用省略号截断，
  鼠标悬停时通过文字气泡显示完整标签名。
  Tag names in the overview stay on one line: overflowing text is truncated with an ellipsis,
  and hovering shows the full name in a tooltip.

## [1.8.0] - 2026-12-28

### 改进 / Improved

- 最大化标签总览页的「分栏」控件改为与「排序」相同的按钮风格：带分栏图标，点击打开
  单选菜单；按钮与「排序」「取消选择」「关闭」保持相同尺寸。
  The Columns control now uses the same icon-button style as Sort: clicking opens a radio menu,
  and the button shares the same size as Sort, Clear, and Close.
- 分栏数量上限提升到 **10 栏**（1–10 栏可选），列宽与其他设置在所有栏之间保持一致。
  Raised the column limit to **10 columns** (choose 1–10); widths and other settings stay in sync
  across all columns.

## [1.7.1] - 2026-12-28

### 改进 / Improved

- 最大化标签总览页的顶部右侧新增「排序」按钮，位于「取消选择」左侧；点击会打开与侧边栏
  相同的排序菜单，选择后侧边栏和当前已打开的总览页都会按新方式排序。
  Added a Sort button to the top-right of the maximized overview, left of Clear. It opens the
  same sort menu as the sidebar; choosing a mode reorders both the sidebar and the open overview.
- 顶部「排序」「取消选择」「关闭」三个按钮改为相同宽高，并各自带有图标；侧边栏的「最大化」
  按钮也补上了图标。最大化页标题由「所有标签」改为「标签数量」，后接纯数字数量；标题和
  数量的字号、字重与颜色保持一致。
  Top Sort / Clear / Close buttons now share the same width and height, and each has an icon.
  The sidebar Maximize button also has an icon. The overview title now reads Tag count followed
  by the plain number, with identical font size, weight, and color.

## [1.7.0] - 2026-12-28

### 改进 / Improved

- 「显示全部」标签总览页的 **序号列不再参与排序**：表头是普通文字，不能点击，也不显示排序图标。
  The index column is no longer sortable: its header is a static label with no click action
  or sort icon.
- 列标题排序图标改为 Zotero 文献列表同款的 8px 箭头，只在当前排序列显示，升序与降序方向一致。
  Column-header sorting now uses the same 8px chevron asset as the Zotero item list, shown only
  on the active sort column with matching ascending/descending directions.
- 侧边栏顶部的 **「显示全部」按钮更名为「最大化」**；排序、取消选择、最大化三个按钮改为等宽，
  排序按钮位于取消选择按钮左侧。最大化按钮会打开或还原标签总览页。
  Renamed Show all to Maximize. Sort, Clear, and Maximize now have equal widths, with Sort to
  the left of Clear. Maximize opens or restores the tag overview.

## [1.6.2] - 2026-12-28

### 改进 / Improved

- 「显示全部」总览页的标签名称列移除复选框，标签文字左对齐；仍可点击标签行任意位置
  选中 / 取消选中并立即筛选文献。
  Removed the checkbox from the overview tag-name column and left-aligned tag names. Clicking
  anywhere on a row still selects/deselects the tag and filters items immediately.

## [1.6.1] - 2026-12-28

### 改进 / Improved

- 「显示全部」总览页的选择交互与侧边栏标签一致：点击标签行任意位置（或复选框）即可
  选中 / 取消选中，并立即筛选右侧文献列表；选中行采用与侧边栏选中标签相同的颜色和文字颜色。
  Overview selection now matches the sidebar tag selector: clicking anywhere on a tag row (or
  its checkbox) toggles selection and immediately filters the item list; selected rows use the
  same colors as selected sidebar tags.

## [1.6.0] - 2026-12-28

### 新增 / Added

- 「显示全部」总览页的每个标签行新增复选框，可直接选择、取消选择标签，效果与侧边栏标签
  筛选完全同步；总览页标题栏新增「取消选择」按钮，可一次清除全部已选标签。
  Every overview row now has a checkbox that selects/deselects tags in sync with the sidebar
  tag selector. The overview header also has a Clear button to clear all selected tags.
- 总览页支持 **1 / 2 / 3 栏显示**：可在标题栏的「分栏」下拉框切换。多栏时按序号连续、
  逐栏填充标签行，每栏都有相同的排序表头、拖拽列宽与斑马纹背景。
  Added a Columns selector (1 / 2 / 3) to the overview header. In multi-column mode rows fill
  columns in index order; every column keeps the sortable header, resizable widths, and zebra rows.
- 排序、选择和列宽调整在切换分栏后保持；手动列宽比例会同步应用到所有栏。
  Sorting, selection, and resized widths are preserved when switching column layouts; manual
  width ratios apply to all columns.

## [1.5.2] - 2026-12-28

### 修复 / Fixed

- 「显示全部」总览页的序号、标签名称、文献数量三列，其表头与单元格内容全部改为居中显示。
  Centered the headers and cell contents of all three overview columns: No., Tag name, and Items.

## [1.5.1] - 2026-12-28

### 修复 / Fixed

- 「显示全部」总览页的文献数量列改为居中显示，表头与数字都居中对齐。
  Centered the item-count column, including both its header and numeric cells.

## [1.5.0] - 2026-12-28

### 新增 / Added

- 「显示全部」标签总览页的列头新增可拖拽分隔条，交互与 Zotero 文献列表一致：1px 竖线、
  10px 拖拽热区、`col-resize` 光标。拖动列边界会实时调整相邻两列宽度，同时保持总宽度不变。
  Added draggable column boundaries to the Show-all tags header, matching the item-list UI
  (1px grip, 10px hit area, `col-resize` cursor). Dragging resizes adjacent columns while
  keeping the total width unchanged.
- 列宽比例会保存，关闭并重新打开总览页或调整页面大小后保持；每列有最小宽度限制。
  Column proportions are persisted and survive reopening or resizing; each column has a
  minimum width.

## [1.4.1] - 2026-12-27

### 修复 / Fixed

- 调整「显示全部」标签总览页的列宽分配：序号 14%、标签名称 64%、文献数量 22%，
  三列按比例填满整张表，序号窄、标签列宽、数量列适中，并随页面宽度自动缩放。
  Adjusted the overview column widths to 14% / 64% / 22% so the three columns fill the
  table proportionally and scale with the page width.

## [1.4.0] - 2026-12-27

### 新增 / Added

- 在 Zotero「设置」中注册 **Zotero Tag Sort** 页面，可配置默认排序方式和单列表格布局 /
  斑马纹开关，修改会自动保存。
  Registered a Zotero Tag Sort page in Zotero Settings for the default sort mode and the
  single-column table-layout / zebra toggle. Changes are saved automatically.
- 设置页宽度始终填满设置内容区，不设置固定的最小 / 最大宽度；设置窗口缩窄时，设置行会
  自动换行。
  The settings page fills the Settings content column with no fixed min/max width; rows wrap
  when the Settings window is narrowed.

## [1.3.0] - 2026-12-27

### 新增 / Added

- 在排序按钮和「取消选择」按钮右侧新增「显示全部」按钮。点击后在文献列表区域打开
  标签总览页，页面与文献列表区域同尺寸，并随其宽度和高度自动调整。
  Added a "Show all" button next to Sort and Clear. It opens an all-tags overview in the
  item-list area; the page matches that area's size and follows its width and height.
- 总览页依次展示「序号 / 标签名称 / 文献数量」三列，使用与标签列表一致的浅灰 / 白色
  斑马纹背景。点击列头可按标签名称或文献数量排序，点击「序号」恢复标签栏当前排序。
  The overview has No. / Tag name / Items columns, uses the same zebra stripes, and supports
  sorting by name or item count from its column headers (click No. to restore the tag-bar order).

## [1.2.0] - 2026-12-27

### 新增 / Added

- 将标签线框替换为浅灰色与白色交替的斑马纹背景。奇偶色按标签在排序后列表中的
  索引稳定分配，虚拟化列表滚动时条纹不会跳变；选中标签保留 Zotero 原生选中样式。
  Replaced the tag wireframe with alternating light-gray/white zebra rows, keyed to the
  sorted tag index so the pattern stays stable while scrolling. Selected tags keep their
  native selected style.
- 斑马纹沿用侧边栏左右对齐基线，并适配深色模式的深灰交替色。
  The stripes keep the sidebar's left/right alignment and use a dark neutral palette in
  dark mode.

## [1.1.2] - 2026-12-27

### 修复 / Fixed

- 统一侧边栏左右基线：排序按钮、取消选择按钮和标签线框的左右边缘，现在与分类树中
  选中的一级条目（例如“我的文库”的灰色圆角矩形）左右边缘完全对齐。
  Matched the sort button, clear-selection button, and tag wireframes to the selected
  collection row's left/right edges (e.g. the "My Library" rounded highlight).
- 标签列表不再额外扣除滚动条占位宽度，使所有行延伸至选中条目的右侧基线。
  Tag rows no longer reserve scrollbar padding, so they reach the selected row's right edge.

## [1.1.1] - 2026-12-27

### 修复 / Fixed

- 调整排序栏的左右内边距与按钮的默认负外边距：排序按钮左边缘与标签线框左侧对齐，
  「取消选择」按钮右边缘与标签线框右侧对齐。
  Aligned the sort button's left edge and the clear-selection button's right edge with the
  tag wireframe.
- 右侧内边距按平台滚动条宽度计算，适配 Windows / macOS / Linux 的滚动条差异。
  The right inset now follows the platform scrollbar width.

## [1.1.0] - 2026-12-27

正式适配 Zotero 11 的版本。

First release with full Zotero 11 support.

### 新增 / Added

- 适配 Zotero 11.0：标签选择器组件不再挂载到 `Zotero.TagSelector`，改为通过窗口模块加载器
  定位并补丁标签选择器；排序、单列表格化布局与取消选择按钮在 Zotero 11 中恢复正常工作。
  Adapted to Zotero 11.0, where the tag-selector components are no longer exposed as
  `Zotero.TagSelector`; the plugin now resolves them through the window module loader.
- 支持 Zotero 11 的多文库标签页：每个文库视图分别拥有排序栏、下拉菜单和取消选择按钮，
  各视图的排序与选择状态互不干扰。
  Added per-view UI for Zotero 11's multiple library tabs.

### 修复 / Fixed

- 修复 Zotero 11 中排序栏可见，但标签列表不排序、仍按原生流式布局横向排列的问题。
  Fixed tag sorting and the single-column layout not being applied in Zotero 11.
- 改进多窗口、重新打开主窗口及文库标签页动态创建时的自动恢复。
- 修复插件关闭时未能还原补丁，以及窗口卸载回调在插件销毁后报错的问题。

### 兼容性 / Compatibility

- 保留 Zotero 7–10 的兼容路径；`strict_min_version` 为 `7.0`，`strict_max_version` 为 `11.*`。

## [1.0.2] - 2026-08-26

第二版。整合了开发期间（含此前标记为 1.0.3–1.0.12 的内部迭代）的全部功能与修复。

Second release, consolidating all features and fixes from the development iterations.

### 修复 / Fixed

- 修复 macOS 上关闭主窗口（不退出应用）后重新打开窗口时，标签列表回退为流式布局、排序失效的问题。
  Fixed the layout/sorting not applying after closing and reopening the main window on macOS
  (without quitting the app).
- 修复标签偶尔挤在同一行的问题（react-virtualized 位置缓存；已通过覆写位置函数、元素链定位、
  自愈等多层机制根治）。Fixed the occasional flow-layout regression (react-virtualized position
  cache; addressed via getter override, element-chain patching and self-heal).
- 修复 manifest 缺少 update_url 导致无法安装的问题。Fixed a missing update_url that blocked
  installation.

### 新增 / Added

- 排序下拉菜单：按添加时间 / 首字母 / 名称长度排序，每种双向，实时生效并持久保存。
  Sort dropdown: added time / name / length, each bidirectional, persisted.
- 「取消选择」按钮：一键清除所有已勾选标签。A "Clear selection" button.
- 标签线框、单列表格化布局、深色模式适配。Tag wireframes, single-column layout, dark mode.
- 插件图标。Plugin icon.

## [1.0.1] - 2026-08-18

第一版。First release.

[2.2.0]: https://github.com/zhongrubo/zotero-tag-sort/compare/v2.1.1...v2.2.0
[2.1.1]: https://github.com/zhongrubo/zotero-tag-sort/compare/v2.1.0...v2.1.1
[2.1.0]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.9.2...v2.1.0
[1.9.2]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.9.1...v1.9.2
[1.9.1]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.9.0...v1.9.1
[1.9.0]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.8.2...v1.9.0
[1.8.2]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.8.1...v1.8.2
[1.8.1]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.8.0...v1.8.1
[1.8.0]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.7.1...v1.8.0
[1.7.1]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.7.0...v1.7.1
[1.7.0]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.6.2...v1.7.0
[1.6.2]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.6.1...v1.6.2
[1.6.1]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.5.2...v1.6.0
[1.5.2]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.5.1...v1.5.2
[1.5.1]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.4.1...v1.5.0
[1.4.1]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.1.2...v1.2.0
[1.1.2]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.0.2...v1.1.0
[1.0.2]: https://github.com/zhongrubo/zotero-tag-sort/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/zhongrubo/zotero-tag-sort/releases/tag/v1.0.1
