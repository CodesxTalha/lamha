// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Lamha contributors. See LICENSE.
'use strict';
// Synthetic test scenario: noise "speech" bursts separated by pauses, plus fake model output (log-probabilities) in which
// every letter of every line is planted at a known time. The planted times are the ground truth for the aligner tests.
// This exercises the Urdu-to-sounds mapping, the CTC search, pause snapping and the review flags. It says nothing about
// the accuracy of the acoustic model on real speech (see docs/ACCURACY.md for that).
const Lamha = require('../../src/lamha.js');

function rng(seed) { let s = seed >>> 0; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

/**
 * @param {string[]} lines Urdu caption lines
 * @param {{gaps?: number[], perWord?: number, lag?: number|((cls:string)=>number), noiseDb?: number, seed?: number}} o
 *   gaps[i] = silence (seconds) before line i (gaps[0] = lead-in); perWord = seconds of "speech" per word.
 * @returns {{x: Float32Array, lp: Float32Array, T: number, truth: number[], lines: string[]}}
 */
function makeScenario(lines, o) {
  o = Object.assign({ perWord: 0.42, lag: 0.02, noiseDb: -60, seed: 7 }, o || {});
  const gaps = o.gaps || lines.map((_, i) => (i === 0 ? 0.6 : 0.6));
  const rand = rng(o.seed), sr = 16000, V = Lamha.MODEL.V, fr = Lamha.MODEL.frame;
  const sl = Lamha.buildSlots(lines);
  const nWords = lines.map((l) => l.split(/\s+/).filter(Boolean).length);
  const dur = nWords.map((n) => n * o.perWord);
  const starts = []; let t = 0;
  lines.forEach((_, i) => { t += gaps[i]; starts.push(t); t += dur[i]; });
  const total = t + 0.8, n = Math.ceil(total * sr), x = new Float32Array(n), amp = Math.pow(10, o.noiseDb / 20);
  for (let i = 0; i < n; i++) x[i] = (rand() * 2 - 1) * amp;
  lines.forEach((_, i) => { // speech-like burst: noise with a syllable-rate amplitude wobble, 8 ms raised-cosine edges
    const a = Math.round(starts[i] * sr), b = Math.round((starts[i] + dur[i]) * sr);
    for (let k = a; k < b; k++) {
      const u = (k - a) / sr, edge = Math.min(1, (k - a) / (0.008 * sr), (b - k) / (0.008 * sr));
      x[k] += (rand() * 2 - 1) * 0.3 * edge * (0.75 + 0.25 * Math.sin(2 * Math.PI * 4 * u));
    }
  });
  const T = Math.ceil(total / fr), lp = new Float32Array(T * V).fill(-12);
  for (let f = 0; f < T; f++) lp[f * V] = -0.01; // blank everywhere
  lines.forEach((_, i) => { // plant one frame per slot, evenly spread over the burst, shifted by the model's lag
    const slots = []; for (let j = 0; j < sl.J; j++) if (sl.lineOf[j] === i && !sl.opt[j]) slots.push(j);
    if (!slots.length) return;
    slots.forEach((j, k) => {
      const cls = k === 0 ? Lamha.startClassOf(sl, j) : 'other';
      const lag = typeof o.lag === 'function' ? o.lag(cls) : o.lag;
      const tt = starts[i] + lag + (k / slots.length) * (dur[i] - 0.1);
      const f = Math.min(T - 1, Math.round(tt / fr)); lp[f * V] = -6; lp[f * V + sl.tok[j][0]] = -0.02;
    });
  });
  return { x, lp, T, truth: starts, lines };
}
module.exports = { makeScenario, rng };
