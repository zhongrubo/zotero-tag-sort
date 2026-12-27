# 🏷️ Zotero Tag Sort v1.9.2

> 给 Zotero 左侧边栏的**标签筛选器**加上排序、斑马纹与整洁排版的开源插件，完整保留原生筛选。
>
> An open-source plugin that adds sorting, zebra striping and a clean layout to the Zotero tag selector — while keeping native filtering intact.

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](https://www.gnu.org/licenses/agpl-3.0)
[![Zotero](https://img.shields.io/badge/Zotero-7%2B-red.svg)](https://www.zotero.org/)
[![Platform](https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux-lightgrey.svg)]()

---

## 🆕 v1.9.2 更新 / What's new

- **精简状态文字**：最大化页顶部的状态行只显示「已选 N 个标签 · 筛选后 M 篇」，不再显示排序方式。
- **单一边框**：最大化标签总览页的边框向外扩 1px，完整盖住文献列表边缘和分隔线，消除底部、左右边框叠加变粗的问题。
- **顶栏重排**：左侧「分栏 / 排序 / 取消选择」三个等宽图标按钮，右侧正方形圆角「关闭」，顶部居中「标签数量 + 实时状态」。
- **选择与筛选反馈**：状态实时显示当前排序、已选标签数、筛选后文献数；设置页新增「恢复总览页默认布局」按钮。
- **可访问性**：标签行支持 Tab 聚焦、Enter / 空格选择；长标签在悬停或聚焦时显示完整文字气泡。
- **统计口径**：文献数量不计入笔记、附件、批注和回收站条目；新增自动化回归测试。
- **序号列自动宽度**：序号不换行，列宽按序号位数自动调整（1 / 2 / 3 位约 34 / 40 / 48px）；手动拖宽会保留，但不会窄到截断序号。
- **标签名单行省略**：总览页的标签名称不再换行，超出列宽时显示省略号；鼠标悬停可看到完整标签名。
- **分栏按钮与上限**：「分栏」改为与「排序」相同的图标按钮，点击打开 1–10 栏的单选菜单；与「排序」「取消选择」「关闭」同尺寸。
- **分栏显示**：支持 1–10 栏；各栏共享列宽、排序和选择状态。
- **最大化页顶部操作栏**：右侧新增「排序」按钮（在「取消选择」左侧），可打开排序菜单并同步重排总览页与侧边栏；「排序」「取消选择」「关闭」三个按钮等宽等高且都有图标。侧边栏「最大化」按钮也补上了图标。
- **标题与数量**：标题「所有标签」改为「标签数量」，后接纯数字数量，两者字号、字重和颜色一致。
- **总览页 UI 优化**：序号列不再可排序，列标题排序改用 Zotero 文献列表同款箭头图标；侧边栏「显示全部」按钮更名为「最大化」，排序、取消选择、最大化三个按钮等宽且顺序不变。
- **标签列更清爽**：「显示全部」总览页的标签列移除复选框，标签文字改为左对齐；点击整行仍可选择 / 取消选择并立即筛选。
- **选择交互与侧边栏一致**：点击总览页标签行的任意位置或复选框即可选中 / 取消选中，立即筛选文献列表；选中行使用与侧边栏选中标签相同的颜色。
- **总览页选择标签**：每行标签前新增复选框，可选择 / 取消选择并与侧边栏标签筛选同步；标题栏新增「取消选择」按钮。
- **分栏显示**：总览页支持 1 / 2 / 3 栏显示，每栏保留排序表头、可拖拽列宽与斑马纹背景；排序、选择状态与列宽在切换分栏后保持。
- **三列全部居中**：「显示全部」页面的序号、标签名称、文献数量三列，其表头与单元格内容全部居中显示。
- **文献数量列居中**：「显示全部」页面的文献数量表头与数字改为居中显示。
- **总览页可拖拽列宽**：「显示全部」页面的列头分隔线可以像 Zotero 文献列表一样拖动；调整相邻两列、总宽不变，宽度比例自动保存并在重新打开后恢复。
- **总览页列宽调整**：「显示全部」页面按 14% / 64% / 22% 分配序号、标签名称、文献数量三列，填满整表并随页面宽度缩放。
- **设置页**：在 Zotero「设置」中新增 Zotero Tag Sort 页面，可调整默认排序与单列表格布局 / 斑马纹开关；页面宽度随设置内容区自动调整，不设固定最小 / 最大宽度，窗口缩窄时设置行自动换行。
- **显示全部标签页**：排序栏新增「显示全部」按钮，在文献列表区域打开标签总览页；页面大小随文献列表区域自动调整，包含「序号 / 标签名称 / 文献数量」三列，可按名称或数量排序，并使用相同的斑马纹背景。
- **斑马纹标签背景**：用浅灰色与白色交替的整行背景替换原有标签线框，选中时保留原生选中样式。
- **侧边栏左右对齐**：排序按钮、取消选择按钮和标签行的左右边缘，与选中的「我的文库」灰色圆角矩形左右对齐。
- **正式支持 Zotero 11.0**：适配 Zotero 11 不再把标签选择器组件挂载到 `Zotero.TagSelector`
  的改动，排序、单列表格化布局、取消选择与原生筛选全部恢复正常。
- **支持 Zotero 11 多文库标签页**：每个文库视图独立注入排序栏、菜单与取消选择按钮。
- 修复 Zotero 11 中排序栏可见但列表不排序、标签仍横向排列的问题。
- 改进窗口重开、标签页动态创建及插件关闭时的补丁清理。

**Full Zotero 11.0 support**, including sorting, the single-column layout, per-library-tab UI,
and safer cleanup when windows or the plugin close.

---

## 📸 界面预览 / Preview

![排序下拉菜单](https://github.com/zhongrubo/zotero-tag-sort/raw/main/docs/screenshots/sort-dropdown2.png)

<details>
<summary>图片说明 / Caption</summary>

排序栏（左侧「排序」+ 右侧「取消选择」两个圆角框），下方为单列、左对齐、斑马纹背景的标签列表。

The sort bar (sort + clear-selection boxes) above the single-column, zebra-striped tag list.

</details>

---

## ✨ 功能特性 / Features

### 🔽 排序下拉菜单 / Sort dropdown
按「添加时间 / 首字母 / 名称长度」三种维度排序，每种均支持双向；选择后**实时重排**并持久保存。

### 📋 最大化标签总览页 / Maximized tag overview
「最大化」按钮打开（或还原）与文献列表区域同尺寸、可自适应宽度与高度的标签总览页；排序、取消选择、最大化三个按钮等宽。展示序号、标签名称与文献数量；序号列不能排序，点击「标签名称」「文献数量」列头可排序，排序箭头与 Zotero 文献列表一致，总览页同样使用斑马纹背景。

### 🏷️ 斑马纹标签 / Zebra-striped tags
标签行改为浅灰色与白色交替的斑马纹背景，自动适配浅色 / 深色主题；选中标签保留原生选中样式。

### 📐 表格化布局 / Table-like layout
标签改为单列、左对齐、行高与宽度统一，不再因名称长短而参差不齐。

### 🧹 一键取消选择 / Clear selection
一键清除所有已勾选标签；未选择任何标签时按钮自动置灰。

### 🌙 深色模式 / Dark mode
全部 UI 使用 Zotero 设计令牌，随系统 / Zotero 主题自动切换。

### ✅ 保留原生筛选 / Native filtering preserved
勾选标签过滤文献的交互、反馈与逻辑完全不变。

---

## 📦 安装 / Installation

1. 在下方 **Assets** 下载 `zotero-tag-sort.xpi`；
2. Zotero → 工具 → 插件（Add-ons）→ 右上角齿轮 → 「从文件安装附加组件…」→ 选择 `.xpi`。

Zotero 会自动替换旧版本，已保存的排序偏好保持不变。

---

## ✅ 兼容性 / Compatibility

| 项 | 说明 |
| --- | --- |
| Zotero | 7.0 – 11.x（已在 11.0 验证 / verified on 11.0） |
| 平台 | Windows / macOS / Linux |
| 性能 | 500+ 标签保持流畅 |

---

## 🔗 链接 / Links

- 源码 / Source：https://github.com/zhongrubo/zotero-tag-sort
- 更新日志 / Changelog：[CHANGELOG](https://github.com/zhongrubo/zotero-tag-sort/blob/main/CHANGELOG.md)
- 许可证 / License：[AGPL-3.0](https://github.com/zhongrubo/zotero-tag-sort/blob/main/LICENSE)
