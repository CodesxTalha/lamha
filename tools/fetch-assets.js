#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Lamha contributors. See LICENSE.
'use strict';
// Downloads the third-party files listed in tools/assets.json into assets/ and verifies their SHA-256.
//   node tools/fetch-assets.js              runtime + export files (needed to build the app and run the CLI)
//   node tools/fetch-assets.js --reference  also the small public reference clip used by the model smoke test
//   node tools/fetch-assets.js --check      verify what is already in assets/ without downloading
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const dir = path.join(root, 'assets');
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'assets.json'), 'utf8')).assets;
const args = new Set(process.argv.slice(2));
const groups = new Set(['runtime', 'export']); if (args.has('--reference')) groups.add('reference');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

async function get(url) {
  const r = await fetch(url, { redirect: 'follow' });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + url);
  return Buffer.from(await r.arrayBuffer());
}

(async () => {
  let bad = 0;
  for (const a of manifest) {
    if (!groups.has(a.group)) continue;
    const dest = path.join(dir, a.file);
    if (fs.existsSync(dest) && sha(fs.readFileSync(dest)) === a.sha256) { console.log('ok       ' + a.file); continue; }
    if (args.has('--check')) { console.log('MISSING  ' + a.file); bad++; continue; }
    let done = false;
    for (const url of a.urls) {
      try {
        process.stdout.write('fetching ' + a.file + ' ... ');
        const b = await get(url);
        if (sha(b) !== a.sha256) { console.log('checksum mismatch from ' + new URL(url).host); continue; }
        fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, b);
        console.log('ok (' + (b.length / 1048576).toFixed(2) + ' MB, sha256 verified)'); done = true; break;
      } catch (e) { console.log('failed: ' + e.message); }
    }
    if (!done) { console.error('could not obtain a verified copy of ' + a.file); bad++; }
  }
  process.exit(bad ? 1 : 0);
})();
