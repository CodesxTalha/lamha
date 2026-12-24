# Lamha

[![Licence: AGPL-3.0-or-later](https://img.shields.io/badge/licence-AGPL--3.0--or--later-blue.svg)](LICENSE)
[![Version 0.1.0](https://img.shields.io/badge/version-0.1.0-informational.svg)](CHANGELOG.md)

**Forced aligner for Urdu speech.**

Lamha does Urdu forced alignment: given a voiceover and the Urdu script you already have, one caption per line, it finds when each line starts. It is built for Urdu subtitle timing and writes SRT, WebVTT or JSON. It runs offline on your own machine, from a command-line tool, a JavaScript library or a small single-file tester page, using an ONNX speech model.

Lamha (لمحہ, "a moment") is only the aligner. It has no video editor, no caption styling and no export to video.

## What it does

- Takes a voiceover and the script. It does not transcribe and it does not change your lines.
- Returns a start time and an estimated end time for every line, with a confidence flag: solid, check by ear, or needs attention.
- Runs entirely locally. No account, no server, no upload.

## Features

- Small: the speech model is 16 MB (int8). The built tester page is one HTML file of about 15 MB.
- Three ways to use it: CLI, library, tester page. All share one aligner.
- Output as JSON, SRT, WebVTT or a plain table.
- Flags its own doubts: lines that start with a vowel or ہ in the middle of speech, digits, lines that do not match the audio, and lines that sit very close together.
- Works offline. The tester page makes no network requests; this is checked by a test.

## Quick start

You need Node.js 20 or newer and an internet connection once, to download the model and runtime files (checked against SHA-256 values in `tools/assets.json`).

```sh
git clone https://github.com/CodesxTalha/lamha.git
cd lamha
npm run fetch-assets
```

Align a voiceover with the command line. The script is a UTF-8 text file with one caption per line:

```sh
node bin/lamha.js align voiceover.wav script.txt --format srt
```

Or build the tester page and open `dist/lamha-tester.html` in a Chromium-based browser:

```sh
npm run build
```

## CLI usage

```text
lamha align <audio> <script.txt> [options]

  -o, --out <file>        write the result to a file; format follows the extension (.json, .srt, .vtt)
      --format <f>        json (default), srt, vtt or table; used when --out is not given
      --assets <dir>      folder with the model files (default: ./assets next to the package)
      --workers <n>       parallel model workers (default: half the CPU cores, max 4)
      --bias <seconds>    override the built-in start-lead correction for mid-speech lines
      --emissions <file>  use model output saved earlier (float32, frames x 29) instead of running the model
      --save-emissions <file>  save the model output for reuse
```

Plain WAV files are read directly. Other formats need `ffmpeg` on your PATH. Progress goes to standard error, so the result can be piped.

```sh
node bin/lamha.js align voiceover.wav script.txt -o captions.vtt
node bin/lamha.js align voiceover.wav script.txt --format table
```

The table shows the line number, start in seconds, a flag (`ok`, `check` or `WARN`) and the text. The JSON output has, for each line, `start`, `end`, `confidence`, `anchored`, `level`, `flags` and `messages`. The exit status is 0 on success, 1 on errors and 2 on bad usage.

## Library API

The library is plain CommonJS. `src/lamha.js` and `src/formats.js` also work in a browser (they set `Lamha` and `LamhaFormats` on the global object).

```js
const fs = require('fs');
const Lamha = require('./src/lamha.js');
const Formats = require('./src/formats.js');
const { loadAudio16k } = require('./src/audio.js');
const { inferEmissions } = require('./src/infer-node.js');

(async () => {
  const lines = Lamha.splitScript(fs.readFileSync('script.txt', 'utf8'));
  const x = loadAudio16k('voiceover.wav');            // mono, 16 kHz Float32Array
  const { lp, T } = await inferEmissions(x);          // model output: T frames x 29 log-probabilities
  const R = Lamha.align(x, lp, T, lines);             // R.start[i], R.end[i]: seconds
  const flags = Lamha.assess(R, lines);               // flags[i].level: 0 solid, 1 check, 2 needs attention
  lines.forEach((t, i) => console.log(R.start[i].toFixed(3), flags[i].level, t));
  fs.writeFileSync('captions.srt', Formats.toSrt(lines, R));
})();
```

| Function | Purpose |
|---|---|
| `Lamha.splitScript(text)` | Split a script into lines; strips a BOM, bidirectional marks and blank lines. |
| `Lamha.align(x, lp, T, lines, options)` | Align lines to audio `x` using model output `lp`. Returns start, end and confidence per line. |
| `Lamha.assess(R, lines)` | Turn the alignment into review flags and readable messages. |
| `Formats.toSrt(lines, R)`, `Formats.toVtt(lines, R)`, `Formats.toJson(Formats.toResult(...))` | Writers for SRT, WebVTT and JSON. |
| `inferEmissions(x)` | Run the model in Node worker threads. |
| `loadAudio16k(file)` | Read an audio file as mono 16 kHz samples. |

A runnable example that uses the small public English reference clip is in `docs/example.js`. Latin letters pass through the aligner, so it works without Urdu audio:

```sh
npm run fetch-assets -- --reference
node docs/example.js
```

## Tester page

`npm run build` writes `dist/lamha-tester.html`, a single offline page that contains the aligner, the model and the runtime. Open it from disk in the browser.

1. Choose an audio file.
2. Paste the script, one line per caption.
3. Press **Align**.
4. Read the table: line, start, end, confidence and flag. Use the play button on a row to listen from that line.
5. Download the result as SRT, WebVTT or JSON.

The page keeps everything in memory and uploads nothing.

## How it works

1. **Mapping.** Urdu script is turned into a sequence of Latin sound slots that the model knows. Some sounds are optional (for example the h of aspirated consonants), and short vowel marks are ignored. This mapping is Lamha's own.
2. **Model.** CavaAlign v1, a CTC speech model, runs on 6.4 second windows through onnxruntime-web (WebAssembly) and gives, for every 20 ms frame, a log-probability for each of 29 symbols.
3. **Alignment.** A CTC Viterbi search finds the best path through the slots, allowing optional sounds.
4. **Onset snapping.** Pauses in the waveform are found, and lines that follow a pause are placed on the measured sound onset. Lines inside continuous speech get a per-sound start-lead correction.
5. **Confidence.** A forward-backward pass gives a confidence for each line. Low confidence, vowel-initial starts, digits and very close lines produce review flags.

## Accuracy

The numbers below were measured on the author's own voiceovers during development with the prototype this code was taken from. The recordings are not part of this repository.

| Test | Lines | Mean | Median | 90% under | Worst | Within 80 ms |
|---|---:|---:|---:|---:|---:|---:|
| Mid-speech line starts, four variants pooled | 136 | 17 ms | 13 ms | 38 ms | 201 ms | 99% |
| Normal speed | 34 | 16 ms | 9 ms | 39 ms | 59 ms | 100% |

The 136 starts are four views (normal, 0.88x, 1.12x, 20 dB noise) of 34 distinct lines, not independent samples. Lines that follow a pause are placed on the sound onset, so their error is a few milliseconds.

Limits to keep in mind:

- One speaker. Use the `bias` option if your voice sits consistently early or late.
- The hard test was not re-run on this repository's code; `npm test` runs synthetic-audio regression tests instead, which are not a substitute.
- Weakest on lines that start with a vowel or ہ in the middle of continuous speech. The worst case above (201 ms) was one of these. Such lines are flagged.
- Digits cannot be heard as words, and loanwords pronounced unlike their spelling confuse the mapping. Both are flagged.
- Audio longer than about 75 seconds is untested. Music under the voice and strong accents are untested.

Full method and tables: [docs/ACCURACY.md](docs/ACCURACY.md).

## Browser support

| | |
|---|---|
| Tested | Brave on Linux, headless and automated, opened from `file://` (`test/browser`). |
| Expected to work, not tested | Current Chrome and Edge. |
| Unknown | Firefox and Safari. |
| Network | None needed once the page is built. A test checks that a full session requests no http(s) resources. |
| Node | 20 or newer for the CLI, library and build; 22 or newer for the browser test. |

## Building and editing

| Path | Contents |
|---|---|
| `src/lamha.js` | The aligner: Urdu to sound slots, CTC Viterbi, pause and onset analysis, confidence, review flags. Runs in browsers and Node. |
| `src/audio.js`, `src/formats.js`, `src/infer-node.js` | WAV reading and resampling, SRT and WebVTT writers, running the model in Node worker threads. |
| `bin/lamha.js` | The command-line tool. |
| `tester/` | The tester page source (`index.html`, `tester.js`). |
| `tools/build.js` | Builds `dist/lamha-tester.html` from the sources and `assets/`. |
| `tools/fetch-assets.js`, `tools/assets.json` | Downloads the third-party files from pinned URLs and checks SHA-256. |
| `test/` | Unit tests (`test/unit`), headless-browser test (`test/browser`), helpers. |
| `docs/` | `ACCURACY.md` and `example.js`. |
| `third_party/licenses/` | Licence texts of bundled components. |
| `assets/`, `dist/` | Downloaded files and the built page. Created locally, not in git. |

```sh
npm run build   # write dist/lamha-tester.html (deterministic output)
npm test        # unit tests, plus the browser test when a Chromium-based browser is found
```

Tests that cannot run on your machine report why they were skipped. Set `BROWSER=/path/to/browser` if yours is not found.

## Limitations

- Aligns a script you provide; it does not transcribe.
- Start times are the focus. End times are estimates (the start of the next pause, the next line, or the end of the speech).
- Tuned and measured on one speaker; see Accuracy.

## Contributing

Bug reports, accuracy results on other speakers and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems privately as described in [SECURITY.md](SECURITY.md).

## Licence

Lamha is free software under the GNU Affero General Public License, version 3 or later (see [LICENSE](LICENSE)). In plain terms: you may use, study, change and share it, and if you share a copy or run a modified version as a network service, you must offer the source of that version under the same licence. The AGPL comes from the CavaAlign model, which is under the same licence. Third-party components are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Acknowledgements

- **CavaAlign v1** by Cava Reader (https://huggingface.co/cava-reader/cavaalign-v1), AGPL-3.0: the acoustic model. Its own aligners are not used.
- **onnxruntime-web** by Microsoft (MIT): runs the model in the browser and in Node.
