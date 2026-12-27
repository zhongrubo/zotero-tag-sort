# 🏷️ Zotero Tag Sort v1.2.0

> 给 Zotero 左侧边栏的**标签筛选器**加上排序、斑马纹与整洁排版的开源插件，完整保留原生筛选。
>
> An open-source plugin that adds sorting, zebra striping and a clean layout to the Zotero tag selector — while keeping native filtering intact.

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](https://www.gnu.org/licenses/agpl-3.0)
[![Zotero](https://img.shields.io/badge/Zotero-7%2B-red.svg)](https://www.zotero.org/)
[![Platform](https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux-lightgrey.svg)]()

---

## 🆕 v1.2.0 更新 / What's new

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
