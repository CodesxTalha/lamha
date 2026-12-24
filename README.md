# Lamha

[![Licence: AGPL-3.0-or-later](https://img.shields.io/badge/licence-AGPL--3.0--or--later-blue.svg)](LICENSE)
[![Version 0.1.0](https://img.shields.io/badge/version-0.1.0-informational.svg)](CHANGELOG.md)

**Forced aligner for Urdu speech.** Give it a voiceover and the correct Urdu script, one caption per line, and it finds when each line starts. It runs offline, in the browser or in Node.

Lamha (لمحہ, "a moment") comes with Lamha Studio, a single-file web app that previews the captions on a vertical 1080x1920 layout, lets you nudge each line, and exports an MP4.

## What it does

- Takes a voiceover and the script you already have. It does not transcribe and it does not re-cut your lines.
- Returns a start time for every line, an estimated end time, and a confidence flag (solid, check by ear, needs attention).
- Runs entirely on your machine. No account, no server, no upload.
- Lamha Studio adds a live caption preview, millisecond nudging, waveform editing and in-browser MP4 export (H.264 and AAC).

## Features

- Small: the speech model is 16 MB (int8). The built app is one HTML file of about 16 MB.
- Fast enough for a laptop: about 20 seconds for a 70-second voiceover in the browser (observed during development, not a benchmark).
- Honest about its doubts: lines that start with a vowel or ہ mid-speech, digits, lines that do not match the audio and lines that are very close together are flagged.
- Library, command-line tool and app share one aligner. Output as JSON, SRT or WebVTT.
- Your Urdu font stays yours: the app never bundles a font, you choose a file and it is kept in memory only.

## Quick start

Lamha Studio is built into one self-contained HTML file. You need Node.js 20 or newer and an internet connection once, to download the model and runtime files (about 29 MB, checked against SHA-256 values before use).

```sh
git clone https://github.com/CodesxTalha/lamha.git
cd lamha
npm run fetch-assets
npm run build
```

This writes `dist/lamha-studio.html`. Open that file in a recent Chromium-based browser (it works from `file://` and offline).

1. Choose your voiceover (WAV, MP3 or M4A) and an image.
2. Choose an Urdu font file (TTF, OTF or WOFF2), for example a Nastaliq font you are licensed to use.
3. Paste the correct script, one caption per line, with no timestamps.
4. Press **Auto-time captions** and wait for the progress bar. Review any orange or red lines.
5. Press **Export MP4**. The file downloads when it is done.

## Usage in detail

### Inputs

| Input | Notes |
|---|---|
| Voiceover | WAV, MP3 or M4A (anything the browser can decode). It is resampled to 16 kHz mono for the model; the original is used for the export. |
| Image | Any browser image. It is scaled to 860 px wide and cropped to a box whose height, top position and vertical crop you set. |
| Script | Plain text, one caption per line. Blank lines are ignored. Lines are never split or merged. |
| Urdu font | Your own TTF, OTF or WOFF2 file. Held in memory only; nothing is stored or uploaded. Without one the page shows a warning and the preview and export use whatever system fallback exists, so widths are not reliable. |

You can also drag and drop the audio, the image or a `.txt` script onto the page.

### Script format

Write the Urdu text exactly as you want it on screen. Short vowel marks are ignored when matching sounds. Numbers cannot be heard as words, so write them out in words. A line that is wider than the image (860 px) is marked with a red warning in the line list: shorten or split it yourself.

```text
یہ ایک چھوٹا سا جملہ ہے
ہم صبح سویرے اٹھ کر چلتے ہیں
بادل آسمان پر چھا گئے
```

### Aligning

Press **Auto-time captions**. The audio is analysed once; editing the script and aligning again is faster and keeps the times you set by hand for lines whose text did not change.

### Confidence flags

| Flag | Meaning |
|---|---|
| Green | Looks solid. |
| Orange, "check" | Listen to it. Typical reasons: the line starts with a vowel or ہ in the middle of speech (the boundary can be off by 0.1 to 0.25 s), the match is a little uncertain, the line is within 0.35 s of the previous one, or it contains digits. |
| Red, "WARN" | Needs attention: the audio probably does not match this text, the alignment is very uncertain, or the line has no Urdu letters. The reason is written under the line. |

A summary above the list counts the lines in each class. The flags are a guide, not a guarantee: a green line can still be wrong.

### Nudging

Click a line to select it and hear it. Then:

- the `-` and `+` buttons or the time box (in milliseconds) move its start;
- the left and right arrow keys move it by 10 ms, with Shift by 50 ms and with Alt by 1 ms;
- drag the marker on the waveform; the mouse wheel zooms;
- `O` snaps the line to the nearest sound onset.

Lines you set by hand are highlighted, show a "manual" badge instead of review flags (except for digits), and are kept when you align again.

### Theme and layout

- **Heading** and **credit line** are free text. The defaults are neutral placeholders.
- Four colours: background, heading, caption ink and credit. The **Lilac** and **Beige** buttons load two presets.
- **Word spacing** and **text weight** adjust the look of the Urdu text. Image box height and top position set where the image sits.
- **Start trim** cuts that many seconds from the start of the audio (default 0.8 s). Caption times are relative to the original audio, not to the trimmed video.

### Export

**Export MP4** is enabled once every line has a start time. The file is H.264, 1080x1920, 30 frames per second, with AAC-LC audio, and the audio fades out over its last second; the video fades in over 1 s and out over 1.2 s. A caption appears 0.05 s before its start with a 90 ms fade-in. **Video quality** is Clean (20 Mbps, about 25 MB for 72 s) or Smaller (8 Mbps, about 13 MB; the fades can look blocky). The preview and the export use the same drawing code. Browsers without an AAC encoder use a built-in WebAssembly one automatically.

### Keyboard shortcuts

| Key | Action |
|---|---|
| Left, Right | Move the selected line by 10 ms |
| Shift + Left, Right | 50 ms |
| Alt + Left, Right | 1 ms |
| Up, Down | Select the previous or next line |
| Space | Play or pause |
| P | Play from just before the selected line |
| O | Snap the selected line to the nearest sound onset |

Shortcuts are ignored while you are typing in the script box or a text field.

## Using the aligner as a library or command-line tool

The aligner is plain JavaScript without dependencies (`src/lamha.js`) and works in browsers and Node. Running the model in Node needs the files from `npm run fetch-assets` (Node 20 or newer). The package is not published to npm; use it from a clone of this repository.

### Command line

```sh
node bin/lamha.js align voice.wav script.txt                # JSON on standard output
node bin/lamha.js align voice.wav script.txt -o captions.srt  # format follows the extension: .json, .srt, .vtt
node bin/lamha.js align voice.wav script.txt --format table   # readable table
```

| Option | Meaning |
|---|---|
| `-o, --out <file>` | Write to a file; the format follows the extension (`.json`, `.srt`, `.vtt`). |
| `--format <f>` | `json` (default), `srt`, `vtt` or `table`, used when `--out` is not given. |
| `--assets <dir>` | Folder with the model files (default: `assets/` in the repository). |
| `--workers <n>` | Parallel model workers (default: half the CPU cores, at most 4). |
| `--bias <seconds>` | Replace the built-in start-lead correction for lines that start in the middle of speech. |
| `--emissions <file>`, `--save-emissions <file>` | Reuse or save the model output (float32, frames x 29) to skip the model on later runs. |

Plain PCM or float WAV is read directly; other formats need `ffmpeg` on the PATH. Exit status is 0 on success, 1 on errors and 2 on bad usage. The JSON has `lamha` (version), `audioSeconds` and a `lines` array; each line has `index`, `text`, `start`, `end`, `confidence`, `anchored`, `level` (0 solid, 1 check, 2 attention), `flags` and `messages`.

### API

```js
const Lamha = require('./src/lamha.js');
const { wavTo16kMono, loadAudio16k } = require('./src/audio.js');
const { inferEmissions } = require('./src/infer-node.js');
const { toSrt, toVtt } = require('./src/formats.js');
```

| Function | Parameters | Returns |
|---|---|---|
| `Lamha.splitScript(text)` | `text` string | `string[]`: one caption per line, blank lines and invisible direction marks removed. |
| `wavTo16kMono(buffer)` | `buffer` Buffer holding a WAV file | `Float32Array`, mono, 16 kHz. |
| `loadAudio16k(file)` | path of an audio file (non-WAV needs `ffmpeg`) | `Float32Array`, mono, 16 kHz. |
| `inferEmissions(x, opt)` | `x` 16 kHz mono samples; `opt.assets` folder, `opt.workers` count, `opt.onProgress(done, total)` | `Promise<{lp, T}>`: model log-probabilities, `T` frames of 20 ms by 29 symbols. |
| `Lamha.align(x, lp, T, lines, opt)` | `x` samples; `lp`, `T` from the model; `lines` string array; `opt.bias` seconds (replaces the start-lead table), `opt.snapBack` and `opt.snapFwd` pause-snapping window (0.15 and 0.05 s), `opt.post` confidence on or off | Object `R`: `start[]` and `end[]` in seconds, `conf[]` (0 to 1, or `null`), `q[]` match score, `anch[]` whether the start was snapped to a pause, `weak[]`, `empty[]`, plus analysis internals. |
| `Lamha.assess(R, lines, opt)` | result of `align`; `opt.lowConf` (0.5), `opt.midConf` (0.85), `opt.badMatch` (-2.2), `opt.closeGap` (0.35 s) | One object per line: `level` (0, 1, 2), `flags` (stable codes: `no-letters`, `mismatch`, `uncertain`, `weak-onset`, `close-to-previous`, `digits`), `messages`, `anchored`. |
| `toSrt(lines, R)`, `toVtt(lines, R)` | `lines` and `R` | Subtitle file contents as a string. |
| `Lamha.planWindows(n)`, `Lamha.stitchWindows(parts)` | for running the model yourself (browser or other runtime): sample count; list of per-window outputs | Window jobs; the stitched `{lp, T}`. |

The model is fed in 6.4 s windows with 3.2 s of left context and the outputs are stitched, so memory stays flat for long audio.

### Example

`docs/example.js` aligns nine lines to the English reference clip that CavaAlign publishes (a LibriSpeech recording, CC BY 4.0). Latin letters pass through the aligner, so this runs without any Urdu audio:

```sh
npm run fetch-assets -- --reference
node docs/example.js
```

Output from one run:

```text
0.554 level 0 he hoped there would be stew for dinner
2.629 level 0 turnips and carrots and bruised potatoes
5.048 level 0 and fat mutton pieces to be ladled out in thick peppered flour fattened sauce
11.094 level 0 stuff it into you his belly counselled him
14.710 level 0 after early nightfall the yellow lamps would light up here and there the squalid quarter of the brothels
21.679 level 0 hello bertie any good in your mind
24.442 level 0 number ten fresh nelly is waiting on you
28.375 level 2 good night husband
28.708 level 2 the music came nearer and
```

For comparison, the reference file lists word starts of 0.52 s for "he", 2.58 s for "turnips", 5.04 s for the second "and", and 21.66 s for "hello". The last two lines are at the very end of a 30-second clip that stops mid-sentence, and are flagged.

## How it works

1. **Text to sounds.** CavaAlign v1 hears Latin letters, not Urdu. Each Urdu word is turned into a sequence of "slots", each a set of Latin letters the model could produce for it (for example ش becomes s followed by h; aspirated consonants make the h optional; short vowels and some letters are optional).
2. **Acoustic model.** The 16 MB int8 CTC model runs through onnxruntime-web (WebAssembly, in parallel workers) and outputs, for every 20 ms, how likely each of 29 symbols is.
3. **Alignment.** A CTC Viterbi pass with optional slots finds the best path through the whole script, so lines can only occur in order and none can be skipped silently.
4. **Onset snapping.** The audio level is analysed for pauses and fine sound onsets. A line that follows a pause is snapped onto the real onset of the sound. Lines that start mid-speech get a small correction that depends on the type of their first sound (fricative, glide, h, other).
5. **Review flags.** A forward-backward pass gives a confidence for each line start, the match score of the path flags text that does not fit the audio, and rules flag vowel or ہ starts, digits and lines that are very close together.

## Accuracy

Measured during development on one speaker's recordings, with the hard test described in [docs/ACCURACY.md](docs/ACCURACY.md): every pause between sentences cut to 30 ms so that every line starts mid-speech and the true start is known.

| Test | Line starts | Mean error | Median | 90% under | Worst | Within 80 ms |
|---|---:|---:|---:|---:|---:|---:|
| Hard test, four variants pooled | 136 | 17 ms | 13 ms | 38 ms | 201 ms | 99% |

The 136 starts are 34 distinct lines, each tested at normal speed, at 0.88x, at 1.12x and with 20 dB noise. Lines that follow a pause are placed on the measured onset and are more precise. The recordings used for the evaluation are not distributed with this repository.

What this does not show: other speakers, audio longer than about 75 seconds, music under the voice, and any browser except Brave. The weakest case is a line that starts with a vowel or ہ in the middle of continuous speech; the 201 ms worst case was one of these. Listen to every orange and red line.

## Browser support and requirements

| | |
|---|---|
| Tested | Brave on Linux, headless and automated, opened from `file://` (the checks in `test/browser`). |
| Expected to work, not tested | Current Chrome and Edge. |
| Unknown | Firefox and Safari: the export relies on WebCodecs for H.264 and a recent JavaScript engine, and has not been tried. |
| Memory | Aligning used about 1.7 GB of RAM in the browser with 2 workers in the prototype. |
| Network | None needed once the file is built. The browser test checks that a full session requests no http(s) resources. |
| Node | 20 or newer for the CLI, the library and the build; 22 or newer for the browser tests. |

The exported MP4 is tagged BT.709 full range, which is what the browser's encoder writes. Common players and upload sites handle it; some old editors may show slightly different contrast.

## Building from source and editing

### Repository layout

| Path | Contents |
|---|---|
| `src/lamha.js` | The aligner: Urdu to sound slots, CTC Viterbi, pause and onset analysis, confidence, review flags. Runs in browsers and Node. |
| `src/audio.js`, `src/formats.js`, `src/infer-node.js` | WAV reading and resampling, SRT and WebVTT writers, running the model in Node worker threads. |
| `src/app/template.html`, `src/app/app.js` | Lamha Studio: page, preview, editing, export. |
| `bin/lamha.js` | The command-line tool. |
| `tools/build.js` | Builds `dist/lamha-studio.html` from the sources and `assets/`. |
| `tools/fetch-assets.js`, `tools/assets.json` | Downloads the third-party files with pinned URLs and SHA-256 checks. |
| `test/` | Unit tests (`test/unit`), headless-browser tests (`test/browser`), helpers. |
| `docs/` | `ACCURACY.md` and `example.js`. |
| `third_party/licenses/` | Licence texts of the bundled components. |
| `assets/`, `dist/` | Downloaded files and the built page. Both are created locally and are not in git. |

### Build and test

```sh
npm run fetch-assets     # download and verify model, runtime and encoder (once)
npm run build            # write dist/lamha-studio.html (the output is deterministic)
npm test                 # unit tests and, if a Chromium-based browser is found, browser tests
node test/run.js --unit  # only the tests that need nothing but Node
```

The browser tests need Node 22 or newer and a Chromium-based browser (set `BROWSER=/path/to/browser` if it is not found); the export test also needs `ffmpeg` and `ffprobe`. Each test that cannot run says why. The tests use synthetic audio, so they check the code, not Urdu accuracy. `npm run test:model` also downloads the English reference clip and checks the model's output against it.

`node tools/build.js --out file.html` writes somewhere else, and `--repo-url` changes the link shown in the page's About panel.

### Swapping the font

In the app, choose any TTF, OTF or WOFF2 file; it is used for the preview and the export and is never stored. To bake a font into your own build, run `node tools/build.js --font path/to/font.ttf`. That copy then contains the font, so check its licence before you share it. The font stack the page falls back to when you choose nothing is the `FONT` constant in `src/app/app.js` (also repeated in `src/app/template.html`); it only names fonts that may be installed on the machine and ships none.

### Changing layout, theme and export settings

| What | Where |
|---|---|
| Video size and frame rate | `W`, `H`, `FPS` at the top of `src/app/app.js` |
| Text sizes, image margins and width, caption fade | the `LAY` object in `src/app/app.js` |
| Colour presets and their image box | the `THEMES` object in `src/app/app.js`; default values are in `src/app/template.html` |
| Default heading, credit, trim, quality options | the input defaults in `src/app/template.html` |
| Video codec, keyframe interval, audio bitrate | the export function in `src/app/app.js` (`MB.CanvasSource`, `MB.AudioBufferSource`) |
| When a caption appears and disappears | `captionTimes()` in `src/app/app.js` (shown 0.05 s early, sentence-final lines linger up to 0.3 s) |

### Where the timing constants live

All in `src/lamha.js`:

- `LEAD`: per-sound start-lead corrections in seconds for mid-speech lines (`other`, `fric`, `glide`, `h`). Measured on one speaker; override with the `bias` option.
- Defaults of `align()`: `snapBack` (0.15 s) and `snapFwd` (0.05 s) set how far a line may be pulled onto a pause end; `wbp` is the Viterbi penalty for optional sounds.
- `assess()` thresholds: `lowConf`, `midConf`, `badMatch`, `closeGap`.
- `MODEL`: sample rate, frame length, window and context sizes of the CavaAlign model. Do not change these without changing the model.
- The Urdu letter to sound table (`CONS` and its neighbours) and `OPT` for optional sounds.

## Troubleshooting

**The page says "No Urdu font loaded".** Choose a font file under "Text & look". Without one the preview and export use a system fallback and line widths are not reliable.

**Export MP4 is greyed out.** It needs audio and a start time for every line. Press Auto-time captions, or set the missing times by hand.

**A line is marked red or orange.** Read the reason under the line and listen to it. Digits should be written as words; lines that start with a vowel or ہ in the middle of speech are the hardest case.

**Every line is red.** The audio probably does not match the script, or the script is not Urdu. The model was not trained on Urdu and relies on the sound mapping.

**The first run in Node says a file is missing from `assets/`.** Run `npm run fetch-assets`.

**The CLI cannot read my MP3 or M4A.** Install `ffmpeg`, or convert the file to WAV.

**Export is slow or the tab runs out of memory.** Use "Smaller" video quality and close other tabs. Long voiceovers have not been tested.

## Limitations

- Evaluated on one speaker, in one browser, with audio up to about 75 seconds. Other voices, long recordings, background music and heavy accents are untested.
- The model is not an Urdu model. Loanwords spelled unlike they sound and digits are flagged, not solved.
- It aligns the script you give it. It does not fix a script that differs from the audio, and it does not split long lines for you.
- The weakest case is a line that starts with a vowel or ہ in the middle of continuous speech.
- The caption video layout is a fixed vertical design; changing it means editing the source.

## Contributing

Bug reports and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md). The most useful contribution is evaluation on other speakers and browsers, reported as numbers plus the method, without sharing recordings you do not have the right to share.

## Licence

Lamha is free software under the [GNU Affero General Public License v3 or later](LICENSE). The reason is the acoustic model, CavaAlign v1, which is AGPL-3.0: a program that combines it with other code has to be offered under that licence too. In plain terms: you may use, study, change and share Lamha, including commercially; if you share a copy, including the built HTML file, or run a modified version as a service people use over a network, you must make the corresponding source code available under the same licence. The licence covers the software, not the captions or videos you make with it.

Other bundled components keep their own licences (MIT, MPL-2.0, LGPL-2.1-or-later); see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). No font is included. Recordings and scripts used for evaluation are not part of this repository and are not redistributed.

## Acknowledgements

- **CavaAlign v1** by Cava Reader (https://huggingface.co/cava-reader/cavaalign-v1), AGPL-3.0: the acoustic model that makes this possible. Lamha adds the Urdu sound mapping, its own CTC aligner with optional sounds, onset snapping, confidence flags, the CLI and Lamha Studio. The model is downloaded unmodified.
- **onnxruntime-web** by Microsoft (MIT), to run the model.
- **Mediabunny** by Vanilagy and contributors (MPL-2.0), with its AAC encoder built from FFmpeg (LGPL-2.1-or-later), for the MP4 export.
