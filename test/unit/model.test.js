// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Runs the real CavaAlign model through onnxruntime-web in Node on the English reference clip published with the model
// (LibriSpeech test-clean, CC BY 4.0). Needs `npm run fetch-assets -- --reference`; skipped otherwise.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Lamha = require('../../src/lamha.js');

const root = path.join(__dirname, '..', '..'), A = path.join(root, 'assets'), R = path.join(A, 'reference');
const need = ['cavaalign.onnx', 'ort.wasm.bundle.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'].map((f) => path.join(A, f))
  .concat(fs.existsSync(R) ? fs.readdirSync(R).map((f) => path.join(R, f)) : [path.join(R, 'missing')]);
const missing = need.find((f) => !fs.existsSync(f));
const skip = missing ? 'assets missing (run: npm run fetch-assets -- --reference)' : false;

test('model output matches the reference and aligner times reference words', { skip, timeout: 300000 }, async () => {
  const { loadAudio16k } = require('../../src/audio.js'), { inferEmissions } = require('../../src/infer-node.js');
  const wavFile = fs.readdirSync(R).find((f) => f.endsWith('.wav')), exp = JSON.parse(fs.readFileSync(path.join(R, fs.readdirSync(R).find((f) => f.endsWith('.expected.json'))), 'utf8'));
  const x = loadAudio16k(path.join(R, wavFile));
  const { lp, T } = await inferEmissions(x, { assets: A, workers: 2 });
  assert.equal(T, exp.log_probs_frames, 'frame count');
  let sum = 0; for (const v of lp) sum += v;
  assert.ok(Math.abs(sum - exp.log_probs_sum) / Math.abs(exp.log_probs_sum) < 0.002, 'log-prob sum ' + sum + ' vs ' + exp.log_probs_sum);

  // Group the reference words five at a time and align them as if they were caption lines.
  const words = exp.words, lines = [], truth = [];
  for (let i = 0; i < words.length; i += 5) { lines.push(words.slice(i, i + 5).map((w) => w.word).join(' ')); truth.push(words[i].start); }
  const al = Lamha.align(x, lp, T, lines), n = lines.length - 2; // the clip ends mid-word: ignore the last two lines
  const err = al.start.slice(0, n).map((s, i) => Math.abs(s - truth[i])).sort((a, b) => a - b);
  const median = err[Math.floor(err.length / 2)], max = err[err.length - 1];
  console.log('    reference-word start difference: median ' + Math.round(median * 1000) + ' ms, max ' + Math.round(max * 1000) + ' ms over ' + n + ' lines');
  assert.ok(median < 0.08 && max < 0.25, 'median ' + median + ' max ' + max);
});
