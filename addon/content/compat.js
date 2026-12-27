/* Zotero Tag Sort - Zotero compatibility layer.
 *
 * Everything that depends on Zotero's internal DOM, tag-selector instances,
 * module loader paths, React fiber internals, or the tags SQL schema lives
 * here. When a new Zotero version changes those internals, only this file
 * should need updating.
 *
 * License: AGPL-3.0
 */

"use strict";

var ZoteroTagSortCompat = {
	getMainWindows() {
		try {
			return Zotero.getMainWindows().filter((win) => win && win.ZoteroPane);
		}
		catch (e) {
			return [];
		}
	},

	getZoteroPane(window) {
		try {
			return (window && (window.ZoteroPane || window.ZoteroPane_Local)) || null;
		}
		catch (e) {
			return null;
		}
	},

	getLibraryViews(window) {
		try {
			const pane = this.getZoteroPane(window);
			const views = pane && pane.libraryViews;
			return Array.isArray(views) ? views : [];
		}
		catch (e) {
			return [];
		}
	},

	// Zotero 7–10 only gives the primary container an id; Zotero 11 adds
	// the class and uses suffixed ids for additional library tabs.
	getContainers(window) {
		try {
			const doc = window && window.document;
			if (!doc) return [];
			return Array.from(doc.querySelectorAll(
				"#zotero-tag-selector, .zotero-tag-selector"
			));
		}
		catch (e) {
			return [];
		}
	},

	// True when a newly inserted DOM node is (or contains) a tag-selector
	// container. Used by the document observer for library tabs created later.
	isTagSelectorNode(node) {
		try {
			return !!node && ((node.matches
					&& node.matches("#zotero-tag-selector, .zotero-tag-selector"))
				|| (node.querySelector
					&& !!node.querySelector("#zotero-tag-selector, .zotero-tag-selector")));
		}
		catch (e) {
			return false;
		}
	},

	// The primary library tab uses "zotero-tag-selector"; additional Zotero 11
	// library tabs use "zotero-tag-selector-<tabID>". Keep the primary IDs
	// unchanged and suffix every other instance so the document stays unique.
	getContainerSuffix(container) {
		const id = container && container.id || "";
		if (id === "zotero-tag-selector") return "";
		if (id.indexOf("zotero-tag-selector-") === 0) {
			return id.slice("zotero-tag-selector".length);
		}
		return "";
	},

	getLibraryView(window, container) {
		try {
			const pane = this.getZoteroPane(window);
			if (!pane) return null;
			if (!container) return pane.libraryView || null;
			for (const view of this.getLibraryViews(window)) {
				if (!view || typeof view.getElement !== "function") continue;
				try {
					if (view.getElement("zotero-tag-selector") === container) return view;
				}
				catch (e) {}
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

	getTagSelectorInstance(window, container) {
		try {
			const pane = this.getZoteroPane(window);
			if (container) {
				// Zotero 11 supports multiple library tabs in one window, each
				// with its own LibraryView and TagSelectorContainer instance.
				for (const view of this.getLibraryViews(window)) {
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
				// Zotero 7–10 has a single selector exposed on ZoteroPane.
				if (pane && pane.tagSelector
						&& this.getContainerSuffix(container) === "") {
					return pane.tagSelector;
				}
				return this.findContainerInstance(window, container);
			}
			let tagSelector = pane && pane.tagSelector;
			if (!tagSelector) {
				tagSelector = this.findContainerInstance(window, null);
			}
			return tagSelector || null;
		}
		catch (e) {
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
	// getter, so the single-column layout cannot stay stuck in the native flow
	// layout after the plugin loads.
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

	getTagSelection(window, container) {
		const selected = new Set();
		try {
			const tagSelector = this.getTagSelectorInstance(window, container);
			if (tagSelector) {
				if (typeof tagSelector.getTagSelection === "function") {
					const current = tagSelector.getTagSelection();
					if (current && typeof current.forEach === "function") {
						current.forEach((name) => selected.add(name));
					}
					else if (Array.isArray(current)) {
						current.forEach((name) => selected.add(name));
					}
				}
				else if (tagSelector.selectedTags instanceof Set) {
					tagSelector.selectedTags.forEach((name) => selected.add(name));
				}
			}
		}
		catch (e) {}
		return selected;
	},

	getSelectedTags(window, container) {
		return this.getTagSelection(window, container);
	},

	toggleTagSelection(window, container, tagName) {
		const tagSelector = this.getTagSelectorInstance(window, container);
		if (!tagSelector) return false;
		try {
			if (typeof tagSelector.handleTagSelected === "function") {
				tagSelector.handleTagSelected(tagName);
			}
			else if (typeof tagSelector.setTagSelection === "function") {
				const selected = this.getTagSelection(window, container);
				if (selected.has(tagName)) selected.delete(tagName);
				else selected.add(tagName);
				tagSelector.setTagSelection(selected);
				if (tagSelector.props
						&& typeof tagSelector.props.onSelection === "function") {
					tagSelector.props.onSelection(selected);
				}
			}
			else {
				return false;
			}
		}
		catch (e) {
			return false;
		}
		return true;
	},

	deselectAll(window, container) {
		try {
			const tagSelector = this.getTagSelectorInstance(window, container);
			if (tagSelector && typeof tagSelector.deselectAll === "function") {
				tagSelector.deselectAll();
			}
		}
		catch (e) {}
	},

	getFilteredItemCount(window, container) {
		try {
			const view = this.getLibraryView(window, container);
			let itemsView = view && view.itemsView;
			if (!itemsView) {
				const pane = this.getZoteroPane(window);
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

	getTagLibraryIDs(window, container) {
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
				const pane = this.getZoteroPane(window);
				const id = pane && pane.getSelectedLibraryID
					? pane.getSelectedLibraryID()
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

	// “文献数量” counts bibliographic items only: notes, attachments, and
	// annotations are excluded, as are entries in the Zotero trash. The tags
	// table name, itemTags join, itemTypeID column, and deletedItems table are
	// Zotero internals and therefore live in this layer.
	async fetchTagCounts(window, container) {
		const libraryIDs = this.getTagLibraryIDs(window, container);
		const counts = new Map();
		const excludedTypeIDs = [];
		for (const typeName of ["note", "attachment", "annotation"]) {
			try {
				const id = Zotero.ItemTypes.getID(typeName);
				if (Number.isInteger(id) && id > 0) excludedTypeIDs.push(id);
			}
			catch (e) {}
		}
		let sql = "SELECT t.name AS name, COUNT(DISTINCT it.itemID) AS numItems, "
			+ "MAX(CASE WHEN it.type = 0 THEN 1 ELSE 0 END) AS hasManual "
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
			let colorMap = null;
			try {
				colorMap = Zotero.Tags.getColors(libraryID);
			}
			catch (e) {}
			for (const row of rows || []) {
				const name = row.name;
				if (!counts.has(name)) {
					counts.set(name, {
						name,
						count: 0,
						// true when every itemTags row for this tag is automatic
						automaticOnly: true,
						color: null,
					});
				}
				const entry = counts.get(name);
				entry.count += Number(row.numItems) || 0;
				if (Number(row.hasManual)) entry.automaticOnly = false;
				if (colorMap && colorMap.has(name)) {
					const colorData = colorMap.get(name);
					if (colorData && colorData.color && !entry.color) {
						entry.color = colorData.color;
					}
				}
			}
		}
		return Array.from(counts.values());
	},

	isShowAutomaticTags() {
		try {
			const value = Zotero.Prefs.get("tagSelector.showAutomatic");
			return value === undefined || value === null ? true : !!value;
		}
		catch (e) {
			return true;
		}
	},

	// Toggle automatic-tag visibility for every tag selector in the window so
	// the sidebar and the maximized overview stay in sync.
	setShowAutomaticTags(window, container, value) {
		let updated = false;
		for (const el of this.getContainers(window)) {
			const inst = this.getTagSelectorInstance(window, el);
			if (inst && typeof inst.toggleShowAutomatic === "function") {
				try {
					inst.toggleShowAutomatic(!!value);
					updated = true;
				}
				catch (e) {}
			}
		}
		if (!updated) {
			try {
				Zotero.Prefs.set("tagSelector.showAutomatic", !!value);
			}
			catch (e) {}
		}
	},

	// Rename a tag in every library in scope. Zotero.Tags.rename() moves item
	// associations and colors; color-only tags are handled separately.
	async renameTag(window, container, oldName, newName) {
		const from = String(oldName || "").trim();
		const to = String(newName || "").trim();
		if (!from || !to || from === to) return false;
		const libraryIDs = this.getTagLibraryIDs(window, container);
		const inst = this.getTagSelectorInstance(window, container);
		for (const libraryID of libraryIDs) {
			let tagID = null;
			try {
				tagID = Zotero.Tags.getID(from);
			}
			catch (e) {}
			if (tagID) {
				try {
					await Zotero.Tags.rename(libraryID, from, to);
				}
				catch (e) {}
			}
			else {
				try {
					const colorData = Zotero.Tags.getColor(libraryID, from);
					if (colorData) {
						await Zotero.Tags.setColor(libraryID, from, false);
						await Zotero.Tags.setColor(libraryID, to, colorData.color);
					}
				}
				catch (e) {}
			}
		}
		if (inst && inst.selectedTags && typeof inst.selectedTags.has === "function"
				&& inst.selectedTags.has(from)) {
			inst.selectedTags.delete(from);
			inst.selectedTags.add(to);
			if (inst.props && typeof inst.props.onSelection === "function") {
				try {
					inst.props.onSelection(inst.selectedTags);
				}
				catch (e) {}
			}
		}
		return true;
	},

	// Run one of the native tag-selector dialogs (assign color, rename, split,
	// delete) for a tag picked in the overview. The native implementation reads
	// the target tag from `instance.contextTag == { name }`.
	async runTagAction(window, container, tagName, action) {
		const inst = this.getTagSelectorInstance(window, container);
		if (!inst) return false;
		const methodNames = {
			color: "openColorPickerWindow",
			rename: "openRenamePrompt",
			split: "openTagSplitterWindow",
			delete: "openDeletePrompt",
		};
		const method = methodNames[action];
		if (!method || typeof inst[method] !== "function") return false;
		const previous = inst.contextTag;
		inst.contextTag = { name: tagName };
		try {
			await inst[method]();
			return true;
		}
		catch (e) {
			return false;
		}
		finally {
			if (previous === undefined) delete inst.contextTag;
			else inst.contextTag = previous;
		}
	},

	// Delete one or more tags from every library in scope (used for batch
	// deletion). Automatic tags are regular entries in itemTags and are
	// removed the same way as manual tags.
	async deleteTags(window, container, tagNames) {
		const names = Array.from(new Set(tagNames || []));
		const libraryIDs = this.getTagLibraryIDs(window, container);
		const inst = this.getTagSelectorInstance(window, container);
		for (const name of names) {
			let tagID = null;
			try {
				tagID = Zotero.Tags.getID(name);
			}
			catch (e) {}
			for (const libraryID of libraryIDs) {
				if (tagID) {
					try {
						await Zotero.Tags.removeFromLibrary(libraryID, tagID);
					}
					catch (e) {}
				}
				try {
					if (Zotero.Tags.getColors(libraryID).has(name)) {
						await Zotero.Tags.setColor(libraryID, name, false);
					}
				}
				catch (e) {}
			}
		}
		if (inst && inst.selectedTags && typeof inst.selectedTags.delete === "function") {
			let changed = false;
			for (const name of names) {
				if (inst.selectedTags.delete(name)) changed = true;
			}
			if (changed && inst.props && typeof inst.props.onSelection === "function") {
				try {
					inst.props.onSelection(inst.selectedTags);
				}
				catch (e) {}
			}
		}
		return true;
	},

	// Delete every automatic tag in the current library using Zotero's own
	// confirmation flow (and progress UI). The overview reloads afterwards.
	async deleteAutomaticTags(window, container) {
		const inst = this.getTagSelectorInstance(window, container);
		if (inst && typeof inst.deleteAutomatic === "function") {
			try {
				await inst.deleteAutomatic();
				return true;
			}
			catch (e) {
				return false;
			}
		}
		return false;
	},

	getRequire(window) {
		try {
			if (window.require) return window.require;
		}
		catch (e) {}
		try {
			if (window.wrappedJSObject && window.wrappedJSObject.require) {
				return window.wrappedJSObject.require;
			}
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

	getTagListClass(window, isTagListClass) {
		const req = this.getRequire(window);
		if (!req) return null;
		for (const id of [
			"components/tagSelector/tagSelectorList.js",
			"components/tagSelector/tagSelectorList",
		]) {
			try {
				const mod = req(id);
				const cls = mod && mod.default ? mod.default : mod;
				if (isTagListClass(cls)) return cls;
			}
			catch (e) {}
		}
		return null;
	},

	describe(window) {
		const parts = [];
		try {
			parts.push("Zotero " + (Zotero.version || "?"));
		}
		catch (e) {}
		parts.push("module loader " + (this.getRequire(window) ? "ok" : "missing"));
		let containerClass = "module";
		try {
			if (window && window.Zotero && window.Zotero.TagSelector) {
				containerClass = "Zotero.TagSelector";
			}
		}
		catch (e) {}
		parts.push("tag selector via " + containerClass);
		parts.push("library views " + Math.max(1, this.getLibraryViews(window).length));
		return "Compat: " + parts.join(", ");
	},
};

// Thin facade methods on the plugin object. Everything else in the plugin calls
// these instead of touching Zotero's internals directly.
Object.assign(ZoteroTagSort, {
	getContainers(window) {
		return this.compat.getContainers(window);
	},
	getSortBarSuffix(container) {
		return this.compat.getContainerSuffix(container);
	},
	resolveModule(window, ids) {
		return this.compat.resolveModule(window, ids);
	},
	getSortClass(window) {
		return this.compat.getSortClass(window);
	},
	getTagListClass(window) {
		return this.compat.getTagListClass(window, (cls) => this.isTagListClass(cls));
	},
	getRequire(window) {
		return this.compat.getRequire(window);
	},
	getReact(window) {
		return this.compat.getReact(window);
	},
	getLibraryView(window, container) {
		return this.compat.getLibraryView(window, container);
	},
	getItemListPane(window, container) {
		return this.compat.getItemListPane(window, container);
	},
	getTagSelectorInstance(window, container) {
		return this.compat.getTagSelectorInstance(window, container);
	},
	findContainerInstance(window, container) {
		return this.compat.findContainerInstance(window, container);
	},
	forceLayoutRecompute(window, container) {
		return this.compat.forceLayoutRecompute(window, container);
	},
	getAllTagLibraryIDs(window, container) {
		return this.compat.getTagLibraryIDs(window, container);
	},
	async fetchAllTagCounts(window, container) {
		return this.compat.fetchTagCounts(window, container);
	},
});
