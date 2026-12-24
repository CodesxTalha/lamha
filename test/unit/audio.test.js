// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../../src/audio.js');

const tone = (sr, secs, hz) => Float32Array.from({ length: Math.round(sr * secs) }, (_, i) => 0.5 * Math.sin(2 * Math.PI * hz * i / sr));

test('WAV round trip (16-bit PCM)', () => {
  const x = tone(16000, 0.5, 440), w = A.parseWav(A.encodeWav(x, 16000));
  assert.equal(w.sampleRate, 16000);
  assert.equal(w.channels.length, 1);
  let e = 0; for (let i = 0; i < x.length; i++) e = Math.max(e, Math.abs(x[i] - w.channels[0][i]));
  assert.ok(e < 1e-4, 'max error ' + e);
});

test('resampling 48 kHz to 16 kHz keeps a 440 Hz tone', () => {
  const y = A.resample(tone(48000, 1, 440), 48000, 16000), ref = tone(16000, 1, 440);
  assert.ok(Math.abs(y.length - 16000) <= 1);
  let e = 0, n = 0; for (let i = 200; i < y.length - 200; i++) { e += Math.abs(y[i] - ref[i]); n++; }
  assert.ok(e / n < 0.002, 'mean abs error ' + e / n);
});

// Minimal multi-channel WAV writer for the format tests (16-bit PCM, 24-bit PCM or 32-bit float).
function wavBytes(chs, sr, kind) {
  const n = chs[0].length, nc = chs.length, bps = kind === 'pcm24' ? 3 : kind === 'pcm16' ? 2 : 4, tag = kind === 'f32' ? 3 : 1;
  const b = Buffer.alloc(44 + n * nc * bps);
  b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(tag, 20); b.writeUInt16LE(nc, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * nc * bps, 28); b.writeUInt16LE(nc * bps, 32); b.writeUInt16LE(bps * 8, 34); b.write('data', 36); b.writeUInt32LE(n * nc * bps, 40);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) {
    const v = chs[c][i];
    if (kind === 'f32') b.writeFloatLE(v, o); else if (kind === 'pcm16') b.writeInt16LE(Math.round(v * 32767), o); else b.writeIntLE(Math.round(v * 8388607), o, 3);
    o += bps;
  }
  return b;
}

test('stereo is mixed down and resampled by wavTo16kMono', () => {
  const l = tone(44100, 0.5, 300), r = tone(44100, 0.5, 300).map((v) => -v); // opposite phase: the mix must cancel
  const same = A.wavTo16kMono(wavBytes([l, l], 44100, 'pcm16')), cancel = A.wavTo16kMono(wavBytes([l, r], 44100, 'pcm16'));
  assert.ok(Math.abs(same.length - 8000) <= 1);
  assert.ok(Math.max(...same.slice(100, 7900)) > 0.4);
  assert.ok(Math.max(...cancel.map(Math.abs)) < 0.01);
});

test('24-bit PCM and 32-bit float WAV files are read', () => {
  const x = tone(16000, 0.25, 500);
  for (const kind of ['pcm24', 'f32']) {
    const w = A.parseWav(wavBytes([x], 16000, kind)); let e = 0;
    for (let i = 0; i < x.length; i++) e = Math.max(e, Math.abs(x[i] - w.channels[0][i]));
    assert.ok(e < 1e-4, kind + ' error ' + e);
  }
});

test('rejects data that is not a WAV file', () => {
  assert.throws(() => A.parseWav(Buffer.from('not a wav file at all, just text')), /WAV|RIFF/i);
});
