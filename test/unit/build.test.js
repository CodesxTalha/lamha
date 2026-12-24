// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// The build script must turn src/ + assets/ into one deterministic HTML file. Needs `npm run fetch-assets`; skipped otherwise.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..', '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'tools', 'assets.json'), 'utf8'));
const needed = manifest.assets.filter((f) => f.group !== 'reference').map((f) => f.file);
const missing = needed.find((f) => !fs.existsSync(path.join(root, 'assets', f)));
const skip = missing ? 'assets missing (run: npm run fetch-assets)' : false;
const build = (...a) => spawnSync(process.execPath, [path.join(root, 'tools', 'build.js'), ...a], { encoding: 'utf8' });
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

test('build is deterministic and has the expected structure', { skip, timeout: 120000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lamha-build-'));
  try {
    const a = path.join(dir, 'a.html'), b = path.join(dir, 'b.html');
    let r = build('--out', a); assert.equal(r.status, 0, r.stderr + r.stdout);
    r = build('--out', b); assert.equal(r.status, 0, r.stderr);
    assert.equal(sha(a), sha(b), 'two builds are byte-identical');
    const html = fs.readFileSync(a, 'latin1');
    assert.ok(html.length > 12e6 && html.length < 40e6, 'size ' + html.length);
    assert.match(html, /<meta charset="windows-1252">/);
    assert.match(html, /<title>Lamha Studio<\/title>/);
    assert.ok(html.includes('https://github.com/CodesxTalha/lamha'), 'repository link in the About box');
    for (const k of ['model', 'wasm', 'ort', 'glue', 'mb', 'aac']) assert.ok(html.includes('\n' + k + ':"') || html.includes('BIN={' + k + ':"'), 'asset ' + k);
    assert.ok(!/(^|\n)font:"/.test(html), 'no font is embedded by default');
    assert.ok(!/\{\{[A-Z_]+\}\}/.test(html.replace(/BIN=\{[\s\S]*$/, '')), 'all template placeholders replaced');
    assert.ok(!/[^\x00-\x7f]/.test(html.slice(0, html.indexOf('const BIN='))), 'page text is ASCII (escaped)');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('--font embeds a user-supplied font file', { skip, timeout: 120000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lamha-build-'));
  try {
    const font = path.join(dir, 'f.ttf'); fs.writeFileSync(font, Buffer.concat([Buffer.from([0, 1, 0, 0]), crypto.randomBytes(2000)]));
    const out = path.join(dir, 'o.html'); const r = build('--out', out, '--font', font); assert.equal(r.status, 0, r.stderr);
    assert.ok(/(^|\n)font:"/.test(fs.readFileSync(out, 'latin1')));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('fetched assets match the checksums in tools/assets.json', { skip: skip || false }, () => {
  for (const f of manifest.assets.filter((x) => x.group !== 'reference')) {
    assert.equal(sha(path.join(root, 'assets', f.file)), f.sha256, f.file);
  }
});
