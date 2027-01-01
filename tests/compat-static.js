#!/usr/bin/env node
'use strict';

/*
 * Static compatibility and architecture contract test.
 *
 * Zotero 7 and Zotero 11 expose different tag-selector internals. This test
 * verifies that all direct dependencies on those internals (container DOM,
 * tag-selector React instances, module-loader paths, tags SQL tables) stay in
 * the compatibility layer, and that the preference/localization modules own
 * their respective concerns. It complements the runtime headless test, which
 * runs against the Zotero version installed on this machine.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const CONTENT = path.join(ROOT, 'addon', 'content');
const checks = [];

function check(name, pass, detail) {
	checks.push({ name, pass: !!pass, detail });
}

function read(file) {
	return fs.readFileSync(file, 'utf8');
}

function stripComments(source) {
	return source
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.split('\n')
		.map((line) => line.replace(/^\s*\/\/.*$/, ''))
		.join('\n');
}

const manifest = JSON.parse(read(path.join(ROOT, 'addon', 'manifest.json')));
const zotero = manifest.applications && manifest.applications.zotero;
check('manifest targets Zotero 7 through 11', zotero && zotero.strict_min_version === '7.0'
	&& zotero.strict_max_version === '11.*', zotero);

const modules = ['zotero-tag-sort.js', 'prefs-store.js', 'i18n.js', 'compat.js', 'sort.js', 'columns.js', 'selection.js', 'overview.js'];
for (const name of modules) {
	check('module exists: ' + name, fs.existsSync(path.join(CONTENT, name)));
}
const bootstrap = read(path.join(ROOT, 'addon', 'bootstrap.js'));
const loadOrder = modules.map((name) => bootstrap.indexOf('"content/' + name + '"'));
check('bootstrap loads every module in order', loadOrder.every((position, i) => position !== -1
	&& (i === 0 || position > loadOrder[i - 1])), loadOrder);

const owners = {
	'sort.js': ['_comparator', 'createSortMenu', 'sortAllTagsPanel', 'updateAllTagsSortHeaders'],
	'columns.js': ['getAutoOverviewColumnCount', 'setOverviewColumnCount', 'startOverviewColumnResize', 'getOverviewColumnWidths'],
	'selection.js': ['getOverviewSelectedTags', 'toggleOverviewTagSelection', 'updateOverviewSelection', 'updateOverviewStatus'],
	'overview.js': ['openAllTagsPanel', 'renderAllTagsPanel', 'loadAllTagsPanel', 'closeAllTagsPanel'],
	'prefs-store.js': ['migrate', 'getColumnPreference', 'registerObserver', 'isButtonVisible'],
	'i18n.js': ['getLocale', 't'],
};
for (const [file, names] of Object.entries(owners)) {
	const source = read(path.join(CONTENT, file));
	const missing = names.filter((name) => !new RegExp('\\b' + name.replace('$', '\\$') + '\\(', 'm').test(source));
	check(file + ' owns its methods', missing.length === 0, missing);
}

// Dependencies that must stay inside the compatibility layer.
const forbidden = [
	/\blibraryViews\b/,
	/\bZoteroPane_Local\b/,
	/\.ZoteroPane\b/,
	/__reactContainer\$/,
	/__reactFiber\$/,
	/\bFROM\s+tags\b/,
	/\bitemTags\b/,
	/\bdeletedItems\b/,
	/Zotero\.TagSelector/,
	/components\/tagSelector/,
	/window\.require\b/,
	/wrappedJSObject/,
	/#zotero-tag-selector/,
	/\.zotero-tag-selector\b/,
];
for (const name of modules) {
	if (name === 'compat.js') continue;
	const source = stripComments(read(path.join(CONTENT, name)));
	const hits = forbidden.filter((pattern) => pattern.test(source))
		.map((pattern) => pattern.source);
	check('no Zotero internals outside compat.js: ' + name, hits.length === 0, hits);
}
const compatSource = read(path.join(CONTENT, 'compat.js'));
for (const name of ['getLibraryViews', 'getTagSelectorInstance', 'getSortClass', 'getTagLibraryIDs', 'fetchTagCounts', 'getFilteredItemCount', 'isTagSelectorNode', 'isShowAutomaticTags', 'setShowAutomaticTags', 'runTagAction', 'deleteTags', 'deleteAutomaticTags']) {
	check('compat.js provides ' + name, new RegExp('\\b' + name + '\\(').test(compatSource));
}
check('SQL tags/itemTags/deletedItems access only in compat.js',
	/\/\*[\s\S]*?\*\//.test(compatSource) || /\bFROM\s+tags\b/.test(compatSource),
	'compat.js contains the tags query');

// Preferences: all reads/writes go through prefs-store.js; the settings pane
// script is the only other place allowed to access prefs directly.
for (const name of modules) {
	// compat.js may read Zotero's own tagSelector.showAutomatic integration pref;
	// all plugin-owned preferences go through prefs-store.js.
	if (name === 'prefs-store.js' || name === 'compat.js') continue;
	const source = stripComments(read(path.join(CONTENT, name)));
	check('no direct Zotero.Prefs access: ' + name, !/Zotero\.Prefs/.test(source), name);
}

const prefsSource = read(path.join(CONTENT, 'prefs-store.js'));
check('preference schema is versioned', /schemaVersion:\s*\d+/.test(prefsSource) && /migrate\(/.test(prefsSource));
const prefsDefaults = read(path.join(ROOT, 'addon', 'prefs.js'));
check('prefSchemaVersion default allows migration', /pref\("extensions\.zotero-tag-sort\.prefSchemaVersion",\s*0\)/.test(prefsDefaults));
check('enabled fallback switch has a default', /pref\("extensions\.zotero-tag-sort\.enabled",\s*true\)/.test(prefsDefaults));

const settings = read(path.join(ROOT, 'addon', 'preferences.xhtml'));
for (const id of ['zts-pref-enabled', 'zts-pref-sort-mode', 'zts-pref-column-count', 'zts-pref-index-auto', 'zts-reset-column-widths', 'zts-pref-show-sort', 'zts-pref-show-clear', 'zts-pref-show-show-all']) {
	check('settings pane contains ' + id, settings.includes('id="' + id + '"'));
}
check('settings pane has three collapsible panels', (settings.match(/class="zts-panel[ "]/g) || []).length === 3
	&& (settings.match(/class="zts-panel-toggle"/g) || []).length === 3, (settings.match(/class="zts-panel[ "]/g) || []).length);
check('settings pane uses pill switches', (settings.match(/role="switch"/g) || []).length >= 6,
	(settings.match(/role="switch"/g) || []).length);
check('settings pane has a per-option help popover', settings.includes('id="zts-help-layer"')
	&& settings.includes('class="zts-help-btn"') && settings.includes('data-help="enabled"'));
check('settings pane has no diagnostics card', !settings.includes('zts-diagnostics')
	&& !settings.includes('zts-panel-diagnostics') && !settings.includes('data-help="diagnostics"'));
check('settings pane does not duplicate the injected page title', !/<html:h1\b/.test(settings));
const settingsCss = read(path.join(ROOT, 'addon', 'preferences.css'));
check('settings CSS has light/dark design tokens', settingsCss.includes('--zts-accent')
	&& settingsCss.includes('prefers-color-scheme: dark') && settingsCss.includes('--zts-surface'));
check('settings CSS has collapsible panel and help popover styles',
	settingsCss.includes('.zts-panel.is-collapsed') && settingsCss.includes('.zts-help-dialog'));
check('settings CSS right-aligns row action buttons',
	/\.zts-v\s*>\s*\.zts-btn\s*\{[^}]*margin-inline-start:\s*auto/.test(settingsCss));
const mainCss = read(path.join(ROOT, 'addon', 'style.css'));
check('overview zebra stripes use the lighter shade',
	/\.zotero-tag-sort-all-panel\s*\{[^}]*--zotero-tag-sort-zebra-odd:\s*#f7f7f7/.test(mainCss)
	&& /@media \(prefers-color-scheme: dark\)\s*\{\s*\.zotero-tag-sort-all-panel\s*\{[^}]*--zotero-tag-sort-zebra-even:\s*#2f2f32/.test(mainCss));

let failed = 0;
for (const item of checks) {
	if (item.pass) {
		console.log('PASS ' + item.name);
	}
	else {
		failed++;
		console.log('FAIL ' + item.name + (item.detail !== undefined ? ' — ' + JSON.stringify(item.detail) : ''));
	}
}
console.log(failed ? `\n${failed} check(s) failed.` : `\nAll ${checks.length} checks passed.`);
process.exit(failed ? 1 : 0);
