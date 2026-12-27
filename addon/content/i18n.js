/* Zotero Tag Sort - localization (zh / en) and current-locale lookup.
 * License: AGPL-3.0
 */

"use strict";

(function () {
	Object.assign(ZoteroTagSort, {
	_strings: {
		zh: {
			sortTitle: "标签排序",
			sort: "排序",
			deselect: "取消选择",
			deselectTitle: "清除所有已选择的标签",
			showAll: "最大化",
			showAllTitle: "最大化或还原标签总览",
			resizeColumnTitle: "拖动调整列宽",
			"alpha-asc": "首字母 A → Z",
			"alpha-desc": "首字母 Z → A",
			"time-desc": "添加时间 新 → 旧",
			"time-asc": "添加时间 旧 → 新",
			"length-asc": "名称长度 短 → 长",
			"length-desc": "名称长度 长 → 短",
			resetSort: "恢复默认排序（首字母 A → Z）",
			allTagsTitle: "标签数量",
			allTagsSummary: "{count}",
			close: "关闭",
			indexColumn: "序号",
			tagColumn: "标签名称",
			countColumn: "文献数量",
			emptyTags: "暂无标签",
			loadingTags: "正在加载标签…",
			loadError: "加载标签失败",
			sortByOrderTitle: "恢复标签栏当前排序",
			sortByNameTitle: "按标签名称排序",
			sortByCountTitle: "按文献数量排序（不含笔记、附件、批注和回收站）",
			columnsLabel: "分栏",
			columnOption: "{count} 栏",
			columnAuto: "自动",
			columnAutoTitle: "分栏：自动（{count} 栏）",
			overviewStatus: "已选 {tags} 个标签 | 筛选后 {items} 篇",
			searchPlaceholder: "搜索标签名称…",
			noMatchingTags: "没有匹配的标签",
			contextColor: "分配颜色…",
			contextRename: "重命名标签…",
			contextSplit: "分割标签…",
			contextDelete: "删除标签「{name}」…",
			contextDeleteSelected: "删除所选的 {count} 个标签…",
			contextShowAutomatic: "显示自动标签",
			contextDeleteAutomatic: "删除文献库中的自动标签…",
			deleteConfirmTitle: "删除标签",
			deleteConfirmSingle: "确定要删除标签「{name}」吗？此操作不可撤销。",
			deleteConfirmBatch: "确定要删除所选的 {count} 个标签吗？此操作不可撤销。",
		},
		en: {
			sortTitle: "Sort tags",
			sort: "Sort",
			deselect: "Clear",
			deselectTitle: "Clear all selected tags",
			showAll: "Maximize",
			showAllTitle: "Maximize or restore the tag overview",
			resizeColumnTitle: "Drag to resize column",
			"alpha-asc": "Alphabetical A → Z",
			"alpha-desc": "Alphabetical Z → A",
			"time-desc": "Added time New → Old",
			"time-asc": "Added time Old → New",
			"length-asc": "Name length Short → Long",
			"length-desc": "Name length Long → Short",
			resetSort: "Reset to default order (A → Z)",
			allTagsTitle: "Tag count",
			allTagsSummary: "{count}",
			close: "Close",
			indexColumn: "No.",
			tagColumn: "Tag name",
			countColumn: "Items",
			emptyTags: "No tags",
			loadingTags: "Loading tags…",
			loadError: "Failed to load tags",
			sortByOrderTitle: "Restore the tag bar's current order",
			sortByNameTitle: "Sort by tag name",
			sortByCountTitle: "Sort by item count (excludes notes, attachments, annotations, and trash)",
			columnsLabel: "Columns",
			columnOption: "{count} columns",
			columnAuto: "Auto",
			columnAutoTitle: "Columns: Auto ({count})",
			overviewStatus: "{tags} selected | {items} items after filtering",
			searchPlaceholder: "Search tag names…",
			noMatchingTags: "No matching tags",
			contextColor: "Assign Color…",
			contextRename: "Rename Tag…",
			contextSplit: "Split Tag…",
			contextDelete: "Delete Tag “{name}”…",
			contextDeleteSelected: "Delete {count} selected tags…",
			contextShowAutomatic: "Show automatic tags",
			contextDeleteAutomatic: "Delete automatic tags in library…",
			deleteConfirmTitle: "Delete tags",
			deleteConfirmSingle: "Delete the tag “{name}”? This action cannot be undone.",
			deleteConfirmBatch: "Delete the {count} selected tags? This action cannot be undone.",
		},
	},
	getLocale() {
		let locale = "en-US";
		try {
			locale = Zotero.locale
				|| (Services.locale && Services.locale.appLocaleAsBCP47)
				|| "en-US";
		}
		catch (e) {}
		return String(locale).toLowerCase().indexOf("zh") === 0 ? "zh" : "en";
	},
	t(key) {
		const lang = this.getLocale();
		return (this._strings[lang] && this._strings[lang][key]) || this._strings.en[key] || key;
	},
	});
})();
