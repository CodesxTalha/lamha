// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Talha. See LICENSE.
'use strict';
// The build script must turn tester/ + src/ + assets/ into one deterministic HTML file. Needs `npm run fetch-assets`; skipped otherwise.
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
    assert.ok(html.length > 10e6 && html.length < 30e6, 'size ' + html.length);
    assert.match(html, /<meta charset="windows-1252">/);
    assert.match(html, /<title>Lamha tester<\/title>/);
    assert.ok(html.includes('https://github.com/CodesxTalha/lamha'), 'repository link in the About box');
    for (const k of ['model', 'wasm', 'ort', 'glue']) assert.ok(html.includes('BIN={' + k + ':"') || html.includes('\n' + k + ':"'), 'asset ' + k);
    assert.ok(!/\{\{[A-Z_]+\}\}/.test(html.replace(/BIN=\{[\s\S]*$/, '')), 'all template placeholders replaced');
    assert.ok(!/@(BIN|LAMHA|FORMATS|APP)@/.test(html.replace(/const BIN=\{[\s\S]*$/, '')), 'all script placeholders replaced');
    assert.ok(!/[^\x00-\x7f]/.test(html.slice(0, html.indexOf('const BIN='))), 'page text is ASCII (escaped)');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('fetched assets match the checksums in tools/assets.json', { skip }, () => {
  for (const f of manifest.assets.filter((x) => x.group !== 'reference')) {
    assert.equal(sha(path.join(root, 'assets', f.file)), f.sha256, f.file);
  }
});
