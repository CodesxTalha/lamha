#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Lamha contributors. See LICENSE.
'use strict';
// Builds dist/lamha-studio.html: one self-contained file (app + aligner + model + runtime + MP4 encoder).
//   node tools/build.js [--out file] [--font path/to/font.ttf|otf|woff2] [--repo-url url]
// Binary assets are gzip-compressed and stored as latin-1 strings inside the HTML (about 1.08x overhead);
// the page declares windows-1252 so every byte value survives. Run `npm run fetch-assets` first.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
const out = path.resolve(opt('--out', path.join(root, 'dist', 'lamha-studio.html')));
const fontFile = opt('--font');
const repoUrl = opt('--repo-url', (pkg.homepage || (pkg.repository && pkg.repository.url) || '').replace(/^git\+/, '').replace(/\.git$/, ''));

const A = (f) => {
  const p = path.join(root, 'assets', f);
  if (!fs.existsSync(p)) { console.error('Missing assets/' + f + '. Run: npm run fetch-assets'); process.exit(1); }
  return fs.readFileSync(p);
};
const assets = [ // key used by the app, file, gzip?
  ['model', 'cavaalign.onnx', true],
  ['wasm', 'ort-wasm-simd-threaded.wasm', true],
  ['ort', 'ort.wasm.bundle.min.mjs', true],
  ['glue', 'ort-wasm-simd-threaded.mjs', true],
  ['mb', 'mediabunny.min.mjs', true],
  ['aac', 'mediabunny-aac-encoder.min.mjs', true],
];
const items = [];
for (const [key, file, gz] of assets) {
  let b = A(file);
  // onnxruntime's loader is imported from a data: URL inside a worker, where import.meta.url is not a valid base URL.
  if (key === 'glue') { if (!b.includes('import.meta.url')) throw new Error('unexpected ort glue file'); b = Buffer.from(b.toString('utf8').split('import.meta.url').join('"file:///ort/ort-wasm-simd-threaded.mjs"')); }
  items.push([key, gz ? zlib.gzipSync(b, { level: 9 }) : b, gz]);
}
if (fontFile) { // optional: a font supplied by the person building the file (its licence is theirs to check)
  const b = fs.readFileSync(fontFile); const woff2 = b.subarray(0, 4).toString('latin1') === 'wOF2';
  items.push(['font', woff2 ? b : zlib.gzipSync(b, { level: 9 }), !woff2]);
}
const esc = (b) => b.toString('latin1').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\0/g, '\\x00').replace(/</g, '\\x3c');
const ascii = (js) => js.replace(/[^\x00-\x7f]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const bin = 'const BIN={' + items.map(([k, b]) => k + ':"' + esc(b) + '"').join(',\n') + '};\nconst BIN_RAW=' + JSON.stringify(items.filter((i) => !i[2]).map((i) => i[0])) + ';';

let tpl = fs.readFileSync(path.join(root, 'src/app/template.html'), 'utf8');
if (/[^\x00-\x7f]/.test(tpl)) throw new Error('template.html must be ASCII (use HTML entities)');
tpl = tpl.split('{{VERSION}}').join(pkg.version).split('{{REPO_URL}}').join(repoUrl || '(repository URL not set)');
const core = ascii(fs.readFileSync(path.join(root, 'src/lamha.js'), 'utf8'));
const app = ascii(fs.readFileSync(path.join(root, 'src/app/app.js'), 'utf8'));
for (const [n, s] of [['lamha.js', core], ['app.js', app]]) if (/<\/script/i.test(s)) throw new Error(n + ' contains </script');
const [head, tail] = tpl.replace('/*@LAMHA@*/', () => core).replace('/*@APP@*/', () => app).split('/*@BIN@*/');
const data = Buffer.from(head + bin + tail, 'latin1');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, data);
console.log('wrote ' + path.relative(process.cwd(), out) + '  ' + (data.length / 1048576).toFixed(2) + ' MB  sha256 ' + crypto.createHash('sha256').update(data).digest('hex'));
