/* Zotero Tag Sort - bootstrap (Zotero 7+)
 * License: AGPL-3.0
 */

var ZoteroTagSort;
var ZoteroTagSortPaneID;

function log(msg) {
	Zotero.debug("Zotero Tag Sort: " + msg);
}

function install(data, reason) {
	log("Installed (" + reason + ")");
}

async function startup({ id, version, rootURI }, reason) {
	log("Starting " + version);
	// Core object first, then the independent modules that mix their methods
	// into it. Compatibility and preference storage are loaded before the
	// feature modules that call into them.
	for (const file of [
		"content/zotero-tag-sort.js",
		"content/prefs-store.js",
		"content/i18n.js",
		"content/compat.js",
		"content/sort.js",
		"content/columns.js",
		"content/selection.js",
		"content/overview.js",
	]) {
		Services.scriptloader.loadSubScript(rootURI + file);
	}
	ZoteroTagSort.init({ id, version, rootURI });
	ZoteroTagSort.addToAllWindows();
	await registerPreferencePane({ id, rootURI });
}

async function registerPreferencePane({ id, rootURI }) {
	try {
		if (!Zotero.PreferencePanes
				|| typeof Zotero.PreferencePanes.register !== "function") {
			return;
		}
		ZoteroTagSortPaneID = await Zotero.PreferencePanes.register({
			pluginID: id,
			src: rootURI + "preferences.xhtml",
			scripts: [rootURI + "preferences.js"],
			stylesheets: [rootURI + "preferences.css"],
		});
		log("Preference pane registered");
	}
	catch (e) {
		log("Preference pane registration failed: " + (e && e.stack ? e.stack : e));
	}
}

function onMainWindowLoad({ window }) {
	if (ZoteroTagSort) {
		ZoteroTagSort.addToWindow(window);
	}
}

function onMainWindowUnload({ window }) {
	if (ZoteroTagSort) {
		ZoteroTagSort.removeFromWindow(window);
	}
}

function shutdown(data, reason) {
	log("Shutting down (" + reason + ")");
	if (ZoteroTagSort) {
		ZoteroTagSort.destroy();
	}
	ZoteroTagSort = undefined;
	ZoteroTagSortPaneID = undefined;
}

function uninstall(data, reason) {
	log("Uninstalled (" + reason + ")");
}
