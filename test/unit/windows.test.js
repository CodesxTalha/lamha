// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Lamha = require('../../src/lamha.js');

const { V } = Lamha.MODEL;
// Fake model: frame f of a window that starts at sample st is labelled with its absolute frame number st/320 + f.
function fakeRun(w, nSamples) {
  const frames = Math.floor((w.end - w.st) / 320);
  const take = Math.min(frames - w.skip, w.keep), lp = new Float32Array(take * V);
  for (let f = 0; f < take; f++) lp[f * V] = w.st / 320 + w.skip + f;
  return lp;
}

for (const seconds of [1.3, 6.4, 20, 61.7]) {
  test('windows cover ' + seconds + ' s exactly once, in order', () => {
    const n = Math.round(seconds * 16000), plan = Lamha.planWindows(n);
    const { lp, T } = Lamha.stitchWindows(plan.map((w) => fakeRun(w, n)));
    assert.ok(T >= Math.floor(n / 320) - 1 && T <= Math.ceil(n / 320) + 2, 'T=' + T + ' for ' + n + ' samples');
    for (let f = 0; f < T; f++) assert.equal(lp[f * V], f, 'frame ' + f + ' comes from the right place');
  });
}

test('window plan: 6.4 s hops with 3.2 s of left context', () => {
  const plan = Lamha.planWindows(16000 * 20);
  assert.equal(plan.length, 4);
  assert.deepEqual(plan.map((w) => w.skip), [0, 160, 160, 160]);
  assert.deepEqual(plan.map((w) => w.st), [0, 51200, 153600, 256000]);
  assert.ok(plan.every((w) => w.keep === 320));
});
