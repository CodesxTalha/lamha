# Contributing to Lamha

Thanks for your interest. Bug reports, evaluation results and pull requests are all welcome.

## Before you start

- Open an issue for anything larger than a small fix, so the approach can be agreed first.
- By contributing you agree that your work is released under the project's licence, AGPL-3.0-or-later (see `LICENSE`).
- Do not add recordings, images, scripts, fonts or model files to the repository. Large or personal files break the
  hygiene tests, and fonts and voice recordings often have terms that do not allow redistribution.
- Do not include personal data (names, e-mail addresses, local paths) in code, tests, documentation or commit
  metadata.

## Setup

```sh
git clone <your fork>
cd lamha
npm run fetch-assets     # model, runtime and encoder files (checked against SHA-256)
npm test
```

Node 20 or newer is required; the browser tests need Node 22 or newer and a Chromium-based browser (set `BROWSER=` if
it is not found). Tests that cannot run on your machine say why they were skipped.

## Pull requests

- Keep the change small and focused. The aligner has no dependencies and should stay that way.
- Add or update a test when behaviour changes. `npm test` must pass.
- Every source file under `src/`, `bin/`, `tools/` and `test/` starts with the line
  `// SPDX-License-Identifier: AGPL-3.0-or-later`; a test checks this.
- If you add or update a third-party file, update `tools/assets.json` (URL, size, SHA-256) and
  `THIRD_PARTY_NOTICES.md`, and put its licence text in `third_party/licenses/`. A component whose licence does not
  clearly allow redistribution under these terms cannot be added.
- Rebuild with `npm run build` and check the app by hand if you touched `src/app/`.

## Reporting accuracy results

Evaluation on other speakers or in other browsers is the most useful contribution. Please report the method (how the
true start times were obtained), the number of lines, and mean, median, 90th percentile and worst error. Do not attach
recordings unless you own them and are happy to publish them under a free licence.
