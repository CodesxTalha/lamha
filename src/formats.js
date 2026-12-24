// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Talha. See LICENSE.
// Result and subtitle writers for aligned lines. Works in Node and in browsers (global LamhaFormats).
// A cue runs from a line's start until the next line starts (minus 20 ms), or, for the last line / after a long
// pause, until the estimated end of speech of that line.
(function (root) {
  'use strict';
  const r3 = (v) => Math.round(v * 1000) / 1000;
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
  /** Plain object with one entry per line: start, end, confidence, review level (0 solid, 1 check, 2 attention), flags, messages. */
  function toResult(lines, R, A, audioSeconds, version) {
    const result = {
      lamha: version, audioSeconds: r3(audioSeconds),
      lines: lines.map((text, i) => ({ index: i + 1, text, start: r3(R.start[i]), end: r3(R.end[i]), confidence: R.conf ? r3(R.conf[i]) : null, anchored: A[i].anchored, level: A[i].level, flags: A[i].flags, messages: A[i].messages })),
    };
    result.summary = { solid: A.filter((a) => a.level === 0).length, check: A.filter((a) => a.level === 1).length, attention: A.filter((a) => a.level === 2).length };
    return result;
  }
  function toJson(result) { return JSON.stringify(result, null, 2) + '\n'; }
  const api = { cues, toSrt, toVtt, stamp, toResult, toJson };
  if (typeof module !== 'undefined') module.exports = api; else root.LamhaFormats = api;
})(typeof self !== 'undefined' ? self : this);
