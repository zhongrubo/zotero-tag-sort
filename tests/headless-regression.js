#!/usr/bin/env node
'use strict';

/*
 * Headless regression test for the Zotero Tag Sort XPI.
 *
 * Requirements:
 *   - macOS / Linux with `zip` and `unzip`
 *   - Zotero installed (set ZOTERO_BIN to the executable if it is not at the
 *     default macOS path)
 *
 * Usage: node tests/headless-regression.js
 * The script builds the XPI, starts a throwaway Zotero profile with test data,
 * runs the checks in a headless main window, prints PASS/FAIL and exits 1 on
 * any failure. Set KEEP_TEST_DIR=1 to keep the temporary profile for debugging.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'zotero-tag-sort-test-'));
const STAGE = path.join(TMP, 'stage');
const PROFILE = path.join(TMP, 'profile');
const DATA = path.join(TMP, 'data');
const RESULT = path.join(TMP, 'result.json');
const LOG = path.join(TMP, 'zotero.log');
const TEST_XPI = path.join(TMP, 'test.xpi');

function run(cmd, args, opts = {}) {
	return cp.execFileSync(cmd, args, { encoding: 'utf8', ...opts });
}

function fail(message) {
	console.error('FAIL:', message);
	if (fs.existsSync(LOG)) console.error(fs.readFileSync(LOG, 'utf8').slice(-6000));
	cleanup();
	process.exit(1);
}

function cleanup() {
	if (process.env.KEEP_TEST_DIR) {
		console.error('Kept test directory:', TMP);
		return;
	}
	fs.rmSync(TMP, { recursive: true, force: true });
}

function findZotero() {
	const candidates = [
		process.env.ZOTERO_BIN,
		'/Applications/Zotero.app/Contents/MacOS/zotero',
		'/usr/bin/zotero',
		'/usr/local/bin/zotero',
	].filter(Boolean);
	for (const candidate of candidates) {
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
	+ '\t\tServices.scriptloader.loadSubScript(rootURI + "content/probe.js");\n'
	+ '\t\tRegressionProbe.start();\n'
	+ '\t}\n'
	+ '\tcatch (e) {\n'
	+ '\t\tZotero.debug("RegressionProbe load failed: " + e);\n'
	+ '\t}\n');
fs.writeFileSync(bootPath, boot);

const probe = String.raw`
var RegressionProbe = {
  async write(obj) { await Zotero.File.putContentsAsync(${JSON.stringify(RESULT)}, JSON.stringify(obj, null, 2)); },
  sleep(ms) { return new Promise(r => setTimeout(r, ms)); },
  async waitFor(fn, timeout = 20000) { const t=Date.now(); while(Date.now()-t<timeout){ try{ if(await fn()) return true; }catch(e){} await this.sleep(100); } return false; },
  async start() {
    const checks = [];
    const check = (name, pass, detail) => checks.push({name, pass:!!pass, detail});
    try {
      await this.waitFor(() => { const w=Zotero.getMainWindow(); return w && w.ZoteroPane && w.ZoteroPane.loaded && w.document.querySelector('.zotero-tag-selector'); }, 30000);
      const w=Zotero.getMainWindow(), d=w.document;
      try {
        if (w.ZoteroPane.itemsView && typeof w.ZoteroPane.itemsView.waitForLoad === 'function') {
          await w.ZoteroPane.itemsView.waitForLoad();
        }
      }
      catch (e) {}
      await this.sleep(600);
      const LONG_NAME='A very long tag name that should be truncated with an ellipsis in the overview';
      const tagRows = await Zotero.DB.queryAsync('SELECT COUNT(*) AS n FROM tags');
      if (!tagRows[0].n) {
        const it=new Zotero.Item('book'); it.libraryID=Zotero.Libraries.userLibraryID; it.setField('title','Regression one');
        for (const t of ['Alpha','Shared','Extra 01','Extra 02','Extra 03','Extra 04']) it.addTag(t);
        await it.saveTx();
        // A tagged child note must not inflate the bibliographic item count.
        const note=new Zotero.Item('note');
        note.libraryID=Zotero.Libraries.userLibraryID;
        note.parentItemID=it.id;
        note.setNote('Regression child note with a shared tag');
        note.addTag('Shared');
        await note.saveTx();
        const it2=new Zotero.Item('book'); it2.libraryID=Zotero.Libraries.userLibraryID; it2.setField('title','Regression two');
        for (const t of ['Beta','Shared','Extra 05','Extra 06',LONG_NAME]) it2.addTag(t);
        await it2.saveTx();
        try { await w.ZoteroPane.itemsView.refresh(); } catch (e) {}
        await this.sleep(1000);
      }
      await this.waitFor(() => d.querySelectorAll('.tag-selector-item').length >= 8, 20000);
      await this.waitFor(() => { try { return w.ZoteroPane.itemsView.getSortedItems().length >= 2; } catch (e) { return false; } }, 15000);
      await this.sleep(1000);
      const showAll=d.querySelector('.tag-selector-show-all-button');
      check('maximize button exists', !!showAll, showAll && showAll.textContent.trim());
      if (!showAll) { await this.write({ok:false,checks}); return; }
      check('sidebar buttons are Sort / Clear / Maximize', [...d.querySelectorAll('.tag-selector-sort-bar button')].map(b=>b.textContent.trim()).join('|') === '排序|✕取消选择|最大化', [...d.querySelectorAll('.tag-selector-sort-bar button')].map(b=>b.textContent.trim()));
      showAll.click();
      await this.waitFor(() => { const p=d.querySelector('.zotero-tag-sort-all-panel'); return !!p && !p.querySelector('.zotero-tag-sort-all-summary').textContent.includes('加载') && p.querySelectorAll('.zotero-tag-sort-all-row').length>0; }, 10000);
      await this.sleep(700);
      const panel=d.querySelector('.zotero-tag-sort-all-panel'); if (!panel) { check('overview opened', false); await this.write({ok:false,checks}); return; }
      const pane=panel.parentElement;
      const paneRect=pane.getBoundingClientRect(), panelRect=panel.getBoundingClientRect();
      check('overlay border covers the item-pane edge', panelRect.left <= paneRect.left - 1 && panelRect.right >= paneRect.right + 1 && panelRect.top <= paneRect.top - 1 && panelRect.bottom >= paneRect.bottom + 1, {pane:[paneRect.x,paneRect.y,paneRect.width,paneRect.height], panel:[panelRect.x,panelRect.y,panelRect.width,panelRect.height]});
      const leftEdgeHit=d.elementsFromPoint(paneRect.left - 0.5, paneRect.top + paneRect.height / 2)[0];
      check('no second border peeks past the overlay', leftEdgeHit === panel, leftEdgeHit && (leftEdgeHit.id || leftEdgeHit.className || leftEdgeHit.tagName));
      const actions=panel.querySelector('.zotero-tag-sort-all-actions');
      const header=panel.querySelector('.zotero-tag-sort-all-header');
      const countBox=panel.querySelector('.zotero-tag-sort-all-count');
      const close=panel.querySelector('.zotero-tag-sort-all-close');
      const title=panel.querySelector('.zotero-tag-sort-all-title');
      const summary=panel.querySelector('.zotero-tag-sort-all-summary');
      check('tag count label', title.textContent === '标签数量', title.textContent);
      check('label/count typography match', w.getComputedStyle(title).fontSize === w.getComputedStyle(summary).fontSize && w.getComputedStyle(title).fontWeight === w.getComputedStyle(summary).fontWeight, [w.getComputedStyle(title).fontSize, w.getComputedStyle(summary).fontSize]);
      check('three left buttons before close in DOM', actions.children.length === 3 && actions.children[0].classList.contains('zotero-tag-sort-all-columns-button') && actions.children[1].classList.contains('zotero-tag-sort-all-sort-action') && actions.children[2].classList.contains('zotero-tag-sort-all-clear') && actions.nextElementSibling === countBox && countBox.nextElementSibling === close, [...actions.children].map(b=>b.className));
      const actionWidths=[...actions.children].map(b=>+b.getBoundingClientRect().width.toFixed(1));
      check('left action buttons equal width', actionWidths.every(v=>Math.abs(v-actionWidths[0])<0.5), actionWidths);
      // Force a desktop-width pane to verify the three-zone grid (the headless
      // window itself is narrower than the 900px container breakpoint).
      const oldStyle=panel.getAttribute('style')||'';
      panel.style.width='1000px'; panel.style.right='auto'; await this.sleep(250);
      const hr=header.getBoundingClientRect(), ar=actions.getBoundingClientRect(), cr=countBox.getBoundingClientRect(), xr=close.getBoundingClientRect();
      const hs=w.getComputedStyle(header);
      check('wide header uses three-zone grid', hs.display === 'grid', hs.display);
      check('left actions left-aligned', Math.abs(ar.left - (hr.left + parseFloat(hs.paddingLeft))) <= 1.5, {actionLeft:ar.left, expected:hr.left + parseFloat(hs.paddingLeft)});
      check('close right-aligned', Math.abs(xr.right - (hr.right - parseFloat(hs.paddingRight))) <= 1.5, {closeRight:xr.right, expected:hr.right - parseFloat(hs.paddingRight)});
      check('tag count horizontally centered', Math.abs((cr.left+cr.width/2)-(hr.left+hr.width/2)) <= 2, {countCenter:(cr.left+cr.width/2), headerCenter:(hr.left+hr.width/2)});
      check('close is a rounded square', Math.abs(xr.width-xr.height)<=0.5 && xr.width<=30 && parseFloat(w.getComputedStyle(close).borderRadius)>0, {width:xr.width, height:xr.height, radius:w.getComputedStyle(close).borderRadius});
      panel.setAttribute('style', oldStyle); if (!oldStyle) panel.removeAttribute('style'); await this.sleep(250);
      const status=()=>panel.querySelector('.zotero-tag-sort-all-status').textContent;
      check('initial filter status visible', status().includes('已选 0 个标签') && status().includes('筛选后 2 篇'), status());
      const rows=()=>[...panel.querySelectorAll('.zotero-tag-sort-all-row')];
      const indexTh=panel.querySelector('.zotero-tag-sort-all-th-index');
      const indexTd=panel.querySelector('.zotero-tag-sort-all-cell-index');
      check('index width follows digit count (10 tags -> 40px)', Math.round(indexTh.getBoundingClientRect().width) === 40, +indexTh.getBoundingClientRect().width.toFixed(2));
      check('index does not wrap', w.getComputedStyle(indexTd).whiteSpace === 'nowrap', w.getComputedStyle(indexTd).whiteSpace);
      const sharedRow=rows().find(tr=>tr.__zoteroTagSortName === 'Shared');
      check('notes are excluded from the bibliographic item count', sharedRow && sharedRow.querySelector('.zotero-tag-sort-all-cell-count').textContent.trim() === '2', sharedRow && sharedRow.querySelector('.zotero-tag-sort-all-cell-count').textContent.trim());
      const longRow=rows().find(tr=>tr.__zoteroTagSortName === LONG_NAME);
      const longName=longRow && longRow.querySelector('.zotero-tag-sort-all-tag-name');
      const tooltip=panel.querySelector('.zotero-tag-sort-all-tooltip');
      check('long tag uses single-line ellipsis', longName && longName.scrollWidth > longName.clientWidth + 1 && w.getComputedStyle(longName).whiteSpace === 'nowrap' && w.getComputedStyle(longName).textOverflow === 'ellipsis', longName && {scroll:longName.scrollWidth, client:longName.clientWidth});
      if (longName && tooltip) {
        longName.dispatchEvent(new w.MouseEvent('mouseover',{bubbles:true})); await this.sleep(80);
        check('hover shows the full tag name in a bubble', !tooltip.hidden && tooltip.textContent === LONG_NAME, {hidden:tooltip.hidden, text:tooltip.textContent});
        longName.dispatchEvent(new w.MouseEvent('mouseout',{bubbles:true})); await this.sleep(50);
        check('hover bubble hides on mouse out', tooltip.hidden, tooltip.hidden);
      }
      if (longRow && tooltip) {
        longRow.focus(); await this.sleep(80);
        check('focus shows the full tag name in a bubble', !tooltip.hidden && tooltip.textContent === LONG_NAME, {hidden:tooltip.hidden, text:tooltip.textContent});
      }
      const alphaRow=rows().find(tr=>tr.__zoteroTagSortName === 'Alpha');
      check('tag rows are keyboard focusable', alphaRow && alphaRow.tabIndex === 0, alphaRow && alphaRow.tabIndex);
      if (alphaRow) { alphaRow.focus(); alphaRow.dispatchEvent(new w.KeyboardEvent('keydown',{bubbles:true,cancelable:true,key:'Enter'})); await this.sleep(1000); }
      check('Enter selects a tag and filters items', [...w.ZoteroPane.libraryView.tagSelector.getTagSelection()].includes('Alpha') && w.ZoteroPane.itemsView.getSortedItems().length === 1, w.ZoteroPane.itemsView.getSortedItems().length);
      check('status updates after selection/filter', status().includes('已选 1 个标签') && status().includes('筛选后 1 篇'), status());
      const countSort=panel.querySelector('.zotero-tag-sort-all-sort[data-sort="count"]');
      if (countSort) { countSort.click(); await this.sleep(350); }
      check('filter status has no sort prefix', !status().includes('排序：') && status().includes('已选 1 个标签') && status().includes('筛选后 1 篇'), status());
      check('column count sort still works', rows()[0] && rows()[0].__zoteroTagSortName === 'Shared', rows()[0] && rows()[0].__zoteroTagSortName);
      const columnsButton=panel.querySelector('.zotero-tag-sort-all-columns-button');
      const columnsMenu=d.getElementById('zotero-tag-sort-all-columns-menu');
      if (columnsButton) { columnsButton.click(); await this.sleep(300); }
      check('column menu opens with 10 options', columnsMenu && columnsMenu.state === 'open' && columnsMenu.querySelectorAll('menuitem').length === 10, columnsMenu && {state:columnsMenu.state, options:columnsMenu.querySelectorAll('menuitem').length});
      if (columnsMenu && columnsMenu.state === 'open') columnsMenu.hidePopup();
      await this.write({ok:checks.every(c=>c.pass), checks});
    } catch (e) { await this.write({ok:false, error:String(e), stack:e && e.stack, checks}); }
  }
};
`;
fs.writeFileSync(path.join(STAGE, 'content', 'probe.js'), probe);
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

child.on('exit', () => {});
const started = Date.now();
let result = null;
const timer = setInterval(() => {
	if (fs.existsSync(RESULT)) {
		clearInterval(timer);
		try {
			result = JSON.parse(fs.readFileSync(RESULT, 'utf8'));
		}
		catch (e) {
			stopZotero();
			fail('invalid result JSON: ' + e.message);
		}
		stopZotero();
		finish();
	}
	else if (Date.now() - started > 60000) {
		clearInterval(timer);
		stopZotero();
		fail('timed out waiting for the Zotero probe result');
	}
}, 250);

function finish() {
	setTimeout(() => {
		fs.closeSync(logFd);
		if (!result || !Array.isArray(result.checks)) {
			fail('probe returned no checks: ' + JSON.stringify(result));
		}
		let failed = 0;
		for (const c of result.checks) {
			console.log((c.pass ? 'PASS ' : 'FAIL ') + c.name + (c.pass ? '' : ' — ' + JSON.stringify(c.detail)));
			if (!c.pass) failed++;
		}
		if (result.error) { console.error('PROBE ERROR:', result.error, result.stack || ''); failed++; }
		if (failed) {
			console.error('\n' + failed + ' check(s) failed. Log tail:');
			console.error(fs.readFileSync(LOG, 'utf8').slice(-6000));
			cleanup();
			process.exit(1);
		}
		console.log('\nAll ' + result.checks.length + ' checks passed.');
		cleanup();
		process.exit(0);
	}, 400);
}
