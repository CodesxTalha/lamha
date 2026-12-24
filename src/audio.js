// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Lamha contributors. See LICENSE.
'use strict';
// Audio helpers for Node: WAV reading/writing, resampling to 16 kHz mono, optional ffmpeg decoding.
const fs = require('fs');
const { spawnSync } = require('child_process');

/** Parse a RIFF/WAVE buffer (PCM 8/16/24/32-bit or IEEE float32). Returns { sampleRate, channels: Float32Array[] }. */
function parseWav(buf) {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a WAV file');
  let pos = 12, fmt = null, data = null;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4); let size = buf.readUInt32LE(pos + 4); const body = pos + 8;
    if (id === 'fmt ') fmt = { tag: buf.readUInt16LE(body), ch: buf.readUInt16LE(body + 2), sr: buf.readUInt32LE(body + 4), bits: buf.readUInt16LE(body + 14) };
    if (id === 'data') { if (body + size > buf.length) size = buf.length - body; data = buf.subarray(body, body + size); break; }
    pos = body + size + (size & 1);
  }
  if (!fmt || !data) throw new Error('WAV: missing fmt or data chunk');
  let tag = fmt.tag;
  if (tag === 0xFFFE) tag = buf.readUInt16LE(pos + 8 + 24); // WAVE_FORMAT_EXTENSIBLE: sub-format code
  const bps = fmt.bits / 8, n = Math.floor(data.length / (bps * fmt.ch));
  const channels = Array.from({ length: fmt.ch }, () => new Float32Array(n));
  for (let i = 0; i < n; i++) for (let c = 0; c < fmt.ch; c++) {
    const o = (i * fmt.ch + c) * bps; let v;
    if (tag === 3 && fmt.bits === 32) v = data.readFloatLE(o);
    else if (tag === 1 && fmt.bits === 16) v = data.readInt16LE(o) / 32768;
    else if (tag === 1 && fmt.bits === 24) v = data.readIntLE(o, 3) / 8388608;
    else if (tag === 1 && fmt.bits === 32) v = data.readInt32LE(o) / 2147483648;
    else if (tag === 1 && fmt.bits === 8) v = (data[o] - 128) / 128;
    else throw new Error('WAV: unsupported format (tag ' + tag + ', ' + fmt.bits + ' bit)');
    channels[c][i] = v;
  }
  return { sampleRate: fmt.sr, channels };
}

/** Encode mono Float32Array as a 16-bit PCM WAV buffer. */
function encodeWav(x, sampleRate) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sampleRate, 24); b.writeUInt32LE(sampleRate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2);
  return b;
}

/** Windowed-sinc resampler (Hann window, 24 taps per side). Returns a new Float32Array at `to` Hz. */
function resample(x, from, to) {
  if (from === to) return x;
  const ratio = from / to, n = Math.floor(x.length / ratio), out = new Float32Array(n);
  const fc = Math.min(1, to / from) * 0.97, half = 24, scale = Math.max(1, ratio);
  for (let i = 0; i < n; i++) {
    const c = i * ratio, i0 = Math.ceil(c - half * scale), i1 = Math.floor(c + half * scale); let s = 0, w = 0;
    for (let k = Math.max(0, i0); k <= Math.min(x.length - 1, i1); k++) {
      const d = (k - c) / scale, a = d * fc * Math.PI, sinc = a === 0 ? 1 : Math.sin(a) / a, win = 0.5 + 0.5 * Math.cos(Math.PI * d / half);
      const v = sinc * win; s += x[k] * v; w += v;
    }
    out[i] = w ? s / w : 0;
  }
  return out;
}

/** Mono 16 kHz Float32Array from a WAV buffer (channels averaged, resampled if needed). */
function wavTo16kMono(buf) {
  const { sampleRate, channels } = parseWav(buf); const n = channels[0].length, m = new Float32Array(n);
  for (const ch of channels) for (let i = 0; i < n; i++) m[i] += ch[i] / channels.length;
  return resample(m, sampleRate, 16000);
}

function hasFfmpeg() { return spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0; }

/** Decode any audio file to mono 16 kHz Float32Array. Plain WAV is read directly; anything else needs ffmpeg on PATH. */
function loadAudio16k(file) {
  const buf = fs.readFileSync(file);
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE') {
    try { return wavTo16kMono(buf); } catch (e) { /* fall through to ffmpeg for unusual WAV encodings */ }
  }
  if (!hasFfmpeg()) throw new Error('Cannot read "' + file + '": only plain PCM/float WAV is supported without ffmpeg. Install ffmpeg or convert to WAV.');
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error('ffmpeg failed: ' + String(r.stderr));
  const b = r.stdout; return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
}

module.exports = { parseWav, encodeWav, resample, wavTo16kMono, loadAudio16k, hasFfmpeg };
