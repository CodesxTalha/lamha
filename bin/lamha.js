#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Lamha contributors. See LICENSE.
'use strict';
const fs = require('fs');
const path = require('path');
const Lamha = require('../src/lamha.js');
const { loadAudio16k } = require('../src/audio.js');
const { toSrt, toVtt } = require('../src/formats.js');

const HELP = `Lamha ${Lamha.VERSION} - forced aligner for Urdu speech

Usage
  lamha align <audio> <script.txt> [options]

  <audio>        voiceover; plain WAV is read directly, other formats need ffmpeg on PATH
  <script.txt>   UTF-8 text, one caption per line (blank lines are ignored)

Options
  -o, --out <file>        write the result to a file; format follows the extension (.json, .srt, .vtt)
      --format <f>        json (default), srt, vtt or table; used when --out is not given
      --assets <dir>      folder with the model files (default: ./assets next to the package)
      --workers <n>       parallel model workers (default: half the CPU cores, max 4)
      --bias <seconds>    override the built-in start-lead correction for mid-speech lines
      --emissions <file>  use model output saved earlier (float32, frames x 29) instead of running the model
      --save-emissions <file>  save the model output for reuse
  -h, --help              show this text
  -v, --version           show the version

Exit status is 0 on success, 1 on errors, 2 on bad usage.`;

function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], val = () => { if (i + 1 >= argv.length) throw new Error('missing value for ' + a); return argv[++i]; };
    if (a === '-h' || a === '--help') o.help = true;
    else if (a === '-v' || a === '--version') o.version = true;
    else if (a === '-o' || a === '--out') o.out = val();
    else if (a === '--format') o.format = val();
    else if (a === '--assets') o.assets = val();
    else if (a === '--workers') o.workers = parseInt(val(), 10);
    else if (a === '--bias') o.bias = parseFloat(val());
    else if (a === '--emissions') o.emissions = val();
    else if (a === '--save-emissions') o.saveEmissions = val();
    else if (a.startsWith('-')) throw new Error('unknown option ' + a);
    else o._.push(a);
  }
  return o;
}
const r3 = (v) => Math.round(v * 1000) / 1000;

async function main() {
  let o;
  try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message + '\n\n' + HELP); return 2; }
  if (o.version) { console.log(Lamha.VERSION); return 0; }
  if (o.help || !o._.length) { console.log(HELP); return o.help ? 0 : 2; }
  if (o._[0] !== 'align' || o._.length !== 3) { console.error('Expected: lamha align <audio> <script.txt>\n\n' + HELP); return 2; }
  const [, audioFile, scriptFile] = o._;
  const lines = Lamha.splitScript(fs.readFileSync(scriptFile, 'utf8'));
  if (!lines.length) throw new Error('The script has no lines.');
  const x = loadAudio16k(audioFile);
  let lp, T;
  if (o.emissions) {
    const b = fs.readFileSync(o.emissions); lp = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); T = lp.length / Lamha.MODEL.V;
  } else {
    const { inferEmissions } = require('../src/infer-node.js');
    const t0 = Date.now();
    ({ lp, T } = await inferEmissions(x, { assets: o.assets, workers: o.workers, onProgress: (d, n) => process.stderr.write('\rmodel ' + d + '/' + n + ' windows'), }));
    process.stderr.write('\rmodel done in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s          \n');
  }
  if (o.saveEmissions) fs.writeFileSync(o.saveEmissions, Buffer.from(lp.buffer, lp.byteOffset, lp.byteLength));
  const R = Lamha.align(x, lp, T, lines, o.bias !== undefined ? { bias: o.bias } : {});
  const A = Lamha.assess(R, lines);
  const result = {
    lamha: Lamha.VERSION, audioSeconds: r3(x.length / 16000),
    lines: lines.map((text, i) => ({ index: i + 1, text, start: r3(R.start[i]), end: r3(R.end[i]), confidence: R.conf ? r3(R.conf[i]) : null, anchored: A[i].anchored, level: A[i].level, flags: A[i].flags, messages: A[i].messages })),
  };
  result.summary = { solid: A.filter((a) => a.level === 0).length, check: A.filter((a) => a.level === 1).length, attention: A.filter((a) => a.level === 2).length };
  const fmt = o.out ? path.extname(o.out).slice(1).toLowerCase() : (o.format || 'json');
  let text;
  if (fmt === 'srt') text = toSrt(lines, R);
  else if (fmt === 'vtt') text = toVtt(lines, R);
  else if (fmt === 'table') text = result.lines.map((l) => String(l.index).padStart(3) + '  ' + l.start.toFixed(3).padStart(8) + '  ' + (l.level === 0 ? 'ok   ' : l.level === 1 ? 'check' : 'WARN ') + '  ' + l.text).join('\n') + '\n';
  else if (fmt === 'json') text = JSON.stringify(result, null, 2) + '\n';
  else throw new Error('unknown format "' + fmt + '" (use json, srt, vtt or table)');
  if (o.out) { fs.writeFileSync(o.out, text); process.stderr.write('wrote ' + o.out + '\n'); } else process.stdout.write(text);
  process.stderr.write(result.summary.solid + ' solid, ' + result.summary.check + ' to check, ' + result.summary.attention + ' need attention (of ' + lines.length + ' lines)\n');
  return 0;
}
main().then((c) => process.exit(c), (e) => { console.error('lamha: ' + (e && e.message || e)); process.exit(1); });
