// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Talha. See LICENSE.
'use strict';
// The tester page in a real (headless) Chromium-family browser: builds the page, loads the English reference clip,
// aligns it with the real model, checks the table and the downloads. Needs `npm run fetch-assets -- --reference`,
// Node 22+ (WebSocket) and a Chromium-based browser (or set BROWSER=/path). Skips with a reason otherwise.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { Browser, findBrowser, sleep } = require('../helpers/cdp.js');

const root = path.join(__dirname, '..', '..'), A = path.join(root, 'assets'), REF = path.join(A, 'reference');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'tools', 'assets.json'), 'utf8'));
const haveAssets = manifest.assets.filter((f) => f.group === 'runtime').every((f) => fs.existsSync(path.join(A, f.file)));
const wav = path.join(REF, 'en_en.testclean1089_134686.00.wav');
const skipAll = !haveAssets ? 'assets missing (run: npm run fetch-assets)' : !fs.existsSync(wav) ? 'reference clip missing (run: npm run fetch-assets -- --reference)'
  : !findBrowser() ? 'no Chromium-family browser found (set BROWSER=...)' : typeof WebSocket === 'undefined' ? 'Node 22+ needed (WebSocket)' : false;

// The lines cover the whole clip. Expected starts are the reference word starts of the first word of each line.
const LINES = ['he hoped there would be stew for dinner', 'turnips and carrots and bruised potatoes', 'and fat mutton pieces to be ladled out in thick peppered flour fattened sauce',
  'stuff it into you his belly counselled him', 'after early nightfall the yellow lamps would light up here and there the squalid quarter of the brothels',
  'hello bertie any good in your mind', 'number ten fresh nelly is waiting on you good night husband the music came nearer and'];
let browser, page, tmp;

test.before(async () => {
  if (skipAll) return;
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lamha-tester-test-'));
  const out = path.join(tmp, 'lamha-tester.html');
  const b = spawnSync(process.execPath, [path.join(root, 'tools', 'build.js'), '--out', out], { encoding: 'utf8' });
  assert.equal(b.status, 0, b.stderr);
  browser = await Browser.launch();
  page = await browser.page('file://' + out.split(path.sep).map(encodeURIComponent).join('/').replace(/^\/?/, '/'));
  await page.waitFor('window.__ready===true', 90000);
});
test.after(() => { if (browser) browser.close(); if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

test('page loads without errors and is plain: one file input, no font, theme or video controls', { skip: skipAll }, async () => {
  assert.equal(await page.eval('document.title'), 'Lamha tester');
  assert.deepEqual(page.logs.filter((l) => /^(EXC|error)/.test(l)), []);
  assert.equal(await page.eval("document.querySelectorAll('input[type=file]').length"), 1, 'only the audio file input');
  assert.equal(await page.eval("document.querySelectorAll('input[type=color],canvas#prev').length"), 0);
});

test('aligns the English reference recording and fills the table', { skip: skipAll, timeout: 300000 }, async () => {
  await page.eval("document.getElementById('script').value=" + JSON.stringify(LINES.join('\n')) + ';1');
  await page.setFiles('#audioFile', [wav]);
  await page.waitFor("!document.getElementById('btnAlign').disabled", 60000);
  await page.eval("document.getElementById('btnAlign').click();1");
  await page.waitFor('window.__done===true', 240000, 1000);
  assert.equal(await page.eval("document.querySelectorAll('#rows tr').length"), LINES.length);
  const starts = JSON.parse(await page.eval("JSON.stringify([...document.querySelectorAll('#rows tr')].map(r=>parseFloat(r.children[2].textContent)))"));
  const ref = JSON.parse(fs.readFileSync(path.join(REF, 'en_en.testclean1089_134686.00.expected.json'), 'utf8')).words;
  let n = 0; const first = LINES.map((l) => { const st = ref[n].start; n += l.split(' ').length; return st; });
  starts.forEach((s, i) => assert.ok(Math.abs(s - first[i]) < 0.12, 'line ' + (i + 1) + ': ' + s + ' vs ' + first[i]));
  assert.equal(await page.eval("document.querySelectorAll('#rows tr')[0].children[5].textContent.startsWith('ok')"), true);
  assert.match(await page.eval("document.getElementById('summary').textContent"), /^7 lines: /);
});

test('SRT, WebVTT and JSON downloads', { skip: skipAll }, async () => {
  for (const id of ['dlSrt', 'dlVtt', 'dlJson']) { await page.eval(`document.getElementById('${id}').click();1`); await sleep(800); }
  const get = (ext) => { const f = fs.readdirSync(browser.downloads).find((n) => n.endsWith(ext)); assert.ok(f, ext + ' downloaded'); return fs.readFileSync(path.join(browser.downloads, f), 'utf8'); };
  assert.match(get('.srt'), /^1\n00:00:00,\d{3} --> /);
  assert.match(get('.vtt'), /^WEBVTT\n\n00:00:00\.\d{3} --> /);
  const j = JSON.parse(get('.json')); assert.equal(j.lines.length, LINES.length); assert.equal(j.lines[0].text, LINES[0]);
});

test('works offline: a full session requested no http(s) resources', { skip: skipAll }, async () => {
  const urls = JSON.parse(await page.eval("JSON.stringify(performance.getEntriesByType('resource').map(e=>e.name))"));
  assert.deepEqual(urls.filter((u) => /^https?:/i.test(u)), []);
});
