/* Zotero Tag Sort - settings pane script
 * The pane script is evaluated before its XHTML fragment is inserted, so
 * initialization is deferred until the fragment's "showing" event fires.
 */
(function () {
	"use strict";

	const PREF_PREFIX = "extensions.zotero-tag-sort.";
	const PREF_SORT_MODE = PREF_PREFIX + "sortMode";
	const PREF_TABLE_LAYOUT = PREF_PREFIX + "enableTableLayout";
	const PREF_COLUMN_WIDTHS = PREF_PREFIX + "overviewColumnWidths";
	const PREF_COLUMN_COUNT = PREF_PREFIX + "overviewColumnCount";
	const PREF_INDEX_MANUAL = PREF_PREFIX + "overviewIndexManualWidth";
	const PREF_SCHEMA = PREF_PREFIX + "prefSchemaVersion";
	const PREF_SHOW_SORT = PREF_PREFIX + "showSortButton";
	const PREF_SHOW_CLEAR = PREF_PREFIX + "showClearButton";
	const PREF_SHOW_ALL = PREF_PREFIX + "showShowAllButton";
	const PREF_ENABLED = PREF_PREFIX + "enabled";
	const ROOT_ID = "zts-preferences-root";
	const MODES = ["alpha-asc", "alpha-desc", "time-desc", "time-asc", "length-asc", "length-desc"];

	function byId(id) {
		return document.getElementById(id);
	}

	function setStatus(text) {
		const status = byId("zts-prefs-status");
		if (status) status.textContent = text;
	}

	function getPref(name, fallback) {
		try {
			const value = Zotero.Prefs.get(name, true);
			return value === undefined || value === null ? fallback : value;
		}
		catch (e) {
			return fallback;
		}
	}

	function setPref(name, value) {
		try {
			Zotero.Prefs.set(name, value, true);
			return true;
		}
		catch (e) {
			return false;
		}
	}

	function getPlugin() {
		try {
			const win = Zotero.getMainWindow && Zotero.getMainWindow();
			return win && win.ZoteroTagSort ? win.ZoteroTagSort : null;
		}
		catch (e) {
			return null;
		}
	}

	function syncFromPrefs() {
		const root = byId(ROOT_ID);
		if (!root) return;
		const select = byId("zts-pref-sort-mode");
		const checkbox = byId("zts-pref-table-layout");
		const columns = byId("zts-pref-column-count");
		const indexAuto = byId("zts-pref-index-auto");
		const enabled = byId("zts-pref-enabled");
		if (enabled) enabled.checked = getPref(PREF_ENABLED, true) !== false;
		if (select) {
			let mode = getPref(PREF_SORT_MODE, "alpha-asc");
			if (MODES.indexOf(mode) === -1) mode = "alpha-asc";
			select.value = mode;
		}
		if (checkbox) checkbox.checked = getPref(PREF_TABLE_LAYOUT, true) !== false;
		if (columns) {
			let count = Number(getPref(PREF_COLUMN_COUNT, 1));
			if (!Number.isFinite(count)) count = 1;
			count = Math.max(0, Math.min(10, Math.floor(count)));
			columns.value = String(count);
			if (columns.value !== String(count)) columns.value = "1";
		}
		if (indexAuto) indexAuto.checked = !getPref(PREF_INDEX_MANUAL, false);
		for (const [id, name] of [
			["zts-pref-show-sort", PREF_SHOW_SORT],
			["zts-pref-show-clear", PREF_SHOW_CLEAR],
			["zts-pref-show-show-all", PREF_SHOW_ALL],
		]) {
			const input = byId(id);
			if (input) input.checked = getPref(name, true) !== false;
		}
	}

	function refreshDiagnostics() {
		const pre = byId("zts-diagnostics");
		if (!pre) return;
		const plugin = getPlugin();
		const widthRaw = getPref(PREF_COLUMN_WIDTHS, "14,64,22");
		const count = Number(getPref(PREF_COLUMN_COUNT, 1));
		const lines = [
			"Plugin: Zotero Tag Sort " + (plugin ? plugin.version : "(unknown)"),
			"Zotero: " + (typeof Zotero.version === "string" ? Zotero.version : "(unknown)"),
			"Locale: " + (plugin ? plugin.getLocale() : (Zotero.locale || "en-US")),
			"Preference schema: " + getPref(PREF_SCHEMA, 0),
			"Sort mode: " + getPref(PREF_SORT_MODE, "alpha-asc"),
			"Columns: " + (count === 0 ? "auto" : String(count)),
			"Column widths: " + (typeof widthRaw === "string" ? widthRaw : JSON.stringify(widthRaw)),
			"Index width: " + (getPref(PREF_INDEX_MANUAL, false) ? "manual" : "auto"),
			"Enabled: " + (getPref(PREF_ENABLED, true) !== false),
			"Buttons: sort=" + (getPref(PREF_SHOW_SORT, true) !== false)
				+ ", clear=" + (getPref(PREF_SHOW_CLEAR, true) !== false)
				+ ", maximize=" + (getPref(PREF_SHOW_ALL, true) !== false),
		];
		if (plugin && typeof plugin.getCompatDiagnostics === "function") {
			try {
				lines.push(...plugin.getCompatDiagnostics());
			}
			catch (e) {}
		}
		pre.textContent = lines.join("\n");
	}

	function bindControls() {
		const select = byId("zts-pref-sort-mode");
		const checkbox = byId("zts-pref-table-layout");
		const columns = byId("zts-pref-column-count");
		const indexAuto = byId("zts-pref-index-auto");
		const resetWidths = byId("zts-reset-column-widths");
		const resetLayout = byId("zts-reset-overview-layout");
		const refresh = byId("zts-refresh-diagnostics");
		const enabled = byId("zts-pref-enabled");
		if (enabled && !enabled.__ztsBound) {
			enabled.__ztsBound = true;
			enabled.addEventListener("change", () => {
				if (setPref(PREF_ENABLED, enabled.checked)) {
					setStatus(enabled.checked
						? "插件已启用 / Plugin enabled"
						: "插件已停用，已回退到 Zotero 原生标签选择器 / Plugin disabled, native tag selector restored");
				}
				else {
					setStatus("保存失败 / Save failed");
				}
			});
		}
		if (select && !select.__ztsBound) {
			select.__ztsBound = true;
			select.addEventListener("change", () => {
				if (setPref(PREF_SORT_MODE, select.value)) {
					setStatus("已保存 / Saved");
				}
				else {
					setStatus("保存失败 / Save failed");
				}
			});
		}
		if (checkbox && !checkbox.__ztsBound) {
			checkbox.__ztsBound = true;
			checkbox.addEventListener("change", () => {
				if (setPref(PREF_TABLE_LAYOUT, checkbox.checked)) {
					setStatus("已保存；布局开关重启 Zotero 后生效 / Saved; restart Zotero to apply the layout switch");
				}
				else {
					setStatus("保存失败 / Save failed");
				}
			});
		}
		if (columns && !columns.__ztsBound) {
			columns.__ztsBound = true;
			columns.addEventListener("change", () => {
				const value = Number(columns.value);
				if (setPref(PREF_COLUMN_COUNT, Number.isFinite(value) ? value : 1)) {
					setStatus("已保存 / Saved");
				}
				else {
					setStatus("保存失败 / Save failed");
				}
			});
		}
		if (indexAuto && !indexAuto.__ztsBound) {
			indexAuto.__ztsBound = true;
			indexAuto.addEventListener("change", () => {
				if (setPref(PREF_INDEX_MANUAL, !indexAuto.checked)) {
					setStatus(indexAuto.checked
						? "序号列已设为自动适配 / Index auto-sizing enabled"
						: "序号列将保留手动宽度 / Manual index width will be kept");
				}
				else {
					setStatus("保存失败 / Save failed");
				}
			});
		}
		if (resetWidths && !resetWidths.__ztsBound) {
			resetWidths.__ztsBound = true;
			resetWidths.addEventListener("click", () => {
				const ok = setPref(PREF_COLUMN_WIDTHS, "14,64,22")
					&& setPref(PREF_INDEX_MANUAL, false);
				if (ok) {
					syncFromPrefs();
					setStatus("已恢复默认列宽与自动序号宽度；重新打开最大化页后生效 / Default widths and auto index sizing restored; reopen the page to apply");
				}
				else {
					setStatus("重置失败 / Reset failed");
				}
			});
		}
		if (resetLayout && !resetLayout.__ztsBound) {
			resetLayout.__ztsBound = true;
			resetLayout.addEventListener("click", () => {
				const ok = setPref(PREF_COLUMN_WIDTHS, "14,64,22")
					&& setPref(PREF_COLUMN_COUNT, 1)
					&& setPref(PREF_INDEX_MANUAL, false);
				if (ok) {
					syncFromPrefs();
					setStatus("已恢复总览页默认布局；重新打开最大化页后生效 / Default overview layout restored; reopen the maximized page to apply");
				}
				else {
					setStatus("重置失败 / Reset failed");
				}
			});
		}
		for (const [id, name] of [
			["zts-pref-show-sort", PREF_SHOW_SORT],
			["zts-pref-show-clear", PREF_SHOW_CLEAR],
			["zts-pref-show-show-all", PREF_SHOW_ALL],
		]) {
			const input = byId(id);
			if (input && !input.__ztsBound) {
				input.__ztsBound = true;
				input.addEventListener("change", () => {
					if (setPref(name, input.checked)) {
						setStatus("已保存 / Saved");
					}
					else {
						setStatus("保存失败 / Save failed");
					}
				});
			}
		}
		if (refresh && !refresh.__ztsBound) {
			refresh.__ztsBound = true;
			refresh.addEventListener("click", refreshDiagnostics);
		}
	}

	function init() {
		const root = byId(ROOT_ID);
		if (!root) return;
		syncFromPrefs();
		bindControls();
		refreshDiagnostics();
	}

	document.addEventListener("showing", (event) => {
		const target = event.target;
		if (target && target.id === ROOT_ID) init();
	}, true);

	// When the pane is already loaded, a later XML reload may pass through
	// showing before this script runs; sync immediately if it is present.
	if (byId(ROOT_ID)) init();
})();
