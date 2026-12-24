// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Lamha = require('../../src/lamha.js');
const { makeScenario, rng } = require('../helpers/synth.js');

const LINES = ['یہ ایک چھوٹا سا جملہ ہے', 'ہم صبح سویرے اٹھ کر چلتے ہیں', 'بادل آسمان پر چھا گئے', 'اب بارش رک گئی ہے', 'کتاب میز پر رکھی ہے', 'شام کو بازار میں رونق تھی'];
const GAPS = [0.6, 0.03, 0.03, 0.03, 0.6, 0.03]; // pauses before lines 1 and 5, 30 ms elsewhere
const maxErr = (R, sc) => Math.max(...R.start.map((v, i) => Math.abs(v - sc.truth[i])));

test('recovers planted line starts to within 20 ms (model lag matches the calibrated lead)', () => {
  const sc = makeScenario(LINES, { gaps: GAPS, lag: (c) => Lamha.LEAD[c] });
  const R = Lamha.align(sc.x, sc.lp, sc.T, LINES);
  assert.ok(maxErr(R, sc) < 0.02, 'max error ' + maxErr(R, sc));
  assert.equal(R.start.length, LINES.length);
  assert.ok(R.start.every((v, i) => i === 0 || v > R.start[i - 1]), 'starts increase');
});

test('lines after a pause snap to the audio onset even when the model is 80 ms late', () => {
  const sc = makeScenario(LINES, { gaps: GAPS, lag: 0.08 });
  const R = Lamha.align(sc.x, sc.lp, sc.T, LINES);
  for (const i of [0, 4]) {
    assert.ok(R.anch[i], 'line ' + (i + 1) + ' anchored to a pause');
    assert.ok(Math.abs(R.start[i] - sc.truth[i]) < 0.015, 'line ' + (i + 1) + ' error ' + (R.start[i] - sc.truth[i]));
  }
});

test('robust to background noise in the audio (20 dB signal-to-noise)', () => {
  const sc = makeScenario(LINES, { gaps: GAPS, lag: (c) => Lamha.LEAD[c], noiseDb: -26 });
  const R = Lamha.align(sc.x, sc.lp, sc.T, LINES);
  assert.ok(maxErr(R, sc) < 0.04, 'max error ' + maxErr(R, sc));
});

test('confidence is high on clean emissions and the match score is near zero', () => {
  const sc = makeScenario(LINES, { gaps: GAPS, lag: (c) => Lamha.LEAD[c] });
  const R = Lamha.align(sc.x, sc.lp, sc.T, LINES);
  assert.ok(R.conf.every((c) => c > 0.95), 'confidences ' + R.conf.map((c) => c.toFixed(2)));
  assert.ok(R.q.every((q) => q > -0.5));
});

test('a line whose sounds are absent from the audio gets flagged', () => {
  const sc = makeScenario(LINES, { gaps: GAPS, lag: (c) => Lamha.LEAD[c] });
  const V = Lamha.MODEL.V, r = rng(3), lp = Float32Array.from(sc.lp);
  const a = Math.floor((sc.truth[2] - 0.05) / 0.02), b = Math.floor((sc.truth[3] - 0.05) / 0.02); // wreck line 3's frames
  for (let f = a; f < b; f++) { for (let k = 0; k < V; k++) lp[f * V + k] = -4 - r() * 2; lp[f * V] = -0.3; }
  const R = Lamha.align(sc.x, lp, sc.T, LINES);
  const A = Lamha.assess(R, LINES);
  assert.ok(A[2].level >= 1, 'line 3 flagged: ' + JSON.stringify(A[2]));
  assert.ok(A[0].level === 0 && A[5].level === 0, 'untouched lines stay clean');
});

test('lines without Urdu letters are reported instead of crashing', () => {
  const sc = makeScenario([LINES[0], LINES[2]]);
  const lines = [LINES[0], '...', LINES[2]];
  const R = Lamha.align(sc.x, sc.lp, sc.T, lines);
  const A = Lamha.assess(R, lines);
  assert.deepEqual(R.empty, [false, true, false]);
  assert.deepEqual(A[1].flags, ['no-letters']);
  assert.equal(A[1].level, 2);
  assert.ok(Math.abs(R.start[2] - sc.truth[1]) < 0.06);
});

test('vowel-initial lines in the middle of speech get the weak-onset flag', () => {
  const sc = makeScenario(LINES, { gaps: GAPS, lag: (c) => Lamha.LEAD[c] });
  const R = Lamha.align(sc.x, sc.lp, sc.T, LINES);
  const A = Lamha.assess(R, LINES);
  assert.ok(R.weak[3] && !R.anch[3], 'line 4 starts with a vowel (اب) and has no pause before it');
  assert.ok(A[3].flags.includes('weak-onset'));
  assert.ok(!A[2].flags.includes('weak-onset'), 'line 3 starts with a consonant');
});

test('assess(): digits, close lines and low confidence are flagged with readable messages', () => {
  const R = { start: [1, 1.2, 5], q: [0, 0, -3], conf: [0.99, 0.7, 0.3], anch: [true, false, false], weak: [false, false, false] };
  const A = Lamha.assess(R, ['پہلی سطر', 'دوسری 12 سطر', 'تیسری سطر']);
  assert.deepEqual(A[0].flags, []);
  assert.ok(A[1].flags.includes('digits') && A[1].flags.includes('close-to-previous') && A[1].flags.includes('uncertain'));
  assert.equal(A[1].level, 1);
  assert.ok(A[2].flags.includes('mismatch') && A[2].flags.includes('uncertain'));
  assert.equal(A[2].level, 2);
  assert.ok(A[2].messages.every((m) => typeof m === 'string' && m.length > 10));
});

test('the bias option replaces the class-dependent start lead', () => {
  const sc = makeScenario(LINES, { gaps: GAPS, lag: 0.02 });
  const a = Lamha.align(sc.x, sc.lp, sc.T, LINES, { bias: 0 });
  const b = Lamha.align(sc.x, sc.lp, sc.T, LINES, { bias: 0.1 });
  assert.ok(Math.abs((a.start[1] - b.start[1]) - 0.1) < 0.011, 'unanchored line moves by the bias difference');
});
