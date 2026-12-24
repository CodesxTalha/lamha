// SPDX-License-Identifier: AGPL-3.0-or-later
// Minimal library example. Aligns nine caption lines to the English reference clip that
// `npm run fetch-assets -- --reference` downloads (LibriSpeech, CC BY 4.0). Latin letters pass through the
// aligner, so this runs without any Urdu audio. Run from the repository root:  node docs/example.js
'use strict';
const fs = require('fs');
const Lamha = require('../src/lamha.js');
const { wavTo16kMono } = require('../src/audio.js');
const { inferEmissions } = require('../src/infer-node.js');

const wav = 'assets/reference/en_en.testclean1089_134686.00.wav';
const lines = Lamha.splitScript([
  'he hoped there would be stew for dinner',
  'turnips and carrots and bruised potatoes',
  'and fat mutton pieces to be ladled out in thick peppered flour fattened sauce',
  'stuff it into you his belly counselled him',
  'after early nightfall the yellow lamps would light up here and there the squalid quarter of the brothels',
  'hello bertie any good in your mind',
  'number ten fresh nelly is waiting on you',
  'good night husband',
  'the music came nearer and',
].join('\n'));

(async () => {
  const x = wavTo16kMono(fs.readFileSync(wav));      // Float32Array, mono, 16 kHz
  const { lp, T } = await inferEmissions(x);         // model output: T frames x 29 log-probabilities
  const R = Lamha.align(x, lp, T, lines);            // R.start[i] = start of line i in seconds
  const flags = Lamha.assess(R, lines);              // flags[i].level: 0 solid, 1 check, 2 attention
  lines.forEach((text, i) => console.log(R.start[i].toFixed(3), 'level ' + flags[i].level, text));
})();
