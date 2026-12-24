// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Lamha contributors. See LICENSE.
'use strict';
// Runs the CavaAlign v1 model (ONNX, int8) with onnxruntime-web's WebAssembly backend inside Node worker threads.
// Needs the files fetched by `npm run fetch-assets` in assets/ (see tools/assets.json). No native dependencies.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const Lamha = require('./lamha.js');

if (!isMainThread && workerData && workerData.lamhaInferWorker) {
  (async () => {
    const dir = workerData.assets;
    const ort = await import(require('url').pathToFileURL(path.join(dir, 'ort.wasm.bundle.min.mjs')).href);
    ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false;
    ort.env.wasm.wasmBinary = fs.readFileSync(path.join(dir, 'ort-wasm-simd-threaded.wasm'));
    ort.env.wasm.wasmPaths = { mjs: require('url').pathToFileURL(path.join(dir, 'ort-wasm-simd-threaded.mjs')).href };
    const sess = await ort.InferenceSession.create(fs.readFileSync(path.join(dir, 'cavaalign.onnx')),
      { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false, enableMemPattern: false });
    parentPort.postMessage({ t: 'ready' });
    parentPort.on('message', async (m) => {
      try {
        const out = await sess.run({ waveform: new ort.Tensor('float32', m.audio, [1, m.audio.length]), lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(m.audio.length)]), [1]) });
        const V = Lamha.MODEL.V, n = Number(out.out_lengths.data[0]), f1 = Math.min(n, m.skip + m.keep);
        const lp = Float32Array.from(out.log_probs.data.subarray(m.skip * V, f1 * V));
        parentPort.postMessage({ t: 'done', id: m.id, lp }, [lp.buffer]);
      } catch (e) { parentPort.postMessage({ t: 'error', id: m.id, msg: String(e && e.stack || e) }); }
    });
  })().catch((e) => parentPort.postMessage({ t: 'error', id: -1, msg: String(e && e.stack || e) }));
}

/**
 * Compute CavaAlign log-probabilities for 16 kHz mono audio.
 * @param {Float32Array} x16 samples in [-1, 1]
 * @param {{assets?: string, workers?: number, onProgress?: (done:number,total:number)=>void}} [opt]
 * @returns {Promise<{lp: Float32Array, T: number}>} lp has T frames x 29 symbols (20 ms per frame)
 */
async function inferEmissions(x16, opt) {
  opt = opt || {};
  const assets = path.resolve(opt.assets || path.join(__dirname, '..', 'assets'));
  for (const f of ['cavaalign.onnx', 'ort.wasm.bundle.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
    if (!fs.existsSync(path.join(assets, f))) throw new Error('Missing ' + f + ' in ' + assets + '. Run: npm run fetch-assets');
  }
  const jobs = Lamha.planWindows(x16.length);
  const nW = Math.max(1, Math.min(opt.workers || Math.max(1, Math.floor(os.cpus().length / 2)), 4, jobs.length));
  const workers = await Promise.all(Array.from({ length: nW }, () => new Promise((res, rej) => {
    const w = new Worker(__filename, { workerData: { lamhaInferWorker: true, assets } });
    w.once('error', rej);
    w.on('message', (m) => { if (m.t === 'ready') { w.removeAllListeners('message'); res(w); } else if (m.t === 'error') rej(new Error(m.msg)); });
  })));
  const parts = new Array(jobs.length); let next = 0, done = 0;
  try {
    await Promise.all(workers.map((w) => new Promise((res, rej) => {
      w.on('error', rej);
      const feed = () => {
        if (next >= jobs.length) return res();
        const j = jobs[next++];
        w.once('message', (m) => { if (m.t === 'error') return rej(new Error(m.msg)); parts[m.id] = m.lp; done++; if (opt.onProgress) opt.onProgress(done, jobs.length); feed(); });
        w.postMessage({ id: j.id, audio: x16.slice(j.st, j.end), skip: j.skip, keep: j.keep });
      };
      feed();
    })));
  } finally { await Promise.all(workers.map((w) => w.terminate())); }
  return Lamha.stitchWindows(parts);
}

module.exports = { inferEmissions };
