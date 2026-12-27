/* Zotero Tag Sort - preference storage, schema versioning, and migration.
 *
 * All reads/writes of extensions.zotero-tag-sort.* prefs go through
 * ZoteroTagSortPrefs so validation and defaults live in one place.
 *
 * License: AGPL-3.0
 */

"use strict";

var ZoteroTagSortPrefs = {
	prefix: "extensions.zotero-tag-sort.",
	// Keep in sync with ZoteroTagSort.PREF_SCHEMA_VERSION.
	schemaVersion: 2,
	defaultWidths: [0.14, 0.64, 0.22],

	get(name, fallback) {
		try {
			const value = Zotero.Prefs.get(this.prefix + name, true);
			return value === undefined || value === null ? fallback : value;
		}
		catch (e) {
			return fallback;
		}
	},

	set(name, value) {
		try {
			Zotero.Prefs.set(this.prefix + name, value, true);
			return true;
		}
		catch (e) {
			return false;
		}
	},

	getBoolean(name, fallback) {
		const value = this.get(name, fallback);
		if (value === undefined || value === null) return fallback;
		return !!value;
	},

	isEnabled() {
		return this.getBoolean("enabled", true);
	},

	isTableLayoutEnabled() {
		return this.getBoolean("enableTableLayout", true);
	},

	isButtonVisible(kind) {
		if (kind === "sort") return this.getBoolean("showSortButton", true);
		if (kind === "clear") return this.getBoolean("showClearButton", true);
		if (kind === "showAll") return this.getBoolean("showShowAllButton", true);
		return true;
	},

	getSortMode(modes) {
		const mode = this.get("sortMode", "alpha-asc");
		return modes.indexOf(mode) !== -1 ? mode : "alpha-asc";
	},

	setSortMode(mode) {
		return this.set("sortMode", mode);
	},

	getColumnPreference() {
		const raw = Number(this.get("overviewColumnCount", 1));
		if (!Number.isFinite(raw)) return 1;
		const count = Math.floor(raw);
		if (count <= 0) return 0; // automatic (1-3 columns based on width)
		return Math.min(10, count);
	},

	setColumnPreference(preference) {
		return this.set("overviewColumnCount", preference);
	},

	getColumnWidths() {
		const raw = this.get("overviewColumnWidths", "14,64,22");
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
		return this.defaultWidths.slice();
	},

	saveColumnWidths(widths) {
		return this.set(
			"overviewColumnWidths",
			widths.map((value) => (value * 100).toFixed(2)).join(",")
		);
	},

	isIndexWidthManual() {
		return this.getBoolean("overviewIndexManualWidth", false);
	},

	setIndexWidthManual(value) {
		return this.set("overviewIndexManualWidth", !!value);
	},

	getSchemaVersion() {
		const version = Number(this.get("prefSchemaVersion", 0));
		if (!Number.isFinite(version) || version < 0) return 0;
		return Math.floor(version);
	},

	setSchemaVersion(version) {
		return this.set("prefSchemaVersion", version);
	},

	registerObserver(name, handler) {
		try {
			if (!Zotero.Prefs || typeof Zotero.Prefs.registerObserver !== "function") {
				return null;
			}
			return Zotero.Prefs.registerObserver(this.prefix + name, handler, true);
		}
		catch (e) {
			return null;
		}
	},

	unregisterObserver(symbol) {
		try {
			if (Zotero.Prefs && typeof Zotero.Prefs.unregisterObserver === "function") {
				Zotero.Prefs.unregisterObserver(symbol);
			}
		}
		catch (e) {}
	},

	// Upgrade prefs written by older versions into the current schema. The
	// version increments whenever an existing preference changes meaning or
	// needs new validation, so future upgrades can be applied step by step.
	migrate(plugin) {
		const version = this.getSchemaVersion();
		if (version >= this.schemaVersion) return false;
		if (plugin && typeof plugin.log === "function") {
			plugin.log("Migrating preferences from schema " + version
				+ " to " + this.schemaVersion);
		}

		// v0 -> v1: validate the sort mode, column widths and column count.
		if (version < 1) {
			const modes = plugin && Array.isArray(plugin.SORT_MODES)
				? plugin.SORT_MODES
				: [];
			const mode = this.get("sortMode", "alpha-asc");
			if (modes.indexOf(mode) === -1) this.setSortMode("alpha-asc");

			const raw = this.get("overviewColumnWidths", "14,64,22");
			let parts = [];
			if (typeof raw === "string") {
				parts = raw.split(",").map((part) => Number(part.trim()));
			}
			else if (Array.isArray(raw)) {
				parts = raw.map(Number);
			}
			const widthsValid = parts.length === 3
				&& parts.every((value) => Number.isFinite(value) && value > 0);
			if (!widthsValid) this.set("overviewColumnWidths", "14,64,22");

			let count = Number(this.get("overviewColumnCount", 1));
			if (!Number.isFinite(count)) count = 1;
			count = Math.max(0, Math.min(10, Math.floor(count)));
			this.set("overviewColumnCount", count);

			this.set("overviewIndexManualWidth",
				this.getBoolean("overviewIndexManualWidth", false));
		}

		// v1 -> v2: button visibility prefs were introduced. Missing values
		// fall back to true, which matches the old always-visible buttons.
		if (version < 2) {
			for (const name of ["showSortButton", "showClearButton", "showShowAllButton"]) {
				const current = this.get(name, true);
				this.set(name, current === undefined || current === null ? true : !!current);
			}
		}

		this.setSchemaVersion(this.schemaVersion);
		return true;
	},
};

// Facade methods kept on the plugin object so callers do not depend on the
// storage implementation.
Object.assign(ZoteroTagSort, {
	getBooleanPref(name, fallback) {
		return this.prefs.getBoolean(name, fallback);
	},
	isEnabled() {
		return this.prefs.isEnabled();
	},
	isButtonVisible(kind) {
		return this.prefs.isButtonVisible(kind);
	},
	getSortMode() {
		return this.prefs.getSortMode(this.SORT_MODES);
	},
	setSortMode(mode) {
		if (this.SORT_MODES.indexOf(mode) === -1) return;
		this.prefs.setSortMode(mode);
	},
	isTableLayoutEnabled() {
		return this.prefs.isTableLayoutEnabled();
	},
	migratePreferences() {
		return this.prefs.migrate(this);
	},
	registerPrefObservers() {
		if (this._prefObserversRegistered) return;
		if (!Zotero.Prefs || typeof Zotero.Prefs.registerObserver !== "function") return;
		const add = (name, handler) => {
			const symbol = this.prefs.registerObserver(name, handler);
			if (symbol) this._prefObservers.push(symbol);
		};
		for (const name of ["showSortButton", "showClearButton", "showShowAllButton", "enabled"]) {
			add(name, () => this.refreshAllWindowChrome());
		}
		add("sortMode", () => this.onSortModePrefChanged());
		add("overviewColumnCount", () => this.onColumnsPrefChanged());
		this._prefObserversRegistered = true;
	},
	unregisterPrefObservers() {
		for (const symbol of this._prefObservers) {
			this.prefs.unregisterObserver(symbol);
		}
		this._prefObservers = [];
		this._prefObserversRegistered = false;
	},
	getOverviewColumnPreference() {
		return this.prefs.getColumnPreference();
	},
});
