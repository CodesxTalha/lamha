// SPDX-License-Identifier: AGPL-3.0-or-later
// Lamha tester - a small offline page around the aligner. Copyright (C) 2026 Talha. See LICENSE.
// Loaded after the embedded assets (BIN, BIN_RAW), src/lamha.js (Lamha) and src/formats.js (LamhaFormats).
'use strict';
const $ = (id) => document.getElementById(id);
const S = { file: null, url: null, x16: null, dur: 0, emis: null, lines: [], R: null, A: null, stopAt: null };

// ---- embedded binary assets: latin-1 strings, gzip-compressed except those listed in BIN_RAW ----
const CP = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F };
function s2u8(s) { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) { let c = s.charCodeAt(i); if (c > 255) { c = CP[c]; if (c === undefined) throw new Error('embedded data is corrupt'); } u[i] = c; } return u; }
async function gunzip(u8) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
const cache = {};
function asset(name) { return cache[name] || (cache[name] = (async () => { const raw = s2u8(BIN[name]); return BIN_RAW.includes(name) ? raw : gunzip(raw); })()); }

// ---- model inference in web workers (onnxruntime-web, WebAssembly) ----
const WORKER_SRC = `
let ort = null, sess = null;
self.onmessage = async (e) => { const m = e.data;
  try {
    if (m.t === 'init') {
      ort = await import(m.ortUrl); ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmBinary = m.wasm; ort.env.wasm.wasmPaths = { mjs: m.glueUrl };
      sess = await ort.InferenceSession.create(m.model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false, enableMemPattern: false });
      postMessage({ t: 'ready' });
    } else if (m.t === 'run') {
      const out = await sess.run({ waveform: new ort.Tensor('float32', m.audio, [1, m.audio.length]), lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(m.audio.length)]), [1]) });
      const V = 29, n = Number(out.out_lengths.data[0]), f1 = Math.min(n, m.skip + m.keep);
      const res = new Float32Array((f1 - m.skip) * V); res.set(out.log_probs.data.subarray(m.skip * V, f1 * V)); postMessage({ t: 'done', id: m.id, lp: res }, [res.buffer]);
    }
  } catch (err) { postMessage({ t: 'error', id: m.id, msg: String(err && err.stack || err) }); }
};`;
function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
async function makeWorkers(n) {
  // On file:// a worker cannot import() blob: URLs, but data: URLs work, so onnxruntime's two small scripts are passed as data: URLs.
  const [ortU, glueU, wasm, model] = await Promise.all(['ort', 'glue', 'wasm', 'model'].map(asset));
  const ortUrl = 'data:text/javascript;base64,' + b64(ortU), glueUrl = 'data:text/javascript;base64,' + b64(glueU);
  const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
  const ws = [];
  await Promise.all(Array.from({ length: n }, () => new Promise((res, rej) => {
    const w = new Worker(url); ws.push(w);
    w.onerror = (e) => rej(new Error('worker failed: ' + (e.message || '')));
    w.onmessage = (ev) => { if (ev.data.t === 'ready') { w.onmessage = null; res(); } else if (ev.data.t === 'error') rej(new Error(ev.data.msg)); };
    w.postMessage({ t: 'init', ortUrl, glueUrl, wasm: wasm.slice(), model: model.slice() });
  })));
  return ws;
}
async function inferEmissions(x, onProgress) {
  const jobs = Lamha.planWindows(x.length), cores = navigator.hardwareConcurrency || 4;
  const n = Math.max(1, Math.min(2, Math.floor(cores / 2), jobs.length)); // each worker holds its own copy of the model
  onProgress(0, 'Loading the model (' + n + ' workers)...');
  const workers = await makeWorkers(n), parts = new Array(jobs.length); let next = 0, done = 0;
  try {
    await Promise.all(workers.map((w) => new Promise((res, rej) => {
      const feed = () => {
        if (next >= jobs.length) return res();
        const j = jobs[next++], seg = x.slice(j.st, j.end);
        w.onmessage = (ev) => { if (ev.data.t === 'error') return rej(new Error(ev.data.msg)); parts[ev.data.id] = ev.data.lp; onProgress(0.05 + 0.95 * ++done / jobs.length, 'Listening... ' + done + '/' + jobs.length); feed(); };
        w.postMessage({ t: 'run', id: j.id, audio: seg, skip: j.skip, keep: j.keep }, [seg.buffer]);
      };
      feed();
    })));
  } finally { workers.forEach((w) => w.terminate()); }
  return Lamha.stitchWindows(parts);
}

// ---- audio ----
async function decodeTo16kMono(file) {
  const ab = await file.arrayBuffer();
  const buf = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(ab);
  const ctx = new OfflineAudioContext(1, Math.max(1, Math.ceil(buf.duration * 16000)), 16000), src = ctx.createBufferSource();
  src.buffer = buf; src.connect(ctx.destination); src.start(); // a mono destination mixes the channels down
  return (await ctx.startRendering()).getChannelData(0).slice();
}

// ---- UI ----
function status(msg, cls) { const s = $('status'); s.textContent = msg; s.className = cls || ''; }
function progress(f, msg) { $('bar').style.display = 'block'; $('barf').style.width = Math.round(f * 100) + '%'; status(msg); }
const fmt = (t) => t.toFixed(3);
const FLAG = ['ok', 'check', 'attention'];
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
function drawWave(sel) {
  const c = $('wave'), g = c.getContext('2d'), W = c.width, H = c.height; g.clearRect(0, 0, W, H);
  if (!S.x16) return;
  g.fillStyle = '#9aa3b2'; const per = S.x16.length / W;
  for (let px = 0; px < W; px++) { let m = 0; const a = Math.floor(px * per), b = Math.min(S.x16.length, Math.floor((px + 1) * per)); for (let i = a; i < b; i += 8) { const v = Math.abs(S.x16[i]); if (v > m) m = v; } const h = Math.max(1, Math.min(1, m * 2) * H / 2); g.fillRect(px, H / 2 - h / 2, 1, h); }
  if (S.R) S.R.start.forEach((t, i) => { g.fillStyle = i === sel ? '#c2410c' : '#1d4ed8'; g.fillRect(Math.round(t / S.dur * W), 0, i === sel ? 2 : 1, H); });
}
function renderTable() {
  const tb = $('rows'); tb.textContent = '';
  S.lines.forEach((text, i) => {
    const a = S.A[i], tr = document.createElement('tr'), cell = (t, cls) => { const td = document.createElement('td'); td.textContent = t; if (cls) td.className = cls; tr.appendChild(td); return td; };
    cell(String(i + 1), 'num'); const tx = cell(text, 'tx'); tx.dir = 'rtl';
    cell(fmt(S.R.start[i]), 'num'); cell(fmt(S.R.end[i]), 'num'); cell(S.R.conf ? Math.round(S.R.conf[i] * 100) + '%' : '-', 'num');
    const fl = cell(FLAG[a.level], 'flag ' + FLAG[a.level]); fl.title = a.messages.join(' '); if (a.messages.length) { const m = document.createElement('div'); m.className = 'msg'; m.textContent = a.messages.join(' '); fl.appendChild(m); }
    const b = document.createElement('button'); b.textContent = 'Play'; b.onclick = () => playLine(i); const td = document.createElement('td'); td.appendChild(b); tr.appendChild(td);
    tr.onclick = (e) => { if (e.target !== b) drawWave(i); }; tb.appendChild(tr);
  });
}
function playLine(i) {
  const au = $('aud'); au.currentTime = Math.max(0, S.R.start[i] - 0.2); S.stopAt = i + 1 < S.lines.length ? S.R.start[i + 1] : S.R.end[i] + 0.3; drawWave(i); au.play();
}
$('aud').addEventListener('timeupdate', () => { const au = $('aud'); if (S.stopAt != null && au.currentTime >= S.stopAt) { au.pause(); S.stopAt = null; } });
$('aud').addEventListener('pause', () => { S.stopAt = null; });

$('audioFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  S.R = null; S.emis = null; $('results').style.display = 'none'; $('btnAlign').disabled = true; status('Decoding the audio...');
  try {
    S.x16 = await decodeTo16kMono(f); S.dur = S.x16.length / 16000; S.file = f;
    if (S.url) URL.revokeObjectURL(S.url); S.url = URL.createObjectURL(f); $('aud').src = S.url;
    status(f.name + ': ' + S.dur.toFixed(1) + ' s'); $('btnAlign').disabled = false;
  } catch (err) { S.x16 = null; status('This audio file could not be decoded: ' + (err.message || err), 'bad'); }
});
$('btnAlign').addEventListener('click', async () => {
  const lines = Lamha.splitScript($('script').value);
  if (!S.x16) return status('Choose an audio file first.', 'bad');
  if (!lines.length) return status('Paste the script first, one line per caption.', 'bad');
  const btn = $('btnAlign'); btn.disabled = true; $('results').style.display = 'none';
  try {
    if (!S.emis) S.emis = await inferEmissions(S.x16, progress);
    progress(1, 'Aligning...'); await new Promise((r) => setTimeout(r, 20));
    S.lines = lines; S.R = Lamha.align(S.x16, S.emis.lp, S.emis.T, lines); S.A = Lamha.assess(S.R, lines);
    const n = [0, 0, 0]; S.A.forEach((a) => n[a.level]++);
    $('summary').textContent = lines.length + ' lines: ' + n[0] + ' ok, ' + n[1] + ' to check, ' + n[2] + ' need attention.';
    renderTable(); drawWave(-1); $('results').style.display = 'block'; status('Done.', 'ok'); window.__done = true;
  } catch (err) { console.error(err); status('Alignment failed: ' + (err.message || err), 'bad'); }
  btn.disabled = false; setTimeout(() => { $('bar').style.display = 'none'; }, 1200);
});
function result() { return LamhaFormats.toResult(S.lines, S.R, S.A, S.dur, Lamha.VERSION); }
$('dlJson').onclick = () => download('lamha.json', LamhaFormats.toJson(result()), 'application/json');
$('dlSrt').onclick = () => download('lamha.srt', LamhaFormats.toSrt(S.lines, S.R), 'text/plain');
$('dlVtt').onclick = () => download('lamha.vtt', LamhaFormats.toVtt(S.lines, S.R), 'text/vtt');
window.__ready = true;
