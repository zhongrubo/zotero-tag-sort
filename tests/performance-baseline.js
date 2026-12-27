#!/usr/bin/env node
'use strict';

/*
 * Performance baseline for large tag libraries (1,000 / 5,000 / 10,000 tags).
 *
 * Builds the XPI, launches a throwaway headless Zotero profile, inserts tags
 * into the (empty) test database, and measures:
 *   - opening the maximized overview (SQL + sort + DOM render)
 *   - sorting by name / by count
 *   - filtering by tag-name search and clearing the search
 *   - switching to 3 columns
 *   - closing the overview
 *
 * Usage: node tests/performance-baseline.js
 * Writes tests/performance-baseline.json (override with PERF_OUT) and prints a
 * table. Set KEEP_TEST_DIR=1 to keep the temporary profile.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'zotero-tag-sort-perf-'));
const STAGE = path.join(TMP, 'stage');
const PROFILE = path.join(TMP, 'profile');
const DATA = path.join(TMP, 'data');
const RESULT = path.join(TMP, 'result.json');
const LOG = path.join(TMP, 'zotero.log');
const TEST_XPI = path.join(TMP, 'test.xpi');

function run(cmd, args, opts = {}) {
	return cp.execFileSync(cmd, args, { encoding: 'utf8', ...opts });
}

function cleanup() {
	if (process.env.KEEP_TEST_DIR) {
		console.error('Kept test directory:', TMP);
		return;
	}
	fs.rmSync(TMP, { recursive: true, force: true });
}

function fail(message) {
	console.error('FAIL:', message);
	if (fs.existsSync(LOG)) console.error(fs.readFileSync(LOG, 'utf8').slice(-4000));
	cleanup();
	process.exit(1);
}

function findZotero() {
	for (const candidate of [
		process.env.ZOTERO_BIN,
		'/Applications/Zotero.app/Contents/MacOS/zotero',
		'/usr/bin/zotero',
		'/usr/local/bin/zotero',
	].filter(Boolean)) {
		if (fs.existsSync(candidate)) return candidate;
	}
	fail('Zotero executable not found. Set ZOTERO_BIN to its path.');
}

const ZOTERO_BIN = findZotero();
run('bash', [path.join(ROOT, 'build.sh')], { cwd: ROOT });
fs.mkdirSync(path.join(PROFILE, 'extensions'), { recursive: true });
fs.mkdirSync(DATA, { recursive: true });
fs.mkdirSync(STAGE, { recursive: true });
run('unzip', ['-q', path.join(ROOT, 'zotero-tag-sort.xpi'), '-d', STAGE]);

const bootPath = path.join(STAGE, 'bootstrap.js');
let boot = fs.readFileSync(bootPath, 'utf8');
const needle = '\tZoteroTagSort.addToAllWindows();\n';
if (!boot.includes(needle)) fail('bootstrap hook not found');
boot = boot.replace(needle, needle
	+ '\ttry {\n'
	+ '\t\tServices.scriptloader.loadSubScript(rootURI + "content/perf-probe.js");\n'
	+ '\t\tPerfProbe.start();\n'
	+ '\t}\n'
	+ '\tcatch (e) {\n'
	+ '\t\tZotero.debug("PerfProbe load failed: " + e);\n'
	+ '\t}\n');
fs.writeFileSync(bootPath, boot);

const probe = String.raw`
var PerfProbe = {
  async write(obj) { await Zotero.File.putContentsAsync(${JSON.stringify(RESULT)}, JSON.stringify(obj, null, 2)); },
  sleep(ms) { return new Promise(r => setTimeout(r, ms)); },
  async waitFor(fn, timeout = 120000, interval = 5) { const t=Date.now(); while(Date.now()-t<timeout){ try{ if(await fn()) return true; }catch(e){} await this.sleep(interval); } return false; },
  now() { return Date.now(); },
  async start() {
    try {
      await this.waitFor(() => { const w=Zotero.getMainWindow(); return w && w.ZoteroPane && w.ZoteroPane.loaded && w.document.querySelector('.zotero-tag-selector'); }, 30000, 100);
      const w=Zotero.getMainWindow(), d=w.document;
      await this.sleep(1000);

      async function ensureTags(from, to) {
        if (to <= from) return;
        await Zotero.DB.queryAsync(
          "WITH RECURSIVE cnt(x) AS (SELECT ? UNION ALL SELECT x+1 FROM cnt WHERE x < ?) "
          + "INSERT INTO tags (name) SELECT 'Tag ' || printf('%06d', x) FROM cnt",
          [from + 1, to]
        );
        // The overview lists tags that are attached to at least one
        // bibliographic item (INNER JOIN itemTags), so link every benchmark
        // tag to one real book item with raw SQL to keep seeding fast.
        let itemRows = await Zotero.DB.queryAsync(
          "SELECT itemID FROM items WHERE key = 'BENCHMARK0000001'"
        );
        if (!itemRows.length) {
          const typeID = Zotero.ItemTypes.getID('book');
          const libraryID = Zotero.Libraries.userLibraryID;
          await Zotero.DB.queryAsync(
            "INSERT INTO items (itemTypeID, libraryID, key, dateAdded, dateModified, clientDateModified, version, synced) "
            + "VALUES (?, ?, 'BENCHMARK0000001', datetime('now'), datetime('now'), datetime('now'), 0, 0)",
            [typeID, libraryID]
          );
          itemRows = await Zotero.DB.queryAsync(
            "SELECT itemID FROM items WHERE key = 'BENCHMARK0000001'"
          );
        }
        await Zotero.DB.queryAsync(
          "INSERT OR IGNORE INTO itemTags (itemID, tagID, type) SELECT ?, tagID, 0 FROM tags",
          [itemRows[0].itemID]
        );
      }

      const results = [];
      let current = 0;
      for (const target of [1000, 5000, 10000]) {
        await ensureTags(current, target);
        current = target;
        const countRows = await Zotero.DB.queryAsync('SELECT COUNT(*) AS n FROM tags');
        const runs = [];
        for (let run = 0; run < 2; run++) {
          const showAll = d.querySelector('.tag-selector-show-all-button');
          let t0 = this.now();
          showAll.click();
          await this.waitFor(() => {
            const p = d.querySelector('.zotero-tag-sort-all-panel');
            return p && p.querySelectorAll('.zotero-tag-sort-all-row').length === target;
          }, 180000, 5);
          const openMs = this.now() - t0;
          const panel = d.querySelector('.zotero-tag-sort-all-panel');
          const renderedRows = panel ? panel.querySelectorAll('.zotero-tag-sort-all-row').length : 0;

          const nameButton = panel.querySelector('.zotero-tag-sort-all-sort[data-sort="name"]');
          t0 = this.now();
          nameButton.click();
          const sortNameMs = this.now() - t0;

          const countButton = panel.querySelector('.zotero-tag-sort-all-sort[data-sort="count"]');
          t0 = this.now();
          countButton.click();
          const sortCountMs = this.now() - t0;

          const search = panel.querySelector('.zotero-tag-sort-all-search');
          t0 = this.now();
          search.value = '0001';
          search.dispatchEvent(new w.Event('input', { bubbles: true }));
          const searchMs = this.now() - t0;
          const searchRows = panel.querySelectorAll('.zotero-tag-sort-all-row').length;

          t0 = this.now();
          search.value = '';
          search.dispatchEvent(new w.Event('input', { bubbles: true }));
          const clearSearchMs = this.now() - t0;

          const menu = d.getElementById('zotero-tag-sort-all-columns-menu');
          const item3 = menu && menu.querySelector('menuitem[value="3"]');
          t0 = this.now();
          if (item3 && typeof item3.doCommand === 'function') item3.doCommand();
          await this.waitFor(() => panel.querySelectorAll('.zotero-tag-sort-all-table').length === 3, 30000, 5);
          const columnSwitch3Ms = this.now() - t0;
          const columnSwitchRows = panel.querySelectorAll('.zotero-tag-sort-all-row').length;

          const close = panel.querySelector('.zotero-tag-sort-all-close');
          t0 = this.now();
          close.click();
          const closeMs = this.now() - t0;
          await this.sleep(400);

          // Keep each measured open in the same configuration.
          if (ZoteroTagSort.prefs) {
            ZoteroTagSort.prefs.setColumnPreference(1);
            ZoteroTagSort.prefs.setIndexWidthManual(false);
            ZoteroTagSort.prefs.saveColumnWidths([0.14, 0.64, 0.22]);
          }
          runs.push({
            openMs: +openMs.toFixed(1),
            sortNameMs: +sortNameMs.toFixed(1),
            sortCountMs: +sortCountMs.toFixed(1),
            searchMs: +searchMs.toFixed(1),
            searchRows,
            clearSearchMs: +clearSearchMs.toFixed(1),
            columnSwitch3Ms: +columnSwitch3Ms.toFixed(1),
            columnSwitchRows,
            closeMs: +closeMs.toFixed(1),
            renderedRows,
          });
        }
        results.push({
          tags: target,
          databaseTags: countRows[0].n,
          runs,
        });
      }
      await this.write({
        ok: true,
        results,
        zotero: Zotero.version,
        locale: Zotero.locale,
        plugin: ZoteroTagSort.version,
      });
    }
    catch (e) { await this.write({ ok: false, error: String(e), stack: e && e.stack }); }
  }
};
`;
fs.writeFileSync(path.join(STAGE, 'content', 'perf-probe.js'), probe);
run('zip', ['-q', '-r', '-X', TEST_XPI, '.'], { cwd: STAGE });
fs.copyFileSync(TEST_XPI, path.join(PROFILE, 'extensions', 'zotero-tag-sort@zhongrubo.github.io.xpi'));
fs.writeFileSync(path.join(PROFILE, 'user.js'), [
	`user_pref("extensions.zotero.dataDir", ${JSON.stringify(DATA)});`,
	'user_pref("extensions.zotero.useDataDir", true);',
	'user_pref("extensions.zotero.firstRun2", false);',
	'user_pref("extensions.zotero.firstRun.skipFirefoxProfileAccessCheck", true);',
	'user_pref("extensions.zotero.httpServer.enabled", false);',
	'user_pref("extensions.zotero.sync.autoSync", false);',
	'user_pref("extensions.zotero.automaticScraperUpdates", false);',
	'user_pref("app.update.enabled", false);',
	'user_pref("extensions.autoDisableScopes", 0);',
	'user_pref("extensions.enabledScopes", 15);',
	'',
].join('\n'));

const logFd = fs.openSync(LOG, 'w');
const child = cp.spawn(ZOTERO_BIN, ['--no-remote', '--headless', '--profile', PROFILE, '--datadir', DATA, '--debug-text'], {
	detached: process.platform !== 'win32',
	stdio: ['ignore', logFd, logFd],
	env: { ...process.env, MOZ_NO_REMOTE: '1' },
});

function stopZotero() {
	if (!child || child.exitCode !== null) return;
	try {
		if (process.platform === 'win32') child.kill();
		else process.kill(-child.pid, 'SIGTERM');
	}
	catch (e) {}
	setTimeout(() => {
		try {
			if (child.exitCode === null) {
				if (process.platform === 'win32') child.kill('SIGKILL');
				else process.kill(-child.pid, 'SIGKILL');
			}
		}
		catch (e) {}
	}, 2000).unref();
}

const startedAt = Date.now();
const deadline = startedAt + 15 * 60 * 1000;
const timer = setInterval(() => {
	if (fs.existsSync(RESULT)) {
		clearInterval(timer);
		setTimeout(() => {
			stopZotero();
			finish();
		}, 300);
	}
	else if (Date.now() > deadline) {
		clearInterval(timer);
		stopZotero();
		fail('Timed out waiting for the performance probe');
	}
}, 500);

function finish() {
	let result;
	try {
		result = JSON.parse(fs.readFileSync(RESULT, 'utf8'));
	}
	catch (e) {
		fail('Could not read probe result: ' + e);
	}
	cleanup();
	if (!result.ok) fail('Probe error: ' + result.error + '\n' + (result.stack || ''));
	const summary = {
		generatedAt: new Date().toISOString(),
		platform: process.platform + ' ' + process.arch,
		zotero: result.zotero,
		plugin: result.plugin,
		note: 'Each target has two runs: run 1 includes first-use setup, run 2 is warm. Times are milliseconds measured with performance.now() around the synchronous action or from click to rendered rows for open.',
		results: result.results,
	};
	const out = process.env.PERF_OUT || path.join(ROOT, 'tests', 'performance-baseline.json');
	fs.writeFileSync(out, JSON.stringify(summary, null, 2) + '\n');
	console.log('tag count | run | open | sort name | sort count | search | clear search | 3 columns | close');
	console.log('---|---|---|---|---|---|---|---|---');
	for (const entry of result.results) {
		for (let i = 0; i < entry.runs.length; i++) {
			const r = entry.runs[i];
			console.log(`${entry.tags} | ${i + 1} | ${r.openMs}ms | ${r.sortNameMs}ms | ${r.sortCountMs}ms | ${r.searchMs}ms | ${r.clearSearchMs}ms | ${r.columnSwitch3Ms}ms | ${r.closeMs}ms`);
		}
	}
	console.log('\nWrote ' + out);
}

process.on('exit', () => cleanup());
