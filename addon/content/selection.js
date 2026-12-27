/* Zotero Tag Sort - selection synchronization between the native tag selector and overview rows.
 * License: AGPL-3.0
 */

"use strict";

(function () {
	Object.assign(ZoteroTagSort, {
	deselectAll(window, suffix) {
		try {
			const container = this.getContainerBySuffix(window, suffix);
			this.compat.deselectAll(window, container);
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
			btn.disabled = this.compat.getSelectedTags(window, container).size === 0;
		}
		catch (e) {}
	},
	getOverviewSelectedTags(window, container) {
		return this.compat.getSelectedTags(window, container);
	},
	getOverviewFilteredItemCount(window, container) {
		return this.compat.getFilteredItemCount(window, container);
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
		if (!this.compat.toggleTagSelection(window, container, tagName)) {
			this.logError(new Error("Could not toggle tag selection"));
			return;
		}
		this.updateDeselectButton(window, container);
		this.updateOverviewSelection(window, panel);
	},
	});
})();
