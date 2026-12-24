# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-24

First public release.

### Added
- Aligner library (`src/lamha.js`): Urdu script to Latin sound slots, CTC Viterbi with optional sounds, pause and
  onset analysis that snaps lines to real sound onsets, per-sound start-lead corrections, confidence from a
  forward-backward pass, and review flags (`assess`).
- Command-line tool `lamha align` with JSON, SRT, WebVTT and table output.
- Offline tester page (`tester/index.html`, built into `dist/lamha-tester.html` by `tools/build.js`): choose an audio
  file, paste one caption line per row, press Align, read the table (line, start, end, confidence flag), play from a
  line, and download SRT, WebVTT or JSON. The model and runtime are embedded; the page makes no network requests.
- `tools/fetch-assets.js` downloads the model and runtime files from pinned URLs and verifies SHA-256 values;
  `tools/build.js` builds the tester deterministically.
- Unit tests, a headless-browser test of the tester (real model run, downloads, no network requests) and repository
  hygiene tests.
- Documentation: README, accuracy notes, third-party notices, contributing and security policies.

### Known limitations
- Accuracy was measured on one speaker, in one browser (Brave on Linux), on audio up to about 75 seconds.
- Chrome, Edge and Firefox are untested.
