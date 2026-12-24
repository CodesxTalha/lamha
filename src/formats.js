// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Lamha contributors. See LICENSE.
'use strict';
// Text outputs for aligned lines. A cue runs from a line's start until the next line starts (minus 20 ms),
// or, for the last line / after a long pause, until the estimated end of speech of that line.
function cues(lines, R) {
  return lines.map((text, i) => {
    const s = R.start[i], next = i + 1 < lines.length ? R.start[i + 1] - 0.02 : Infinity;
    const e = Math.max(s + 0.1, Math.min(next, R.end[i] + 0.3));
    return { index: i + 1, text, start: s, end: e };
  });
}
function stamp(t, comma) {
  const ms = Math.round(Math.max(0, t) * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, f = ms % 1000;
  const p = (n, w) => String(n).padStart(w, '0');
  return p(h, 2) + ':' + p(m, 2) + ':' + p(s, 2) + (comma ? ',' : '.') + p(f, 3);
}
function toSrt(lines, R) { return cues(lines, R).map((c) => c.index + '\n' + stamp(c.start, true) + ' --> ' + stamp(c.end, true) + '\n' + c.text + '\n').join('\n'); }
function toVtt(lines, R) { return 'WEBVTT\n\n' + cues(lines, R).map((c) => stamp(c.start, false) + ' --> ' + stamp(c.end, false) + '\n' + c.text + '\n').join('\n'); }
module.exports = { cues, toSrt, toVtt, stamp };
