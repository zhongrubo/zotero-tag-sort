/* Zotero Tag Sort - settings pane script
 * The pane script is evaluated before its XHTML fragment is inserted, so
 * initialization is deferred until the fragment's "showing" event fires.
 *
 * The page follows the Translation Notebook settings-page pattern:
 * collapsible panels, a label / control / help-button grid, pill switches,
 * a top-right status pill, and per-option help popovers.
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
	const PREF_COLLAPSED = PREF_PREFIX + "collapsedPanels";
	const ROOT_ID = "zts-preferences-root";
	const MODES = ["alpha-asc", "alpha-desc", "time-desc", "time-asc", "length-asc", "length-desc"];
	const DEFAULT_COLLAPSED = ["overview", "buttons", "diagnostics"];
	const BUTTON_PREFS = [
		["zts-pref-show-sort", PREF_SHOW_SORT],
		["zts-pref-show-clear", PREF_SHOW_CLEAR],
		["zts-pref-show-show-all", PREF_SHOW_ALL],
	];
	const HELP = {
		enabled: "启用或停用插件的界面功能。\n\n关闭后立即恢复 Zotero 原生标签选择器，并移除排序栏按钮与最大化页；设置页仍然可用，再次开启即可恢复。",
		sort: "默认排序方式会保存，并作为侧边栏标签列表与最大化页的基础排序。\n\n也可以随时使用标签列表上方的「排序」菜单切换；当前模式会在菜单中显示勾选标记。总览页列头排序则是仅作用于当前总览页的临时排序。",
		table: "开启后标签列表使用单列、左对齐、斑马纹背景；此开关在重启 Zotero 后生效。关闭后保留 Zotero 原生标签布局。",
		columns: "设置最大化页默认显示多少栏。\n\n选择「自动」时会根据总览页宽度在 1–3 栏之间切换（小于 700px 为 1 栏，700px 及以上为 2 栏，1000px 及以上为 3 栏），窗口变化时自动重算；也可以固定为 1–10 栏。",
		index: "开启后序号列会根据序号位数自动取宽（1 / 2 / 3 位约 34 / 40 / 48px）。\n\n手动拖动序号列边界后会切换为手动宽度并保留，但不会窄到截断完整序号。",
		"reset-widths": "恢复三列默认比例（14 / 64 / 22）并恢复自动序号宽度；重新打开最大化页后生效。",
		"reset-layout": "恢复默认列宽、自动序号宽度与 1 栏显示；重新打开最大化页后生效。",
		"show-sort": "控制标签列表上方排序栏中的「排序」按钮是否显示；修改后立即生效。",
		"show-clear": "控制标签列表上方排序栏中的「取消选择」按钮是否显示；修改后立即生效。",
		"show-show-all": "控制标签列表上方排序栏中的「最大化」按钮是否显示；修改后立即生效。",
		diagnostics: "显示插件与 Zotero 版本、偏好 schema 版本、当前排序 / 分栏 / 列宽 / 按钮设置、兼容层探测结果与补丁状态，用于排查兼容问题。",
	};
	let statusTimer = null;

	function byId(id) {
		return document.getElementById(id);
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

	function setStatus(text, isError) {
		const status = byId("zts-prefs-status");
		if (!status) return;
		const value = String(text || "");
		status.textContent = value;
		status.classList.toggle("is-error", !!isError);
		if (statusTimer) {
			clearTimeout(statusTimer);
			statusTimer = null;
		}
		// Successful feedback is transient, matching the reference settings page.
		if (!isError && value.indexOf("✓") === 0) {
			statusTimer = setTimeout(() => {
				status.textContent = "";
				status.classList.remove("is-error");
				statusTimer = null;
			}, 4000);
		}
	}

	function savePref(name, value, successStatus) {
		if (setPref(name, value)) {
			let message = successStatus || "已保存 / Saved";
			if (message.indexOf("✓") !== 0) message = "✓ " + message;
			setStatus(message, false);
			return true;
		}
		setStatus("保存失败 / Save failed", true);
		return false;
	}

	function syncSwitch(input) {
		if (!input) return;
		const box = input.closest ? input.closest(".zts-check") : null;
		if (box) box.classList.toggle("is-on", !!input.checked);
	}

	function setSwitch(id, checked) {
		const input = byId(id);
		if (!input) return;
		input.checked = !!checked;
		syncSwitch(input);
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
		const columns = byId("zts-pref-column-count");
		setSwitch("zts-pref-enabled", getPref(PREF_ENABLED, true) !== false);
		setSwitch("zts-pref-table-layout", getPref(PREF_TABLE_LAYOUT, true) !== false);
		setSwitch("zts-pref-index-auto", !getPref(PREF_INDEX_MANUAL, false));
		for (const [id, name] of BUTTON_PREFS) {
			const input = byId(id);
			if (input) {
				input.checked = getPref(name, true) !== false;
				syncSwitch(input);
			}
		}
		if (select) {
			let mode = getPref(PREF_SORT_MODE, "alpha-asc");
			if (MODES.indexOf(mode) === -1) mode = "alpha-asc";
			select.value = mode;
		}
		if (columns) {
			let count = Number(getPref(PREF_COLUMN_COUNT, 1));
			if (!Number.isFinite(count)) count = 1;
			count = Math.max(0, Math.min(10, Math.floor(count)));
			columns.value = String(count);
			if (columns.value !== String(count)) columns.value = "1";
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

	/* ---------------- collapsible panels ---------------- */

	function readCollapsedPanels() {
		const raw = getPref(PREF_COLLAPSED, "");
		let parsed = null;
		if (typeof raw === "string" && raw.trim()) {
			try {
				parsed = JSON.parse(raw);
			}
			catch (e) {}
		}
		else if (Array.isArray(raw)) {
			parsed = raw;
		}
		if (!Array.isArray(parsed)) parsed = DEFAULT_COLLAPSED;
		return new Set(parsed.map((item) => String(item)));
	}

	function saveCollapsedPanels() {
		const collapsed = [];
		for (const panel of document.querySelectorAll(".zts-panel[data-zts-panel].is-collapsed")) {
			const id = panel.getAttribute("data-zts-panel");
			if (id) collapsed.push(id);
		}
		setPref(PREF_COLLAPSED, JSON.stringify(collapsed));
	}

	function initPanels() {
		const collapsed = readCollapsedPanels();
		for (const panel of document.querySelectorAll(".zts-panel[data-zts-panel]")) {
			const toggle = panel.querySelector(".zts-panel-toggle");
			if (!toggle) continue;
			const id = panel.getAttribute("data-zts-panel");
			const apply = (isCollapsed, persist) => {
				panel.classList.toggle("is-collapsed", !!isCollapsed);
				toggle.setAttribute("aria-expanded", isCollapsed ? "false" : "true");
				if (persist) saveCollapsedPanels();
			};
			apply(collapsed.has(id), false);
			if (!toggle.__ztsPanelBound) {
				toggle.__ztsPanelBound = true;
				toggle.addEventListener("click", () => {
					apply(!panel.classList.contains("is-collapsed"), true);
				});
			}
		}
	}

	/* ---------------- per-option help popover ---------------- */

	function initHelp() {
		const layer = byId("zts-help-layer");
		if (!layer || layer.__ztsHelpInitialized) return;
		layer.__ztsHelpInitialized = true;
		const dialog = layer.querySelector(".zts-help-dialog");
		const title = byId("zts-help-title");
		const body = byId("zts-help-body");
		const closeButton = byId("zts-help-close");
		const okButton = byId("zts-help-ok");
		let anchor = null;
		let lastTrigger = null;

		const position = () => {
			if (!dialog || !anchor) return;
			const rect = anchor.getBoundingClientRect();
			const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 0;
			const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
			const dialogWidth = dialog.offsetWidth;
			const dialogHeight = dialog.offsetHeight;
			const gap = 10;
			let below = rect.bottom + gap + dialogHeight <= viewportHeight - 8;
			if (!below && rect.top - gap - dialogHeight < 8) {
				below = (viewportHeight - rect.bottom) >= rect.top;
			}
			let top = below ? rect.bottom + gap : rect.top - gap - dialogHeight;
			if (below) top = Math.min(top, viewportHeight - dialogHeight - 8);
			else top = Math.max(8, top);
			if (top < 8) top = 8;
			if (top + dialogHeight > viewportHeight - 8) {
				top = Math.max(8, viewportHeight - dialogHeight - 8);
			}
			let left = rect.left + rect.width / 2 - dialogWidth / 2;
			left = Math.max(8, Math.min(left, viewportWidth - dialogWidth - 8));
			dialog.style.left = Math.round(left) + "px";
			dialog.style.top = Math.round(top) + "px";
			dialog.setAttribute("data-placement", below ? "below" : "above");
			const arrow = Math.round(rect.left + rect.width / 2 - left);
			dialog.style.setProperty("--zts-help-arrow-x", Math.max(16, Math.min(arrow, dialogWidth - 16)) + "px");
		};

		const close = () => {
			if (layer.hidden) return;
			layer.hidden = true;
			const trigger = lastTrigger;
			lastTrigger = null;
			anchor = null;
			if (trigger && trigger.isConnected) {
				try {
					trigger.focus();
				}
				catch (e) {}
			}
		};

		const open = (trigger) => {
			const id = trigger.getAttribute("data-help");
			const text = HELP[id];
			if (!text || !title || !body) return;
			const row = trigger.closest ? trigger.closest(".zts-row") : null;
			const label = row ? row.querySelector(".zts-k") : null;
			title.textContent = (label ? label.textContent.trim() : "使用说明") + " · 使用说明";
			body.textContent = text;
			body.scrollTop = 0;
			lastTrigger = trigger;
			anchor = trigger;
			layer.hidden = false;
			position();
			try {
				closeButton.focus();
			}
			catch (e) {}
		};

		for (const button of document.querySelectorAll(".zts-help-btn")) {
			if (button.__ztsHelpBound) continue;
			button.__ztsHelpBound = true;
			button.addEventListener("click", () => open(button));
		}
		if (closeButton) closeButton.addEventListener("click", close);
		if (okButton) okButton.addEventListener("click", close);
		layer.addEventListener("click", (ev) => {
			if (ev.target === layer) close();
		});
		document.addEventListener("keydown", (ev) => {
			if (layer.hidden) return;
			if (ev.key === "Escape") {
				ev.preventDefault();
				close();
				return;
			}
			if (ev.key === "Tab" && dialog) {
				const focusables = Array.from(dialog.querySelectorAll("button:not([disabled])"))
					.filter((el) => el.getClientRects().length);
				if (!focusables.length) return;
				const first = focusables[0];
				const last = focusables[focusables.length - 1];
				const active = document.activeElement;
				if (ev.shiftKey) {
					if (active === first || !dialog.contains(active)) {
						ev.preventDefault();
						last.focus();
					}
				}
				else if (active === last || !dialog.contains(active)) {
					ev.preventDefault();
					first.focus();
				}
			}
		});
		window.addEventListener("resize", () => {
			if (!layer.hidden) position();
		});
	}

	/* ---------------- controls ---------------- */

	function bindControls() {
		// Keep the pill switch visuals in sync with every checkbox, independent
		// of the preference-specific save handlers below.
		for (const input of document.querySelectorAll(".zts-check input[type='checkbox']")) {
			if (input.__ztsSwitchBound) continue;
			input.__ztsSwitchBound = true;
			input.addEventListener("change", () => syncSwitch(input));
		}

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
				savePref(
					PREF_ENABLED,
					enabled.checked,
					enabled.checked
						? "插件已启用 / Plugin enabled"
						: "插件已停用，已恢复原生标签选择器 / Plugin disabled, native tag selector restored"
				);
			});
		}
		if (select && !select.__ztsBound) {
			select.__ztsBound = true;
			select.addEventListener("change", () => {
				savePref(PREF_SORT_MODE, select.value);
			});
		}
		if (checkbox && !checkbox.__ztsBound) {
			checkbox.__ztsBound = true;
			checkbox.addEventListener("change", () => {
				savePref(
					PREF_TABLE_LAYOUT,
					checkbox.checked,
					"已保存；布局开关重启 Zotero 后生效 / Saved; restart Zotero to apply the layout switch"
				);
			});
		}
		if (columns && !columns.__ztsBound) {
			columns.__ztsBound = true;
			columns.addEventListener("change", () => {
				const value = Number(columns.value);
				savePref(PREF_COLUMN_COUNT, Number.isFinite(value) ? value : 1);
			});
		}
		if (indexAuto && !indexAuto.__ztsBound) {
			indexAuto.__ztsBound = true;
			indexAuto.addEventListener("change", () => {
				savePref(
					PREF_INDEX_MANUAL,
					!indexAuto.checked,
					indexAuto.checked
						? "序号列已设为自动适配 / Index auto-sizing enabled"
						: "序号列将保留手动宽度 / Manual index width will be kept"
				);
			});
		}
		if (resetWidths && !resetWidths.__ztsBound) {
			resetWidths.__ztsBound = true;
			resetWidths.addEventListener("click", () => {
				const ok = setPref(PREF_COLUMN_WIDTHS, "14,64,22")
					&& setPref(PREF_INDEX_MANUAL, false);
				if (ok) {
					syncFromPrefs();
					setStatus("✓ 已恢复默认列宽与自动序号宽度；重新打开最大化页后生效", false);
				}
				else {
					setStatus("重置失败 / Reset failed", true);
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
					setStatus("✓ 已恢复总览页默认布局；重新打开最大化页后生效", false);
				}
				else {
					setStatus("重置失败 / Reset failed", true);
				}
			});
		}
		for (const [id, name] of BUTTON_PREFS) {
			const input = byId(id);
			if (input && !input.__ztsBound) {
				input.__ztsBound = true;
				input.addEventListener("change", () => {
					savePref(name, input.checked);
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
		initPanels();
		initHelp();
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
