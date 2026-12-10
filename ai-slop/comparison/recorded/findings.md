# Preliminary technical findings — ELEC 3 CS-08 TRIKE

Testing date: December 10, 2026 (Asia/Singapore). Node v22.17.0; win32/x64.

## Provenance and scope

The AI baseline was generated on December 10, 2026 specifically for comparison, after the engineered implementation already existed. It is not the original historical prototype. The engineered service and existing focused tests carry December 7, 2026 contributor headers, preserved as-is. This is a retrospective function-level comparison, not a controlled historical experiment or evidence that either approach inherently produces better software.

The instructor's actual Section 8 guide text was not supplied or located in the workspace or the narrow guide/case/instructor filename search in engineered docs. This report implements the user's enumerated requirements; exact compliance with unseen Section 8 cannot be certified.

## Actual counts

- Common final-only reference: baseline **73 pass / 7 fail / 80 cases**; engineered **68 pass / 12 fail / 80 cases**.
- Same common inputs, alternative staged decimal reference (diagnostic, not additional node:test cases): baseline **66 pass / 14 fail / 80 cases**; engineered **75 pass / 5 fail / 80 cases**.
- Extended engineered capability tests: **43 pass / 0 fail / 43 cases**. Baseline: **43 unsupported skips**, excluded from common counts.
- Existing engineered fareService.test.js, executed unchanged: **# tests 15; # pass 15; # fail 0; # skipped 0**; exit 0.
- Comparative node:test process exit: **1**. Expected reference mismatches remain visible in TAP; no failures were suppressed. Parent test failures caused by child failures are TAP containers, not extra common cases.
- **15 common cases differ in acceptance or final total** (error wording/classes alone excluded). Raw itemized outputs can also differ when totals agree.

## Independent expectations and adapters

Both actual modules are loaded directly from their original paths. The baseline's DOM guard prevents UI execution in Node. The engineered module imports no dependencies. Adapters only align argument order, regular/none passenger mapping, and returned field names. They do not coerce distances, fix rounding, change rates, or catch-and-convert errors into fares. The baseline retains hardcoded rules; the engineered service receives 15 base, 1 included km, 5 per extra km, 15 minimum, and 20 percent eligible discounts.

Expected totals are explicit independently specified fixtures in cases.cjs, never derived from either implementation. The primary reference is decimal proportional charging, discount on the full subtotal, minimum 15, then decimal half-up rounding to cents. The alternative diagnostic reference rounds additional charge and subtotal, then discount, then discounted and final fare to cents. For invalid inputs and numerical overflow, both references require rejection. Zero is explicitly accepted by the reference as the engineered documented contract; the baseline's deliberate positive-distance contract is separately identified below. There is no supplied instructor policy resolving zero or the timing of rounding. Counts therefore measure these declared references, not unconditional correctness rankings.

Examples: 3 km yields 15 + 2×5 = 25; eligible discount yields 20. At 1.75 km, 18.75×0.8 = 15 exactly. At 1.751 km, exact subtotal 18.755 and discounted 15.004 give final-only 15.00; staged subtotal 18.76 minus rounded 3.75 discount gives 15.01. At 3.333 km, exact subtotal 26.665 and discounted 21.332 give 21.33; staged 26.67 minus rounded discount 5.33 gives 21.34. Those are policy differences, not manufactured arithmetic defects.

## Observed differences

| Common case | Baseline | Engineered |
|---|---|---|
| regular: zero-distance contract | reject (RangeError) | 15 |
| student: zero-distance contract | reject (RangeError) | 15 |
| senior: zero-distance contract | reject (RangeError) | 15 |
| pwd: zero-distance contract | reject (RangeError) | 15 |
| student: above minimum crossover | 15 | 15.01 |
| senior: above minimum crossover | 15 | 15.01 |
| pwd: above minimum crossover | 15 | 15.01 |
| regular rounding 1.001 | 15.01 | 15 |
| regular rounding 1.007 | 15.04 | 15.03 |
| regular rounding 2.001 | 20.01 | 20 |
| student rounding 2.003 | 16.01 | 16.02 |
| student rounding 3.333 | 21.33 | 21.34 |
| senior rounding 3.333 | 21.33 | 21.34 |
| pwd rounding 3.333 | 21.33 | 21.34 |
| rounding multiplication overflow | Infinity | reject (Error) |

Zero distance: baseline requires a strictly positive finite number and throws RangeError at zero; its browser distance field also has min=0.01. Engineered accepts a finite non-negative number and returns the minimum fare at zero, consistent with its existing explicit zero-distance test. Four baseline reference failures at zero represent an input-contract difference, not incorrect fare arithmetic. Negative, nonnumeric, NaN and infinite inputs are tested independently. Exception class/message differences are preserved but not scored as defects.

Intermediate versus final rounding: baseline exposes unrounded additional charge, subtotal and discount, with final Math.round only. Engineered rounds each monetary stage using Number.EPSILON, and also rounds reported additional_km to three decimals without using that rounded display value for charging. Raw common outputs are in case-results.md and results.json. For example, at 1.75125 km baseline reports approximately 0.75125 extra km while engineered reports 0.751. Discount-rate units differ in the original APIs (fraction versus percentage); those fields are deliberately not numerically transformed by the adapters.

Binary floating-point effects also occur independently of rounding policy. Exact decimal 1.003 km implies a 0.015 extra charge and total 15.015 → 15.02, yet both return 15.01. Exact decimal 2.005 km implies 20.025 → 20.03, yet both return 20.02. Engineered adds Number.EPSILON, but a fixed epsilon cannot reliably correct intermediate binary errors at all magnitudes. These fail both decimal reference policies, unlike the policy-driven discount differences.

Large distances: ordinary large values (10^12 km) are tested. At 10^306 km the baseline's subtotal is finite but its final multiplication by 100 overflows, returning Infinity; the engineered service detects a nonfinite calculated fare and rejects. At Number.MAX_VALUE both reject. The baseline overflow is an observed missing final-finiteness check under an intentionally extreme input; no realistic route claim is made. Neither implementation establishes a practical maximum route distance.

Configurable rates, included distance, minimum, discounts, missing/invalid settings and MySQL DECIMAL strings are tested only as extended engineered capabilities. Decimal strings are in-memory literals: no MySQL connection is used. The baseline has no configuration contract, so passing it a settings object would misalign its passenger argument and manufacture an irrelevant failure. Extended baseline cases are skipped instead.

## Integrity and limitations

All four original SHA256 hashes match original-source-hashes.txt before and after the test run. The manifest and the four inspected engineered files also retain identical before/after hashes. See hash-verification.json for complete evidence. No baseline or engineered source edits were made. Git working tree status was clean on branch feat/responsive-frontend before testing. Initial Git status/branch checks encountered dubious ownership; the subsequent read-only commands used per-command safe.directory and did not change Git configuration.

No dependencies installed, no private .env read, no database connection, no external API calls, no server started/stopped, and no commit, push or deployment. Only the isolated original fare service unit file was run, not npm test or integration suites which could exceed the user's restrictions. This does not test browser behavior, route accuracy, authentication, persistence, UI accessibility, system performance, or deployment. No algorithm fixes were attempted. Findings are preliminary; rounding and zero-distance policy require the instructor's actual specification for a normative verdict.

## Reproduce and artifacts

From C:\trike-ai-slop-baseline run:

```powershell
node comparison/run.cjs
```

The runner verifies integrity before and after tests, saves both actual TAP streams, and regenerates JSON, tables and this report. It exits 1 if comparison assertions fail (as they do in this recorded run), while still writing the complete artifacts. Exact child commands and exit codes are in commands.json. cases.cjs contains the independently specified inputs/expectations; comparison.test.cjs contains the adapters and node:test assertions. results.json preserves observations; case-results.md gives one row per case.

## Raw node:test accounting

Comparative TAP summary: # tests 248; # pass 185; # fail 20; # skipped 43. This includes 160 common leaf assertions, 43 engineered extended assertions, 43 unsupported baseline skips, and two parent containers. There are 19 failed common leaf assertions (7 baseline + 12 engineered) plus the failed common parent container, producing 20 TAP failures. The successful extended parent adds one TAP pass. Diagnostic staged-policy matches are calculated from saved observations; they are not extra executed test assertions.
