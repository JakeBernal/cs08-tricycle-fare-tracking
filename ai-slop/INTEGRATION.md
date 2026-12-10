# Retrospective comparison evidence and portable harness

ELEC 3 / CS-08 TRIKE. Integration: JesseZero2, December 10, 2026.

The baseline was generated on **December 10, 2026, after the engineered system already existed**. It is a retrospective comparison artifact, not the original historical prototype, an instructor-approved baseline, or a controlled experiment about AI quality. Original contributor headers and the engineered fare algorithm remain unchanged.

## Original generation prompt

The operator supplied the exact prompt, preserved in [original-prompt.txt](original-prompt.txt). According to that disclosure it was used in a separate Codex conversation with Low thinking level on December 10, 2026. This metadata is operator-provided; the source workspace did not include the conversation transcript. No prompt has been reconstructed from the implementation.

## Preserved artifacts

- The original index.html, styles.css, script.js and README.md are byte-for-byte copies. Their four SHA256 values are checked against the unchanged original-source-hashes.txt before and after every portable run.
- The isolated .gitattributes disables newline conversion for this evidence tree, preserving original hashes on Windows and other fresh-clone platforms.
- comparison/recorded/ preserves the original TAP output, JSON observations, commands, case results, findings and harness sources. The recorded comparison.test.cjs is archived as **comparison.test.cjs.txt**, with unchanged bytes, to prevent automatic Node test discovery. Recorded commands and absolute paths are historical evidence, not portable execution instructions.
- comparison/cases.cjs is an unchanged fixture copy. comparison/harness.cjs adapts only the engine path and observation-output location; assertions and arithmetic adapters remain unchanged. The isolated package.json CommonJS boundary loads the original script.js without editing it, while dynamic import loads the engineered ES module.
- integration-integrity.json records SHA256 values for all copied source evidence and screenshots, including public image copies. All six screenshots were visually reviewed before publication: public calculator UI and public place names only; no visible account details, credentials, tokens or private configuration. Browser chrome reveals a generic local baseline folder and localhost address. This is a visual review, not forensic proof about the image encoder. Existing screenshots were not altered.

## Reproduce from any clone directory

With Node.js 22.17.0 (the recorded runtime), from the repository root:

```powershell
node ai-slop/comparison/run.cjs
```

The runner resolves files from __dirname, independently of the working directory, and creates a unique comparison/runs/run-.../ directory. It never rewrites recorded/ or the four originals. No dependencies, server, database, private .env or provider connection is needed. The engineered service tests import only the actual fare module. The runner exits **1** when comparison assertions fail, preserving complete TAP and JSON evidence. An infrastructure error also fails; it must not be interpreted as a completed comparison.

The final-rounding reference yields baseline 73/80 and engineered 68/80. The alternative staged-rounding diagnostic yields 66/80 and 75/80. Extended engineered cases pass 43/43; the baseline has 43 unsupported skips. The original engineered fare-service suite passes 15/15. Neither reference is instructor-approved. These counts measure declared input/rounding contracts, not overall quality. See recorded/findings.md and recorded/case-results.md for full explanations.

Normal `npm test` remains `node --test`: harness.cjs and run.cjs do not match automatic test filename patterns, and the historical test source ends in .txt. Normal tests must not include comparison assertions. New runs preserve their own commands, source hashes, JSON observations, TAP streams and summary. The raw comparison TAP counts include parent containers: 248 total, 185 passed, 20 failed and 43 skipped; the 20 failures include 19 failed leaf assertions and one failed parent. Staged matches are diagnostics over the same observations, not extra test assertions.

## Serving boundary and limitations

This folder is outside public/ and must never become an Express static root. Only reviewed screenshots under public/assets/comparison/ and static summaries on the architecture page are public. Historical logs, test harnesses, original runnable files and experimental source are repository-only evidence. Public screenshots contain historical illustrative outputs, not current rates or new live provider tests. Map imagery credits: OpenStreetMap contributors; engineered mapping uses Leaflet, with routing/geocoding described in the main README.

No controlled performance benchmark, security penetration test, screen-reader audit or complete accessibility certification was performed by the comparison harness. Screenshots differ in browser zoom/scroll state; they are illustrative rather than pixel-matched benchmarks. Rounding policy and zero-distance contracts need authoritative requirements. Both implementations have binary floating-point limitations; only the baseline returns Infinity for the tested final-rounding overflow case at 10^306 km. No algorithm was changed to improve scores.
