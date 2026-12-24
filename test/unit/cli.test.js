// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Command-line tool, exercised end to end without the speech model: audio and model output are generated
// (see test/helpers/synth.js) and handed to the CLI through --emissions.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const Lamha = require('../../src/lamha.js');
const { encodeWav } = require('../../src/audio.js');
const { makeScenario } = require('../helpers/synth.js');

const BIN = path.join(__dirname, '..', '..', 'bin', 'lamha.js');
const run = (...a) => spawnSync(process.execPath, [BIN, ...a], { encoding: 'utf8' });
const LINES = ['یہ ایک چھوٹا سا جملہ ہے', 'ہم صبح سویرے اٹھ کر چلتے ہیں', 'بادل آسمان پر چھا گئے'];

test('--version, --help and usage errors', () => {
  assert.equal(run('--version').stdout.trim(), Lamha.VERSION);
  const h = run('--help'); assert.equal(h.status, 0); assert.match(h.stdout, /lamha align/);
  assert.equal(run().status, 2);
  assert.equal(run('align', 'only-one-argument').status, 2);
  assert.equal(run('--no-such-option').status, 2);
});

test('missing input files give a clear error and exit status 1', () => {
  const r = run('align', '/nonexistent/a.wav', '/nonexistent/s.txt');
  assert.equal(r.status, 1); assert.match(r.stderr, /lamha:/);
});

test('align: JSON, SRT, VTT and table outputs from generated audio', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lamha-cli-'));
  try {
    const sc = makeScenario(LINES, { gaps: [0.6, 0.6, 0.6], lag: (c) => Lamha.LEAD[c] });
    const wav = path.join(dir, 'a.wav'), txt = path.join(dir, 's.txt'), em = path.join(dir, 'e.f32');
    fs.writeFileSync(wav, encodeWav(sc.x, 16000)); fs.writeFileSync(txt, '\uFEFF' + LINES.join('\r\n') + '\r\n\r\n');
    fs.writeFileSync(em, Buffer.from(sc.lp.buffer, sc.lp.byteOffset, sc.lp.byteLength));
    const j = run('align', wav, txt, '--emissions', em); assert.equal(j.status, 0, j.stderr);
    const out = JSON.parse(j.stdout);
    assert.equal(out.lines.length, 3);
    out.lines.forEach((l, i) => { assert.equal(l.text, LINES[i]); assert.ok(Math.abs(l.start - sc.truth[i]) < 0.03, 'line ' + (i + 1) + ' start ' + l.start + ' vs ' + sc.truth[i]); assert.equal(l.level, 0); });
    assert.deepEqual(out.summary, { solid: 3, check: 0, attention: 0 });
    for (const ext of ['srt', 'vtt', 'json']) {
      const f = path.join(dir, 'o.' + ext), r = run('align', wav, txt, '--emissions', em, '-o', f);
      assert.equal(r.status, 0, r.stderr); const t = fs.readFileSync(f, 'utf8');
      if (ext === 'srt') assert.match(t, /^1\n00:00:00,[5-6]\d\d --> /);
      if (ext === 'vtt') assert.ok(t.startsWith('WEBVTT'));
      assert.ok(t.includes(LINES[2]));
    }
    const tb = run('align', wav, txt, '--emissions', em, '--format', 'table'); assert.match(tb.stdout, /^\s+1\s+0\.\d+\s+ok/);
    assert.equal(run('align', wav, txt, '--emissions', em, '--format', 'xml').status, 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
