# Third-party notices

Lamha is released under the GNU Affero General Public License v3 or later (see `LICENSE`). It uses the third-party
components below. None of them is stored in this repository: `npm run fetch-assets` downloads each file from the
URL listed in `tools/assets.json` and checks its SHA-256 before use. The built file `dist/lamha-tester.html` embeds
them (compressed), so that file is a combined work and is distributed under the AGPL-3.0-or-later as a whole.
The licence texts that were checked are kept in `third_party/licenses/`.

## Components that are embedded in the tester page and used by the CLI

| Component | Version | Licence | Copyright | Source | What Lamha uses |
|---|---|---|---|---|---|
| CavaAlign v1 (`cavaalign.onnx`) | Hugging Face revision `8f8b0faf` | AGPL-3.0 (model card and `LICENSE` file of the upstream repository; the same text as this repository's `LICENSE`) | Copyright (C) 2026 Cava Reader | https://huggingface.co/cava-reader/cavaalign-v1 | The 16 MB int8 CTC speech model that gives, for every 20 ms of audio, the likelihood of each of 29 Latin-letter symbols. Unmodified. |
| onnxruntime-web | 1.22.0 | MIT | Copyright (c) Microsoft Corporation | https://github.com/microsoft/onnxruntime | `ort.wasm.bundle.min.mjs`, `ort-wasm-simd-threaded.mjs` and `ort-wasm-simd-threaded.wasm`: runs the model on the CPU through WebAssembly, in the browser and in Node. The WebAssembly binary also contains third-party code that Microsoft lists in https://github.com/microsoft/onnxruntime/blob/v1.22.0/ThirdPartyNotices.txt (permissive licences such as MIT, BSD and Apache-2.0). |

## Notes on the individual licences

**CavaAlign (AGPL-3.0).** This is the reason Lamha as a whole is AGPL-3.0-or-later. The model is downloaded unmodified.
Anyone who runs a modified Lamha as a network service has to offer the source of that version to its users;
see section 13 of `LICENSE`. Giving someone the single HTML file counts as distributing a copy: they must be able to
get the corresponding source, which is this repository (the footer of the page links to it).

**onnxruntime-web (MIT).** The MIT text is in `third_party/licenses/onnxruntime-MIT.txt`. The npm package does not ship
a licence file, so the text comes from the `LICENSE` of the `v1.22.0` tag of the upstream repository.

## Components that are used only for development or are not redistributed

| Component | Licence | Use |
|---|---|---|
| CavaAlign reference clip (a LibriSpeech test-clean recording, its transcript and expected output) | CC BY 4.0 (LibriSpeech, V. Panayotov et al.); packaged by the CavaAlign authors | Downloaded by `npm run fetch-assets -- --reference` for the optional model smoke test and for `docs/example.js`. Not stored in this repository. |
| Node.js built-in test runner | MIT (Node.js) | Used by the tests only; nothing from it is copied into Lamha. |

## Fonts

Lamha does not include or embed any font. The tester page uses the fonts already installed on your system.

## What is original to Lamha

The Urdu-script to Latin-sound mapping, the CTC Viterbi aligner for optional sounds, the pause and onset analysis that
snaps lines to real sound onsets, the per-sound start-lead corrections, the confidence flags and review messages, the
command-line tool, the SRT and WebVTT writers and the tester page. Everything in `src/`, `bin/`, `tools/` and `test/` is new code under AGPL-3.0-or-later.
CavaAlign provides only the acoustic model; its own Python and Kotlin aligners are not used or copied.
