/* Zotero Tag Sort - overview column count (auto 1-3 / manual 1-10), column widths, and dragging.
 * License: AGPL-3.0
 */

"use strict";

(function () {
	Object.assign(ZoteroTagSort, {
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
		if (!this.prefs.setColumnPreference(preference)) {
			this.logError(new Error("Failed to save overviewColumnCount"));
		}
		this.buildOverviewTables(panel);
		this.updateOverviewColumnsMenu(panel);
		this.updateOverviewIndexColumnWidth(panel);
		this.updateAllTagsSortHeaders(panel);
		this.renderAllTagsPanel(panel);
	},
	getOverviewColumnWidths() {
		return this.prefs.getColumnWidths();
	},
	saveOverviewColumnWidths(widths) {
		if (!this.prefs.saveColumnWidths(widths)) {
			this.logError(new Error("Failed to save overviewColumnWidths"));
		}
	},
	isOverviewIndexWidthManual() {
		return this.prefs.isIndexWidthManual();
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
			if (!this.prefs.setIndexWidthManual(!!state.manualIndexWidth)) {
				this.logError(new Error("Failed to save overviewIndexManualWidth"));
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
	});
})();
