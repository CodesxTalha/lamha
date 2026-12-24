// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Repository hygiene: nothing personal, nothing large, no media or fonts. Runs over the files git would publish
// (or, outside a git checkout, every file except assets/, dist/ and node_modules/).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..', '..');
function files() {
  const g = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' });
  if (g.status === 0 && g.stdout) return g.stdout.split('\0').filter(Boolean).filter((f) => fs.existsSync(path.join(root, f)));
  const out = []; (function walk(d) { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) {
    const rel = path.join(d, e.name); if (e.isDirectory()) { if (!['.git', 'node_modules', 'assets', 'dist'].includes(e.name)) walk(rel); } else out.push(rel); } })('.');
  return out.map((f) => f.replace(/^\.\//, ''));
}
const F = files();

test('no media, font or model files are committed', () => {
  const bad = F.filter((f) => /\.(wav|mp3|m4a|flac|ogg|opus|aac|mp4|mov|mkv|png|jpe?g|gif|webp|ttf|otf|woff2?|onnx|wasm|f32|zip|gz)$/i.test(f));
  assert.deepEqual(bad, [], 'unexpected binary files');
});

test('no large files', () => {
  const big = F.filter((f) => fs.statSync(path.join(root, f)).size > 2 * 1024 * 1024);
  assert.deepEqual(big, []);
});

test('no personal data, local paths or machine names', () => {
  // Patterns are assembled from pieces so this file does not contain them itself.
  const pats = [['/ho', 'me/'], ['/me', 'dia/'], ['vo', 'zxp'], ['An', 'ees'], ['C:', '\\\\Users'], ['/Us', 'ers/']].map((p) => new RegExp(p.join('').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
  const arabic = new RegExp('\u0627\u0646\u06CC\u0633'); // a personal name in Urdu script
  const hits = [];
  for (const f of F) {
    const t = fs.readFileSync(path.join(root, f), 'utf8');
    for (const p of pats) if (p.test(t)) hits.push(f + ' matches ' + p);
    if (arabic.test(t)) hits.push(f + ' contains a personal name in Urdu script');
    const owner = t.replace(/github\.com\/CodesxTalha\/lamha/g, '').replace(/CodesxTalha\/lamha/g, '').replace(/Copyright \(C\) 2026 Talha\b/g, '');
    if (f !== 'test/unit/hygiene.test.js' && new RegExp('tal' + 'ha', 'i').test(owner)) hits.push(f + ' mentions the repository owner outside a repository URL');
    if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(t.replace(/https?:\/\/\S+/g, '').replace(/noreply@users\.noreply\.github\.com/g, ''))) hits.push(f + ' contains an e-mail address');
  }
  assert.deepEqual(hits, []);
});

test('required project files exist', () => {
  for (const f of ['LICENSE', 'README.md', 'THIRD_PARTY_NOTICES.md', 'CHANGELOG.md', 'CONTRIBUTING.md', 'SECURITY.md', 'package.json', 'tools/assets.json'])
    assert.ok(F.includes(f), f + ' is missing');
  const lic = fs.readFileSync(path.join(root, 'LICENSE'), 'utf8');
  assert.match(lic, /GNU AFFERO GENERAL PUBLIC LICENSE\s+Version 3, 19 November 2007/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).license, 'AGPL-3.0-or-later');
});

test('every source file carries an SPDX licence line', () => {
  const src = F.filter((f) => /^(src|bin|tools|test)\/.*\.(js)$/.test(f));
  const missing = src.filter((f) => !/SPDX-License-Identifier: AGPL-3\.0-or-later/.test(fs.readFileSync(path.join(root, f), 'utf8').slice(0, 400)));
  assert.deepEqual(missing, []);
});
