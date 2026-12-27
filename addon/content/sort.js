/* Zotero Tag Sort - sorting state, comparators, sort menu, and overview column sorting.
 * Loaded after the core object; methods are mixed in via Object.assign.
 * License: AGPL-3.0
 */

"use strict";

(function () {
	Object.assign(ZoteroTagSort, {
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
	sortTags(tags, mode) {
		if (!tags || tags.length < 2) return tags;
		const arr = tags.slice();
		arr.sort(this._comparator(mode, (t) => t.name));
		return arr;
	},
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
	});
})();
