// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Lamha = require('../../src/lamha.js');

const letters = (w) => Lamha.wordSlots(w).map(([set, opt]) => set + (opt ? '?' : ''));

test('Urdu words map to the expected sound slots (optional slots marked with ?)', () => {
  assert.deepEqual(letters('کتاب'), ['k', 'aeiou?', 't', 'a', 'b']);
  assert.deepEqual(letters('ہے'), ['h', 'e']);
  assert.deepEqual(letters('میں'), ['m', 'iey', 'n?']);
  assert.deepEqual(letters('ہندوستان'), ['h', 'n', 'aeiou?', 'd', 'ouwv', 's', 'aeiou?', 't', 'a', 'n']);
});

test('aspirated consonants make the h optional; ہ and ھ are handled separately', () => {
  assert.deepEqual(letters('بھائی'), ['b', 'h?', 'a', 'iey', 'iey']);
  assert.deepEqual(letters('ٹھیک'), ['t', 'h?', 'iey', 'k']);
  assert.deepEqual(letters('گھر'), ['g', 'h?', 'aeiou?', 'r']);
});

test('short vowels (diacritics) are ignored and Arabic yeh/kaf forms are accepted', () => {
  assert.deepEqual(letters('دَریا'), letters('دریا'));
  assert.deepEqual(letters('كيا'), letters('کیا'));
});

test('Latin letters pass through so mixed text can still be aligned', () => {
  assert.deepEqual(letters('abc'), ['a', 'b', 'c']);
});

test('buildSlots numbers slots per line and records where each line starts', () => {
  const sl = Lamha.buildSlots(['اب شام', '', '1234 abc']);
  assert.equal(sl.firstSlot[0], 0);
  assert.equal(sl.lineOf[0], 0);
  assert.equal(sl.lineOf[sl.J - 1], 2, 'digits produce no slots, the Latin word does');
  assert.ok(!sl.lineOf.includes(1), 'an empty line has no slots');
  assert.ok(sl.words.some((w) => w.text === 'abc'));
});

test('every slot offers at least one valid model symbol', () => {
  const sl = Lamha.buildSlots(['آسمان پر بادل چھا گئے', 'خوشی کی بات ہے', 'اور پھر ایک دن']);
  for (let j = 0; j < sl.J; j++) {
    assert.ok(sl.tok[j].length > 0);
    for (const t of sl.tok[j]) assert.ok(t >= 1 && t < Lamha.MODEL.V, 'symbol index in range, not blank');
  }
});

test('splitScript strips BOM, bidi marks and blank lines', () => {
  const text = '\uFEFFپہلی سطر\r\n\r\n  \n\u200Fدوسری سطر\u200E  \nتیسری\n';
  assert.deepEqual(Lamha.splitScript(text), ['پہلی سطر', 'دوسری سطر', 'تیسری']);
});
