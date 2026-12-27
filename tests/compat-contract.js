#!/usr/bin/env node
'use strict';

/*
 * Runtime contract tests for addon/content/compat.js using minimal fake Zotero
 * objects. The real headless regression runs on the installed Zotero (11.0 on
 * this machine); these tests exercise the Zotero 7–10 and Zotero 11 internal
 * shapes without requiring both applications to be installed.
 */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'addon', 'content', 'compat.js'), 'utf8');
const checks = [];
const pending = [];
function check(name, pass, detail) {
	checks.push({ name, pass: !!pass, detail });
}

function makeElement(id, extra = {}) {
	return Object.assign({ id }, extra);
}

function loadCompat({ version, window, Zotero }) {
	const context = {
		ZoteroTagSort: {},
		Zotero,
		window,
		console,
	};
	vm.createContext(context);
	vm.runInContext(source, context, { filename: 'compat.js' });
	return { compat: context.ZoteroTagSortCompat, plugin: context.ZoteroTagSort };
}

/* ---------- Zotero 7–10 shape ---------- */
{
	const primary = makeElement('zotero-tag-selector');
	const itemsView = { getSortedItems: () => [{ id: 1 }, { id: 2 }, { id: 3 }] };
	const tagSelector = {
		getTagSelection: () => new Set(['Alpha', 'Beta']),
		deselectAll() { this.deselected = true; },
		handleTagSelected(name) { this.toggled = name; },
	};
	const view = { libraryID: 1, itemsView };
	const itemsPane = makeElement('zotero-items-pane');
	const window = {
		document: {
			querySelectorAll: () => [primary],
			getElementById: (id) => (id === 'zotero-tag-selector' ? primary : id === 'zotero-items-pane' ? itemsPane : null),
		},
		ZoteroPane: {
			tagSelector,
			libraryView: view,
			libraryViews: undefined,
			itemsView,
			getSelectedLibraryID: () => 1,
		},
	};
	class TagSelector7 {
		render() {}
		updatePositions() {}
	}
	const Zotero = {
		version: '7.0.32',
		TagSelector: TagSelector7,
		getMainWindows: () => [window],
		Libraries: { userLibraryID: 1 },
		ItemTypes: { getID: () => 5 },
		DB: { queryAsync: async () => [] },
	};
	window.Zotero = Zotero;
	const { compat } = loadCompat({ version: '7.0.32', window, Zotero });
	check('7/10: getMainWindows finds windows with ZoteroPane', compat.getMainWindows().length === 1);
	check('7/10: containers and primary suffix', compat.getContainers(window).length === 1 && compat.getContainerSuffix(primary) === '');
	check('7/10: tag selector resolves through ZoteroPane', compat.getTagSelectorInstance(window, primary) === tagSelector);
	check('7/10: items pane resolves through library view / id', compat.getItemListPane(window, primary) === itemsPane);
	check('7/10: filtered item count uses itemsView', compat.getFilteredItemCount(window, primary) === 3);
	check('7/10: selection comes from the native selector', [...compat.getTagSelection(window, primary)].join(',') === 'Alpha,Beta');
	check('7/10: sort class resolves through Zotero.TagSelector', compat.getSortClass(window) === TagSelector7);
	compat.toggleTagSelection(window, primary, 'Gamma');
	check('7/10: selection toggle delegates to handleTagSelected', tagSelector.toggled === 'Gamma');
	compat.deselectAll(window, primary);
	check('7/10: deselectAll delegates to the native selector', tagSelector.deselected === true);
	check('7/10: library IDs come from the native selector fallback', compat.getTagLibraryIDs(window, primary).join(',') === '1');
	check('7/10: diagnostics mention the runtime', compat.describe(window).includes('Zotero 7.0.32'));
}

/* ---------- Zotero 11 shape ---------- */
{
	const primary = makeElement('zotero-tag-selector');
	const c1 = makeElement('zotero-tag-selector-T1');
	const c2 = makeElement('zotero-tag-selector-T2');
	const pane1 = makeElement('zotero-items-pane');
	const inst1 = {
		libraryIDs: [1, 2],
		getTagSelection: () => ['Alpha'],
		handleTagSelected(name) { this.toggled = name; },
	};
	const inst2 = {
		libraryID: 3,
		getTagSelection: () => new Set(),
		setTagSelection(sel) { this.set = sel; },
		props: { onSelection(sel) { this.last = sel; } },
	};
	const view1 = {
		libraryID: 100,
		getElement: (id) => (id === 'zotero-tag-selector' ? c1 : id === 'zotero-items-pane' ? pane1 : null),
		tagSelector: inst1,
		itemsView: { getSortedItems: () => [1, 2] },
	};
	const view2 = {
		libraryID: 3,
		getElement: (id) => (id === 'zotero-tag-selector' ? c2 : null),
		tagSelector: inst2,
		itemsView: { getSortedItems: () => [1] },
	};
	const window = {
		document: {
			querySelectorAll: () => [primary, c1, c2],
			getElementById: (id) => (id === 'zotero-tag-selector' ? primary : null),
		},
		ZoteroPane: {
			libraryViews: [view1, view2],
			getSelectedLibraryID: () => 1,
		},
		require(id) {
			if (id === 'react') return { cloneElement: () => ({}) };
			if (id === 'components/tagSelector.js' || id === 'components/tagSelector') {
				class TagSelector11 {
					render() {}
				}
				return { default: TagSelector11 };
			}
			if (id === 'components/tagSelector/tagSelectorList.js') {
				class TagList11 {
					render() {}
					updatePositions() {}
				}
				return TagList11;
			}
			throw new Error('Cannot find module ' + id);
		},
	};
	const queries = [];
	const Zotero = {
		version: '11.0',
		getMainWindows: () => [window],
		Libraries: { userLibraryID: 1 },
		ItemTypes: { getID: (name) => ({ note: 1, attachment: 2, annotation: 3, book: 4 })[name] || 9 },
		DB: {
			queryAsync: async (sql, params) => {
				queries.push({ sql, params });
				if (params[0] === 1) return [{ name: 'Alpha', numItems: 2 }];
				return [{ name: 'Alpha', numItems: 1 }, { name: 'Beta', numItems: 4 }];
			},
		},
	};
	window.Zotero = Zotero;
	const { compat } = loadCompat({ version: '11.0', window, Zotero });
	check('11: multiple containers and per-view selector resolution',
		compat.getTagSelectorInstance(window, c1) === inst1
		&& compat.getTagSelectorInstance(window, c2) === inst2
		&& compat.getTagSelectorInstance(window, c1) !== compat.getTagSelectorInstance(window, c2));
	check('11: suffixed container ids map to per-tab suffixes',
		compat.getContainerSuffix(primary) === ''
		&& compat.getContainerSuffix(c1) === '-T1'
		&& compat.getContainerSuffix(c2) === '-T2');
	check('11: library view and items pane resolve per tab',
		compat.getLibraryView(window, c1) === view1 && compat.getItemListPane(window, c1) === pane1);
	check('11: filtered item count resolves per tab',
		compat.getFilteredItemCount(window, c1) === 2 && compat.getFilteredItemCount(window, c2) === 1);
	check('11: sort class resolves through the window module loader',
		typeof compat.getSortClass(window) === 'function' && compat.getSortClass(window).name === 'TagSelector11');
	check('11: react resolves through the window module loader', typeof compat.getReact(window).cloneElement === 'function');
	check('11: tag list class uses the injected shape predicate',
		compat.getTagListClass(window, (cls) => cls && typeof cls.prototype.updatePositions === 'function').name === 'TagList11');
	check('11: selection accepts arrays and sets',
		[...compat.getTagSelection(window, c1)].join(',') === 'Alpha'
		&& compat.getTagSelection(window, c2).size === 0);
	const toggled = compat.toggleTagSelection(window, c2, 'Delta');
	check('11: setTagSelection fallback notifies the component',
		!!inst2.set && typeof inst2.set.has === 'function' && inst2.set.has('Delta')
		&& inst2.props.last === inst2.set,
		{ toggled });
	check('11: library IDs come from the per-tab tag selector',
		compat.getTagLibraryIDs(window, c1).join(',') === '1,2');
	pending.push(async () => {
		const counts = await compat.fetchTagCounts(window, c1);
		check('11: tag counts aggregate libraries and exclude note/attachment/annotation/trash',
			counts.length === 2 && counts.find((row) => row.name === 'Alpha').count === 3
			&& counts.find((row) => row.name === 'Beta').count === 4
			&& queries.length === 2
			&& queries.every((q) => q.sql.includes('FROM tags t JOIN itemTags')
				&& q.sql.includes('deletedItems')
				&& q.sql.includes('itemTypeID NOT IN (?,?,?)')
				&& q.params.join(',') === String(q.params[0]) + ',1,2,3'),
			{ counts, queries });
	});
}

(async () => {
	for (const fn of pending) await fn();
	let failed = 0;
	for (const item of checks) {
		if (item.pass) console.log('PASS ' + item.name);
		else {
			failed++;
			console.log('FAIL ' + item.name + (item.detail !== undefined ? ' — ' + JSON.stringify(item.detail) : ''));
		}
	}
	console.log(failed ? `\n${failed} check(s) failed.` : `\nAll ${checks.length} checks passed.`);
	process.exit(failed ? 1 : 0);
})();
