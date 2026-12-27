/* Zotero Tag Sort - maximized tag overview: DOM, search, virtual-free table rendering, and lifecycle.
 * License: AGPL-3.0
 */

"use strict";

(function () {
	Object.assign(ZoteroTagSort, {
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
	createSearchIcon(doc) {
		const NS = "http://www.w3.org/2000/svg";
		const svg = doc.createElementNS(NS, "svg");
		svg.setAttribute("class", "zotero-tag-sort-all-search-icon");
		svg.setAttribute("viewBox", "0 0 24 24");
		svg.setAttribute("width", "14");
		svg.setAttribute("height", "14");
		svg.setAttribute("fill", "none");
		svg.setAttribute("stroke", "currentColor");
		svg.setAttribute("stroke-width", "2");
		svg.setAttribute("stroke-linecap", "round");
		svg.setAttribute("aria-hidden", "true");
		const lens = doc.createElementNS(NS, "circle");
		lens.setAttribute("cx", "11");
		lens.setAttribute("cy", "11");
		lens.setAttribute("r", "7");
		const handle = doc.createElementNS(NS, "path");
		handle.setAttribute("d", "m20 20-3.5-3.5");
		svg.appendChild(lens);
		svg.appendChild(handle);
		return svg;
	},

	ensureOverviewContextMenu(window, container, suffix) {
		const doc = window.document;
		const id = this.getElementId("zotero-tag-sort-all-context-menu", suffix);
		let menu = doc.getElementById(id);
		if (menu) return menu;
		menu = doc.createXULElement("menupopup");
		menu.id = id;
		menu.className = "zotero-tag-sort-all-context-menu";
		menu.setAttribute("position", "after_end");
		const addItem = (action, key, opts = {}) => {
			const item = doc.createXULElement("menuitem");
			item.id = this.getElementId("zotero-tag-sort-all-context-" + action, suffix);
			item.setAttribute("data-action", action);
			item.setAttribute("label", this.t(key));
			if (opts.type) item.setAttribute("type", opts.type);
			if (opts.hidden) item.setAttribute("hidden", "true");
			menu.appendChild(item);
			return item;
		};
		addItem("color", "contextColor");
		addItem("rename", "contextRename");
		addItem("split", "contextSplit");
		addItem("delete", "contextDelete");
		addItem("deleteSelected", "contextDeleteSelected", { hidden: true });
		menu.appendChild(doc.createXULElement("menuseparator"));
		addItem("showAutomatic", "contextShowAutomatic", { type: "checkbox" });
		addItem("deleteAutomatic", "contextDeleteAutomatic");
		menu.addEventListener("command", (ev) => {
			const item = ev.target && ev.target.closest
				? ev.target.closest("menuitem")
				: null;
			const ctx = menu.__zoteroTagSortContext;
			if (!item || !ctx) return;
			const action = item.getAttribute("data-action");
			if (!action) return;
			this.executeOverviewTagAction(
				ctx.window,
				ctx.container,
				ctx.panel,
				action,
				ctx.tagName
			);
		});
		const popupset = doc.querySelector("popupset") || doc.documentElement;
		popupset.appendChild(menu);
		return menu;
	},

	openOverviewContextMenu(window, container, panel, tagName, anchor) {
		if (!tagName) return;
		const suffix = this.getSortBarSuffix(container);
		const menu = this.ensureOverviewContextMenu(window, container, suffix);
		if (!menu) return;
		const selected = this.getOverviewSelectedTags(window, container);
		menu.__zoteroTagSortContext = { window, container, panel, tagName };
		const deleteItem = menu.querySelector('menuitem[data-action="delete"]');
		if (deleteItem) {
			deleteItem.setAttribute("label",
				this.t("contextDelete").replace("{name}", tagName));
		}
		const batchItem = menu.querySelector('menuitem[data-action="deleteSelected"]');
		if (batchItem) {
			const showBatch = selected.has(tagName) && selected.size > 1;
			batchItem.setAttribute("label",
				this.t("contextDeleteSelected").replace("{count}", String(selected.size)));
			if (showBatch) batchItem.removeAttribute("hidden");
			else batchItem.setAttribute("hidden", "true");
		}
		const autoItem = menu.querySelector('menuitem[data-action="showAutomatic"]');
		if (autoItem) {
			if (this.compat.isShowAutomaticTags()) autoItem.setAttribute("checked", "true");
			else autoItem.removeAttribute("checked");
		}
		try {
			menu.openPopup(anchor, "after_end", 0, 0, false, true);
		}
		catch (e) {
			this.logError(e);
		}
	},

	confirmDeleteTags(window, names) {
		const title = this.t("deleteConfirmTitle");
		const message = names.length === 1
			? this.t("deleteConfirmSingle").replace("{name}", names[0])
			: this.t("deleteConfirmBatch").replace("{count}", String(names.length));
		try {
			return Services.prompt.confirm(window, title, message);
		}
		catch (e) {
			return false;
		}
	},

	// Delete tags without asking for confirmation (the menu handler confirms
	// first; tests and programmatic callers use this directly).
	async deleteOverviewTags(window, container, panel, tagNames) {
		const names = Array.from(new Set(tagNames || []));
		if (!names.length) return false;
		await this.compat.deleteTags(window, container, names);
		if (panel) await this.loadAllTagsPanel(window, container, panel);
		this.updateDeselectButton(window, container);
		return true;
	},

	async executeOverviewTagAction(window, container, panel, action, tagName) {
		if (!panel) return false;
		if (action === "showAutomatic") {
			const next = !this.compat.isShowAutomaticTags();
			this.compat.setShowAutomaticTags(window, container, next);
			await this.loadAllTagsPanel(window, container, panel);
			return true;
		}
		if (action === "deleteAutomatic") {
			const ok = await this.compat.deleteAutomaticTags(window, container);
			if (ok) {
				await this.loadAllTagsPanel(window, container, panel);
				this.updateDeselectButton(window, container);
			}
			return ok;
		}
		if (action === "delete" || action === "deleteSelected") {
			let names;
			if (action === "delete") {
				names = [tagName];
			}
			else {
				names = Array.from(this.getOverviewSelectedTags(window, container));
				if (!names.includes(tagName)) return false;
			}
			if (!names.length) return false;
			if (!this.confirmDeleteTags(window, names)) return false;
			return this.deleteOverviewTags(window, container, panel, names);
		}
		if (action === "rename") {
			return this.openRenameDialog(window, container, panel, tagName);
		}
		if (action === "color" || action === "split") {
			const ok = await this.compat.runTagAction(window, container, tagName, action);
			await this.loadAllTagsPanel(window, container, panel);
			this.updateDeselectButton(window, container);
			return ok;
		}
		return false;
	},

	openRenameDialog(window, container, panel, tagName) {
		if (!panel || !tagName) return false;
		const doc = window.document;
		const existing = panel.querySelector(".zotero-tag-sort-rename-overlay");
		if (existing) existing.remove();
		const suffix = this.getSortBarSuffix(container);
		const titleId = this.getElementId("zotero-tag-sort-rename-title", suffix);
		const inputId = this.getElementId("zotero-tag-sort-rename-input", suffix);
		const hintId = this.getElementId("zotero-tag-sort-rename-hint", suffix);
		const errorId = this.getElementId("zotero-tag-sort-rename-error", suffix);
		const previousFocus = doc.activeElement;
		const rows = Array.from(panel.querySelectorAll(".zotero-tag-sort-all-row"));
		const originRow = rows.find((row) => row.__zoteroTagSortName === tagName) || null;

		const overlay = doc.createElement("div");
		overlay.className = "zotero-tag-sort-rename-overlay";
		const dialog = doc.createElement("div");
		dialog.className = "zotero-tag-sort-rename-dialog";
		dialog.setAttribute("role", "dialog");
		dialog.setAttribute("aria-modal", "true");
		dialog.setAttribute("aria-labelledby", titleId);

		const header = doc.createElement("div");
		header.className = "zotero-tag-sort-rename-header";
		const heading = doc.createElement("div");
		heading.className = "zotero-tag-sort-rename-heading";
		const iconWrap = doc.createElement("span");
		iconWrap.className = "zotero-tag-sort-rename-icon";
		iconWrap.setAttribute("aria-hidden", "true");
		const NS = "http://www.w3.org/2000/svg";
		const icon = doc.createElementNS(NS, "svg");
		icon.setAttribute("viewBox", "0 0 24 24");
		icon.setAttribute("width", "15");
		icon.setAttribute("height", "15");
		icon.setAttribute("fill", "none");
		icon.setAttribute("stroke", "currentColor");
		icon.setAttribute("stroke-width", "2");
		icon.setAttribute("stroke-linecap", "round");
		icon.setAttribute("stroke-linejoin", "round");
		const pencilBody = doc.createElementNS(NS, "path");
		pencilBody.setAttribute("d", "M12 20h9");
		const pencilTip = doc.createElementNS(NS, "path");
		pencilTip.setAttribute("d", "M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z");
		icon.appendChild(pencilBody);
		icon.appendChild(pencilTip);
		iconWrap.appendChild(icon);
		const title = doc.createElement("div");
		title.id = titleId;
		title.className = "zotero-tag-sort-rename-title";
		title.textContent = this.t("renameDialogTitle");
		heading.appendChild(iconWrap);
		heading.appendChild(title);
		const closeButton = doc.createElement("button");
		closeButton.type = "button";
		closeButton.className = "zotero-tag-sort-rename-x";
		closeButton.setAttribute("aria-label", this.t("renameDialogClose"));
		closeButton.title = this.t("renameDialogClose");
		closeButton.textContent = "✕";
		header.appendChild(heading);
		header.appendChild(closeButton);

		const body = doc.createElement("div");
		body.className = "zotero-tag-sort-rename-body";
		const label = doc.createElement("label");
		label.className = "zotero-tag-sort-rename-label";
		label.setAttribute("for", inputId);
		label.textContent = this.t("renameDialogLabel");
		const input = doc.createElement("input");
		input.type = "text";
		input.id = inputId;
		input.className = "zotero-tag-sort-rename-input";
		input.value = tagName;
		input.autocomplete = "off";
		input.spellcheck = false;
		input.setAttribute("aria-describedby", hintId);
		const hint = doc.createElement("p");
		hint.id = hintId;
		hint.className = "zotero-tag-sort-rename-hint";
		hint.textContent = this.t("renameDialogHint");
		const error = doc.createElement("p");
		error.id = errorId;
		error.className = "zotero-tag-sort-rename-error";
		error.setAttribute("role", "alert");
		error.hidden = true;
		body.appendChild(label);
		body.appendChild(input);
		body.appendChild(hint);
		body.appendChild(error);

		const footer = doc.createElement("div");
		footer.className = "zotero-tag-sort-rename-footer";
		const cancelButton = doc.createElement("button");
		cancelButton.type = "button";
		cancelButton.className = "zotero-tag-sort-rename-button zotero-tag-sort-rename-cancel";
		cancelButton.textContent = this.t("renameDialogCancel");
		const confirmButton = doc.createElement("button");
		confirmButton.type = "button";
		confirmButton.className = "zotero-tag-sort-rename-button zotero-tag-sort-rename-confirm";
		confirmButton.textContent = this.t("renameDialogConfirm");
		footer.appendChild(cancelButton);
		footer.appendChild(confirmButton);
		dialog.appendChild(header);
		dialog.appendChild(body);
		dialog.appendChild(footer);
		overlay.appendChild(dialog);
		panel.appendChild(overlay);

		const focusRow = (name) => {
			try {
				const row = [...panel.querySelectorAll(".zotero-tag-sort-all-row")]
					.find((tr) => tr.__zoteroTagSortName === name);
				if (row) {
					row.focus();
					return;
				}
				if (originRow && originRow.isConnected) {
					originRow.focus();
					return;
				}
				if (previousFocus && previousFocus.isConnected) previousFocus.focus();
				else panel.focus();
			}
			catch (e) {}
		};
		let closed = false;
		const close = (name) => {
			if (closed) return;
			closed = true;
			overlay.remove();
			focusRow(name);
		};
		const clearError = () => {
			error.hidden = true;
			error.textContent = "";
			input.removeAttribute("aria-invalid");
		};
		const showError = (message) => {
			error.textContent = message;
			error.hidden = false;
			input.setAttribute("aria-invalid", "true");
		};
		const setBusy = (busy) => {
			input.disabled = busy;
			cancelButton.disabled = busy;
			closeButton.disabled = busy;
			confirmButton.disabled = busy;
			confirmButton.textContent = busy
				? this.t("renameDialogSaving")
				: this.t("renameDialogConfirm");
			overlay.classList.toggle("zotero-tag-sort-rename-busy", busy);
		};
		const submit = async () => {
			if (overlay.__submitting) return;
			const value = input.value.trim();
			if (!value) {
				showError(this.t("renameDialogEmpty"));
				input.focus();
				return;
			}
			if (value === tagName) {
				close(tagName);
				return;
			}
			overlay.__submitting = true;
			clearError();
			setBusy(true);
			let ok = false;
			try {
				ok = await this.compat.renameTag(window, container, tagName, value);
			}
			catch (e) {
				this.logError(e);
			}
			if (!ok) {
				overlay.__submitting = false;
				setBusy(false);
				showError(this.t("renameDialogError"));
				input.focus();
				return;
			}
			overlay.__submitting = false;
			close(value);
			try {
				await this.loadAllTagsPanel(window, container, panel);
				this.updateDeselectButton(window, container);
			}
			catch (e) {
				this.logError(e);
			}
			focusRow(value);
		};

		overlay.addEventListener("mousedown", (ev) => {
			if (ev.target === overlay) {
				ev.preventDefault();
				close(tagName);
			}
		});
		closeButton.addEventListener("click", () => close(tagName));
		cancelButton.addEventListener("click", () => close(tagName));
		confirmButton.addEventListener("click", submit);
		input.addEventListener("keydown", (ev) => {
			if (ev.isComposing || ev.keyCode === 229) return;
			if (ev.key === "Enter") {
				ev.preventDefault();
				ev.stopPropagation();
				submit();
			}
		});
		dialog.addEventListener("keydown", (ev) => {
			if (ev.key === "Escape") {
				ev.preventDefault();
				ev.stopPropagation();
				close(tagName);
				return;
			}
			if (ev.key === "Tab") {
				const focusables = [input, cancelButton, confirmButton, closeButton]
					.filter((el) => !el.disabled);
				const index = focusables.indexOf(doc.activeElement);
				if (index === -1) {
					ev.preventDefault();
					focusables[0].focus();
				}
				else if (ev.shiftKey && index === 0) {
					ev.preventDefault();
					focusables[focusables.length - 1].focus();
				}
				else if (!ev.shiftKey && index === focusables.length - 1) {
					ev.preventDefault();
					focusables[0].focus();
				}
			}
			// Keep the overview's own Escape / row shortcuts from firing while
			// the dialog is open.
			ev.stopPropagation();
		});
		// Stop row/tooltip handlers from seeing events inside the dialog.
		overlay.addEventListener("click", (ev) => ev.stopPropagation());
		try {
			input.focus();
			input.select();
		}
		catch (e) {}
		return true;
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
		const headerRight = doc.createElement("div");
		headerRight.className = "zotero-tag-sort-all-header-right";
		header.appendChild(actions);
		header.appendChild(countBox);
		header.appendChild(headerRight);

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
		// Search sits immediately to the left of the Close button on the same line;
		// the magnifier icon lives inside the input box on the left.
		const searchBox = doc.createElement("div");
		searchBox.className = "zotero-tag-sort-all-search-box";
		searchBox.appendChild(this.createSearchIcon(doc));
		searchBox.appendChild(searchInput);
		headerRight.appendChild(searchBox);
		headerRight.appendChild(close);

		const wrapper = doc.createElement("div");
		wrapper.className = "zotero-tag-sort-all-table-wrap";
		const tooltip = doc.createElement("div");
		tooltip.className = "zotero-tag-sort-all-tooltip";
		tooltip.setAttribute("role", "tooltip");
		tooltip.hidden = true;
		panel.appendChild(header);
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
		wrapper.addEventListener("contextmenu", (ev) => {
			const row = ev.target && ev.target.closest
				? ev.target.closest(".zotero-tag-sort-all-row")
				: null;
			if (!row || !row.__zoteroTagSortName) return;
			ev.preventDefault();
			ev.stopPropagation();
			this.openOverviewContextMenu(
				window,
				container,
				panel,
				row.__zoteroTagSortName,
				row
			);
		});
		wrapper.addEventListener("keydown", (ev) => {
			const row = ev.target && ev.target.closest
				? ev.target.closest(".zotero-tag-sort-all-row")
				: null;
			if (!row || !row.__zoteroTagSortName) return;
			// The context-menu key (or Shift+F10) opens the tag actions menu.
			if (ev.key === "ContextMenu" || (ev.shiftKey && ev.key === "F10")) {
				ev.preventDefault();
				ev.stopPropagation();
				this.openOverviewContextMenu(
					window,
					container,
					panel,
					row.__zoteroTagSortName,
					row
				);
				return;
			}
			// Arrow keys / Home / End move focus between visible rows without
			// changing the selection; Enter/Space still toggles selection.
			if (ev.key === "ArrowDown" || ev.key === "ArrowUp"
					|| ev.key === "Home" || ev.key === "End") {
				const allRows = Array.from(panel.querySelectorAll(".zotero-tag-sort-all-row"));
				const index = allRows.indexOf(row);
				if (index === -1) return;
				let nextIndex = index;
				if (ev.key === "ArrowDown") nextIndex = Math.min(allRows.length - 1, index + 1);
				else if (ev.key === "ArrowUp") nextIndex = Math.max(0, index - 1);
				else if (ev.key === "Home") nextIndex = 0;
				else nextIndex = allRows.length - 1;
				ev.preventDefault();
				ev.stopPropagation();
				allRows[nextIndex].focus();
				return;
			}
			if (ev.key !== "Enter" && ev.key !== " ") return;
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
			contextMenu: this.ensureOverviewContextMenu(window, container, suffix),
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
				if (state.contextMenu) {
					try {
						state.contextMenu.hidePopup();
					}
					catch (e) {}
					state.contextMenu.remove();
					state.contextMenu = null;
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
	async loadAllTagsPanel(window, container, panel) {
		const state = panel.__zoteroTagSortState;
		if (!state) return;
		try {
			let tags = await this.fetchAllTagCounts(window, container);
			if (!panel.parentNode || state.closed) return;
			if (!this.compat.isShowAutomaticTags()) {
				tags = tags.filter((row) => !row.automaticOnly);
			}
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
			const nameWrap = doc.createElement("div");
			nameWrap.className = "zotero-tag-sort-all-name-wrap";
			if (row.color) {
				const colorDot = doc.createElement("span");
				colorDot.className = "zotero-tag-sort-all-color";
				colorDot.style.backgroundColor = row.color;
				colorDot.setAttribute("aria-hidden", "true");
				nameWrap.appendChild(colorDot);
			}
			const nameText = doc.createElement("span");
			nameText.className = "zotero-tag-sort-all-tag-name";
			nameText.textContent = row.name;
			nameWrap.appendChild(nameText);
			nameCell.appendChild(nameWrap);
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
	});
})();
