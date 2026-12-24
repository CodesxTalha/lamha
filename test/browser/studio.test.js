// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Lamha Studio in a real (headless) Chromium-family browser: builds the page, drives it through CDP and checks the results.
// Needs: built assets (npm run fetch-assets), Node 22+ (WebSocket), Brave/Chrome/Chromium (or set BROWSER=/path), and for the
// export test ffprobe + ffmpeg. Each part skips with a reason when something is missing. Set FONT_FILE=/path/to/font.ttf to
// choose the Urdu font used in the page (Noto Nastaliq Urdu is picked up from common system locations).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { Browser, findBrowser } = require('../helpers/cdp.js');
const { makeScenario } = require('../helpers/synth.js');
const { gradientPng } = require('../helpers/png.js');
const { encodeWav } = require('../../src/audio.js');
const Lamha = require('../../src/lamha.js');

const root = path.join(__dirname, '..', '..'), A = path.join(root, 'assets'), REF = path.join(A, 'reference');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'tools', 'assets.json'), 'utf8'));
const haveAssets = manifest.assets.filter((f) => f.group !== 'reference').every((f) => fs.existsSync(path.join(A, f.file)));
const refWav = fs.existsSync(REF) && fs.readdirSync(REF).find((f) => f.endsWith('.wav'));
const hasTool = (n) => spawnSync(n, ['-version'], { stdio: 'ignore' }).status === 0;
const fontCandidates = [process.env.FONT_FILE, '/usr/share/fonts/noto/NotoNastaliqUrdu-Regular.ttf', '/usr/share/fonts/truetype/noto/NotoNastaliqUrdu-Regular.ttf',
  '/usr/share/fonts/google-noto/NotoNastaliqUrdu-Regular.ttf', '/Library/Fonts/NotoNastaliqUrdu-Regular.ttf'].filter(Boolean);
const FONT = fontCandidates.find((f) => fs.existsSync(f));
const skipAll = !haveAssets ? 'assets missing (run: npm run fetch-assets)' : !findBrowser() ? 'no Chromium-family browser found (set BROWSER=...)' : typeof WebSocket === 'undefined' ? 'Node 22+ needed (WebSocket)' : false;

const URDU = ['یہ ایک چھوٹا سا جملہ ہے', 'ہم صبح سویرے اٹھ کر چلتے ہیں', 'بادل آسمان پر چھا گئے'];
let browser, page, tmp, htmlUrl;

test.before(async () => {
  if (skipAll) return;
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lamha-studio-test-'));
  const out = path.join(tmp, 'lamha-studio.html');
  const b = spawnSync(process.execPath, [path.join(root, 'tools', 'build.js'), '--out', out], { encoding: 'utf8' });
  assert.equal(b.status, 0, b.stderr);
  htmlUrl = 'file://' + out.split(path.sep).map(encodeURIComponent).join('/').replace(/^\/?/, '/');
  browser = await Browser.launch();
  page = await browser.page(htmlUrl);
  await page.waitFor('window.__ready===true', 90000);
});
test.after(() => { if (browser) browser.close(); if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

test('page loads without errors and asks the user for an Urdu font', { skip: skipAll }, async () => {
  const banner = await page.eval("document.getElementById('fontBanner').textContent");
  assert.match(banner, /No Urdu font loaded/);
  assert.equal(await page.eval("document.title"), 'Lamha Studio');
  assert.equal(await page.eval("document.getElementById('heading').value.length>0 && !/\\u0645\\u062d\\u0645\\u062f/.test(document.getElementById('credit').value)"), true, 'neutral default heading and credit');
  assert.deepEqual(page.logs.filter((l) => /^(EXC|error)/.test(l)), []);
});

test('a user-supplied font file is accepted and the warning goes away', { skip: skipAll || (!FONT && 'no Urdu font file found (set FONT_FILE=...)') }, async () => {
  await page.setFiles('#fontFile', [FONT]);
  await page.waitFor('S.fontOK===true', 30000);
  assert.equal(await page.eval("document.getElementById('fontBanner').textContent"), '');
  assert.equal(await page.eval("document.fonts.check('40px LamhaUser')"), true);
});

test('line-width warning: a line wider than the image is flagged, a short one is not', { skip: skipAll }, async () => {
  const long = Array(10).fill('یہ ایک بہت لمبی سطر ہے').join(' ');
  await page.eval(`script.value=${JSON.stringify(URDU[0] + '\n' + long)};script.dispatchEvent(new Event('input'));1`);
  await page.waitFor('S.lines.length===2&&S.lines[1].width>0', 10000);
  const r = JSON.parse(await page.eval('JSON.stringify({w:S.lines.map(l=>Math.round(l.width)),max:LAY.maxLineW,msg:lineStatus(1).msgs[0],cnt:lncount.textContent,sum:summary&&document.getElementById("summary").textContent})'));
  assert.ok(r.w[0] < r.max, 'short line fits: ' + r.w[0]);
  assert.ok(r.w[1] > r.max, 'long line too wide: ' + r.w[1]);
  assert.match(r.msg, /^Too wide/);
  assert.match(r.cnt, /1 too wide/);
});

test('aligns the English reference recording in the browser (real model)', { skip: skipAll || (!refWav && 'reference clip missing (npm run fetch-assets -- --reference)'), timeout: 600000 }, async () => {
  const exp = JSON.parse(fs.readFileSync(path.join(REF, fs.readdirSync(REF).find((f) => f.endsWith('.expected.json'))), 'utf8')).words;
  const lines = [], truth = []; for (let i = 0; i < exp.length; i += 5) { lines.push(exp.slice(i, i + 5).map((w) => w.word).join(' ')); truth.push(exp[i].start); }
  await page.setFiles('#audioFile', [path.join(REF, refWav)]); await page.waitFor('S.audio&&S.audio.dur>20', 60000);
  await page.eval(`script.value=${JSON.stringify(lines.join('\n'))};script.dispatchEvent(new Event('input'));1`);
  await page.waitFor('S.lines.length===' + lines.length, 10000);
  await page.eval('btnAlign.click();1');
  await page.waitFor('S.aligned===true||/failed/i.test(document.getElementById("status").textContent)', 400000);
  assert.equal(await page.eval('S.aligned'), true, await page.eval('document.getElementById("status").textContent'));
  const starts = JSON.parse(await page.eval('JSON.stringify(S.lines.map(l=>l.start))')), n = lines.length - 2;
  const err = starts.slice(0, n).map((s, i) => Math.abs(s - truth[i])).sort((a, b) => a - b);
  console.log('    in-page alignment vs reference words: median ' + Math.round(err[n >> 1] * 1000) + ' ms, max ' + Math.round(err[n - 1] * 1000) + ' ms');
  assert.ok(err[n >> 1] < 0.08 && err[n - 1] < 0.25);
});

test('export: MP4 is H.264 1080x1920 + AAC with the right duration and visible captions', { skip: skipAll || (!hasTool('ffprobe') || !hasTool('ffmpeg') ? 'ffmpeg/ffprobe not installed' : false), timeout: 600000 }, async () => {
  const sc = makeScenario(URDU, { gaps: [1.5, 1.2, 1.2], perWord: 0.5 });
  fs.writeFileSync(path.join(tmp, 'voice.wav'), encodeWav(sc.x, 16000)); fs.writeFileSync(path.join(tmp, 'pic.png'), gradientPng(960, 640));
  await page.eval("S.emis=null;S.aligned=false;1");
  await page.setFiles('#audioFile', [path.join(tmp, 'voice.wav')]); await page.waitFor('S.audio&&Math.abs(S.audio.dur-' + (sc.x.length / 16000) + ')<0.05', 60000);
  await page.setFiles('#imgFile', [path.join(tmp, 'pic.png')]); await page.waitFor('S.img', 30000);
  await page.eval(`script.value=${JSON.stringify(URDU.join('\n'))};script.dispatchEvent(new Event('input'));1`);
  await page.waitFor('S.lines.length===3', 10000);
  await page.eval(`S.lines.forEach((l,i)=>{l.start=${JSON.stringify(sc.truth)}[i];l.manual=true});renderAll();updateButtons();1`);
  const D = await page.eval('videoDur()');
  await page.eval('window.__lastExport=null;btnExport.click();1');
  await page.waitFor('window.__lastExport!=null', 300000, 1000);
  const res = await page.eval('JSON.stringify(window.__lastExport)'); assert.ok(!JSON.parse(res).error, res);
  await page.waitFor('1', 100); await new Promise((r) => setTimeout(r, 1500));
  const mp4 = fs.readdirSync(browser.downloads).map((f) => path.join(browser.downloads, f)).find((f) => f.endsWith('.mp4')); assert.ok(mp4, 'download found');
  if (process.env.KEEP_MP4) fs.copyFileSync(mp4, process.env.KEEP_MP4); // debugging aid: keep the exported file
  const pr = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', mp4], { encoding: 'utf8' }).stdout);
  const v = pr.streams.find((s) => s.codec_type === 'video'), a = pr.streams.find((s) => s.codec_type === 'audio');
  assert.equal(v.codec_name, 'h264'); assert.equal(v.width, 1080); assert.equal(v.height, 1920);
  assert.ok(Math.abs(eval(v.avg_frame_rate) - 30) < 0.5, 'frame rate ' + v.avg_frame_rate);
  assert.equal(a.codec_name, 'aac');
  assert.ok(Math.abs(parseFloat(pr.format.duration) - D) < 0.25, 'duration ' + pr.format.duration + ' vs ' + D);
  assert.ok(fs.statSync(mp4).size > 200 * 1024);
  // Captions are drawn where expected: compare the caption band of a frame before and during the first caption.
  const band = (t) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', mp4, '-frames:v', '1', '-vf', 'crop=860:140:110:1180', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 26 });
    const px = r.stdout, sorted = Uint8Array.from(px).sort(), med = sorted[sorted.length >> 1]; let n = 0; for (const p of px) if (Math.abs(p - med) > 60) n++; return n; };
  const trim = 0.8; // default start trim: video time = audio time - trim
  const before = band(sc.truth[0] - trim - 0.4), during = band(sc.truth[0] - trim + 1.2);
  console.log('    caption-band dark pixels: before first caption ' + before + ', during ' + during + '; file ' + (fs.statSync(mp4).size / 1048576).toFixed(1) + ' MB; font ' + (FONT ? path.basename(FONT) : 'none'));
  assert.ok(before < 200 && during > 1500, 'before ' + before + ', during ' + during);
});

test('works offline: after a full session the page has requested no http(s) resources', { skip: skipAll }, async () => {
  const urls = JSON.parse(await page.eval("JSON.stringify(performance.getEntriesByType('resource').map(e=>e.name))"));
  assert.deepEqual(urls.filter((u) => /^https?:/i.test(u)), []);
});
