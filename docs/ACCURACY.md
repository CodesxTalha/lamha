# Accuracy

These numbers were measured on the author's own voiceovers during development. The recordings, the scripts and the
ground-truth files are **not** part of this repository and are not redistributed. The tables are a record of what was
measured, not a guarantee for your audio.

## Method

Ground truth came from two sources:

1. Lines that start after a pause: the sample-accurate onset of the sound, checked by eye on a spectrogram.
2. A **hard test**: the recording with every pause between sentences cut down to 30 ms, so that every line starts
   in the middle of continuous speech and its exact start time is known. The squeezed audio was also played back
   0.88 times and 1.12 times as fast, and mixed with noise at 20 dB signal-to-noise ratio.

The hard test uses 34 line starts (two recordings, one speaker). Each of the four variants (normal, 0.88x, 1.12x, 20 dB
noise) re-uses the same 34 lines, so the 136 starts below are **four views of 34 distinct lines**, not 136 independent
samples. Error is the absolute difference between the predicted and the true start time.

## Results (hard test, mid-speech line starts)

| Test | Lines | Mean | Median | 90% under | Worst | Within 80 ms |
|---|---:|---:|---:|---:|---:|---:|
| All four variants pooled | 136 | 17 ms | 13 ms | 38 ms | 201 ms | 99% |
| Normal speed | 34 | 16 ms | 9 ms | 39 ms | 59 ms | 100% |
| 0.88x speed | 34 | 22 ms | 20 ms | 38 ms | 68 ms | 100% |
| 1.12x speed | 34 | 15 ms | 13 ms | 33 ms | 68 ms | 100% |
| 20 dB noise | 34 | 17 ms | 8 ms | 28 ms | 201 ms | 97% |

Other measurements from the same work:

| Test | Lines | Mean | Median | 90% under | Worst | Within 80 ms |
|---|---:|---:|---:|---:|---:|---:|
| Natural audio with 25 dB noise, lines after a pause | 34 | 8 ms | 4 ms | 17 ms | 59 ms | 100% |
| Hard test, start-lead corrections learned on the other recording (cross-validation), recording 1 | 18 | 26 ms | - | 44 ms | 104 ms | 97% |
| Same, recording 2 | 16 | 24 ms | - | 53 ms | 173 ms | 98% |

Lines that follow a pause are placed on the measured sound onset, so their error is a few milliseconds by
construction. The assignment of each line to the right pause was checked on spectrograms for all of one recording and most of the other.

The numbers above were measured with the prototype this code was taken from, using the same model file. In that
prototype the in-browser model and Python's onnxruntime gave the same results to within 0.1 ms in the mean (17.2 and
17.3 ms pooled). The code was then reorganised into this repository; the recordings are not here, so the hard test was
**not re-run on this tree**. The synthetic tests described below do pass.

## Known weak spots

- Lines that start with a vowel or with ہ in the middle of continuous speech (ا آ ع ء ہ and similar). The worst case
  above (201 ms) was one of these. The tool flags them for review with a note.
- Digits cannot be heard as words, and loanwords pronounced unlike their spelling confuse the sound mapping. Both are flagged.

## What has not been tested

- Any speaker other than the one used above. The per-sound start-lead values (`LEAD` in `src/lamha.js`) were measured
  on that speaker; use the `bias` option if your voice sits consistently early or late.
- Audio longer than about 75 seconds. The model runs in 6.4 s windows, so longer audio should work, but this was not measured.
- Music or other sounds under the voice, and strong accents.
- Browsers other than Brave on Linux (automated, headless).

## Reproducing the checks in this repository

`npm test` runs synthetic-audio tests that plant known line starts and check recovery to within 20 ms, plus tests of
the model's output against the CavaAlign reference clip. They are regression tests, not a substitute for the
measurement above, because synthetic audio is not speech.
