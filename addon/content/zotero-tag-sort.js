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


	init({ id, version, rootURI }) {
		if (this.initialized) return;
		this.id = id;
		this.version = version;
		this.rootURI = rootURI;
		this.prefs = ZoteroTagSortPrefs;
		this.prefs.schemaVersion = this.PREF_SCHEMA_VERSION;
		this.compat = ZoteroTagSortCompat;
		this.initialized = true;
		this.migratePreferences();
		this.registerPrefObservers();
	},

	/* ---------------- preference storage ---------------- */


	// Upgrade prefs written by older versions into the current schema. The
	// version increments whenever an existing preference changes meaning or
	// needs new validation, so future upgrades can be applied step by step.


	refreshAllWindowChrome() {
		if (!this.prefs.isEnabled()) {
			// Fallback switch: return every window to the native tag selector
			// while the settings pane stays available to re-enable the plugin.
			this.removeFromAllWindows(true);
			this.unpatchAll();
			return;
		}
		for (const window of this.compat.getMainWindows()) {
			try {
				if (window.__zoteroTagSortActive && window.ZoteroTagSort === this) {
					this.injectSortBar(window);
				}
				else {
					this.addToWindow(window);
				}
			}
			catch (e) {
				this.logError(e);
			}
		}
	},

	onSortModePrefChanged() {
		for (const window of this.compat.getMainWindows()) {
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
		for (const window of this.compat.getMainWindows()) {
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

	// Read-only diagnostics shown in the settings pane. Kept defensive so a
	// future Zotero change cannot break the settings page while diagnosing it.
	getCompatDiagnostics() {
		const lines = [];
		try {
			const win = this.compat ? this.compat.getMainWindows()[0] : null;
			if (!win) {
				lines.push("Compat: no main window");
			}
			else {
				lines.push(this.compat.describe(win));
				lines.push("Tag selector containers: " + this.getContainers(win).length);
				const cls = this.getSortClass(win);
				const sortPatched = !!(cls && cls.prototype
					&& cls.prototype.__zoteroTagSortRenderPatched);
				lines.push("Patches: sort=" + (sortPatched ? "yes" : "no")
					+ ", layout classes=" + this._layoutPatches.length);
			}
		}
		catch (e) {
			lines.push("Compat: diagnostics error");
		}
		lines.push("Enabled: " + (this.prefs ? this.prefs.isEnabled() : "?"));
		return lines;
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
		for (const win of this.compat.getMainWindows()) {
			this.addToWindow(win);
		}
	},

	removeFromAllWindows(keepInstance) {
		for (const win of this.compat.getMainWindows()) {
			this.removeFromWindow(win, keepInstance);
		}
	},

	addToWindow(window) {
		try {
			const doc = window && window.document;
			if (!doc) return;
			// Keep the instance reachable from the window for diagnostics even
			// while the plugin is disabled; no UI is injected in that state.
			window.ZoteroTagSort = this;
			if (this.prefs && !this.prefs.isEnabled()) return;
			if (!this.getContainers(window).length) {
				// The document may not be ready yet — retry a few times.
				const n = (window.__zoteroTagSortAddAttempts || 0) + 1;
				window.__zoteroTagSortAddAttempts = n;
				if (n <= 20) {
					this._schedule(window, () => this.addToWindow(window), 300);
				}
				return;
			}
			delete window.__zoteroTagSortAddAttempts;
			window.__zoteroTagSortActive = true;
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
					const isSelector = this.compat.isTagSelectorNode(node);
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

	removeFromWindow(window, keepInstance) {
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
			for (const el of doc.querySelectorAll("[id^='zotero-tag-sort-all-columns-menu'], [id^='zotero-tag-sort-all-context-menu']")) {
				el.remove();
			}
			const stylesheet = doc.getElementById("zotero-tag-sort-stylesheet");
			if (stylesheet) stylesheet.remove();
			delete window.__zoteroTagSortAddAttempts;
			delete window.__zoteroTagSortActive;
			if (!keepInstance && window.ZoteroTagSort === this) {
				delete window.ZoteroTagSort;
			}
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


	isTagListClass(cls) {
		return !!(cls && cls.prototype
			&& typeof cls.prototype.render === "function"
			&& typeof cls.prototype.updatePositions === "function");
	},

	// Zotero 7–10 expose the tag-selector container as Zotero.TagSelector.
	// Zotero 11 makes that container private to tagSelectorContainer.js and only
	// exposes the presentational component through the window module loader.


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
			this.log("Tag selector class not found after retries.");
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

	// Return the tag-selector container matching a sort-bar suffix.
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
