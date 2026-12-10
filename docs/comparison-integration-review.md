# AI Slop comparison integration verification

ELEC 3 / CS-08 TRIKE. JesseZero2, December 10, 2026.

Starting repository: clean working tree, branch feat/responsive-frontend, HEAD
847d001. No commit, push, dependency installation, deployment, server restart,
database write, private environment inspection or live provider request occurred.

## Evidence preservation and provenance

All four original baseline source SHA256 values matched the supplied manifest
before copying, after copying and during the portable run. All historical
comparison files and all six screenshots are byte-exact copies; the external
workspace remains unchanged. See
[integration-integrity.json](../ai-slop/integration-integrity.json).
Historical TAP, JSON, cases, hashes, commands and findings are under
[comparison/recorded/](../ai-slop/comparison/recorded/), separate from new runs.
The historical test source has a .txt suffix solely to prevent test discovery;
its bytes were not edited. An isolated CommonJS package and newline-preserving
Git attributes keep the original script.js usable and hashes stable on clones.

The baseline was generated December 10, 2026 after engineered TRIKE existed,
not as the original historical prototype. The exact prompt was supplied by the
operator and saved in [original-prompt.txt](../ai-slop/original-prompt.txt).
The reported separate Codex conversation and Low thinking setting are
operator-provided provenance, not a verified transcript. No instructor-approved
rounding reference, quality ranking or historical controlled experiment is claimed.

## Actual verification results

- `node ai-slop/comparison/verify-integration.cjs`: passed source/evidence copy
  hashes, README sections 1–16, local links and architecture fragment targets,
  six images on each architecture page, CommonJS boundary, theme/responsive CSS
  and automatic-discovery filename isolation.
- `node ai-slop/comparison/run.cjs`: **exit 1**, preserving genuine failed
  assertions. Final reference: baseline **73/80**, engineered **68/80** passed.
  Staged diagnostic: **66/80** and **75/80** matched. Extended engineered:
  **43 passed**; baseline **43 unsupported skips**. Existing engineered service
  suite: **15 passed, 0 failed**. Comparative TAP: **248 total, 185 passed,
  20 failed, 43 skipped**, including parent containers; the 20 failures include
  19 failed leaf assertions and one failed parent. New output lives in its own
  timestamped directory below [comparison/runs/](../ai-slop/comparison/runs/).
- Regular `npm test` ran **once**, independently: **136 total, 134 passed,
  0 failed, 2 intentionally skipped**. The two opt-in write-based integration
  suites remained disabled via RUN_FARE_API_INTEGRATION=0. The key-path variable
  was cleared for the child; .env is not loaded. Raw output:
  [comparison-integration-tests.txt](comparison-integration-tests.txt).
  No comparison assertion labels appear in normal output.
- GET requests to the existing localhost:3003 server returned **200** for the
  architecture page, its CSS and all six screenshots. Probes for ai-slop/index.html,
  script.js, comparison/harness.cjs and recorded/common-and-extended.tap returned
  **404**. No API/database or provider request was made. Exact statuses:
  [static-http-verification.json](../ai-slop/comparison/static-http-verification.json).
- All six original screenshots were visually inspected before public copying.
  No visible credentials, tokens, account data or private configuration appeared.
  Visible places are public landmarks; browser chrome shows a generic local
  baseline folder or localhost, not private account paths. Images are unchanged.
- Syntax checks passed for the portable runner, harness, fixture, verification
  script and original baseline script. Git whitespace checks passed for edited
  documentation and new integration code. Original whitespace in immutable raw
  evidence is preserved rather than rewritten.

## Interpretation and remaining limitations

The baseline rounds only final totals, while engineered TRIKE rounds monetary
stages. Zero is rejected by the baseline and accepted at the minimum by TRIKE.
Both retain binary floating-point inaccuracies; a fixed epsilon is not a general
decimal solution. At 10^306 km the baseline returns Infinity during final
rounding; engineered rejects a nonfinite result. These results are documented,
and neither algorithm was altered.

Screenshots differ in zoom and scroll state and are illustrative rather than
matched pixel benchmarks. The baseline desktop already shows a result. The
workflow pair is a retrospective baseline/engineered comparison, not a
chronological before/after prototype. No new controlled speed benchmark,
penetration test, screen-reader audit or provider accuracy check was performed.

The browser access host was unavailable, so new live viewport rendering and
interactive theme checks could not be performed. Offline source inspection
confirms flexible two-column grids, one-column layout below 800px, fluid images,
wrapping navigation and existing light/dark variables. This is implementation
evidence, not a claim of measured browser overflow or contrast certification.

## Manual browser review

1. Open http://localhost:3003/architecture.html#comparison on the existing server.
2. At 360, 390, 768 and 1440px, check the comparison anchor, all ten criteria,
   six images and full-resolution image links; verify no horizontal overflow.
3. Toggle System theme, Light and Dark using keyboard controls. Check comparison
   text, cards, image captions and visible focus, then verify the pre-existing
   diagram, legend and runtime workflows remain readable.
4. Open docs/architecture.html directly from the repository without Express.
   Verify its relative CSS/logo/image paths and comparison anchor work offline.
5. Reproduce offline arithmetic with `node ai-slop/comparison/run.cjs`; retain
   exit 1 and inspect the new run directory. It must not overwrite recorded/.
6. Confirm http://localhost:3003/ai-slop/index.html stays 404. Do not publish the
   repository root, source, harness or raw evidence as a static directory.

## Changed-file inventory

The exact task inventory follows; existing application source, dependencies,
authentication, database/schema, environment files and previous screenshots were
not modified. New public assets consist only of the six reviewed PNG copies.

- README.md
- ai-slop/.gitattributes
- ai-slop/INTEGRATION.md
- ai-slop/README.md
- ai-slop/comparison/cases.cjs
- ai-slop/comparison/harness.cjs
- ai-slop/comparison/recorded/case-results.md
- ai-slop/comparison/recorded/cases.cjs
- ai-slop/comparison/recorded/commands.json
- ai-slop/comparison/recorded/common-and-extended.tap
- ai-slop/comparison/recorded/comparison.test.cjs.txt
- ai-slop/comparison/recorded/existing-engineered.tap
- ai-slop/comparison/recorded/findings.md
- ai-slop/comparison/recorded/hash-verification.json
- ai-slop/comparison/recorded/results.json
- ai-slop/comparison/recorded/run.cjs
- ai-slop/comparison/run.cjs
- ai-slop/comparison/runs/run-2026-12-09T23-41-40-718Z-PE7P84/commands.json
- ai-slop/comparison/runs/run-2026-12-09T23-41-40-718Z-PE7P84/common-and-extended.tap
- ai-slop/comparison/runs/run-2026-12-09T23-41-40-718Z-PE7P84/existing-engineered.tap
- ai-slop/comparison/runs/run-2026-12-09T23-41-40-718Z-PE7P84/hash-verification.json
- ai-slop/comparison/runs/run-2026-12-09T23-41-40-718Z-PE7P84/results.json
- ai-slop/comparison/runs/run-2026-12-09T23-41-40-718Z-PE7P84/summary.json
- ai-slop/comparison/static-http-verification.json
- ai-slop/comparison/verify-integration.cjs
- ai-slop/index.html
- ai-slop/integration-integrity.json
- ai-slop/original-prompt.txt
- ai-slop/original-source-hashes.txt
- ai-slop/package.json
- ai-slop/screenshots/01_ai_baseline_desktop.png
- ai-slop/screenshots/02_ai_baseline_mobile.png
- ai-slop/screenshots/03_ai_baseline_calculation.png
- ai-slop/screenshots/04_engineered_desktop.png
- ai-slop/screenshots/05_engineered_mobile.png
- ai-slop/screenshots/06_engineered_calculation.png
- ai-slop/script.js
- ai-slop/styles.css
- docs/architecture.html
- docs/comparison-integration-review.md
- docs/comparison-integration-tests.txt
- public/architecture.html
- public/assets/comparison/01_ai_baseline_desktop.png
- public/assets/comparison/02_ai_baseline_mobile.png
- public/assets/comparison/03_ai_baseline_calculation.png
- public/assets/comparison/04_engineered_desktop.png
- public/assets/comparison/05_engineered_mobile.png
- public/assets/comparison/06_engineered_calculation.png
- public/css/architecture.css
