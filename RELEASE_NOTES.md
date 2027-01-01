# 🏷️ Zotero Tag Sort v2.2.0

> 给 Zotero 左侧边栏的**标签筛选器**加上排序、斑马纹与整洁排版的开源插件，完整保留原生筛选。
>
> An open-source plugin that adds sorting, zebra striping and a clean layout to the Zotero tag selector — while keeping native filtering intact.

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](https://www.gnu.org/licenses/agpl-3.0)
[![Zotero](https://img.shields.io/badge/Zotero-7%2B-red.svg)](https://www.zotero.org/)
[![Platform](https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux-lightgrey.svg)]()

---

## 🆕 v2.2.0 更新 / What's new

**P0 可信度与可发现性**

- **顶栏控件等高**：最大化页顶部的「分栏 / 排序 / 取消选择 / 关闭」按钮与搜索框统一为 28px 高度，左对齐按钮原先实际渲染为 25px 的问题已修复；新增自动化高度检查。
- **设置页 UI 重做**：按翻译收藏插件设置页规范重排——可折叠面板（折叠状态记忆）、标签 / 控件 / `?` 帮助三列网格、使用说明浮层、胶囊开关、30px 紧凑控件、右上角状态胶囊（成功提示自动清除）与浅色/深色设计令牌。页面不重复注入 h1。
- **标签右键菜单**：最大化页右键标签可分配颜色、重命名、分割、删除；多选时右键已选标签可批量删除（带确认）；支持切换显示/隐藏自动标签，并可删除当前文库中的自动标签。
- **颜色与自动标签**：已分配颜色的标签在总览页显示颜色圆点；自动标签显示与 Zotero 原生偏好同步。
- **回归测试扩充**：无头测试 27 → 78 项，覆盖排序、列宽拖拽、选择与筛选同步、1–10 栏、自动分栏、搜索、多文库标签页、按钮显示、回退开关与偏好迁移。
- **统计口径明确**：「文献数量」只统计当前文库中含该标签的普通文献条目，不含笔记、附件、批注和回收站；提示与文档一致。
- **排序心智模型**：侧边栏与总览顶部的「排序」共享同一持久基础排序；列头排序只作用于当前总览页；排序菜单新增「恢复默认排序（首字母 A → Z）」，同时清除列头临时排序。当前状态由菜单勾选项和列头箭头表示，**状态行和按钮悬停提示不显示排序方式**。
- **实时反馈**：顶栏同一行显示 `标签数量 826 | 已选 0 个标签 | 筛选后 37 篇`（竖线分隔；窄窗口整行换行）。

**P1 高频效率**

- **总览页搜索框**：位于顶栏右侧、关闭按钮左侧（与关闭按钮同一行），输入框内左侧带放大镜搜索图标；按标签名实时查找；无匹配提示；保持选择、排序与列宽。
- **列名样式**：最大化页的列名（序号 / 标签名称 / 文献数量）改为常规字重，不再加粗。
- **自动分栏**：按宽度自动 1 / 2 / 3 栏（700px、1000px 阈值），并随窗口实时更新；保留手动 1–10 栏。
- **设置项**：默认分栏、自动适配序号列宽、恢复默认列宽、恢复总览页默认布局、按钮显示、诊断信息。
- **大标签库优化与基线**：总览行使用 DocumentFragment 批量构建与事件委托；新增 1,000 / 5,000 / 10,000 标签基线脚本与 `tests/performance-baseline.json`。

**P2 工程债**

- **模块拆分**：`zotero-tag-sort.js`（核心）、`prefs-store.js`、`i18n.js`、`compat.js`、`sort.js`、`columns.js`、`selection.js`、`overview.js`。
- **集中兼容层**：Zotero DOM、标签选择器实例、模块加载路径、React fiber、标签计数 SQL 全部集中在 `compat.js`；新增 60 项静态契约测试。
- **偏好版本与迁移**：`prefSchemaVersion` 当前为 2，启动时自动修复非法旧值；迁移幂等。
- **回退开关**：设置页「启用插件功能」可立即恢复 Zotero 原生标签选择器并移除全部插件 UI，设置页保留；再次开启即恢复。
- **兼容测试**：本机在 Zotero 11.0 完成 78 项无头回归；另有 60 项静态契约 + 22 项用假 Zotero 对象模拟 7–10 / 11 两种内部形态的兼容层契约测试。Zotero 7 未在本机复跑（本机只安装了 Zotero 11.0）。
- **性能基线（macOS arm64，Zotero 11.0）**：1,000 / 5,000 / 10,000 标签打开总览热态约 50 / 110 / 177ms，按名称排序约 10 / 29 / 65ms，搜索输入约 2 / 4 / 8ms。

**安装 / Install**：在下方 Assets 下载 `zotero-tag-sort.xpi`，Zotero → 工具 → 插件 → 齿轮 →「从文件安装附加组件…」。旧版本偏好会自动迁移。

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
| 性能 | 本机 10,000 标签：打开总览约 0.18–0.23s，名称排序约 65ms，数量排序约 38ms，搜索约 8ms；基线见 `tests/performance-baseline.json` |

---

## 🔗 链接 / Links

- 源码 / Source：https://github.com/zhongrubo/zotero-tag-sort
- 更新日志 / Changelog：[CHANGELOG](https://github.com/zhongrubo/zotero-tag-sort/blob/main/CHANGELOG.md)
- 许可证 / License：[AGPL-3.0](https://github.com/zhongrubo/zotero-tag-sort/blob/main/LICENSE)
