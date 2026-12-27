/* Zotero Tag Sort - settings pane script
 * The pane script is evaluated before its XHTML fragment is inserted, so
 * initialization is deferred until the fragment's "showing" event fires.
 */
(function () {
	"use strict";

	const PREF_SORT_MODE = "extensions.zotero-tag-sort.sortMode";
	const PREF_TABLE_LAYOUT = "extensions.zotero-tag-sort.enableTableLayout";
	const PREF_COLUMN_WIDTHS = "extensions.zotero-tag-sort.overviewColumnWidths";
	const PREF_COLUMN_COUNT = "extensions.zotero-tag-sort.overviewColumnCount";
	const PREF_INDEX_MANUAL = "extensions.zotero-tag-sort.overviewIndexManualWidth";
	const ROOT_ID = "zts-preferences-root";
	const MODES = ["alpha-asc", "alpha-desc", "time-desc", "time-asc", "length-asc", "length-desc"];

	function byId(id) {
		return document.getElementById(id);
	}

	function setStatus(text) {
		const status = byId("zts-prefs-status");
		if (status) status.textContent = text;
	}

	function syncFromPrefs() {
		const root = byId(ROOT_ID);
		if (!root) return;
		const select = byId("zts-pref-sort-mode");
		const checkbox = byId("zts-pref-table-layout");
		if (select) {
			let mode = "alpha-asc";
			try {
				mode = Zotero.Prefs.get(PREF_SORT_MODE, true);
			}
			catch (e) {}
			if (MODES.indexOf(mode) === -1) mode = "alpha-asc";
			select.value = mode;
		}
		if (checkbox) {
			let enabled = true;
			try {
				enabled = Zotero.Prefs.get(PREF_TABLE_LAYOUT, true) !== false;
			}
			catch (e) {}
			checkbox.checked = enabled;
		}
	}

	function bindControls() {
		const select = byId("zts-pref-sort-mode");
		const checkbox = byId("zts-pref-table-layout");
		const resetLayout = byId("zts-reset-overview-layout");
		if (select && !select.__ztsBound) {
			select.__ztsBound = true;
			select.addEventListener("change", () => {
				try {
					Zotero.Prefs.set(PREF_SORT_MODE, select.value, true);
					setStatus("已保存 / Saved");
				}
				catch (e) {
					setStatus("保存失败 / Save failed");
				}
			});
		}
		if (checkbox && !checkbox.__ztsBound) {
			checkbox.__ztsBound = true;
			checkbox.addEventListener("change", () => {
				try {
					Zotero.Prefs.set(PREF_TABLE_LAYOUT, checkbox.checked, true);
					setStatus("已保存；布局开关重启 Zotero 后生效 / Saved; restart Zotero to apply the layout switch");
				}
				catch (e) {
					setStatus("保存失败 / Save failed");
				}
			});
		}
		if (resetLayout && !resetLayout.__ztsBound) {
			resetLayout.__ztsBound = true;
			resetLayout.addEventListener("click", () => {
				try {
					Zotero.Prefs.set(PREF_COLUMN_WIDTHS, "14,64,22", true);
					Zotero.Prefs.set(PREF_COLUMN_COUNT, 1, true);
					Zotero.Prefs.set(PREF_INDEX_MANUAL, false, true);
					setStatus("已恢复总览页默认布局；重新打开最大化页后生效 / Default overview layout restored; reopen the maximized page to apply");
				}
				catch (e) {
					setStatus("重置失败 / Reset failed");
				}
			});
		}
	}

	function init() {
		const root = byId(ROOT_ID);
		if (!root) return;
		syncFromPrefs();
		bindControls();
	}

	document.addEventListener("showing", (event) => {
		const target = event.target;
		if (target && target.id === ROOT_ID) init();
	}, true);

	// When the pane is already loaded, a later XML reload may pass through
	// showing before this script runs; sync immediately if it is present.
	if (byId(ROOT_ID)) init();
})();
