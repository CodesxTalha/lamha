#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Lamha contributors. See LICENSE.
'use strict';
// One-command test runner:  npm test
//   node test/run.js            everything that can run here (tests needing downloaded assets, a browser or ffprobe skip with a reason)
//   node test/run.js --unit     only the tests that need nothing but Node
//   node test/run.js --browser  only the browser tests (built page, headless Chromium-family browser, ffprobe)
// Tests use Node's built-in test runner (Node 20 or newer; 22 or newer for the browser tests). No network access is used.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const dir = __dirname, args = process.argv.slice(2);
const list = (d) => fs.readdirSync(path.join(dir, d)).filter((f) => f.endsWith('.test.js')).sort().map((f) => path.join(dir, d, f));
let files;
if (args.includes('--unit')) files = list('unit').filter((f) => !/(model|build)\.test\.js$/.test(f));
else if (args.includes('--browser')) files = list('browser');
else files = list('unit').concat(list('browser'));
const major = parseInt(process.versions.node, 10);
if (major < 20) { console.error('Node 20 or newer is required to run the tests (found ' + process.version + ').'); process.exit(1); }
const r = spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-timeout=600000', ...files], { stdio: 'inherit' });
process.exit(r.status === null ? 1 : r.status);
