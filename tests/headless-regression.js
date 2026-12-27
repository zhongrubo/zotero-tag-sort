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
      const headerRight=header.querySelector('.zotero-tag-sort-all-header-right');
      check('three left buttons before close in DOM', actions.children.length === 3 && actions.children[0].classList.contains('zotero-tag-sort-all-columns-button') && actions.children[1].classList.contains('zotero-tag-sort-all-sort-action') && actions.children[2].classList.contains('zotero-tag-sort-all-clear') && actions.nextElementSibling === countBox && countBox.nextElementSibling === headerRight && headerRight.contains(close) && headerRight.lastElementChild === close && !!headerRight.querySelector('.zotero-tag-sort-all-search'), [...actions.children].map(b=>b.className));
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
      const headerSearch=panel.querySelector('.zotero-tag-sort-all-search');
      const shr=headerSearch.getBoundingClientRect(), xrNarrow=close.getBoundingClientRect(), hrNarrow=header.getBoundingClientRect();
      check('search box shares the Close row and sits directly left of it', Math.abs((shr.top+shr.height/2)-(xrNarrow.top+xrNarrow.height/2)) <= 1.5 && shr.right <= xrNarrow.left && xrNarrow.left - shr.right >= 0 && xrNarrow.left - shr.right <= 10 && xrNarrow.right <= hrNarrow.right - parseFloat(hs.paddingRight) + 1.5, {search:[shr.x,shr.y,shr.width,shr.height], close:[xrNarrow.x,xrNarrow.y,xrNarrow.width,xrNarrow.height]});
      const searchBoxEl=headerSearch.closest('.zotero-tag-sort-all-search-box');
      const searchIconEl=searchBoxEl && searchBoxEl.querySelector('.zotero-tag-sort-all-search-icon');
      const sbr=searchBoxEl && searchBoxEl.getBoundingClientRect(), sir=searchIconEl && searchIconEl.getBoundingClientRect();
      const searchPaddingLeft=parseFloat(w.getComputedStyle(headerSearch).paddingLeft);
      check('search box contains a magnifier icon on the left of its text', !!searchIconEl && searchIconEl.tagName.toLowerCase() === 'svg' && !!searchIconEl.querySelector('circle') && !!searchIconEl.querySelector('path') && sir.left >= sbr.left && sir.right <= shr.left + searchPaddingLeft && searchPaddingLeft >= sir.width + 7, {icon:[sir.x,sir.y,sir.width,sir.height], paddingLeft:searchPaddingLeft, box:[sbr.x,sbr.y,sbr.width,sbr.height]});
      panel.setAttribute('style', oldStyle); if (!oldStyle) panel.removeAttribute('style'); await this.sleep(250);
      const status=()=>panel.querySelector('.zotero-tag-sort-all-status').textContent;
      check('initial filter status visible', status().includes('已选 0 个标签') && status().includes('筛选后 2 篇'), status());
      const statusEl=panel.querySelector('.zotero-tag-sort-all-status');
      const titleEl=panel.querySelector('.zotero-tag-sort-all-title');
      const summaryEl=panel.querySelector('.zotero-tag-sort-all-summary');
      const countSeparatorEl=panel.querySelector('.zotero-tag-sort-all-separator');
      const stRect=statusEl.getBoundingClientRect(), tiRect=titleEl.getBoundingClientRect();
      check('tag count and filter status share one line separated by |', !!countSeparatorEl && countSeparatorEl.textContent === '|' && Math.abs((stRect.top+stRect.height/2)-(tiRect.top+tiRect.height/2)) < 5 && statusEl.textContent.includes(' | '), {status:statusEl.textContent, statusCenter:stRect.top+stRect.height/2, titleCenter:tiRect.top+tiRect.height/2});
      const rows=()=>[...panel.querySelectorAll('.zotero-tag-sort-all-row')];
      const indexTh=panel.querySelector('.zotero-tag-sort-all-th-index');
      const indexTd=panel.querySelector('.zotero-tag-sort-all-cell-index');
      check('index width follows digit count (10 tags -> 40px)', Math.round(indexTh.getBoundingClientRect().width) === 40, +indexTh.getBoundingClientRect().width.toFixed(2));
      check('index does not wrap', w.getComputedStyle(indexTd).whiteSpace === 'nowrap', w.getComputedStyle(indexTd).whiteSpace);
      const nameSortButton=panel.querySelector('.zotero-tag-sort-all-th-name .zotero-tag-sort-all-sort');
      const staticIndexLabel=panel.querySelector('.zotero-tag-sort-all-th-index .zotero-tag-sort-all-static');
      const headerCellsForFont=[...panel.querySelectorAll('.zotero-tag-sort-all-table th')];
      check('overview column names are not bold', headerCellsForFont.length >= 3 && headerCellsForFont.every(th=>w.getComputedStyle(th).fontWeight === '400') && w.getComputedStyle(nameSortButton).fontWeight === '400' && w.getComputedStyle(staticIndexLabel).fontWeight === '400', {th:headerCellsForFont.map(th=>w.getComputedStyle(th).fontWeight), sort:w.getComputedStyle(nameSortButton).fontWeight, static:w.getComputedStyle(staticIndexLabel).fontWeight});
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
      const focusedTagName=()=>{ const r=d.activeElement && d.activeElement.closest ? d.activeElement.closest('.zotero-tag-sort-all-row') : null; return r ? r.__zoteroTagSortName : null; };
      if (alphaRow) {
        const allRowsForNav=rows();
        alphaRow.focus(); await this.sleep(50);
        alphaRow.dispatchEvent(new w.KeyboardEvent('keydown',{bubbles:true,cancelable:true,key:'ArrowDown'}));
        await this.sleep(50);
        const afterDown=focusedTagName();
        d.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{bubbles:true,cancelable:true,key:'End'}));
        await this.sleep(50);
        const afterEnd=focusedTagName();
        d.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{bubbles:true,cancelable:true,key:'Home'}));
        await this.sleep(50);
        const afterHome=focusedTagName();
        const alphaIndex=allRowsForNav.indexOf(alphaRow);
        const expectedDown=allRowsForNav[Math.min(allRowsForNav.length-1, alphaIndex+1)].__zoteroTagSortName;
        check('ArrowDown / End / Home move focus between tag rows', afterDown === expectedDown && afterEnd === allRowsForNav[allRowsForNav.length-1].__zoteroTagSortName && afterHome === allRowsForNav[0].__zoteroTagSortName, {afterDown, expectedDown, afterEnd, afterHome});
        alphaRow.focus(); alphaRow.dispatchEvent(new w.KeyboardEvent('keydown',{bubbles:true,cancelable:true,key:'Enter'})); await this.sleep(1000);
      }
      check('Enter selects a tag and filters items', [...w.ZoteroPane.libraryView.tagSelector.getTagSelection()].includes('Alpha') && w.ZoteroPane.itemsView.getSortedItems().length === 1, w.ZoteroPane.itemsView.getSortedItems().length);
      check('status updates after selection/filter', status().includes('已选 1 个标签') && status().includes('筛选后 1 篇'), status());
      const countSort=panel.querySelector('.zotero-tag-sort-all-sort[data-sort="count"]');
      if (countSort) { countSort.click(); await this.sleep(350); }
      check('filter status has no sort prefix', !status().includes('排序：') && status().includes('已选 1 个标签') && status().includes('筛选后 1 篇'), status());
      check('column count sort still works', rows()[0] && rows()[0].__zoteroTagSortName === 'Shared', rows()[0] && rows()[0].__zoteroTagSortName);
      const columnsButton=panel.querySelector('.zotero-tag-sort-all-columns-button');
      const columnsMenu=d.getElementById('zotero-tag-sort-all-columns-menu');
      if (columnsButton) { columnsButton.click(); await this.waitFor(()=>!!columnsMenu && columnsMenu.state === 'open', 5000); await this.sleep(200); }
      const numericColumnItems=columnsMenu?[...columnsMenu.querySelectorAll('menuitem')].filter(item=>/^[0-9]+$/.test(item.getAttribute('data-column-count')||'')):[];
      check('column menu opens with auto + 1–10 options', columnsMenu && columnsMenu.state === 'open' && columnsMenu.querySelectorAll('menuitem').length === 11 && numericColumnItems.length === 10 && !!columnsMenu.querySelector('menuitem[value="auto"]'), columnsMenu && {state:columnsMenu.state, options:columnsMenu.querySelectorAll('menuitem').length});
      if (columnsMenu && columnsMenu.state === 'open') columnsMenu.hidePopup();
      const fireCommand=(item)=>{ if(!item) return false; if(typeof item.doCommand==='function') item.doCommand(); else item.dispatchEvent(new w.Event('command',{bubbles:true})); return true; };
      const chooseColumns=async(value)=>{ const item=columnsMenu&&columnsMenu.querySelector('menuitem[value="'+value+'"]'); const ok=fireCommand(item); await this.sleep(450); return ok; };
      const tableCount=()=>panel.querySelectorAll('.zotero-tag-sort-all-table').length;

      // Sorting: name ascending/descending, reset, and explicit reset item.
      const nameSort=panel.querySelector('.zotero-tag-sort-all-sort[data-sort="name"]');
      const names=()=>rows().map(tr=>tr.__zoteroTagSortName);
      const alphaCmp=ZoteroTagSort._comparator('alpha-asc', (x)=>x);
      const sortedByAlpha=names().slice().sort(alphaCmp);
      const isAscending=()=>names().every((n,i,a)=>i===0 || alphaCmp(a[i-1],n) <= 0);
      const isEqualOrder=(a,b)=>a.length===b.length && a.every((n,i)=>n===b[i]);
      if (nameSort) { nameSort.click(); await this.sleep(300); }
      check('name column sorts ascending', isAscending() && isEqualOrder(names(), sortedByAlpha), names().slice(0,3));
      if (nameSort) { nameSort.click(); await this.sleep(300); }
      check('name column toggles to descending', isEqualOrder(names(), sortedByAlpha.slice().reverse()), names().slice(-3));
      const resetSort=d.getElementById('zotero-tag-sort-reset');
      fireCommand(resetSort); await this.sleep(350);
      check('sort reset restores base A→Z order', isEqualOrder(names(), sortedByAlpha) && Zotero.Prefs.get('extensions.zotero-tag-sort.sortMode', true) === 'alpha-asc', names().slice(0,3));

      // Search filters by tag name, keeps the selection, and shows an empty state.
      const searchInput=panel.querySelector('.zotero-tag-sort-all-search');
      const setSearch=(value)=>{ searchInput.value=value; searchInput.dispatchEvent(new w.Event('input',{bubbles:true})); };
      check('overview has a tag-name search box in the header', !!searchInput && searchInput.type === 'search' && searchInput.closest('.zotero-tag-sort-all-header') === header && searchInput.getAttribute('aria-label') === '搜索标签名称…', searchInput && searchInput.getAttribute('aria-label'));
      if (searchInput) {
        setSearch('Alpha'); await this.sleep(200);
        check('search narrows rows by tag name', rows().length === 1 && names()[0] === 'Alpha', names());
        const alphaSelected=rows()[0] && rows()[0].classList.contains('selected');
        check('search keeps the current selection', !!alphaSelected && status().includes('已选 1 个标签'), status());
        setSearch('no-such-tag-xyz'); await this.sleep(200);
        const emptyCell=panel.querySelector('.zotero-tag-sort-all-empty');
        check('search shows an empty state for no matches', rows().length === 0 && !!emptyCell && emptyCell.textContent === '没有匹配的标签', emptyCell && emptyCell.textContent);
        setSearch(''); await this.sleep(200);
        check('clearing search restores all rows', rows().length === 10, rows().length);
      }

      // Right-click tag actions: color, rename, split, delete, batch delete,
      // automatic-tag visibility, and deleting automatic tags.
      const plugin=w.ZoteroTagSort;
      const menuContainer=d.querySelector('.zotero-tag-selector');
      const contextMenu=d.getElementById('zotero-tag-sort-all-context-menu');
      const fireContext=(row)=>{ const r=row.getBoundingClientRect(); row.dispatchEvent(new w.MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:r.left+10,clientY:r.top+10})); };
      const contextItem=(action)=>contextMenu&&contextMenu.querySelector('menuitem[data-action="'+action+'"]');
      let alphaMenuRow=rows().find(tr=>tr.__zoteroTagSortName==='Alpha');
      if (alphaMenuRow) fireContext(alphaMenuRow);
      await this.waitFor(()=>!!contextMenu && contextMenu.state==='open', 4000);
      check('right-clicking a tag opens the tag actions menu', !!contextMenu && contextMenu.state==='open' && ['color','rename','split','delete','deleteSelected','showAutomatic','deleteAutomatic'].every(a=>!!contextItem(a)), contextMenu && [...contextMenu.querySelectorAll('menuitem')].map(i=>i.getAttribute('data-action')));
      check('single delete names the clicked tag', !!contextItem('delete') && contextItem('delete').getAttribute('label').includes('Alpha'), contextItem('delete')&&contextItem('delete').getAttribute('label'));
      check('batch delete is hidden while only one tag is selected', !!contextItem('deleteSelected') && contextItem('deleteSelected').hasAttribute('hidden'), contextItem('deleteSelected')&&contextItem('deleteSelected').getAttribute('label'));
      check('automatic-tag options are present and reflect the pref', !!contextItem('showAutomatic') && contextItem('showAutomatic').getAttribute('type')==='checkbox' && contextItem('showAutomatic').getAttribute('checked')==='true' && !!contextItem('deleteAutomatic'), contextItem('showAutomatic')&&contextItem('showAutomatic').getAttribute('checked'));
      if (contextMenu) contextMenu.hidePopup();
      const betaMenuRow=rows().find(tr=>tr.__zoteroTagSortName==='Beta');
      if (betaMenuRow) { betaMenuRow.click(); await this.sleep(900); }
      const selectedCount=plugin?plugin.getOverviewSelectedTags(w,menuContainer).size:-1;
      alphaMenuRow=rows().find(tr=>tr.__zoteroTagSortName==='Alpha');
      if (alphaMenuRow) fireContext(alphaMenuRow);
      await this.waitFor(()=>!!contextMenu && contextMenu.state==='open', 4000);
      check('batch delete lists the selected tag count', selectedCount===2 && !!contextItem('deleteSelected') && !contextItem('deleteSelected').hasAttribute('hidden') && contextItem('deleteSelected').getAttribute('label').includes('2'), {selectedCount, label:contextItem('deleteSelected')&&contextItem('deleteSelected').getAttribute('label')});
      if (contextMenu) contextMenu.hidePopup();
      if (betaMenuRow) { betaMenuRow.click(); await this.sleep(900); }
      check('deselecting returns to one selected tag', plugin && plugin.getOverviewSelectedTags(w,menuContainer).size===1, plugin && plugin.getOverviewSelectedTags(w,menuContainer).size);
      if (plugin) {
        const inst=plugin.getTagSelectorInstance(w, menuContainer);
        if (inst) {
          const actionMethods=['openColorPickerWindow','openRenamePrompt','openTagSplitterWindow','openDeletePrompt'];
          const originalMethods={}; const actionCalls={}; const originalContext=inst.contextTag;
          for (const m of actionMethods) { originalMethods[m]=inst[m]; inst[m]=async function(){ actionCalls[m]=this.contextTag&&this.contextTag.name; }; }
          for (const action of ['color','split']) {
            await plugin.executeOverviewTagAction(w, menuContainer, panel, action, 'Alpha');
          }
          check('color/split actions invoke the native tag dialogs for the clicked tag', actionCalls.openColorPickerWindow==='Alpha' && actionCalls.openTagSplitterWindow==='Alpha' && !actionCalls.openRenamePrompt && inst.contextTag===originalContext, {actionCalls, restored:inst.contextTag===originalContext});
          for (const m of actionMethods) inst[m]=originalMethods[m];
        }
      }

      // Custom rename dialog: styled in-panel UI, validation, Esc, Enter.
      const chooseContextAction=(action)=>{
        const item=contextItem(action);
        fireCommand(item);
        if (contextMenu && contextMenu.state==='open') contextMenu.hidePopup();
      };
      let renameRow=rows().find(tr=>tr.__zoteroTagSortName==='Extra 01');
      if (renameRow) fireContext(renameRow);
      await this.waitFor(()=>!!contextMenu && contextMenu.state==='open', 4000);
      chooseContextAction('rename');
      await this.waitFor(()=>!!panel.querySelector('.zotero-tag-sort-rename-overlay'), 4000);
      const renameOverlay=panel.querySelector('.zotero-tag-sort-rename-overlay');
      const renameDialog=renameOverlay&&renameOverlay.querySelector('.zotero-tag-sort-rename-dialog');
      const renameInput=renameOverlay&&renameOverlay.querySelector('.zotero-tag-sort-rename-input');
      const renameConfirm=renameOverlay&&renameOverlay.querySelector('.zotero-tag-sort-rename-confirm');
      const renameCancel=renameOverlay&&renameOverlay.querySelector('.zotero-tag-sort-rename-cancel');
      const renameError=renameOverlay&&renameOverlay.querySelector('.zotero-tag-sort-rename-error');
      check('rename uses a styled in-panel dialog prefilled with the tag name', !!renameDialog && renameDialog.getAttribute('role')==='dialog' && renameDialog.getAttribute('aria-modal')==='true' && !!renameInput && renameInput.value==='Extra 01' && d.activeElement===renameInput && renameDialog.contains(renameInput) && w.getComputedStyle(renameDialog).borderRadius !== '0px', renameInput&&renameInput.value);
      check('rename dialog has cancel/confirm buttons and a hint', !!renameCancel && !!renameConfirm && !!renameOverlay.querySelector('.zotero-tag-sort-rename-hint') && renameOverlay.querySelector('.zotero-tag-sort-rename-hint').textContent.includes('Enter'), renameOverlay&&renameOverlay.querySelector('.zotero-tag-sort-rename-hint')&&renameOverlay.querySelector('.zotero-tag-sort-rename-hint').textContent);
      if (renameInput && renameConfirm && renameError) {
        renameInput.value='   ';
        renameConfirm.click(); await this.sleep(120);
        check('rename dialog rejects an empty tag name', !renameError.hidden && renameError.textContent==='标签名称不能为空。' && renameDialog.isConnected && !!Zotero.Tags.getID('Extra 01'), {error:renameError.textContent, connected:renameDialog.isConnected});
        renameInput.value='Extra 01';
        renameInput.dispatchEvent(new w.KeyboardEvent('keydown',{bubbles:true,cancelable:true,key:'Escape'})); await this.sleep(150);
        check('Escape closes the rename dialog without changing the tag', !panel.querySelector('.zotero-tag-sort-rename-overlay') && !!Zotero.Tags.getID('Extra 01'), !!Zotero.Tags.getID('Extra 01'));
        renameRow=rows().find(tr=>tr.__zoteroTagSortName==='Extra 01');
        if (renameRow) fireContext(renameRow);
        await this.waitFor(()=>!!contextMenu && contextMenu.state==='open', 4000);
        chooseContextAction('rename');
        await this.waitFor(()=>!!panel.querySelector('.zotero-tag-sort-rename-overlay'), 4000);
        const renameInput2=panel.querySelector('.zotero-tag-sort-rename-input');
        renameInput2.value='Extra 01 Renamed';
        renameInput2.dispatchEvent(new w.KeyboardEvent('keydown',{bubbles:true,cancelable:true,key:'Enter'}));
        await this.waitFor(()=>!panel.querySelector('.zotero-tag-sort-rename-overlay') && !!rows().find(tr=>tr.__zoteroTagSortName==='Extra 01 Renamed'), 7000);
        check('Enter confirms the rename and refreshes the overview', !!rows().find(tr=>tr.__zoteroTagSortName==='Extra 01 Renamed') && !!Zotero.Tags.getID('Extra 01 Renamed') && !Zotero.Tags.getID('Extra 01'), {renamed:!!Zotero.Tags.getID('Extra 01 Renamed'), original:!!Zotero.Tags.getID('Extra 01')});
        plugin.openRenameDialog(w, menuContainer, panel, 'Extra 01 Renamed');
        const renameInput3=panel.querySelector('.zotero-tag-sort-rename-input');
        const renameConfirm3=panel.querySelector('.zotero-tag-sort-rename-confirm');
        renameInput3.value='Extra 01';
        renameConfirm3.click();
        await this.waitFor(()=>!panel.querySelector('.zotero-tag-sort-rename-overlay') && !!rows().find(tr=>tr.__zoteroTagSortName==='Extra 01'), 7000);
        check('renaming back restores the original tag', !!Zotero.Tags.getID('Extra 01') && !Zotero.Tags.getID('Extra 01 Renamed'), {original:!!Zotero.Tags.getID('Extra 01')});
      }

      // 1–10 columns and selection preservation.
      let countOk=true; const countDetails=[];
      for (const value of [3, 10, 1]) {
        await chooseColumns(String(value));
        const ok=tableCount() === value;
        if (!ok) countOk=false;
        countDetails.push({value, tables:tableCount(), selected:!!(rows().find(tr=>tr.__zoteroTagSortName==='Alpha')||{}).classList && rows().find(tr=>tr.__zoteroTagSortName==='Alpha').classList.contains('selected')});
      }
      check('manual 1–10 column counts render the requested number of tables', countOk, countDetails);
      check('switching column counts preserves the tag selection', countDetails.every(d=>d.selected), countDetails);

      // Automatic columns follow the available pane width.
      await chooseColumns('auto');
      check('auto columns select the auto preference', Number(Zotero.Prefs.get('extensions.zotero-tag-sort.overviewColumnCount', true)) === 0, Zotero.Prefs.get('extensions.zotero-tag-sort.overviewColumnCount', true));
      check('auto columns use 1 column at narrow width', tableCount() === 1, tableCount());
      const oldPanelStyle2=panel.getAttribute('style')||'';
      panel.style.width='1000px'; panel.style.right='auto'; await this.sleep(600);
      check('auto columns use 3 columns at wide width', tableCount() === 3, tableCount());
      panel.style.width='760px'; await this.sleep(600);
      check('auto columns use 2 columns at medium width', tableCount() === 2, tableCount());
      panel.style.width='520px'; await this.sleep(600);
      check('auto columns fall back to 1 column at narrow width', tableCount() === 1, tableCount());
      panel.setAttribute('style', oldPanelStyle2); if (!oldPanelStyle2) panel.removeAttribute('style'); await this.sleep(600);
      await chooseColumns('1');

      // Column width dragging: adjacent columns change, total stays fixed, prefs save.
      const resizer=panel.querySelector('.zotero-tag-sort-all-resizer[data-column-boundary="1"]');
      const headerCells=()=>[...panel.querySelectorAll('thead tr:first-child th')].map(th=>th.getBoundingClientRect().width);
      const beforeWidths=headerCells();
      const totalBefore=beforeWidths.reduce((a,b)=>a+b,0);
      const resizerRect=resizer&&resizer.getBoundingClientRect();
      const widthsBeforePref=Zotero.Prefs.get('extensions.zotero-tag-sort.overviewColumnWidths', true);
      if (resizer && resizerRect) {
        const startX=resizerRect.left+resizerRect.width/2, y=resizerRect.top+resizerRect.height/2;
        resizer.dispatchEvent(new w.MouseEvent('mousedown',{bubbles:true,cancelable:true,button:0,clientX:startX,clientY:y}));
        w.dispatchEvent(new w.MouseEvent('mousemove',{bubbles:true,button:0,clientX:startX+40,clientY:y}));
        await this.sleep(80);
        w.dispatchEvent(new w.MouseEvent('mouseup',{bubbles:true,button:0,clientX:startX+40,clientY:y}));
        await this.sleep(200);
      }
      const afterWidths=headerCells();
      const totalAfter=afterWidths.reduce((a,b)=>a+b,0);
      check('dragging a column boundary resizes the adjacent columns', resizer && afterWidths[0] > beforeWidths[0] + 10 && afterWidths[1] < beforeWidths[1] - 10, {before:beforeWidths, after:afterWidths});
      check('dragging keeps the total table width', Math.abs(totalAfter-totalBefore) <= 1.5, {before:+totalBefore.toFixed(2), after:+totalAfter.toFixed(2)});
      const widthsPref=Zotero.Prefs.get('extensions.zotero-tag-sort.overviewColumnWidths', true);
      check('dragged widths are saved to prefs', widthsPref !== widthsBeforePref && String(widthsPref).split(',').length === 3, JSON.stringify({before:widthsBeforePref, after:widthsPref}));
      check('dragging the index column records a manual index width', Zotero.Prefs.get('extensions.zotero-tag-sort.overviewIndexManualWidth', true) === true, Zotero.Prefs.get('extensions.zotero-tag-sort.overviewIndexManualWidth', true));

      // Close/reopen restores the saved widths.
      const closeBtn=panel.querySelector('.zotero-tag-sort-all-close');
      if (closeBtn) { closeBtn.click(); await this.sleep(350); }
      const closed=!d.querySelector('.zotero-tag-sort-all-panel');
      if (showAll && showAll.isConnected) { showAll.click(); await this.sleep(900); }
      const reopened=d.querySelector('.zotero-tag-sort-all-panel');
      check('closing and reopening the overview restores the saved column widths', closed && !!reopened && reopened.querySelectorAll('.zotero-tag-sort-all-row').length === 10, {closed, reopened:!!reopened});

      // Button visibility prefs apply live through the pref observer.
      const firstSelector=d.querySelector('.zotero-tag-selector');
      const firstBar=()=>firstSelector.querySelector('.tag-selector-sort-bar');
      Zotero.Prefs.set('extensions.zotero-tag-sort.showSortButton', false, true);
      await this.sleep(500);
      check('button visibility pref hides the sort button live', !!firstBar() && !firstBar().querySelector('.tag-selector-sort-button') && !!firstBar().querySelector('.tag-selector-show-all-button'), firstBar() && [...firstBar().children].map(child=>child.className));
      Zotero.Prefs.set('extensions.zotero-tag-sort.showSortButton', true, true);
      await this.sleep(500);
      check('button visibility pref restores the sort button live', !!firstBar() && !!firstBar().querySelector('.tag-selector-sort-button'), firstBar() && [...firstBar().children].map(child=>child.className));

      // Multiple library tabs (Zotero 11): every tab has its own controller.
      const selectorsBefore=[...d.querySelectorAll('.zotero-tag-selector')];
      let tabOpened=false;
      try {
        if (typeof w.ZoteroPane.newLibraryTab === 'function') {
          w.ZoteroPane.newLibraryTab();
          tabOpened=true;
        }
      }
      catch (e) {}
      if (tabOpened) {
        await this.waitFor(()=>d.querySelectorAll('.zotero-tag-selector').length >= selectorsBefore.length + 1, 20000);
        await this.sleep(1500);
      }
      const selectors=[...d.querySelectorAll('.zotero-tag-selector')];
      check('new library tab creates a second tag selector', tabOpened && selectors.length >= selectorsBefore.length + 1, {before:selectorsBefore.length, after:selectors.length});
      if (selectors.length >= 2 && plugin) {
        const second=selectors[selectors.length-1];
        const bars=[...d.querySelectorAll('.tag-selector-sort-bar')];
        check('every library tab gets its own sort bar', bars.length >= 2 && bars.some(bar=>second.contains(bar)), {bars:bars.length});
        const instFirst=plugin.getTagSelectorInstance(w, selectors[0]);
        const instSecond=plugin.getTagSelectorInstance(w, second);
        check('tag selector instances resolve per library tab', !!instFirst && !!instSecond && instFirst !== instSecond, {first:!!instFirst, second:!!instSecond, distinct:instFirst !== instSecond});
        plugin.openAllTagsPanel(w, second);
        await this.waitFor(()=>{ const p=plugin.getAllTagsPanel(w, second); return !!p && p.querySelectorAll('.zotero-tag-sort-all-row').length > 0; }, 15000);
        const secondPanel=plugin.getAllTagsPanel(w, second);
        check('overview opens in the second library tab', !!secondPanel && secondPanel.querySelectorAll('.zotero-tag-sort-all-row').length === 10, secondPanel && secondPanel.querySelectorAll('.zotero-tag-sort-all-row').length);
        if (secondPanel) {
          const firstTagRow=secondPanel.querySelector('.zotero-tag-sort-all-row');
          if (firstTagRow) { firstTagRow.click(); await this.sleep(900); }
          const secondStatus=secondPanel.querySelector('.zotero-tag-sort-all-status').textContent;
          check('selection in the second tab updates its own status', secondStatus.includes('已选 1 个标签'), secondStatus);
          plugin.closeAllTagsPanel(w, second, false);
          await this.sleep(300);
        }
      }

      // Fallback switch: disabling restores the native selector immediately and
      // re-enabling re-injects the plugin UI (including library tabs).
      if (plugin) {
        Zotero.Prefs.set('extensions.zotero-tag-sort.enabled', false, true);
        await this.sleep(700);
        const barsOff=d.querySelectorAll('.tag-selector-sort-bar').length;
        const panelsOff=d.querySelectorAll('.zotero-tag-sort-all-panel').length;
        check('disabling the plugin removes its UI and restores native tags', barsOff === 0 && panelsOff === 0 && plugin.getContainers(w).length >= 2, {barsOff, panelsOff, containers:plugin.getContainers(w).length});
        Zotero.Prefs.set('extensions.zotero-tag-sort.enabled', true, true);
        await this.waitFor(()=>d.querySelectorAll('.tag-selector-sort-bar').length >= 2, 10000);
        await this.sleep(700);
        const selectorsOn=[...d.querySelectorAll('.zotero-tag-selector')];
        check('re-enabling restores a sort bar in every library tab', selectorsOn.every(sel=>!!sel.querySelector('.tag-selector-sort-bar')) && selectorsOn.every(sel=>!!sel.querySelector('.tag-selector-sort-button')), {selectors:selectorsOn.length, bars:d.querySelectorAll('.tag-selector-sort-bar').length});
        const diag=plugin.getCompatDiagnostics().join('\n');
        check('compatibility diagnostics describe the runtime', diag.includes('Compat: Zotero ') && diag.includes('Tag selector containers:') && diag.includes('Enabled: true'), diag);
        // Reopen the overview to confirm the re-patched classes still work.
        const primary=selectorsOn[0];
        if (primary) plugin.toggleAllTagsPanel(w, plugin.getSortBarSuffix(primary));
        await this.sleep(900);
        const reopenedAfterEnable=d.querySelector('.zotero-tag-sort-all-panel');
        check('overview works after re-enabling', !!reopenedAfterEnable && reopenedAfterEnable.querySelectorAll('.zotero-tag-sort-all-row').length === 10, reopenedAfterEnable && reopenedAfterEnable.querySelectorAll('.zotero-tag-sort-all-row').length);
        if (reopenedAfterEnable) plugin.closeAllTagsPanel(w, primary, false);
        await this.sleep(300);
      }

      // Preference schema migration from legacy/invalid values.
      if (plugin) {
        Zotero.Prefs.set('extensions.zotero-tag-sort.prefSchemaVersion', 0, true);
        Zotero.Prefs.set('extensions.zotero-tag-sort.sortMode', 'not-a-mode', true);
        Zotero.Prefs.set('extensions.zotero-tag-sort.overviewColumnWidths', '0,0,0', true);
        Zotero.Prefs.set('extensions.zotero-tag-sort.overviewColumnCount', 99, true);
        const migrated=plugin.migratePreferences();
        const migratedMode=Zotero.Prefs.get('extensions.zotero-tag-sort.sortMode', true);
        const migratedWidths=Zotero.Prefs.get('extensions.zotero-tag-sort.overviewColumnWidths', true);
        const migratedCount=Number(Zotero.Prefs.get('extensions.zotero-tag-sort.overviewColumnCount', true));
        const migratedSchema=Number(Zotero.Prefs.get('extensions.zotero-tag-sort.prefSchemaVersion', true));
        check('preference migration repairs invalid legacy values', migrated && migratedMode === 'alpha-asc' && migratedWidths === '14,64,22' && migratedCount === 10 && migratedSchema === plugin.PREF_SCHEMA_VERSION, {migrated, migratedMode, migratedWidths, migratedCount, migratedSchema});
        check('preference migration is idempotent', plugin.migratePreferences() === false, plugin.migratePreferences());
        Zotero.Prefs.set('extensions.zotero-tag-sort.sortMode', 'alpha-asc', true);
        Zotero.Prefs.set('extensions.zotero-tag-sort.overviewColumnWidths', '14,64,22', true);
        Zotero.Prefs.set('extensions.zotero-tag-sort.overviewColumnCount', 1, true);
        Zotero.Prefs.set('extensions.zotero-tag-sort.overviewIndexManualWidth', false, true);
      }
      // Automatic tags, assigned colors, and deleting automatic tags.
      if (plugin) {
        const container=d.querySelector('.zotero-tag-selector');
        const libID=Zotero.Libraries.userLibraryID;
        if (plugin.getAllTagsPanel(w, container)) plugin.closeAllTagsPanel(w, container, false);
        let book=null;
        try {
          const items=await Zotero.Items.getAll(libID);
          book=items.find(i=>i.isRegularItem && i.isRegularItem() && i.getField('title') === 'Regression two');
        }
        catch (e) {}
        if (book) {
          book.addTag('Auto Only', 1);
          await book.saveTx();
        }
        plugin.toggleAllTagsPanel(w, plugin.getSortBarSuffix(container));
        await this.waitFor(()=>{ const p=plugin.getAllTagsPanel(w, container); return !!p && p.querySelectorAll('.zotero-tag-sort-all-row').length >= 11; }, 12000);
        await this.sleep(300);
        const autoPanel=plugin.getAllTagsPanel(w, container);
        const autoRow=()=>autoPanel && [...autoPanel.querySelectorAll('.zotero-tag-sort-all-row')].find(tr=>tr.__zoteroTagSortName==='Auto Only');
        check('automatic tags are shown when showAutomatic is enabled', !!book && !!autoRow(), {book:!!book, rows:autoPanel&&autoPanel.querySelectorAll('.zotero-tag-sort-all-row').length});
        if (autoPanel) {
          plugin.compat.setShowAutomaticTags(w, container, false);
          await plugin.loadAllTagsPanel(w, container, autoPanel);
          await this.sleep(200);
          check('hiding automatic tags removes them from the overview', !autoRow() && autoPanel.querySelectorAll('.zotero-tag-sort-all-row').length === 10, autoPanel.querySelectorAll('.zotero-tag-sort-all-row').length);
          plugin.compat.setShowAutomaticTags(w, container, true);
          await plugin.loadAllTagsPanel(w, container, autoPanel);
          await this.sleep(200);
          check('showing automatic tags restores them', !!autoRow(), autoPanel.querySelectorAll('.zotero-tag-sort-all-row').length);

          await Zotero.Tags.setColor(libID, 'Beta', '#cc0000');
          await plugin.loadAllTagsPanel(w, container, autoPanel);
          await this.sleep(200);
          const betaColorRow=[...autoPanel.querySelectorAll('.zotero-tag-sort-all-row')].find(tr=>tr.__zoteroTagSortName==='Beta');
          const colorDot=betaColorRow && betaColorRow.querySelector('.zotero-tag-sort-all-color');
          check('assigned tag colors are shown as a colored dot', !!colorDot && w.getComputedStyle(colorDot).backgroundColor === 'rgb(204, 0, 0)', colorDot && w.getComputedStyle(colorDot).backgroundColor);
          await Zotero.Tags.setColor(libID, 'Beta', false);

          await plugin.deleteOverviewTags(w, container, autoPanel, ['Auto Only']);
          await this.sleep(200);
          check('automatic tags can be deleted from the overview', !autoRow() && !Zotero.Tags.getID('Auto Only'), {rows:autoPanel.querySelectorAll('.zotero-tag-sort-all-row').length, tagID:Zotero.Tags.getID('Auto Only')});
          plugin.closeAllTagsPanel(w, container, false);
        }
      }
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
