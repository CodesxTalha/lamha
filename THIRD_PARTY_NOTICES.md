# Third-party notices

Lamha is released under the GNU Affero General Public License v3 or later (see `LICENSE`). It uses the third-party
components below. None of them is stored in this repository: `npm run fetch-assets` downloads each file from the
URL listed in `tools/assets.json` and checks its SHA-256 before use. The built file `dist/lamha-studio.html` embeds
them (compressed), so that file is a combined work and is distributed under the AGPL-3.0-or-later as a whole.
The licence texts that were checked are kept in `third_party/licenses/`.

## Components that are embedded in Lamha Studio and used by the CLI

| Component | Version | Licence | Copyright | Source | What Lamha uses |
|---|---|---|---|---|---|
| CavaAlign v1 (`cavaalign.onnx`) | Hugging Face revision `8f8b0faf` | AGPL-3.0 (model card and `LICENSE` file of the upstream repository; the same text as this repository's `LICENSE`) | Copyright (C) 2026 Cava Reader | https://huggingface.co/cava-reader/cavaalign-v1 | The 16 MB int8 CTC speech model that gives, for every 20 ms of audio, the likelihood of each of 29 Latin-letter symbols. Unmodified. |
| onnxruntime-web | 1.22.0 | MIT | Copyright (c) Microsoft Corporation | https://github.com/microsoft/onnxruntime | `ort.wasm.bundle.min.mjs`, `ort-wasm-simd-threaded.mjs` and `ort-wasm-simd-threaded.wasm`: runs the model on the CPU through WebAssembly, in the browser and in Node. The WebAssembly binary also contains third-party code that Microsoft lists in https://github.com/microsoft/onnxruntime/blob/v1.22.0/ThirdPartyNotices.txt (permissive licences such as MIT, BSD and Apache-2.0). |
| Mediabunny | 1.66.8 | MPL-2.0 | Copyright (c) 2026-present, Vanilagy and contributors | https://github.com/Vanilagy/mediabunny | `mediabunny.min.mjs`: MP4 muxing and the WebCodecs wrapper used by the export. Unmodified. |
| @mediabunny/aac-encoder | 1.66.8 | MPL-2.0 for the wrapper; LGPL-2.1-or-later for the embedded FFmpeg code | Copyright (c) 2026-present, Vanilagy and contributors; FFmpeg developers | https://github.com/Vanilagy/mediabunny (`packages/aac-encoder`) | `mediabunny-aac-encoder.min.mjs`: a WebAssembly build of FFmpeg's AAC encoder (libavcodec and libavutil, FFmpeg commit `60a2818f76dc`, unmodified, no GPL or non-free components according to the package's README). Used only when the browser has no AAC encoder of its own. |

## Notes on the individual licences

**CavaAlign (AGPL-3.0).** This is the reason Lamha as a whole is AGPL-3.0-or-later. The model is downloaded unmodified.
Anyone who runs a modified Lamha as a network service has to offer the source of that version to its users;
see section 13 of `LICENSE`. Giving someone the single HTML file counts as distributing a copy: they must be able to
get the corresponding source, which is this repository (the About panel in the page links to it).

**onnxruntime-web (MIT).** The MIT text is in `third_party/licenses/onnxruntime-MIT.txt`. The npm package does not ship
a licence file, so the text comes from the `LICENSE` of the `v1.22.0` tag of the upstream repository.

**Mediabunny (MPL-2.0).** The licence text is in `third_party/licenses/mediabunny-MPL-2.0.txt` (identical in both
packages). The MPL applies per file; the covered files are used unmodified, and their source is at the repository above.

**FFmpeg (LGPL-2.1-or-later).** The texts are in `third_party/licenses/ffmpeg-LGPL-2.1.txt` and
`third_party/licenses/ffmpeg-LICENSE.md`. The LGPL asks that a user can replace the library with a modified version.
That is possible here: the encoder is a separate, unmodified file, `tools/assets.json` names it, and
`node tools/build.js` rebuilds the HTML from any file you put in `assets/`. The upstream package README describes how
the WebAssembly build is produced from FFmpeg's source. The LGPL is compatible with AGPL-3.0 for this kind of combination.

## Components that are used only for development or are not redistributed

| Component | Licence | Use |
|---|---|---|
| CavaAlign reference clip (a LibriSpeech test-clean recording, its transcript and expected output) | CC BY 4.0 (LibriSpeech, V. Panayotov et al.); packaged by the CavaAlign authors | Downloaded by `npm run fetch-assets -- --reference` for the optional model smoke test and for `docs/example.js`. Not stored in this repository. |
| Noto Nastaliq Urdu | SIL Open Font License 1.1 | The browser test uses a copy already installed on the machine if there is one. Not stored in this repository and not embedded in the built page. |
| Node.js built-in test runner, `ffmpeg` and `ffprobe` | MIT (Node.js); FFmpeg's own licence | Used by the tests only; nothing from them is copied into Lamha. |

## Fonts

Lamha does not include or embed any font. Lamha Studio asks you to choose your own Urdu font file; it is read into the
page's memory only and is never uploaded or stored. If you build the page with `node tools/build.js --font file`, you
are embedding that font in your copy and you must check its licence yourself before sharing that copy.

## What is original to Lamha

The Urdu-script to Latin-sound mapping, the CTC Viterbi aligner for optional sounds, the pause and onset analysis that
snaps lines to real sound onsets, the per-sound start-lead corrections, the confidence flags and review messages, the
command-line tool, the SRT and WebVTT writers, and the whole of Lamha Studio (preview, nudging, caption video layout,
MP4 export). Everything in `src/`, `bin/`, `tools/` and `test/` is new code under AGPL-3.0-or-later.
CavaAlign provides only the acoustic model; its own Python and Kotlin aligners are not used or copied.
