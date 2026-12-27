/* Zotero Tag Sort - main logic (Zotero 7+)
 *
 * Adds a sort dropdown above the tag selector and a clean, zebra-striped,
 * table-like (single-column) layout for tag items, while preserving
 * all native tag filtering behavior.
 *
 * License: AGPL-3.0
 */

"use strict";

var ZoteroTagSort = {
	id: null,
	version: null,
	rootURI: null,
	initialized: false,

	_patched: false,
	_renderPatched: false,
	_layoutPatched: false,
	// Each window has its own tag-selector classes, and Zotero 11 keeps them
	// private to the window's module loader. Track every prototype we patch so
	// multiple windows/views can be restored independently on shutdown.
	_sortPatches: [],
	_layoutPatches: [],
	_layoutDiscoveryPatches: [],

	SORT_MODES: ["alpha-asc", "alpha-desc", "time-desc", "time-asc", "length-asc", "length-desc"],
	PREF_SORT_MODE: "extensions.zotero-tag-sort.sortMode",
	PREF_PREFIX: "extensions.zotero-tag-sort.",
	PREF_SCHEMA_KEY: "extensions.zotero-tag-sort.prefSchemaVersion",
	PREF_SCHEMA_VERSION: 2,
	_prefObservers: [],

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
		},
	},

	init({ id, version, rootURI }) {
		if (this.initialized) return;
		this.id = id;
		this.version = version;
		this.rootURI = rootURI;
		this.initialized = true;
		this.migratePreferences();
		this.registerPrefObservers();
	},

	/* ---------------- preference storage ---------------- */

	getBooleanPref(name, fallback) {
		try {
			const value = Zotero.Prefs.get(this.PREF_PREFIX + name, true);
			if (value === undefined || value === null) return fallback;
			return !!value;
		}
		catch (e) {
			return fallback;
		}
	},

	isButtonVisible(kind) {
		if (kind === "sort") return this.getBooleanPref("showSortButton", true);
		if (kind === "clear") return this.getBooleanPref("showClearButton", true);
		if (kind === "showAll") return this.getBooleanPref("showShowAllButton", true);
		return true;
	},

	// Upgrade prefs written by older versions into the current schema. The
	// version increments whenever an existing preference changes meaning or
	// needs new validation, so future upgrades can be applied step by step.
	migratePreferences() {
		let version = 0;
		try {
			version = Number(Zotero.Prefs.get(this.PREF_SCHEMA_KEY, true));
		}
		catch (e) {}
		if (!Number.isFinite(version) || version < 0) version = 0;
		version = Math.floor(version);
		if (version >= this.PREF_SCHEMA_VERSION) return false;
		this.log("Migrating preferences from schema " + version + " to "
			+ this.PREF_SCHEMA_VERSION);

		// v0 -> v1: validate the sort mode, column widths and column count.
		if (version < 1) {
			let mode = null;
			try {
				mode = Zotero.Prefs.get(this.PREF_SORT_MODE, true);
			}
			catch (e) {}
			if (this.SORT_MODES.indexOf(mode) === -1) this.setSortMode("alpha-asc");

			let widthsValid = false;
			try {
				const raw = Zotero.Prefs.get(
					this.PREF_PREFIX + "overviewColumnWidths", true);
				let parts = [];
				if (typeof raw === "string") {
					parts = raw.split(",").map((part) => Number(part.trim()));
				}
				else if (Array.isArray(raw)) {
					parts = raw.map(Number);
				}
				widthsValid = parts.length === 3
					&& parts.every((value) => Number.isFinite(value) && value > 0);
			}
			catch (e) {}
			if (!widthsValid) {
				try {
					Zotero.Prefs.set(
						this.PREF_PREFIX + "overviewColumnWidths", "14,64,22", true);
				}
				catch (e) {}
			}

			let count = 1;
			try {
				count = Number(Zotero.Prefs.get(
					this.PREF_PREFIX + "overviewColumnCount", true));
			}
			catch (e) {}
			if (!Number.isFinite(count)) count = 1;
			count = Math.floor(count);
			// 0 means automatic (1-3 columns based on the pane width).
			count = Math.max(0, Math.min(10, count));
			try {
				Zotero.Prefs.set(
					this.PREF_PREFIX + "overviewColumnCount", count, true);
			}
			catch (e) {}

			let manual = false;
			try {
				manual = !!Zotero.Prefs.get(
					this.PREF_PREFIX + "overviewIndexManualWidth", true);
			}
			catch (e) {}
			try {
				Zotero.Prefs.set(
					this.PREF_PREFIX + "overviewIndexManualWidth", manual, true);
			}
			catch (e) {}
		}

		// v1 -> v2: button visibility prefs were introduced. Missing values
		// fall back to true, which matches the old always-visible buttons.
		if (version < 2) {
			for (const name of ["showSortButton", "showClearButton", "showShowAllButton"]) {
				let value = true;
				try {
					const current = Zotero.Prefs.get(this.PREF_PREFIX + name, true);
					if (current !== undefined && current !== null) value = !!current;
				}
				catch (e) {}
				try {
					Zotero.Prefs.set(this.PREF_PREFIX + name, value, true);
				}
				catch (e) {}
			}
		}

		try {
			Zotero.Prefs.set(this.PREF_SCHEMA_KEY, this.PREF_SCHEMA_VERSION, true);
		}
		catch (e) {}
		return true;
	},

	registerPrefObservers() {
		if (this._prefObserversRegistered) return;
		if (!Zotero.Prefs || typeof Zotero.Prefs.registerObserver !== "function") return;
		const add = (name, handler) => {
			try {
				const symbol = Zotero.Prefs.registerObserver(this.PREF_PREFIX + name, handler, true);
				this._prefObservers.push(symbol);
			}
			catch (e) {
				this.logError(e);
			}
		};
		for (const name of ["showSortButton", "showClearButton", "showShowAllButton"]) {
			add(name, () => this.refreshAllWindowChrome());
		}
		add("sortMode", () => this.onSortModePrefChanged());
		add("overviewColumnCount", () => this.onColumnsPrefChanged());
		this._prefObserversRegistered = true;
	},

	unregisterPrefObservers() {
		if (!Zotero.Prefs || typeof Zotero.Prefs.unregisterObserver !== "function") {
			this._prefObservers = [];
			return;
		}
		for (const symbol of this._prefObservers) {
			try {
				Zotero.Prefs.unregisterObserver(symbol);
			}
			catch (e) {}
		}
		this._prefObservers = [];
		this._prefObserversRegistered = false;
	},

	refreshAllWindowChrome() {
		for (const window of Zotero.getMainWindows()) {
			if (!window || !window.ZoteroPane) continue;
			try {
				this.injectSortBar(window);
			}
			catch (e) {
				this.logError(e);
			}
		}
	},

	onSortModePrefChanged() {
		for (const window of Zotero.getMainWindows()) {
			if (!window || !window.ZoteroPane) continue;
			const doc = window.document;
			for (const container of this.getContainers(window)) {
				const suffix = this.getSortBarSuffix(container);
				this.updateSortButtonLabel(doc, suffix);
				this.updateSortMenuChecked(doc, suffix);
				this.refreshOpenOverview(window, suffix);
			}
			try {
				this.applySort(window);
			}
			catch (e) {
				this.logError(e);
			}
		}
	},

	onColumnsPrefChanged() {
		for (const window of Zotero.getMainWindows()) {
			if (!window || !window.ZoteroPane) continue;
			for (const container of this.getContainers(window)) {
				const panel = this.getAllTagsPanel(window, container);
				if (!panel) continue;
				const state = panel.__zoteroTagSortState;
				if (!state) continue;
				state.columnPreference = this.getOverviewColumnPreference();
				this.refreshOverviewColumnCount(panel);
				this.updateOverviewColumnsMenu(panel);
			}
		}
	},

	log(msg) {
		Zotero.debug("Zotero Tag Sort: " + msg);
	},

	logError(e) {
		Zotero.debug("Zotero Tag Sort error: " + (e && e.stack ? e.stack : e));
	},

	/* ---------------- i18n ---------------- */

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

	/* ---------------- prefs ---------------- */

	getSortMode() {
		let mode = "alpha-asc";
		try {
			mode = Zotero.Prefs.get(this.PREF_SORT_MODE, true);
		}
		catch (e) {}
		return this.SORT_MODES.indexOf(mode) !== -1 ? mode : "alpha-asc";
	},

	setSortMode(mode) {
		if (this.SORT_MODES.indexOf(mode) === -1) return;
		try {
			// The "true" (global) flag uses the pref name verbatim, matching the
			// "extensions.zotero-tag-sort.*" name declared in prefs.js.
			Zotero.Prefs.set(this.PREF_SORT_MODE, mode, true);
		}
		catch (e) {
			this.logError(e);
		}
	},

	isTableLayoutEnabled() {
		try {
			return Zotero.Prefs.get("extensions.zotero-tag-sort.enableTableLayout", true) !== false;
		}
		catch (e) {
			return true;
		}
	},

	/* ---------------- window management ---------------- */

	_schedule(window, fn, delay) {
		if (!window || typeof window.setTimeout !== "function") return null;
		const id = window.setTimeout(() => {
			const list = window.__zoteroTagSortTimeouts;
			if (list) {
				const index = list.indexOf(id);
				if (index !== -1) list.splice(index, 1);
			}
			fn();
		}, delay);
		if (!window.__zoteroTagSortTimeouts) {
			window.__zoteroTagSortTimeouts = [];
		}
		window.__zoteroTagSortTimeouts.push(id);
		return id;
	},

	_clearWindowTimers(window) {
		if (!window) return;
		if (window.__zoteroTagSortTimeouts) {
			for (const id of window.__zoteroTagSortTimeouts) {
				window.clearTimeout(id);
			}
			window.__zoteroTagSortTimeouts = [];
		}
		if (window.__zoteroTagSortHealTimer) {
			window.clearInterval(window.__zoteroTagSortHealTimer);
			window.__zoteroTagSortHealTimer = null;
		}
		window.__zoteroTagSortHealing = false;
	},

	addToAllWindows() {
		for (const win of Zotero.getMainWindows()) {
			if (!win.ZoteroPane) continue;
			this.addToWindow(win);
		}
	},

	removeFromAllWindows() {
		for (const win of Zotero.getMainWindows()) {
			this.removeFromWindow(win);
		}
	},

	addToWindow(window) {
		try {
			const doc = window && window.document;
			if (!doc || !this.getContainers(window).length) {
				// The document may not be ready yet — retry a few times.
				const n = (window.__zoteroTagSortAddAttempts || 0) + 1;
				window.__zoteroTagSortAddAttempts = n;
				if (n <= 20) {
					this._schedule(window, () => this.addToWindow(window), 300);
				}
				return;
			}
			delete window.__zoteroTagSortAddAttempts;
			// Expose the plugin instance to the window so the settings pane and
			// diagnostics can read state without reaching into the bootstrap scope.
			window.ZoteroTagSort = this;
			this.injectStylesheet(doc);
			this.injectSortBar(window);
			this.ensureDocumentObserver(window);
			this.ensurePatched(window, 0);
			this.startSelfHeal(window);
		}
		catch (e) {
			this.logError(e);
		}
	},

	// A library tab can be created after the window has finished loading. Look
	// for newly attached tag-selector containers so each Zotero 11 library view
	// gets its own sort bar and its own deselect/menu state.
	ensureDocumentObserver(window) {
		if (window.__zoteroTagSortDocObserver) return;
		const doc = window && window.document;
		if (!doc || !doc.documentElement || typeof window.MutationObserver !== "function") return;
		const obs = new window.MutationObserver((mutations) => {
			for (const m of mutations) {
				for (const node of m.addedNodes) {
					if (!node || node.nodeType !== 1) continue;
					let isSelector = false;
					try {
						isSelector = (node.matches
								&& node.matches("#zotero-tag-selector, .zotero-tag-selector"))
							|| (node.querySelector
								&& !!node.querySelector("#zotero-tag-selector, .zotero-tag-selector"));
					}
					catch (e) {}
					if (isSelector) {
						this.injectSortBar(window);
						this.applySort(window);
						return;
					}
				}
			}
		});
		obs.observe(doc.documentElement, { childList: true, subtree: true });
		window.__zoteroTagSortDocObserver = obs;
	},

	// Periodic "self-heal" for the first ~15s after the window loads: re-inject
	// the sort bar if it vanished and re-apply sorting/layout, so the plugin
	// recovers from any startup timing race automatically.
	startSelfHeal(window) {
		if (window.__zoteroTagSortHealing) return;
		window.__zoteroTagSortHealing = true;
		let count = 0;
		const timer = window.setInterval(() => {
			count++;
			try {
				this.injectSortBar(window);
				this.applySort(window);
			}
			catch (e) {}
			const doc = window.document;
			const containers = this.getContainers(window);
			const barPresent = containers.length > 0 && containers.every((container) => {
				const first = container.firstElementChild;
				return !!(first && first.classList.contains("tag-selector-sort-bar"));
			});
			// Per-window check: the render patch must be applied to THIS window's
			// freshly-created TagSelector class (module-level flags are unreliable
			// across window reopen). Zotero 11 no longer exposes TagSelector on
			// Zotero, so resolve it through the window's module loader.
			const cls = this.getSortClass(window);
			const renderPatched = !!(cls && cls.prototype
				&& cls.prototype.__zoteroTagSortRenderPatched);
			let layoutReady = !this.isTableLayoutEnabled();
			if (!layoutReady) {
				const first = containers[0];
				const instance = first ? this.getTagSelectorInstance(window, first) : null;
				const list = instance && instance.tagListRef && instance.tagListRef.current;
				layoutReady = !!(list && list.constructor && list.constructor.prototype
					&& list.constructor.prototype.__zoteroTagSortLayoutPatched);
				// With no rendered tags yet, there is nothing to lay out; the
				// prototype patch still applies as soon as the first tag is drawn.
				if (!layoutReady) {
					layoutReady = containers.length > 0
						&& containers.every((container) => !container.querySelector(".tag-selector-item"));
				}
			}
			// Early-stop as soon as everything is confirmed working, so the
			// startup helper adds only a few light ticks instead of running the
			// full 15 seconds.
			if (renderPatched && barPresent && layoutReady) {
				window.clearInterval(timer);
				window.__zoteroTagSortHealTimer = null;
				window.__zoteroTagSortHealing = false;
			}
			else if (count >= 15) {
				window.clearInterval(timer);
				window.__zoteroTagSortHealTimer = null;
				window.__zoteroTagSortHealing = false;
			}
		}, 1000);
		window.__zoteroTagSortHealTimer = timer;
	},

	removeFromWindow(window) {
		try {
			const doc = window && window.document;
			if (!doc) return;
			this._clearWindowTimers(window);
			if (window.__zoteroTagSortDocObserver) {
				window.__zoteroTagSortDocObserver.disconnect();
				delete window.__zoteroTagSortDocObserver;
			}
			for (const container of this.getContainers(window)) {
				if (container.__zoteroTagSortObserver) {
					container.__zoteroTagSortObserver.disconnect();
					delete container.__zoteroTagSortObserver;
				}
				if (container.__zoteroTagSortSelectionObserver) {
					container.__zoteroTagSortSelectionObserver.disconnect();
					delete container.__zoteroTagSortSelectionObserver;
				}
			}
			for (const panel of doc.querySelectorAll(".zotero-tag-sort-all-panel")) {
				if (panel.__zoteroTagSortState) {
					panel.__zoteroTagSortState.closed = true;
				}
				panel.remove();
			}
			for (const pane of doc.querySelectorAll(".zotero-tag-sort-items-pane")) {
				pane.classList.remove("zotero-tag-sort-items-pane");
			}
			for (const el of doc.querySelectorAll(".tag-selector-sort-bar")) {
				el.remove();
			}
			for (const el of doc.querySelectorAll(".zotero-tag-sort-menu, [id^='zotero-tag-sort-menu']")) {
				el.remove();
			}
			for (const el of doc.querySelectorAll("[id^='zotero-tag-sort-all-columns-menu']")) {
				el.remove();
			}
			const stylesheet = doc.getElementById("zotero-tag-sort-stylesheet");
			if (stylesheet) stylesheet.remove();
			delete window.__zoteroTagSortAddAttempts;
			if (window.ZoteroTagSort === this) delete window.ZoteroTagSort;
		}
		catch (e) {
			this.logError(e);
		}
	},

	destroy() {
		this.unregisterPrefObservers();
		this.unpatchAll();
		this.removeFromAllWindows();
	},

	/* ---------------- stylesheet ---------------- */

	injectStylesheet(doc) {
		if (doc.getElementById("zotero-tag-sort-stylesheet")) return;
		const link = doc.createElement("link");
		link.id = "zotero-tag-sort-stylesheet";
		link.type = "text/css";
		link.rel = "stylesheet";
		link.href = this.rootURI + "style.css";
		doc.documentElement.appendChild(link);
	},

	/* ---------------- patching ---------------- */

	resolveModule(window, ids) {
		const req = this.getRequire(window);
		if (!req) return null;
		for (const id of ids) {
			try {
				const mod = req(id);
				const cls = mod && mod.default ? mod.default : mod;
				if (cls) return cls;
			}
			catch (e) {}
		}
		return null;
	},

	isTagListClass(cls) {
		return !!(cls && cls.prototype
			&& typeof cls.prototype.render === "function"
			&& typeof cls.prototype.updatePositions === "function");
	},

	// Zotero 7–10 expose the tag-selector container as Zotero.TagSelector.
	// Zotero 11 makes that container private to tagSelectorContainer.js and only
	// exposes the presentational component through the window module loader.
	getSortClass(window) {
		const Z = window && window.Zotero;
		if (Z && Z.TagSelector && Z.TagSelector.prototype
				&& typeof Z.TagSelector.prototype.render === "function") {
			return Z.TagSelector;
		}
		const cls = this.resolveModule(window, [
			"components/tagSelector.js",
			"components/tagSelector",
		]);
		if (cls && cls.prototype && typeof cls.prototype.render === "function") {
			return cls;
		}
		return null;
	},

	getTagListClass(window) {
		const req = this.getRequire(window);
		if (!req) return null;
		for (const id of [
			"components/tagSelector/tagSelectorList.js",
			"components/tagSelector/tagSelectorList",
		]) {
			try {
				const mod = req(id);
				const cls = mod && mod.default ? mod.default : mod;
				if (this.isTagListClass(cls)) return cls;
			}
			catch (e) {}
		}
		return null;
	},

	ensurePatched(window, attempt) {
		const cls = this.getSortClass(window);
		if (cls) {
			// Always (re-)patch when a window is opened. The tag-selector classes
			// are per-window: after closing and reopening the main window (without
			// quitting the app) they are freshly created, so stale module-level
			// flags must not skip re-patching. patchAll() is idempotent via
			// per-class prototype flags.
			this.patchAll(window, cls);
			this.applySortSoon(window);
			return;
		}
		if (attempt < 80) {
			this._schedule(window, () => this.ensurePatched(window, attempt + 1), 250);
		}
		else if (!this._retryLogged) {
			this._retryLogged = true;
			this.log("Zotero.TagSelector not found after retries.");
		}
	},

	patchAll(window, cls) {
		cls = cls || this.getSortClass(window);
		if (!cls || !cls.prototype || typeof cls.prototype.render !== "function") return false;

		// 1) Sort: wrap render() and re-sort the final tag array via cloneElement.
		//    Guarded by a per-class prototype flag — tag-selector classes are
		//    re-created for each window, so this re-applies automatically when a
		//    new window is opened.
		if (!cls.prototype.__zoteroTagSortRenderPatched) {
			const React = this.getReact(window);
			const originalRender = cls.prototype.render;
			const record = {
				cls,
				originalRender,
				wrappedRender: null,
				originalSortTags: null,
				wrappedSortTags: null,
			};
			if (React && typeof React.cloneElement === "function") {
				const self = this;
				const wrappedRender = function () {
					const el = originalRender.call(this);
					try {
						// Find the TagList component in the returned tree whenever
						// possible, so layout still works if a module path changes.
						self.ensureLayoutPatchedFromElement(el, React);
						if (el && el.props) {
							// Zotero 7–10 put `tags` on the returned TagSelector
							// element; Zotero 11 returns a plain <div> whose
							// TagList child carries `tags`. Both are handled by
							// sorting the element tree.
							return self.sortElementTree(el, self.getSortMode(), React);
						}
					}
					catch (e) {
						self.logError(e);
					}
					return el;
				};
				cls.prototype.render = wrappedRender;
				record.wrappedRender = wrappedRender;
				cls.prototype.__zoteroTagSortRenderPatched = true;
				this._sortPatches.push(record);
				this.log("Render (sort) patch applied via React.cloneElement");
			}
			else {
				this.log("React unavailable; using degraded sort patch");
				this.patchSortTagsFallback(cls, record);
				cls.prototype.__zoteroTagSortRenderPatched = true;
				this._sortPatches.push(record);
			}
		}

		// 2) Layout: force a single-column, left-aligned, full-width list.
		if (this.isTableLayoutEnabled()) {
			try {
				const TagList = this.getTagListClass(window);
				if (this.isTagListClass(TagList)
						&& !TagList.prototype.__zoteroTagSortLayoutPatched) {
					this.applyLayoutPatch(TagList, this.getReact(window));
					TagList.prototype.__zoteroTagSortLayoutPatched = true;
					this.log("Layout patch applied via require");
				}
			}
			catch (e) {
				this.logError(e);
			}
		}

		return true;
	},

	patchSortTagsFallback(cls, record) {
		if (!cls.prototype.sortTags) return;
		const originalSortTags = cls.prototype.sortTags;
		const self = this;
		const wrappedSortTags = function (tags) {
			const mode = self.getSortMode();
			self.sortTagsInPlace(tags, mode);
		};
		cls.prototype.sortTags = wrappedSortTags;
		if (record) {
			record.originalSortTags = originalSortTags;
			record.wrappedSortTags = wrappedSortTags;
		}
	},

	applyLayoutPatch(TagList, React) {
		const originalUpdatePositions = TagList.prototype.updatePositions;
		const originalRender = TagList.prototype.render;
		const originalComponentDidMount = TagList.prototype.componentDidMount;
		const originalComponentDidUpdate = TagList.prototype.componentDidUpdate;

		// 1) Vertical positions. Kept so that the native size/position getter and
		//    renderTag's truncation logic still see correct values.
		TagList.prototype.updatePositions = function () {
			const tagPaddingTop = this.props.uiDensity === "comfortable" ? 2 : 1;
			const tagPaddingBottom = tagPaddingTop;

			let scrollbarWidth = 12;
			try {
				scrollbarWidth = Math.max(Zotero.Utilities.Internal.getScrollbarWidth(), 6);
			}
			catch (e) {}
			this.scrollbarWidth = scrollbarWidth;

			const panePaddingTop = 9;
			const panePaddingLeft = 8;
			const tagSpaceBetweenY = 2;
			const rowHeight = tagPaddingTop + this.props.lineHeight + tagPaddingBottom + tagSpaceBetweenY;

			const positions = [];
			for (let i = 0; i < this.props.tags.length; i++) {
				positions[i] = [panePaddingLeft, panePaddingTop + i * rowHeight];
			}
			this.positions = positions;
		};

		// 2) Override the instance size/position getter so every cell is ALWAYS
		//    laid out in a single left-aligned column at full row width. It does
		//    not depend on this.positions, so it works even if the native flow
		//    layout previously computed (and react-virtualized cached) flow
		//    positions.
		TagList.prototype.render = function () {
			const inst = this;
			// Add a deterministic row-parity class in renderTag (rather than
			// using CSS :nth-child) so the zebra pattern never flips when the
			// virtualized list is windowed or scrolled.
			if (React && typeof React.cloneElement === "function") {
				if (!inst.__zoteroTagSortOriginalRenderTag) {
					inst.__zoteroTagSortOriginalRenderTag = inst.renderTag;
				}
				const originalRenderTag = inst.__zoteroTagSortOriginalRenderTag;
				inst.renderTag = (args) => {
					const tagEl = originalRenderTag.call(inst, args);
					if (!TagList.prototype.__zoteroTagSortLayoutPatched
							|| !tagEl || !tagEl.props) {
						return tagEl;
					}
					const stripeClass = args.index % 2 === 0
						? "zotero-tag-sort-row-even"
						: "zotero-tag-sort-row-odd";
					let className = tagEl.props.className || "";
					if (className.indexOf(stripeClass) === -1) {
						className = (className ? className + " " : "") + stripeClass;
					}
					return React.cloneElement(tagEl, { className });
				};
			}
			inst.cellSizeAndPositionGetter = ({ index }) => {
				const tagPaddingTopBottom = inst.props.uiDensity === "comfortable" ? 2 : 1;
				const panePaddingTop = 9;
				const panePaddingLeft = 8;
				const tagSpaceBetweenY = 2;
				const lineHeight = Number.isFinite(inst.props.lineHeight) ? inst.props.lineHeight : 15;
				const rowHeight = tagPaddingTopBottom + lineHeight + tagPaddingTopBottom + tagSpaceBetweenY;

				let scrollbarWidth = 12;
				try {
					scrollbarWidth = Math.max(Zotero.Utilities.Internal.getScrollbarWidth(), 6);
				}
				catch (e) {}
				inst.scrollbarWidth = scrollbarWidth;

				const paneWidth = Number.isFinite(inst.props.width) ? inst.props.width : 200;
				// Match the selected collection row's 8px side margins (for
				// example the rounded highlight behind "My Library"). The
				// scrollbar is omitted here so the tag row shares the
				// same left/right baseline as the buttons and collection rows.
				const rowWidth = Math.max(paneWidth - 16, 50);

				return {
					width: rowWidth,
					height: lineHeight + 2 * tagPaddingTopBottom,
					x: panePaddingLeft,
					y: panePaddingTop + index * rowHeight
				};
			};
			return originalRender.call(this);
		};

		// 3) Force the Collection to refresh its cached cell positions on every
		//    update. react-virtualized's Collection caches cell metadata and only
		//    re-reads the size/position getter when the cell count changes or
		//    when recomputeCellSizesAndPositions() is called. Without this, the
		//    tag list can stay stuck in the native flow layout (tags squeezed
		//    side by side) after the plugin loads.
		TagList.prototype.componentDidUpdate = function (prevProps, prevState, snapshot) {
			if (originalComponentDidUpdate) {
				originalComponentDidUpdate.call(this, prevProps, prevState, snapshot);
			}
			if (this.collectionRef && this.collectionRef.current
					&& typeof this.collectionRef.current.recomputeCellSizesAndPositions === "function") {
				try {
					this.collectionRef.current.recomputeCellSizesAndPositions();
				}
				catch (e) {}
			}
		};

		// 4) On every fresh mount, force the Collection to recompute positions
		//    right away, so a tag selector that first rendered with the native
		//    flow layout switches to the single-column layout immediately.
		TagList.prototype.componentDidMount = function () {
			if (originalComponentDidMount) {
				originalComponentDidMount.call(this);
			}
			if (this.collectionRef && this.collectionRef.current
					&& typeof this.collectionRef.current.recomputeCellSizesAndPositions === "function") {
				try {
					this.collectionRef.current.recomputeCellSizesAndPositions();
				}
				catch (e) {}
			}
		};

		this._layoutPatches.push({
			cls: TagList,
			originalUpdatePositions,
			originalRender,
			originalComponentDidMount,
			originalComponentDidUpdate,
		});
	},

	// Find the TagList class in a rendered React element tree. This is the
	// safest cross-version route: Zotero 11 moved TagList below an additional
	// <div>, so checking only el.type (as older versions did) is no longer
	// enough. It also keeps layout working if a module path changes.
	patchTagListFromElement(element, React) {
		if (!element || typeof element !== "object") return false;
		if (Array.isArray(element)) {
			return element.some((child) => this.patchTagListFromElement(child, React));
		}
		if (element.type && this.isTagListClass(element.type)) {
			if (!element.type.prototype.__zoteroTagSortLayoutPatched) {
				try {
					this.applyLayoutPatch(element.type, React);
					element.type.prototype.__zoteroTagSortLayoutPatched = true;
					this.log("Layout patch applied via rendered elements");
				}
				catch (e) {
					this.logError(e);
				}
			}
			return true;
		}
		if (element.props && element.props.children !== undefined) {
			return this.patchTagListFromElement(element.props.children, React);
		}
		return false;
	},

	// Legacy fallback for Zotero 7–10: the container render returns a
	// presentational TagSelector element without children. Wrap its render once
	// to inspect the elements it returns (which contain the TagList element).
	ensureLayoutPatchedFromElement(element, React) {
		if (!this.isTableLayoutEnabled()) return;
		if (this.patchTagListFromElement(element, React)) return;
		const Type = element && element.type;
		if (typeof Type !== "function" || !Type.prototype
				|| typeof Type.prototype.render !== "function"
				|| Type.prototype.__zoteroTagSortSelectorPatched) {
			return;
		}
		Type.prototype.__zoteroTagSortSelectorPatched = true;
		const originalRender = Type.prototype.render;
		const self = this;
		const wrappedRender = function () {
			const selEl = originalRender.call(this);
			try {
				self.ensureLayoutPatchedFromElement(selEl, React);
			}
			catch (e) {
				self.logError(e);
			}
			return selEl;
		};
		Type.prototype.render = wrappedRender;
		this._layoutDiscoveryPatches.push({
			cls: Type,
			originalRender,
			wrappedRender,
		});
	},

	unpatchAll() {
		try {
			for (const record of this._sortPatches) {
				const proto = record.cls.prototype;
				if (record.wrappedRender && proto.render === record.wrappedRender) {
					proto.render = record.originalRender;
				}
				if (record.wrappedSortTags && proto.sortTags === record.wrappedSortTags) {
					proto.sortTags = record.originalSortTags;
				}
				delete proto.__zoteroTagSortRenderPatched;
			}
			for (const record of this._layoutPatches) {
				const proto = record.cls.prototype;
				if (record.originalUpdatePositions) {
					proto.updatePositions = record.originalUpdatePositions;
				}
				if (record.originalRender) {
					proto.render = record.originalRender;
				}
				if (record.originalComponentDidMount) {
					proto.componentDidMount = record.originalComponentDidMount;
				}
				if (record.originalComponentDidUpdate) {
					proto.componentDidUpdate = record.originalComponentDidUpdate;
				}
				delete proto.__zoteroTagSortLayoutPatched;
			}
			for (const record of this._layoutDiscoveryPatches) {
				const proto = record.cls.prototype;
				if (proto.render === record.wrappedRender) {
					proto.render = record.originalRender;
				}
				delete proto.__zoteroTagSortSelectorPatched;
			}
		}
		catch (e) {
			this.logError(e);
		}
		this._sortPatches = [];
		this._layoutPatches = [];
		this._layoutDiscoveryPatches = [];
		this._renderPatched = false;
		this._layoutPatched = false;
		this._patched = false;
		this._retryLogged = false;
	},

	/* ---------------- react/require helpers ---------------- */

	getRequire(window) {
		try {
			if (window.require) return window.require;
		}
		catch (e) {}
		try {
			if (window.wrappedJSObject && window.wrappedJSObject.require) return window.wrappedJSObject.require;
		}
		catch (e) {}
		return null;
	},

	getReact(window) {
		try {
			const req = this.getRequire(window);
			if (req) return req("react");
		}
		catch (e) {}
		try {
			if (window.React) return window.React;
		}
		catch (e) {}
		return null;
	},

	// Re-sort the tag array wherever it appears in a rendered React tree.
	// Zotero 7–10 returned <TagSelector tags=…>; Zotero 11 returns a plain
	// <div> containing <TagList tags=…>, so looking only at el.props.tags misses
	// the tags in Zotero 11.
	sortElementTree(element, mode, React) {
		if (!element || typeof element !== "object") return element;
		if (Array.isArray(element)) {
			let changed = false;
			const children = element.map((child) => {
				const sorted = this.sortElementTree(child, mode, React);
				if (sorted !== child) changed = true;
				return sorted;
			});
			return changed ? children : element;
		}
		const props = element.props;
		if (!props) return element;
		if (Array.isArray(props.tags)) {
			if (props.tags.length < 2) return element;
			const sorted = this.sortTags(props.tags, mode);
			let changed = false;
			for (let i = 0; i < sorted.length; i++) {
				if (sorted[i] !== props.tags[i]) {
					changed = true;
					break;
				}
			}
			if (changed) {
				try {
					return React.cloneElement(element, { tags: sorted });
				}
				catch (e) {
					this.logError(e);
				}
			}
			return element;
		}
		if (props.children !== undefined) {
			const children = this.sortElementTree(props.children, mode, React);
			if (children !== props.children) {
				try {
					return React.cloneElement(element, { children });
				}
				catch (e) {
					this.logError(e);
				}
			}
		}
		return element;
	},

	/* ---------------- sorting ---------------- */

	// Sort the final rendered tag objects ({name, color, ...}).
	sortTags(tags, mode) {
		if (!tags || tags.length < 2) return tags;
		const arr = tags.slice();
		arr.sort(this._comparator(mode, (t) => t.name));
		return arr;
	},

	// In-place sort for the degraded fallback ({tag, ...}).
	sortTagsInPlace(tags, mode) {
		if (!tags || tags.length < 2) return;
		tags.sort(this._comparator(mode, (t) => t.tag));
	},

	_comparator(mode, getName) {
		const collation = (Zotero.Intl && Zotero.Intl.collation) || null;
		const alpha = (a, b) => {
			if (collation) {
				try {
					return collation.compareString(1, a, b);
				}
				catch (e) {}
			}
			return a.localeCompare(b);
		};
		const len = (s) => {
			try {
				return Array.from(s).length;
			}
			catch (e) {
				return String(s).length;
			}
		};
		const tagIDs = new Map();
		const getID = (name) => {
			let id = tagIDs.get(name);
			if (id === undefined) {
				try {
					id = Zotero.Tags.getID(name) || 0;
				}
				catch (e) {
					id = 0;
				}
				tagIDs.set(name, id);
			}
			return id;
		};

		return (x, y) => {
			const a = getName(x);
			const b = getName(y);
			switch (mode) {
				case "time-desc":
					return (getID(b) - getID(a)) || alpha(a, b);
				case "time-asc":
					return (getID(a) - getID(b)) || alpha(a, b);
				case "alpha-desc":
					return alpha(b, a);
				case "length-asc":
					return (len(a) - len(b)) || alpha(a, b);
				case "length-desc":
					return (len(b) - len(a)) || alpha(a, b);
				case "alpha-asc":
				default:
					return alpha(a, b);
			}
		};
	},

	/* ---------------- sort UI ---------------- */

	getContainers(window) {
		try {
			const doc = window && window.document;
			if (!doc) return [];
			// Zotero 7–10 only gives the primary container an id; Zotero 11 adds
			// the class and uses suffixed ids for additional library tabs.
			return Array.from(doc.querySelectorAll(
				"#zotero-tag-selector, .zotero-tag-selector"
			));
		}
		catch (e) {
			return [];
		}
	},

	// The primary library tab uses "zotero-tag-selector"; additional Zotero 11
	// library tabs use "zotero-tag-selector-<tabID>". Keep the primary IDs
	// unchanged and suffix every other instance so the document stays unique.
	getSortBarSuffix(container) {
		const id = container && container.id || "";
		if (id === "zotero-tag-selector") return "";
		if (id.indexOf("zotero-tag-selector-") === 0) {
			return id.slice("zotero-tag-selector".length);
		}
		return "";
	},

	getContainerBySuffix(window, suffix) {
		for (const container of this.getContainers(window)) {
			if (this.getSortBarSuffix(container) === suffix) return container;
		}
		return null;
	},

	getElementId(base, suffix) {
		return base + (suffix || "");
	},

	// The table rows and the selected collection row (e.g. "My Library") are
	// inset 8px on both sides of the sidebar. Match those insets in the sort bar
	// so its two buttons, the tag rows, and the selected row all share the
	// same left/right baseline.
	getSortBarInsets() {
		return {
			left: 8,
			right: 8,
		};
	},

	applySortBarInsets(bar) {
		const insets = this.getSortBarInsets();
		bar.style.paddingLeft = insets.left + "px";
		bar.style.paddingRight = insets.right + "px";
	},

	injectSortBar(window, container) {
		if (!container) {
			// Every library view has its own container/React root in Zotero 11.
			for (const item of this.getContainers(window)) {
				this.injectSortBar(window, item);
			}
			return;
		}
		const doc = window.document;
		const suffix = this.getSortBarSuffix(container);

		let menu = doc.getElementById(this.getElementId("zotero-tag-sort-menu", suffix));
		if (!menu) {
			menu = this.createSortMenu(doc, window, suffix);
			const popupset = doc.querySelector("popupset") || doc.documentElement;
			popupset.appendChild(menu);
		}

		let bar = doc.getElementById(this.getElementId("zotero-tag-sort-bar", suffix));
		if (bar && bar.parentNode === container) {
			const hasSort = !!doc.getElementById(this.getElementId("zotero-tag-sort-button", suffix));
			const hasClear = !!doc.getElementById(this.getElementId("zotero-tag-sort-deselect-button", suffix));
			const hasShowAll = !!doc.getElementById(this.getElementId("zotero-tag-sort-show-all-button", suffix));
			if (hasSort !== this.isButtonVisible("sort")
					|| hasClear !== this.isButtonVisible("clear")
					|| hasShowAll !== this.isButtonVisible("showAll")) {
				bar.remove();
				bar = null;
			}
		}
		if (!bar || bar.parentNode !== container) {
			if (bar) bar.remove();
			bar = this.createSortBar(doc, window, suffix);
			container.insertBefore(bar, container.firstChild);
		}
		this.applySortBarInsets(bar);
		this.updateSortButtonLabel(doc, suffix);
		this.updateDeselectButton(window, container);
		container.classList.toggle("zotero-tag-sort-table", this.isTableLayoutEnabled());

		// Detect tag-selector re-mounts (childList changes on the container).
		if (!container.__zoteroTagSortObserver) {
			const obs = new window.MutationObserver(() => {
				this.injectSortBar(window, container);
				this.applySort(window, container);
			});
			obs.observe(container, { childList: true });
			container.__zoteroTagSortObserver = obs;
		}

		// Keep the deselect button's enabled state in sync with the tag selection
		// (class changes on .tag-selector-item when a tag is checked/unchecked).
		if (!container.__zoteroTagSortSelectionObserver) {
			const obs = new window.MutationObserver((mutations) => {
				for (const m of mutations) {
					if (m.type === "attributes" && m.attributeName === "class") {
						this.updateDeselectButton(window, container);
						const panel = this.getAllTagsPanel(window, container);
						if (panel) this.updateOverviewSelection(window, panel);
						break;
					}
				}
			});
			obs.observe(container, { subtree: true, attributes: true, attributeFilter: ["class"] });
			container.__zoteroTagSortSelectionObserver = obs;
		}
	},

	createSortBar(doc, window, suffix) {
		const bar = doc.createElement("div");
		bar.id = this.getElementId("zotero-tag-sort-bar", suffix);
		bar.className = "tag-selector-sort-bar";

		const btn = doc.createElement("button");
		btn.id = this.getElementId("zotero-tag-sort-button", suffix);
		btn.className = "tag-selector-sort-button";
		btn.type = "button";
		btn.title = this.t("sortTitle");

		// Sorting-shaped icon (up/down chevrons), rendered as inline SVG so it
		// looks identical on Windows / macOS / Linux.
		const icon = this.createSortIcon(doc);

		const label = doc.createElement("span");
		label.id = this.getElementId("zotero-tag-sort-label", suffix);
		label.className = "tag-selector-sort-label";

		btn.appendChild(icon);
		btn.appendChild(label);

		btn.addEventListener("click", (ev) => {
			ev.preventDefault();
			ev.stopPropagation();
			this.openSortMenu(doc, suffix, btn);
		});

		if (this.isButtonVisible("sort")) bar.appendChild(btn);

		// "Cancel selection" (clear all selected tags) button on the right side
		// of the same row as the sort dropdown.
		if (this.isButtonVisible("clear")) {
			const deselectBtn = this.createDeselectButton(doc, window, suffix);
			bar.appendChild(deselectBtn);
		}

		// Full tag overview page opens over the item-list area to the right of
		// the two existing controls.
		if (this.isButtonVisible("showAll")) {
			const showAllBtn = this.createShowAllButton(doc, window, suffix);
			bar.appendChild(showAllBtn);
		}

		return bar;
	},

	createSortIcon(doc) {
		const NS = "http://www.w3.org/2000/svg";
		const svg = doc.createElementNS(NS, "svg");
		svg.setAttribute("class", "tag-selector-sort-icon");
		svg.setAttribute("viewBox", "0 0 24 24");
		svg.setAttribute("width", "14");
		svg.setAttribute("height", "14");
		svg.setAttribute("fill", "none");
		svg.setAttribute("stroke", "currentColor");
		svg.setAttribute("stroke-width", "2");
		svg.setAttribute("stroke-linecap", "round");
		svg.setAttribute("stroke-linejoin", "round");
		svg.setAttribute("aria-hidden", "true");
		const up = doc.createElementNS(NS, "path");
		up.setAttribute("d", "m7 9 5-5 5 5");
		const down = doc.createElementNS(NS, "path");
		down.setAttribute("d", "m7 15 5 5 5-5");
		svg.appendChild(up);
		svg.appendChild(down);
		return svg;
	},

	createDeselectButton(doc, window, suffix) {
		const btn = doc.createElement("button");
		btn.id = this.getElementId("zotero-tag-sort-deselect-button", suffix);
		btn.className = "tag-selector-deselect-button";
		btn.type = "button";
		btn.title = this.t("deselectTitle");
		btn.disabled = true;

		const icon = doc.createElement("span");
		icon.className = "tag-selector-deselect-icon";
		icon.textContent = "✕";

		const label = doc.createElement("span");
		label.className = "tag-selector-deselect-label";
		label.textContent = this.t("deselect");

		btn.appendChild(icon);
		btn.appendChild(label);

		btn.addEventListener("click", (ev) => {
			ev.preventDefault();
			ev.stopPropagation();
			this.deselectAll(window, suffix);
		});

		return btn;
	},

	createShowAllButton(doc, window, suffix) {
		const btn = doc.createElement("button");
		btn.id = this.getElementId("zotero-tag-sort-show-all-button", suffix);
		btn.className = "tag-selector-show-all-button";
		btn.type = "button";
		btn.title = this.t("showAllTitle");
		btn.setAttribute("aria-expanded", "false");
		btn.setAttribute("aria-haspopup", "dialog");
		const icon = this.createMaximizeIcon(doc);
		const label = doc.createElement("span");
		label.className = "tag-selector-show-all-label";
		label.textContent = this.t("showAll");
		btn.appendChild(icon);
		btn.appendChild(label);

		btn.addEventListener("click", (ev) => {
			ev.preventDefault();
			ev.stopPropagation();
			this.toggleAllTagsPanel(window, suffix);
		});

		return btn;
	},

	createMaximizeIcon(doc) {
		const NS = "http://www.w3.org/2000/svg";
		const svg = doc.createElementNS(NS, "svg");
		svg.setAttribute("class", "tag-selector-show-all-icon");
		svg.setAttribute("viewBox", "0 0 24 24");
		svg.setAttribute("width", "14");
		svg.setAttribute("height", "14");
		svg.setAttribute("fill", "none");
		svg.setAttribute("stroke", "currentColor");
		svg.setAttribute("stroke-width", "2");
		svg.setAttribute("stroke-linecap", "round");
		svg.setAttribute("stroke-linejoin", "round");
		svg.setAttribute("aria-hidden", "true");
		for (const d of [
			"M8 3H3v5",
			"M16 3h5v5",
			"M21 16v5h-5",
			"M8 21H3v-5",
		]) {
			const corner = doc.createElementNS(NS, "path");
			corner.setAttribute("d", d);
			svg.appendChild(corner);
		}
		return svg;
	},

	createColumnsIcon(doc) {
		const NS = "http://www.w3.org/2000/svg";
		const svg = doc.createElementNS(NS, "svg");
		svg.setAttribute("class", "zotero-tag-sort-all-action-svg");
		svg.setAttribute("viewBox", "0 0 24 24");
		svg.setAttribute("width", "14");
		svg.setAttribute("height", "14");
		svg.setAttribute("fill", "none");
		svg.setAttribute("stroke", "currentColor");
		svg.setAttribute("stroke-width", "2");
		svg.setAttribute("stroke-linejoin", "round");
		svg.setAttribute("aria-hidden", "true");
		for (const x of [3, 9.5, 16]) {
			const column = doc.createElementNS(NS, "rect");
			column.setAttribute("x", String(x));
			column.setAttribute("y", "4");
			column.setAttribute("width", "5");
			column.setAttribute("height", "16");
			column.setAttribute("rx", "1");
			svg.appendChild(column);
		}
		return svg;
	},

	ensureOverviewColumnsMenu(window, container, suffix) {
		const doc = window.document;
		const id = this.getElementId("zotero-tag-sort-all-columns-menu", suffix);
		let menu = doc.getElementById(id);
		if (menu) return menu;
		menu = doc.createXULElement("menupopup");
		menu.id = id;
		menu.className = "zotero-tag-sort-all-columns-menu";
		menu.setAttribute("position", "after_end");
		const autoItem = doc.createXULElement("menuitem");
		autoItem.setAttribute("type", "radio");
		autoItem.setAttribute("name", id);
		autoItem.setAttribute("label", this.t("columnAuto"));
		autoItem.setAttribute("value", "auto");
		autoItem.setAttribute("data-column-count", "auto");
		autoItem.addEventListener("command", () => {
			const panel = this.getAllTagsPanel(window, container);
			if (panel) this.setOverviewColumnCount(window, container, panel, "auto");
		});
		menu.appendChild(autoItem);
		menu.appendChild(doc.createXULElement("menuseparator"));
		for (let count = 1; count <= 10; count++) {
			const item = doc.createXULElement("menuitem");
			item.setAttribute("type", "radio");
			item.setAttribute("name", id);
			item.setAttribute("label", this.t("columnOption").replace("{count}", String(count)));
			item.setAttribute("value", String(count));
			item.setAttribute("data-column-count", String(count));
			item.addEventListener("command", () => {
				const panel = this.getAllTagsPanel(window, container);
				if (panel) this.setOverviewColumnCount(window, container, panel, count);
			});
			menu.appendChild(item);
		}
		const popupset = doc.querySelector("popupset") || doc.documentElement;
		popupset.appendChild(menu);
		return menu;
	},

	updateOverviewColumnsMenu(panel) {
		const state = panel.__zoteroTagSortState;
		if (!state || !state.columnsMenu) return;
		const preference = state.columnPreference === 0 ? "auto" : String(state.columnPreference);
		for (const item of state.columnsMenu.querySelectorAll("menuitem")) {
			if (item.getAttribute("value") === preference) {
				item.setAttribute("checked", "true");
			}
			else {
				item.removeAttribute("checked");
			}
		}
		if (state.columnButton) {
			state.columnButton.title = state.columnPreference === 0
				? this.t("columnAutoTitle").replace("{count}", String(state.columnCount))
				: this.t("columnsLabel") + "：" + this.t("columnOption").replace("{count}", String(state.columnCount));
		}
	},

	deselectAll(window, suffix) {
		try {
			const container = this.getContainerBySuffix(window, suffix);
			const tagSelector = this.getTagSelectorInstance(window, container);
			if (tagSelector && typeof tagSelector.deselectAll === "function") {
				tagSelector.deselectAll();
			}
			this.updateDeselectButton(window, container);
		}
		catch (e) {
			this.logError(e);
		}
	},

	updateDeselectButton(window, container) {
		try {
			const doc = window.document;
			if (!container) {
				container = this.getContainers(window)[0] || null;
			}
			if (!container) return;
			const suffix = this.getSortBarSuffix(container);
			const btn = doc.getElementById(this.getElementId("zotero-tag-sort-deselect-button", suffix));
			if (!btn) return;
			let hasSelection = false;
			const tagSelector = this.getTagSelectorInstance(window, container);
			if (tagSelector) {
				if (typeof tagSelector.getTagSelection === "function") {
					const sel = tagSelector.getTagSelection();
					hasSelection = !!sel && sel.size > 0;
				}
				else if (tagSelector.selectedTags) {
					hasSelection = tagSelector.selectedTags.size > 0;
				}
			}
			btn.disabled = !hasSelection;
		}
		catch (e) {}
	},

	createSortMenu(doc, window, suffix) {
		const menu = doc.createXULElement("menupopup");
		menu.id = this.getElementId("zotero-tag-sort-menu", suffix);
		menu.className = "zotero-tag-sort-menu";
		menu.setAttribute("position", "after_end");

		const groups = [
			["alpha-asc", "alpha-desc"],
			["time-desc", "time-asc"],
			["length-asc", "length-desc"],
		];

		for (let gi = 0; gi < groups.length; gi++) {
			if (gi > 0) {
				menu.appendChild(doc.createXULElement("menuseparator"));
			}
			for (const mode of groups[gi]) {
				const item = doc.createXULElement("menuitem");
				item.id = this.getElementId("zotero-tag-sort-" + mode, suffix);
				item.setAttribute("type", "radio");
				item.setAttribute("name", "zotero-tag-sort");
				item.setAttribute("label", this.t(mode));
				item.setAttribute("value", mode);
				item.addEventListener("command", () => {
					this.setSortMode(mode);
					this.updateSortButtonLabel(doc, suffix);
					this.applySort(window);
					this.refreshOpenOverview(window, suffix);
				});
				menu.appendChild(item);
			}
		}
		menu.appendChild(doc.createXULElement("menuseparator"));
		const resetItem = doc.createXULElement("menuitem");
		resetItem.id = this.getElementId("zotero-tag-sort-reset", suffix);
		resetItem.setAttribute("label", this.t("resetSort"));
		resetItem.setAttribute("value", "reset");
		resetItem.addEventListener("command", () => {
			this.setSortMode("alpha-asc");
			this.updateSortButtonLabel(doc, suffix);
			this.updateSortMenuChecked(doc, suffix);
			this.applySort(window);
			this.refreshOpenOverview(window, suffix);
		});
		menu.appendChild(resetItem);

		return menu;
	},

	openSortMenu(doc, suffix, anchor) {
		const menu = doc.getElementById(this.getElementId("zotero-tag-sort-menu", suffix));
		if (!menu) return;
		this.updateSortMenuChecked(doc, suffix);
		menu.openPopup(anchor, "after_end", 0, 0, false, true);
	},

	refreshOpenOverview(window, suffix) {
		const container = this.getContainerBySuffix(window, suffix);
		if (!container) return;
		const panel = this.getAllTagsPanel(window, container);
		if (!panel) return;
		const state = panel.__zoteroTagSortState;
		if (!state || !state.tags) return;
		state.sortKey = "order";
		state.sortDir = 1;
		state.tags.sort(this._comparator(this.getSortMode(), (row) => row.name));
		this.updateAllTagsSortHeaders(panel);
		this.renderAllTagsPanel(panel);
	},

	updateSortButtonLabel(doc, suffix) {
		const label = doc.getElementById(this.getElementId("zotero-tag-sort-label", suffix));
		const btn = doc.getElementById(this.getElementId("zotero-tag-sort-button", suffix));
		if (label) {
			label.textContent = this.t("sort");
		}
		if (btn) {
			btn.title = this.t("sortTitle");
		}
	},

	updateSortMenuChecked(doc, suffix) {
		const mode = this.getSortMode();
		for (const m of this.SORT_MODES) {
			const item = doc.getElementById(this.getElementId("zotero-tag-sort-" + m, suffix));
			if (!item) continue;
			if (m === mode) {
				item.setAttribute("checked", "true");
			}
			else {
				item.removeAttribute("checked");
			}
		}
	},

	/* ---------------- all-tags overview panel ---------------- */

	getLibraryView(window, container) {
		try {
			const pane = window.ZoteroPane || window.ZoteroPane_Local || null;
			if (!pane) return null;
			if (!container) return pane.libraryView || null;
			const views = pane.libraryViews;
			if (Array.isArray(views)) {
				for (const view of views) {
					if (!view || typeof view.getElement !== "function") continue;
					try {
						if (view.getElement("zotero-tag-selector") === container) return view;
					}
					catch (e) {}
				}
			}
		}
		catch (e) {}
		return null;
	},

	getItemListPane(window, container) {
		const view = this.getLibraryView(window, container);
		if (view && typeof view.getElement === "function") {
			try {
				const pane = view.getElement("zotero-items-pane");
				if (pane) return pane;
			}
			catch (e) {}
		}
		try {
			return window.document.getElementById("zotero-items-pane");
		}
		catch (e) {}
		return null;
	},

	getAllTagsPanel(window, container) {
		const itemsPane = this.getItemListPane(window, container);
		if (!itemsPane) return null;
		for (const child of Array.from(itemsPane.children)) {
			if (child.classList
					&& child.classList.contains("zotero-tag-sort-all-panel")) {
				return child;
			}
		}
		return null;
	},

	toggleAllTagsPanel(window, suffix) {
		const container = this.getContainerBySuffix(window, suffix);
		if (!container) return;
		if (this.getAllTagsPanel(window, container)) {
			this.closeAllTagsPanel(window, container);
			return;
		}
		this.openAllTagsPanel(window, container);
	},

	openAllTagsPanel(window, container) {
		const doc = window.document;
		const itemsPane = this.getItemListPane(window, container);
		if (!itemsPane) return;
		const suffix = this.getSortBarSuffix(container);

		const panel = doc.createElement("div");
		panel.id = this.getElementId("zotero-tag-sort-all-panel", suffix);
		panel.className = "zotero-tag-sort-all-panel";
		panel.setAttribute("role", "dialog");
		panel.setAttribute("aria-modal", "true");
		panel.setAttribute("tabindex", "-1");
		const titleId = this.getElementId("zotero-tag-sort-all-title", suffix);
		panel.setAttribute("aria-labelledby", titleId);

		const header = doc.createElement("div");
		header.className = "zotero-tag-sort-all-header";
		const title = doc.createElement("div");
		title.id = titleId;
		title.className = "zotero-tag-sort-all-title";
		title.textContent = this.t("allTagsTitle");
		const summary = doc.createElement("div");
		summary.className = "zotero-tag-sort-all-summary";
		summary.textContent = this.t("loadingTags");
		const countBox = doc.createElement("div");
		countBox.className = "zotero-tag-sort-all-count";
		const status = doc.createElement("div");
		status.className = "zotero-tag-sort-all-status";
		status.setAttribute("aria-live", "polite");
		const close = doc.createElement("button");
		close.id = this.getElementId("zotero-tag-sort-all-close", suffix);
		close.className = "zotero-tag-sort-all-close";
		close.type = "button";
		close.title = this.t("close");
		close.setAttribute("aria-label", this.t("close"));
		const closeIcon = doc.createElement("span");
		closeIcon.className = "zotero-tag-sort-all-action-icon";
		closeIcon.textContent = "✕";
		close.appendChild(closeIcon);
		close.addEventListener("click", (ev) => {
			ev.preventDefault();
			ev.stopPropagation();
			this.closeAllTagsPanel(window, container, true);
		});

		const columnsMenu = this.ensureOverviewColumnsMenu(window, container, suffix);
		const columnsButton = doc.createElement("button");
		columnsButton.id = this.getElementId("zotero-tag-sort-all-columns", suffix);
		columnsButton.className = "zotero-tag-sort-all-columns-button";
		columnsButton.type = "button";
		columnsButton.title = this.t("columnsLabel");
		columnsButton.setAttribute("aria-label", this.t("columnsLabel"));
		columnsButton.setAttribute("aria-haspopup", "menu");
		const columnsIcon = this.createColumnsIcon(doc);
		const columnsLabel = doc.createElement("span");
		columnsLabel.textContent = this.t("columnsLabel");
		columnsButton.appendChild(columnsIcon);
		columnsButton.appendChild(columnsLabel);
		columnsButton.addEventListener("click", (ev) => {
			ev.preventDefault();
			ev.stopPropagation();
			this.updateOverviewColumnsMenu(panel);
			columnsMenu.openPopup(columnsButton, "after_end", 0, 0, false, true);
		});

		const sortAction = doc.createElement("button");
		sortAction.id = this.getElementId("zotero-tag-sort-all-sort-action", suffix);
		sortAction.className = "zotero-tag-sort-all-sort-action";
		sortAction.type = "button";
		sortAction.title = this.t("sortTitle");
		sortAction.setAttribute("aria-haspopup", "menu");
		const sortActionIcon = this.createSortIcon(doc);
		const sortActionLabel = doc.createElement("span");
		sortActionLabel.textContent = this.t("sort");
		sortAction.appendChild(sortActionIcon);
		sortAction.appendChild(sortActionLabel);
		sortAction.addEventListener("click", (ev) => {
			ev.preventDefault();
			ev.stopPropagation();
			this.openSortMenu(doc, suffix, sortAction);
		});

		const clear = doc.createElement("button");
		clear.id = this.getElementId("zotero-tag-sort-all-clear", suffix);
		clear.className = "zotero-tag-sort-all-clear";
		clear.type = "button";
		clear.title = this.t("deselectTitle");
		clear.disabled = true;
		const clearIcon = doc.createElement("span");
		clearIcon.className = "zotero-tag-sort-all-action-icon";
		clearIcon.textContent = "✕";
		const clearLabel = doc.createElement("span");
		clearLabel.textContent = this.t("deselect");
		clear.appendChild(clearIcon);
		clear.appendChild(clearLabel);
		clear.addEventListener("click", (ev) => {
			ev.preventDefault();
			ev.stopPropagation();
			this.deselectAll(window, suffix);
			const currentPanel = this.getAllTagsPanel(window, container);
			if (currentPanel) this.updateOverviewSelection(window, currentPanel);
		});
		const actions = doc.createElement("div");
		actions.className = "zotero-tag-sort-all-actions";
		actions.appendChild(columnsButton);
		actions.appendChild(sortAction);
		actions.appendChild(clear);

		const countSeparator = doc.createElement("span");
		countSeparator.className = "zotero-tag-sort-all-separator";
		countSeparator.setAttribute("aria-hidden", "true");
		countSeparator.textContent = "|";
		countBox.appendChild(title);
		countBox.appendChild(summary);
		countBox.appendChild(countSeparator);
		countBox.appendChild(status);
		header.appendChild(actions);
		header.appendChild(countBox);
		header.appendChild(close);

		const searchRow = doc.createElement("div");
		searchRow.className = "zotero-tag-sort-all-search-row";
		const searchInput = doc.createElement("input");
		searchInput.type = "search";
		searchInput.className = "zotero-tag-sort-all-search";
		searchInput.placeholder = this.t("searchPlaceholder");
		searchInput.setAttribute("aria-label", this.t("searchPlaceholder"));
		searchInput.autocomplete = "off";
		searchInput.spellcheck = false;
		searchInput.addEventListener("input", () => {
			const currentState = panel.__zoteroTagSortState;
			if (!currentState) return;
			currentState.searchQuery = searchInput.value;
			this.renderAllTagsPanel(panel);
		});
		searchRow.appendChild(searchInput);

		const wrapper = doc.createElement("div");
		wrapper.className = "zotero-tag-sort-all-table-wrap";
		const tooltip = doc.createElement("div");
		tooltip.className = "zotero-tag-sort-all-tooltip";
		tooltip.setAttribute("role", "tooltip");
		tooltip.hidden = true;
		panel.appendChild(header);
		panel.appendChild(searchRow);
		panel.appendChild(wrapper);
		panel.appendChild(tooltip);

		panel.addEventListener("keydown", (ev) => {
			if (ev.key === "Escape") {
				ev.preventDefault();
				ev.stopPropagation();
				this.closeAllTagsPanel(window, container, true);
			}
		});
		const hideTooltip = () => {
			tooltip.hidden = true;
		};
		const showTooltip = (nameEl) => {
			if (!nameEl || nameEl.scrollWidth <= nameEl.clientWidth + 0.5) {
				hideTooltip();
				return;
			}
			tooltip.textContent = nameEl.textContent;
			tooltip.hidden = false;
			const panelRect = panel.getBoundingClientRect();
			const rect = nameEl.getBoundingClientRect();
			const tooltipWidth = tooltip.offsetWidth;
			const tooltipHeight = tooltip.offsetHeight;
			let left = rect.left - panelRect.left;
			left = Math.max(8, Math.min(left, panelRect.width - tooltipWidth - 8));
			let top = rect.bottom - panelRect.top + 4;
			if (top + tooltipHeight > panelRect.height - 8) {
				top = rect.top - panelRect.top - tooltipHeight - 4;
			}
			tooltip.style.left = Math.round(left) + "px";
			tooltip.style.top = Math.round(Math.max(8, top)) + "px";
		};
		panel.addEventListener("mouseover", (ev) => {
			const nameEl = ev.target && ev.target.closest
				? ev.target.closest(".zotero-tag-sort-all-tag-name")
				: null;
			if (nameEl) showTooltip(nameEl);
		});
		panel.addEventListener("mouseout", (ev) => {
			if (ev.target && ev.target.closest
					&& ev.target.closest(".zotero-tag-sort-all-tag-name")) {
				hideTooltip();
			}
		});
		panel.addEventListener("focusin", (ev) => {
			const row = ev.target && ev.target.closest
				? ev.target.closest(".zotero-tag-sort-all-row")
				: null;
			if (row) {
				const nameEl = row.querySelector(".zotero-tag-sort-all-tag-name");
				if (nameEl) showTooltip(nameEl);
			}
		});
		panel.addEventListener("focusout", (ev) => {
			if (ev.target && ev.target.closest
					&& ev.target.closest(".zotero-tag-sort-all-row")) {
				hideTooltip();
			}
		});
		wrapper.addEventListener("scroll", hideTooltip, { passive: true });
		wrapper.addEventListener("click", (ev) => {
			const row = ev.target && ev.target.closest
				? ev.target.closest(".zotero-tag-sort-all-row")
				: null;
			if (!row || !row.__zoteroTagSortName) return;
			const currentState = panel.__zoteroTagSortState;
			if (!currentState) return;
			this.toggleOverviewTagSelection(
				currentState.window,
				currentState.container,
				panel,
				row.__zoteroTagSortName
			);
		});
		wrapper.addEventListener("keydown", (ev) => {
			if (ev.key !== "Enter" && ev.key !== " ") return;
			const row = ev.target && ev.target.closest
				? ev.target.closest(".zotero-tag-sort-all-row")
				: null;
			if (!row || !row.__zoteroTagSortName) return;
			ev.preventDefault();
			ev.stopPropagation();
			const currentState = panel.__zoteroTagSortState;
			if (!currentState) return;
			this.toggleOverviewTagSelection(
				currentState.window,
				currentState.container,
				panel,
				row.__zoteroTagSortName
			);
		});
		const columnPreference = this.getOverviewColumnPreference();
		const state = {
			container,
			window,
			suffix,
			summary,
			status,
			close,
			clear,
			columnButton: columnsButton,
			columnsMenu,
			sortButton: sortAction,
			tooltip,
			searchInput,
			searchQuery: "",
			visibleRowCount: null,
			wrapper,
			tables: [],
			tbodies: [],
			colgroups: [],
			tags: null,
			sortKey: "order",
			sortDir: 1,
			columnWidths: this.getOverviewColumnWidths(),
			columnPreference,
			columnCount: columnPreference > 0 ? columnPreference : 1,
			manualIndexWidth: this.isOverviewIndexWidthManual(),
			indexAutoWidthPx: 0,
			selectedTags: new Set(),
			resizeCleanup: null,
			resizeObserver: null,
			statusTimers: [],
		};
		panel.__zoteroTagSortState = state;
		this.updateOverviewColumnsMenu(panel);
		this.buildOverviewTables(panel);

		itemsPane.appendChild(panel);
		itemsPane.classList.add("zotero-tag-sort-items-pane");
		this.refreshOverviewColumnCount(panel);
		this.updateOverviewIndexColumnWidth(panel);
		if (typeof window.ResizeObserver === "function" && !state.resizeObserver) {
			state.resizeObserver = new window.ResizeObserver(() => {
				if (state.closed) return;
				if (state.columnPreference === 0) this.refreshOverviewColumnCount(panel);
				this.updateOverviewIndexColumnWidth(panel);
			});
			state.resizeObserver.observe(state.wrapper);
		}
		const showAllBtn = doc.getElementById(
			this.getElementId("zotero-tag-sort-show-all-button", suffix)
		);
		if (showAllBtn) {
			showAllBtn.classList.add("active");
			showAllBtn.setAttribute("aria-expanded", "true");
		}
		this.updateAllTagsSortHeaders(panel);
		this.updateOverviewSelection(window, panel);
		try {
			close.focus();
		}
		catch (e) {}
		this.loadAllTagsPanel(window, container, panel);
	},

	createOverviewTable(window, container, panel) {
		const doc = window.document;
		const table = doc.createElement("table");
		table.className = "zotero-tag-sort-all-table";
		const colgroup = doc.createElement("colgroup");
		for (const key of ["index", "name", "count"]) {
			const col = doc.createElement("col");
			col.className = "zotero-tag-sort-all-col-" + key;
			colgroup.appendChild(col);
		}
		table.appendChild(colgroup);

		const thead = doc.createElement("thead");
		const headerRow = doc.createElement("tr");
		const columns = [
			{ key: "order", label: this.t("indexColumn"), sortable: false, thClass: "zotero-tag-sort-all-th-index" },
			{ key: "name", label: this.t("tagColumn"), title: this.t("sortByNameTitle"), thClass: "zotero-tag-sort-all-th-name" },
			{ key: "count", label: this.t("countColumn"), title: this.t("sortByCountTitle"), thClass: "zotero-tag-sort-all-th-count" },
		];
		for (let i = 0; i < columns.length; i++) {
			const column = columns[i];
			const th = doc.createElement("th");
			th.className = column.thClass;
			th.setAttribute("scope", "col");
			if (column.sortable === false) {
				// The index is only a row number: its header is a static label,
				// not a sort control.
				const staticLabel = doc.createElement("span");
				staticLabel.className = "zotero-tag-sort-all-static";
				staticLabel.textContent = column.label;
				th.appendChild(staticLabel);
				headerRow.appendChild(th);
				continue;
			}
			const sortButton = doc.createElement("button");
			sortButton.type = "button";
			sortButton.className = "zotero-tag-sort-all-sort";
			sortButton.setAttribute("data-sort", column.key);
			sortButton.title = column.title;
			const sortLabel = doc.createElement("span");
			sortLabel.textContent = column.label;
			const arrow = doc.createElement("span");
			arrow.className = "zotero-tag-sort-all-arrow icon-css";
			arrow.setAttribute("aria-hidden", "true");
			sortButton.appendChild(sortLabel);
			sortButton.appendChild(arrow);
			sortButton.addEventListener("click", (ev) => {
				ev.preventDefault();
				ev.stopPropagation();
				this.sortAllTagsPanel(window, container, column.key);
			});
			th.appendChild(sortButton);
			if (i > 0) {
				// Match the item-list header: a 10px-wide hit area with a 1px
				// vertical grip at the left edge, dragged with col-resize.
				const resizer = doc.createElement("span");
				resizer.className = "zotero-tag-sort-all-resizer";
				resizer.setAttribute("data-column-boundary", String(i));
				resizer.setAttribute("role", "separator");
				resizer.setAttribute("aria-orientation", "vertical");
				resizer.setAttribute("aria-label", this.t("resizeColumnTitle"));
				resizer.title = this.t("resizeColumnTitle");
				resizer.addEventListener("mousedown", (ev) => {
					this.startOverviewColumnResize(window, container, panel, i, ev);
				});
				th.appendChild(resizer);
			}
			headerRow.appendChild(th);
		}
		thead.appendChild(headerRow);
		table.appendChild(thead);
		const tbody = doc.createElement("tbody");
		tbody.className = "zotero-tag-sort-all-tbody";
		table.appendChild(tbody);
		return table;
	},

	buildOverviewTables(panel) {
		const state = panel.__zoteroTagSortState;
		if (!state) return;
		while (state.wrapper.firstChild) state.wrapper.removeChild(state.wrapper.firstChild);
		state.tables = [];
		state.tbodies = [];
		state.colgroups = [];
		for (let i = 0; i < state.columnCount; i++) {
			const table = this.createOverviewTable(state.window, state.container, panel);
			state.wrapper.appendChild(table);
			state.tables.push(table);
			state.tbodies.push(table.querySelector(".zotero-tag-sort-all-tbody"));
			state.colgroups.push(table.querySelector("colgroup"));
		}
		state.wrapper.classList.toggle(
			"zotero-tag-sort-all-multi-column",
			state.columnCount > 1
		);
		this.applyOverviewColumnWidths(panel);
	},

	getOverviewColumnPreference() {
		let count = 1;
		try {
			count = Number(Zotero.Prefs.get(
				"extensions.zotero-tag-sort.overviewColumnCount",
				true
			));
		}
		catch (e) {}
		if (!Number.isFinite(count)) count = 1;
		count = Math.floor(count);
		if (count <= 0) return 0;
		return Math.min(10, count);
	},

	getAutoOverviewColumnCount(panel) {
		let width = 0;
		try {
			width = panel.getBoundingClientRect().width;
		}
		catch (e) {}
		if (width >= 1000) return 3;
		if (width >= 700) return 2;
		return 1;
	},

	// Recompute the actual column count for automatic mode (or after a resize).
	refreshOverviewColumnCount(panel) {
		const state = panel.__zoteroTagSortState;
		if (!state || state.closed) return false;
		const target = state.columnPreference === 0
			? this.getAutoOverviewColumnCount(panel)
			: state.columnPreference;
		if (target === state.columnCount) return false;
		state.columnCount = target;
		this.buildOverviewTables(panel);
		this.updateOverviewColumnsMenu(panel);
		this.updateAllTagsSortHeaders(panel);
		this.renderAllTagsPanel(panel);
		return true;
	},

	setOverviewColumnCount(window, container, panel, value) {
		let preference;
		if (value === "auto") {
			preference = 0;
		}
		else {
			let count = Number(value);
			if (!Number.isFinite(count)) count = 1;
			preference = Math.min(10, Math.max(1, Math.floor(count)));
		}
		const state = panel.__zoteroTagSortState;
		if (!state || state.columnPreference === preference) {
			if (state && preference === 0) {
				this.refreshOverviewColumnCount(panel);
				this.updateOverviewIndexColumnWidth(panel);
			}
			return;
		}
		if (typeof state.resizeCleanup === "function") {
			try {
				state.resizeCleanup();
			}
			catch (e) {}
		}
		state.columnPreference = preference;
		state.columnCount = preference === 0
			? this.getAutoOverviewColumnCount(panel)
			: preference;
		try {
			Zotero.Prefs.set(
				"extensions.zotero-tag-sort.overviewColumnCount",
				preference,
				true
			);
		}
		catch (e) {
			this.logError(e);
		}
		this.buildOverviewTables(panel);
		this.updateOverviewColumnsMenu(panel);
		this.updateOverviewIndexColumnWidth(panel);
		this.updateAllTagsSortHeaders(panel);
		this.renderAllTagsPanel(panel);
	},

	closeAllTagsPanel(window, container, restoreFocus) {
		const doc = window.document;
		const panel = this.getAllTagsPanel(window, container);
		const itemsPane = this.getItemListPane(window, container);
		if (panel) {
			const state = panel.__zoteroTagSortState;
			if (state) {
				state.closed = true;
				if (typeof state.resizeCleanup === "function") {
					try {
						state.resizeCleanup();
					}
					catch (e) {}
				}
				state.resizeCleanup = null;
				for (const timer of state.statusTimers || []) {
					try {
						window.clearTimeout(timer);
					}
					catch (e) {}
				}
				state.statusTimers = [];
				if (state.resizeObserver) {
					try {
						state.resizeObserver.disconnect();
					}
					catch (e) {}
					state.resizeObserver = null;
				}
				if (state.columnsMenu) {
					try {
						state.columnsMenu.hidePopup();
					}
					catch (e) {}
					state.columnsMenu.remove();
					state.columnsMenu = null;
				}
			}
			panel.remove();
		}
		if (itemsPane) {
			itemsPane.classList.remove("zotero-tag-sort-items-pane");
		}
		const suffix = this.getSortBarSuffix(container);
		const showAllBtn = doc.getElementById(
			this.getElementId("zotero-tag-sort-show-all-button", suffix)
		);
		if (showAllBtn) {
			showAllBtn.classList.remove("active");
			showAllBtn.setAttribute("aria-expanded", "false");
			if (restoreFocus) {
				try {
					showAllBtn.focus();
				}
				catch (e) {}
			}
		}
	},

	getAllTagLibraryIDs(window, container) {
		const libraryIDs = [];
		try {
			const tagSelector = this.getTagSelectorInstance(window, container);
			if (tagSelector) {
				if (Array.isArray(tagSelector.libraryIDs) && tagSelector.libraryIDs.length) {
					libraryIDs.push(...tagSelector.libraryIDs);
				}
				else if (Number.isInteger(tagSelector.libraryID)) {
					libraryIDs.push(tagSelector.libraryID);
				}
			}
		}
		catch (e) {}
		if (!libraryIDs.length) {
			const view = this.getLibraryView(window, container);
			if (view && Number.isInteger(view.libraryID)) {
				libraryIDs.push(view.libraryID);
			}
		}
		if (!libraryIDs.length) {
			try {
				const id = window.ZoteroPane && window.ZoteroPane.getSelectedLibraryID
					? window.ZoteroPane.getSelectedLibraryID()
					: null;
				if (Number.isInteger(id)) libraryIDs.push(id);
			}
			catch (e) {}
		}
		if (!libraryIDs.length) {
			try {
				libraryIDs.push(Zotero.Libraries.userLibraryID);
			}
			catch (e) {}
		}
		return Array.from(new Set(libraryIDs));
	},

	async fetchAllTagCounts(window, container) {
		const libraryIDs = this.getAllTagLibraryIDs(window, container);
		const counts = new Map();
		// “文献数量” counts bibliographic items only: notes, attachments, and
		// annotations are excluded, as are entries in the Zotero trash.
		const excludedTypeIDs = [];
		for (const typeName of ["note", "attachment", "annotation"]) {
			try {
				const id = Zotero.ItemTypes.getID(typeName);
				if (Number.isInteger(id) && id > 0) excludedTypeIDs.push(id);
			}
			catch (e) {}
		}
		let sql = "SELECT t.name AS name, COUNT(DISTINCT it.itemID) AS numItems "
			+ "FROM tags t JOIN itemTags it ON it.tagID = t.tagID "
			+ "JOIN items i ON i.itemID = it.itemID "
			+ "WHERE i.libraryID = ? "
			+ "AND i.itemID NOT IN (SELECT itemID FROM deletedItems)";
		if (excludedTypeIDs.length) {
			sql += " AND i.itemTypeID NOT IN ("
				+ excludedTypeIDs.map(() => "?").join(",") + ")";
		}
		sql += " GROUP BY t.name";
		for (const libraryID of libraryIDs) {
			const rows = await Zotero.DB.queryAsync(sql, [libraryID, ...excludedTypeIDs]);
			for (const row of rows || []) {
				const name = row.name;
				if (!counts.has(name)) counts.set(name, { name, count: 0 });
				counts.get(name).count += Number(row.numItems) || 0;
			}
		}
		return Array.from(counts.values());
	},

	async loadAllTagsPanel(window, container, panel) {
		const state = panel.__zoteroTagSortState;
		if (!state) return;
		try {
			const tags = await this.fetchAllTagCounts(window, container);
			if (!panel.parentNode || state.closed) return;
			tags.sort(this._comparator(this.getSortMode(), (row) => row.name));
			state.tags = tags;
			state.summary.textContent = this.t("allTagsSummary")
				.replace("{count}", String(tags.length));
			this.updateOverviewIndexColumnWidth(panel);
			this.renderAllTagsPanel(panel);
		}
		catch (e) {
			this.logError(e);
			if (panel.parentNode) {
				state.summary.textContent = this.t("loadError");
			}
		}
	},

	getSortedAllTagRows(state) {
		const rows = state.tags.slice();
		if (state.sortKey === "name") {
			rows.sort(this._comparator(
				state.sortDir === 1 ? "alpha-asc" : "alpha-desc",
				(row) => row.name
			));
		}
		else if (state.sortKey === "count") {
			const byName = this._comparator("alpha-asc", (row) => row.name);
			rows.sort((a, b) => state.sortDir * (a.count - b.count) || byName(a, b));
		}
		return rows;
	},

	renderAllTagsPanel(panel) {
		const state = panel.__zoteroTagSortState;
		if (!state) return;
		if (state.tooltip) state.tooltip.hidden = true;
		const doc = panel.ownerDocument;
		for (const tbody of state.tbodies) {
			while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
		}
		if (!state.tags || !state.tbodies.length) return;
		let rows = this.getSortedAllTagRows(state);
		const query = String(state.searchQuery || "").trim().toLocaleLowerCase();
		if (query) {
			rows = rows.filter((row) => row.name.toLocaleLowerCase().includes(query));
		}
		state.visibleRowCount = rows.length;
		this.updateOverviewIndexColumnWidth(panel);
		if (!rows.length) {
			const tr = doc.createElement("tr");
			const td = doc.createElement("td");
			td.colSpan = 3;
			td.className = "zotero-tag-sort-all-empty";
			td.textContent = this.t(query ? "noMatchingTags" : "emptyTags");
			tr.appendChild(td);
			state.tbodies[0].appendChild(tr);
			this.updateOverviewSelection(state.window, panel);
			return;
		}
		const selected = this.getOverviewSelectedTags(state.window, state.container);
		state.selectedTags = selected;
		const columnCount = state.tbodies.length;
		const rowsPerColumn = Math.ceil(rows.length / columnCount);
		const fragments = state.tbodies.map(() => doc.createDocumentFragment());
		for (let i = 0; i < rows.length; i++) {
			const row = rows[i];
			const targetIndex = Math.min(
				columnCount - 1,
				Math.floor(i / rowsPerColumn)
			);
			const tr = doc.createElement("tr");
			tr.className = "zotero-tag-sort-all-row";
			tr.__zoteroTagSortName = row.name;
			tr.setAttribute(
				"aria-selected",
				selected.has(row.name) ? "true" : "false"
			);
			if (selected.has(row.name)) tr.classList.add("selected");
			tr.tabIndex = 0;
			const indexCell = doc.createElement("td");
			indexCell.className = "zotero-tag-sort-all-cell zotero-tag-sort-all-cell-index";
			indexCell.textContent = String(i + 1);
			const nameCell = doc.createElement("td");
			nameCell.className = "zotero-tag-sort-all-cell zotero-tag-sort-all-cell-name";
			const nameText = doc.createElement("span");
			nameText.className = "zotero-tag-sort-all-tag-name";
			nameText.textContent = row.name;
			nameCell.appendChild(nameText);
			const countCell = doc.createElement("td");
			countCell.className = "zotero-tag-sort-all-cell zotero-tag-sort-all-cell-count";
			countCell.textContent = String(row.count);
			tr.appendChild(indexCell);
			tr.appendChild(nameCell);
			tr.appendChild(countCell);
			fragments[targetIndex].appendChild(tr);
		}
		for (let i = 0; i < fragments.length; i++) {
			if (fragments[i].firstChild) state.tbodies[i].appendChild(fragments[i]);
		}
		this.updateOverviewSelection(state.window, panel);
	},

	getOverviewSelectedTags(window, container) {
		const selected = new Set();
		try {
			const tagSelector = this.getTagSelectorInstance(window, container);
			if (tagSelector && typeof tagSelector.getTagSelection === "function") {
				const current = tagSelector.getTagSelection();
				if (current && typeof current.forEach === "function") {
					current.forEach((name) => selected.add(name));
				}
				else if (Array.isArray(current)) {
					current.forEach((name) => selected.add(name));
				}
			}
		}
		catch (e) {}
		return selected;
	},

	getOverviewFilteredItemCount(window, container) {
		try {
			const view = this.getLibraryView(window, container);
			let itemsView = view && view.itemsView;
			if (!itemsView) {
				const pane = window.ZoteroPane || window.ZoteroPane_Local || null;
				itemsView = pane && pane.itemsView;
			}
			if (itemsView && typeof itemsView.getSortedItems === "function") {
				const items = itemsView.getSortedItems();
				if (Array.isArray(items)) return items.length;
			}
		}
		catch (e) {}
		return null;
	},

	updateOverviewStatus(window, panel) {
		const state = panel.__zoteroTagSortState;
		if (!state || state.closed || !state.status) return;
		const tags = this.getOverviewSelectedTags(window, state.container).size;
		const items = this.getOverviewFilteredItemCount(window, state.container);
		const itemText = items === null ? "—" : String(items);
		state.status.textContent = this.t("overviewStatus")
			.replace("{tags}", String(tags))
			.replace("{items}", itemText);
		if (state.sortButton) {
			const title = this.t("sortTitle");
			state.sortButton.title = title;
			state.sortButton.setAttribute("aria-label", title);
		}
	},

	scheduleOverviewStatus(window, panel) {
		const state = panel.__zoteroTagSortState;
		if (!state) return;
		for (const timer of state.statusTimers) {
			try {
				window.clearTimeout(timer);
			}
			catch (e) {}
		}
		state.statusTimers = [];
		this.updateOverviewStatus(window, panel);
		for (const delay of [0, 120, 400, 800]) {
			const timer = window.setTimeout(() => {
				if (!state.closed) this.updateOverviewStatus(window, panel);
			}, delay);
			state.statusTimers.push(timer);
		}
	},

	updateOverviewSelection(window, panel) {
		const state = panel.__zoteroTagSortState;
		if (!state) return;
		const selected = this.getOverviewSelectedTags(window, state.container);
		state.selectedTags = selected;
		for (const row of panel.querySelectorAll(".zotero-tag-sort-all-row")) {
			const name = row.__zoteroTagSortName;
			const checked = selected.has(name);
			row.classList.toggle("selected", checked);
			row.setAttribute("aria-selected", checked ? "true" : "false");
		}
		if (state.clear) state.clear.disabled = selected.size === 0;
		this.scheduleOverviewStatus(window, panel);
	},

	toggleOverviewTagSelection(window, container, panel, tagName) {
		const tagSelector = this.getTagSelectorInstance(window, container);
		if (!tagSelector) return;
		try {
			if (typeof tagSelector.handleTagSelected === "function") {
				tagSelector.handleTagSelected(tagName);
			}
			else if (typeof tagSelector.setTagSelection === "function") {
				const selected = this.getOverviewSelectedTags(window, container);
				if (selected.has(tagName)) selected.delete(tagName);
				else selected.add(tagName);
				tagSelector.setTagSelection(selected);
				if (tagSelector.props
						&& typeof tagSelector.props.onSelection === "function") {
					tagSelector.props.onSelection(selected);
				}
			}
			else {
				return;
			}
		}
		catch (e) {
			this.logError(e);
			return;
		}
		this.updateDeselectButton(window, container);
		this.updateOverviewSelection(window, panel);
	},

	sortAllTagsPanel(window, container, key) {
		const panel = this.getAllTagsPanel(window, container);
		if (!panel) return;
		const state = panel.__zoteroTagSortState;
		if (!state || !state.tags) return;
		if (key === "order") {
			state.sortKey = "order";
			state.sortDir = 1;
		}
		else if (state.sortKey === key) {
			state.sortDir = state.sortDir === 1 ? -1 : 1;
		}
		else {
			state.sortKey = key;
			state.sortDir = key === "count" ? -1 : 1;
		}
		this.updateAllTagsSortHeaders(panel);
		this.renderAllTagsPanel(panel);
	},

	getOverviewColumnWidths() {
		let raw = null;
		try {
			raw = Zotero.Prefs.get("extensions.zotero-tag-sort.overviewColumnWidths", true);
		}
		catch (e) {}
		let parts = [];
		if (typeof raw === "string") {
			parts = raw.split(",").map((part) => Number(part.trim()));
		}
		else if (Array.isArray(raw)) {
			parts = raw.map(Number);
		}
		if (parts.length === 3
				&& parts.every((value) => Number.isFinite(value) && value > 0)) {
			const total = parts.reduce((sum, value) => sum + value, 0);
			return parts.map((value) => value / total);
		}
		return [0.14, 0.64, 0.22];
	},

	saveOverviewColumnWidths(widths) {
		try {
			Zotero.Prefs.set(
				"extensions.zotero-tag-sort.overviewColumnWidths",
				widths.map((value) => (value * 100).toFixed(2)).join(","),
				true
			);
		}
		catch (e) {
			this.logError(e);
		}
	},

	isOverviewIndexWidthManual() {
		try {
			return !!Zotero.Prefs.get(
				"extensions.zotero-tag-sort.overviewIndexManualWidth",
				true
			);
		}
		catch (e) {
			return false;
		}
	},

	getOverviewIndexDigits(panel) {
		const state = panel.__zoteroTagSortState;
		let count = 1;
		if (state) {
			if (Number.isInteger(state.visibleRowCount)) count = state.visibleRowCount;
			else if (state.tags) count = state.tags.length;
		}
		return String(Math.max(1, count)).length;
	},

	getOverviewIndexAutoWidth(panel) {
		// Fit the widest index (same digit count as the total row count), its
		// cell padding, and a little breathing room. At 12px this gives 34,
		// 40, 48, 56... px for 1, 2, 3, 4... digit indices.
		return Math.max(34, 24 + this.getOverviewIndexDigits(panel) * 8);
	},

	updateOverviewIndexColumnWidth(panel) {
		const state = panel.__zoteroTagSortState;
		if (!state || !state.tables.length) return;
		const table = state.tables[0];
		const tableWidth = table.getBoundingClientRect().width;
		if (!tableWidth) return;
		const autoPx = this.getOverviewIndexAutoWidth(panel);
		state.indexAutoWidthPx = autoPx;
		const previous = state.columnWidths;
		const previousName = previous[1] > 0 ? previous[1] : 0.64;
		const previousCount = previous[2] > 0 ? previous[2] : 0.22;
		const restSum = previousName + previousCount;
		const autoFraction = Math.min(0.45, Math.max(0.04, autoPx / tableWidth));
		let indexFraction = autoFraction;
		if (state.manualIndexWidth) {
			indexFraction = previous[0] > 0 ? previous[0] : 0.14;
			// A manual width may be wider than the auto width, but never so
			// narrow that the index digits no longer fit.
			if (indexFraction < autoFraction) indexFraction = autoFraction;
		}
		const rest = 1 - indexFraction;
		state.columnWidths = [
			indexFraction,
			rest * previousName / restSum,
			rest * previousCount / restSum,
		];
		this.applyOverviewColumnWidths(panel);
	},

	applyOverviewColumnWidths(panel) {
		const state = panel.__zoteroTagSortState;
		if (!state || !state.colgroups) return;
		for (const colgroup of state.colgroups) {
			const cols = colgroup.children;
			for (let i = 0; i < cols.length && i < state.columnWidths.length; i++) {
				cols[i].style.width = (state.columnWidths[i] * 100).toFixed(4) + "%";
			}
		}
	},

	// Drag a header boundary just like Zotero's item list: adjust the two
	// adjacent columns while keeping the table's total width unchanged.
	startOverviewColumnResize(window, container, panel, boundaryIndex, ev) {
		if (ev.button !== 0) return;
		ev.preventDefault();
		ev.stopPropagation();
		const state = panel.__zoteroTagSortState;
		if (!state || state.closed) return;
		if (typeof state.resizeCleanup === "function") {
			state.resizeCleanup();
		}
		const headerRow = ev.currentTarget && ev.currentTarget.closest
			? ev.currentTarget.closest("tr")
			: null;
		const cells = headerRow
			? Array.from(headerRow.children)
			: Array.from(panel.querySelectorAll("thead tr:first-child th"));
		const widths = cells.map((cell) => cell.getBoundingClientRect().width);
		const total = widths.reduce((sum, value) => sum + value, 0);
		if (!total || widths.some((value) => !Number.isFinite(value) || value <= 0)) {
			return;
		}
		const start = widths.map((value) => value / total);
		const startX = ev.clientX;
		const a = boundaryIndex - 1;
		const b = boundaryIndex;
		const pairTotal = (start[a] + start[b]) * total;
		const minWidths = [this.getOverviewIndexAutoWidth(panel), 120, 72];
		const minA = minWidths[a];
		const minB = minWidths[b];
		if (pairTotal < minA + minB) return;

		const onMove = (moveEv) => {
			const dx = moveEv.clientX - startX;
			const aWidth = Math.max(minA, Math.min(pairTotal - minB, start[a] * total + dx));
			const bWidth = pairTotal - aWidth;
			const next = start.slice();
			next[a] = aWidth / total;
			next[b] = bWidth / total;
			state.columnWidths = next;
			if (a === 0) state.manualIndexWidth = true;
			this.applyOverviewColumnWidths(panel);
		};
		const onUp = () => {
			window.removeEventListener("mousemove", onMove, true);
			window.removeEventListener("mouseup", onUp, true);
			window.removeEventListener("blur", onUp, true);
			panel.classList.remove("zotero-tag-sort-all-resizing");
			state.resizeCleanup = null;
			this.saveOverviewColumnWidths(state.columnWidths);
			try {
				Zotero.Prefs.set(
					"extensions.zotero-tag-sort.overviewIndexManualWidth",
					!!state.manualIndexWidth,
					true
				);
			}
			catch (e) {
				this.logError(e);
			}
		};
		window.addEventListener("mousemove", onMove, true);
		window.addEventListener("mouseup", onUp, true);
		window.addEventListener("blur", onUp, true);
		state.resizeCleanup = onUp;
		panel.classList.add("zotero-tag-sort-all-resizing");
		state.columnWidths = start;
		this.applyOverviewColumnWidths(panel);
	},

	updateAllTagsSortHeaders(panel) {
		const state = panel.__zoteroTagSortState;
		if (!state) return;
		for (const button of panel.querySelectorAll(".zotero-tag-sort-all-sort")) {
			const key = button.getAttribute("data-sort");
			const active = key === state.sortKey;
			button.classList.toggle("active", active);
			button.setAttribute("aria-pressed", active ? "true" : "false");
			const arrow = button.querySelector(".zotero-tag-sort-all-arrow");
			if (arrow) {
				arrow.classList.toggle("ascending", active && state.sortDir === 1);
				arrow.classList.toggle("descending", active && state.sortDir === -1);
			}
		}
	},

	getTagSelectorInstance(window, container) {
		try {
			const pane = window.ZoteroPane || window.ZoteroPane_Local || null;
			if (container) {
				// Zotero 11 supports multiple library tabs in one window, each
				// with its own LibraryView and TagSelectorContainer instance.
				const views = pane && pane.libraryViews;
				if (Array.isArray(views)) {
					for (const view of views) {
						if (!view) continue;
						let matches = false;
						try {
							matches = typeof view.getElement === "function"
								&& view.getElement("zotero-tag-selector") === container;
						}
						catch (e) {}
						if (!matches && typeof view.querySelector === "function") {
							try {
								matches = view.querySelector(".zotero-tag-selector") === container;
							}
							catch (e) {}
						}
						if (matches && view.tagSelector) return view.tagSelector;
					}
				}
				// Zotero 7–10 has a single selector exposed on ZoteroPane.
				if (pane && pane.tagSelector && this.getSortBarSuffix(container) === "") {
					return pane.tagSelector;
				}
				return this.findContainerInstance(window, container);
			}
			let tagSelector = window.ZoteroPane && window.ZoteroPane.tagSelector;
			if (!tagSelector && window.ZoteroPane_Local) {
				tagSelector = window.ZoteroPane_Local.tagSelector;
			}
			if (!tagSelector) {
				tagSelector = this.findContainerInstance(window, null);
			}
			return tagSelector || null;
		}
		catch (e) {
			this.logError(e);
			return null;
		}
	},

	// Fallback: locate the tag-selector React component instance by walking the
	// fiber tree attached to a tag-selector DOM container. This does
	// not depend on window.ZoteroPane being available.
	findContainerInstance(window, container) {
		try {
			const doc = window.document;
			const rootEl = container || doc.getElementById("zotero-tag-selector");
			if (!rootEl) return null;
			for (const key of Object.keys(rootEl)) {
				if (key.indexOf("__reactContainer$") === 0 || key.indexOf("__reactFiber$") === 0) {
					const queue = [rootEl[key]];
					while (queue.length) {
						const f = queue.shift();
						if (!f) continue;
						const st = f.stateNode;
						if (st && typeof st === "object"
								&& typeof st.getTagSelection === "function"
								&& typeof st.forceUpdate === "function") {
							return st;
						}
						if (f.child) queue.push(f.child);
						if (f.sibling) queue.push(f.sibling);
					}
				}
			}
		}
		catch (e) {}
		return null;
	},

	// Directly force the virtualized Collection to re-read the size/position
	// getter. This works even when the tag selector is idle (no React
	// re-render), so the single-column layout can never stay stuck in the
	// native flow layout (tags squeezed side by side).
	forceLayoutRecompute(window, container) {
		try {
			const inst = this.getTagSelectorInstance(window, container);
			if (inst && inst.tagListRef && inst.tagListRef.current
					&& inst.tagListRef.current.collectionRef
					&& inst.tagListRef.current.collectionRef.current) {
				const coll = inst.tagListRef.current.collectionRef.current;
				if (typeof coll.recomputeCellSizesAndPositions === "function") {
					coll.recomputeCellSizesAndPositions();
					return true;
				}
			}
		}
		catch (e) {}
		return false;
	},

	applySort(window, container) {
		try {
			const containers = container ? [container] : this.getContainers(window);
			if (containers.length) {
				for (const item of containers) {
					const tagSelector = this.getTagSelectorInstance(window, item);
					if (tagSelector && typeof tagSelector.forceUpdate === "function") {
						tagSelector.forceUpdate();
					}
					this.forceLayoutRecompute(window, item);
				}
			}
			else {
				const tagSelector = this.getTagSelectorInstance(window);
				if (tagSelector && typeof tagSelector.forceUpdate === "function") {
					tagSelector.forceUpdate();
				}
				this.forceLayoutRecompute(window);
			}
		}
		catch (e) {
			this.logError(e);
		}
	},

	applySortSoon(window) {
		// Retry over a longer window: the tag-selector instance may still be
		// initializing when the plugin patches the classes.
		for (let i = 0; i < 20; i++) {
			this._schedule(window, () => {
				this.applySort(window);
			}, i * 500);
		}
	},
};
