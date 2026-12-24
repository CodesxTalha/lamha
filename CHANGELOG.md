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
- Lamha Studio, a single-file offline web app: caption preview on a 1080x1920 layout, waveform and keyboard
  nudging (1, 10 and 50 ms), colour presets, and in-browser MP4 export (H.264 and AAC, WebCodecs and Mediabunny,
  with a WebAssembly AAC fallback).
- The user chooses their own Urdu font file in the app; it is kept in memory only and no font is bundled.
- `tools/fetch-assets.js` downloads the model and runtime files from pinned URLs and verifies SHA-256 values;
  `tools/build.js` builds the app deterministically.
- Unit tests, headless-browser tests (page, font handling, real model run, MP4 export checked with ffprobe,
  no network requests) and repository hygiene tests.
- Documentation: README, accuracy notes, third-party notices, contributing and security policies.

### Known limitations
- Accuracy was measured on one speaker, in one browser (Brave on Linux), on audio up to about 75 seconds.
- Chrome, Edge and Firefox are untested.
