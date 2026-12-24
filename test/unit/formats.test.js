// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../../src/formats.js');

const lines = ['پہلی سطر', 'دوسری سطر', 'تیسری سطر'];
const R = { start: [0.5, 2.25, 61.5], end: [2.0, 3.0, 63.0] };

test('timestamps', () => {
  assert.equal(F.stamp(0, true), '00:00:00,000');
  assert.equal(F.stamp(3661.0075, false), '01:01:01.008');
  assert.equal(F.stamp(-1, true), '00:00:00,000');
});

test('SRT: numbered cues, comma milliseconds, Urdu text untouched, no overlap', () => {
  const srt = F.toSrt(lines, R).split('\n\n').filter(Boolean);
  assert.equal(srt.length, 3);
  assert.equal(srt[0], '1\n00:00:00,500 --> 00:00:02,230\nپہلی سطر');
  assert.ok(srt[1].includes('00:00:02,250 --> 00:00:03,300'));
  assert.ok(srt[2].startsWith('3\n00:01:01,500'));
  const c = F.cues(lines, R);
  c.forEach((q, i) => { assert.ok(q.end > q.start); if (i) assert.ok(q.start >= c[i - 1].end); });
});

test('WebVTT: header and dot milliseconds', () => {
  const vtt = F.toVtt(lines, R);
  assert.ok(vtt.startsWith('WEBVTT\n\n00:00:00.500 --> 00:00:02.230\n'));
});
