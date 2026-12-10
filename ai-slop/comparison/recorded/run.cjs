// ELEC 3 / CS-08 comparison, December 10, 2026. Built-in Node modules only.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const engine = 'C:/tricyclefare-frontend';
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase();
const manifest = fs.readFileSync(path.join(root, 'original-source-hashes.txt'), 'utf8');
const originals = ['index.html', 'styles.css', 'script.js', 'README.md'];
const expected = Object.fromEntries(originals.map(name => {
  const block = manifest.split(/Path\s*:/i).find(part => part.split(/\r?\n/)[0].trim().endsWith(`\\${name}`));
  const match = block?.match(/Hash\s*:\s*([A-Fa-f0-9]{64})/);
  if (!match) throw Error(`Missing manifest entry: ${name}`);
  return [name, match[1].toUpperCase()];
}));
const inspected = ['src/services/fareService.js', 'tests/fareService.test.js', 'AGENTS.md', 'package.json'];
const snapshot = () => ({ baseline: Object.fromEntries(originals.map(name => [name, hash(path.join(root, name))])),
  engineeredInspectedFiles: Object.fromEntries(inspected.map(name => [name, hash(path.join(engine, name))])),
  manifest: hash(path.join(root, 'original-source-hashes.txt')) });
const before = snapshot();
for (const name of originals) if (before.baseline[name] !== expected[name]) throw Error(`BEFORE hash mismatch: ${name}; testing aborted`);
fs.writeFileSync(path.join(__dirname, 'hash-verification.json'), JSON.stringify({ expected, before }, null, 2) + '\n');
const commands = [];
const resultFile = path.join(__dirname, 'results.json');
if (fs.existsSync(resultFile)) fs.unlinkSync(resultFile);
function run(label, args, output) {
  const result = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
  fs.writeFileSync(path.join(__dirname, output), (result.stdout || '') + (result.stderr || '') + (result.error ? String(result.error) : ''));
  commands.push({ label, command: `node ${args.join(' ')}`, cwd: root, exitCode: result.status, output });
  return result;
}
run('comparative suite', ['--test', '--test-reporter=tap', '--test-concurrency=1', 'comparison/comparison.test.cjs'], 'common-and-extended.tap');
run('existing isolated engineered fare tests', ['--test', '--test-reporter=tap', `${engine}/tests/fareService.test.js`], 'existing-engineered.tap');
const after = snapshot();
const unchanged = originals.every(name => after.baseline[name] === expected[name]) &&
  JSON.stringify(before) === JSON.stringify(after);
fs.writeFileSync(path.join(__dirname, 'hash-verification.json'), JSON.stringify({ expected, before, after, unchanged }, null, 2) + '\n');
fs.writeFileSync(path.join(__dirname, 'commands.json'), JSON.stringify({ node: process.version,
  platform: `${process.platform}/${process.arch}`, reproduce: 'node comparison/run.cjs', commands }, null, 2) + '\n');
if (!unchanged) throw Error('AFTER hash mismatch');
if (!fs.existsSync(path.join(__dirname, 'results.json'))) throw Error('Comparison did not produce results; inspect TAP logs.');
const { results, capabilities } = JSON.parse(fs.readFileSync(path.join(__dirname, 'results.json'), 'utf8'));
const fixtures = require('./cases.cjs');
if (results.length !== fixtures.cases.length || capabilities.length !== fixtures.extended.length) {
  throw Error('Incomplete observations; inspect TAP output before interpreting results.');
}
const counts = (name, field) => {
  const pass = results.filter(row => row[name][field]).length;
  return `${pass} pass / ${results.length - pass} fail / ${results.length} cases`;
};
const actual = value => value.outcome === 'rejected' ? `reject (${value.error.name})` : String(value.value.total);
const esc = value => String(value).replaceAll('|', '\\|').replaceAll('\n', ' ');
const differences = results.filter(row => actual(row.baseline).replace(/ \(.+\)/, '') !== actual(row.engineered).replace(/ \(.+\)/, ''));
const cells = value => value.outcome === 'returned' ? JSON.stringify(value.value) : value.error.message;
let table = '# Case-by-case results\n\nAll amounts are PHP. PASS/FAIL uses the independent final-only decimal half-up reference. Staged-policy checks are separate columns. Reject observations preserve original error classes; equivalent rejection is a validation match.\n\n';
table += '| Case | Distance input | Passenger input | Final reference | Staged reference | Baseline actual | Baseline final / staged | Engineered actual | Engineered final / staged |\n|---|---|---|---|---|---|---|---|---|\n';
for (const r of results) table += `| ${[r.id, r.distance, r.passenger, r.expected, r.stagedExpected, actual(r.baseline), `${r.baseline.pass ? 'PASS' : 'FAIL'} / ${r.baseline.stagedPass ? 'PASS' : 'FAIL'}`, actual(r.engineered), `${r.engineered.pass ? 'PASS' : 'FAIL'} / ${r.engineered.stagedPass ? 'PASS' : 'FAIL'}`].map(esc).join(' | ')} |\n`;
table += '\n## Extended engineered capabilities\n\nThe baseline has no settings parameter. Every baseline extended case is explicitly skipped as unsupported; none is counted as an arithmetic failure.\n\n| Case | Expected | Engineered actual | Result | Baseline |\n|---|---|---|---|---|\n';
for (const r of capabilities) table += `| ${[r.id, r.expected, r.observed.outcome === 'rejected' ? r.observed.error.message : r.observed.value.total_fare, r.pass ? 'PASS' : 'FAIL', 'UNSUPPORTED / SKIP'].map(esc).join(' | ')} |\n`;
table += '\n## All normalized common observations\n\nThese preserve raw values, without rounding or repairing outputs in the adapters. See results.json for machine-readable data and full errors.\n\n| Case | Baseline | Engineered |\n|---|---|---|\n';
for (const r of results) table += `| ${[r.id, cells(r.baseline), cells(r.engineered)].map(esc).join(' | ')} |\n`;
fs.writeFileSync(path.join(__dirname, 'case-results.md'), table);
const extPass = capabilities.filter(r => r.pass).length;
const tap = fs.readFileSync(path.join(__dirname, 'existing-engineered.tap'), 'utf8');
const totals = tap.split(/\r?\n/).filter(line => /^# (tests|pass|fail|skipped) /.test(line)).join('; ');
let findings = `# Preliminary technical findings — ELEC 3 CS-08 TRIKE\n\nTesting date: December 10, 2026 (Asia/Singapore). Node ${process.version}; ${process.platform}/${process.arch}.\n\n## Provenance and scope\n\nThe AI baseline was generated on December 10, 2026 specifically for comparison, after the engineered implementation already existed. It is not the original historical prototype. The engineered service and existing focused tests carry December 7, 2026 contributor headers, preserved as-is. This is a retrospective function-level comparison, not a controlled historical experiment or evidence that either approach inherently produces better software.\n\nThe instructor's actual Section 8 guide text was not supplied or located in the workspace or the narrow guide/case/instructor filename search in engineered docs. This report implements the user's enumerated requirements; exact compliance with unseen Section 8 cannot be certified.\n\n## Actual counts\n\n- Common final-only reference: baseline **${counts('baseline', 'pass')}**; engineered **${counts('engineered', 'pass')}**.\n- Same common inputs, alternative staged decimal reference (diagnostic, not additional node:test cases): baseline **${counts('baseline', 'stagedPass')}**; engineered **${counts('engineered', 'stagedPass')}**.\n- Extended engineered capability tests: **${extPass} pass / ${capabilities.length - extPass} fail / ${capabilities.length} cases**. Baseline: **${capabilities.length} unsupported skips**, excluded from common counts.\n- Existing engineered fareService.test.js, executed unchanged: **${totals}**; exit ${commands[1].exitCode}.\n- Comparative node:test process exit: **${commands[0].exitCode}**. Expected reference mismatches remain visible in TAP; no failures were suppressed. Parent test failures caused by child failures are TAP containers, not extra common cases.\n- **${differences.length} common cases differ in acceptance or final total** (error wording/classes alone excluded). Raw itemized outputs can also differ when totals agree.\n\n## Independent expectations and adapters\n\nBoth actual modules are loaded directly from their original paths. The baseline's DOM guard prevents UI execution in Node. The engineered module imports no dependencies. Adapters only align argument order, regular/none passenger mapping, and returned field names. They do not coerce distances, fix rounding, change rates, or catch-and-convert errors into fares. The baseline retains hardcoded rules; the engineered service receives 15 base, 1 included km, 5 per extra km, 15 minimum, and 20 percent eligible discounts.\n\nExpected totals are explicit independently specified fixtures in cases.cjs, never derived from either implementation. The primary reference is decimal proportional charging, discount on the full subtotal, minimum 15, then decimal half-up rounding to cents. The alternative diagnostic reference rounds additional charge and subtotal, then discount, then discounted and final fare to cents. For invalid inputs and numerical overflow, both references require rejection. Zero is explicitly accepted by the reference as the engineered documented contract; the baseline's deliberate positive-distance contract is separately identified below. There is no supplied instructor policy resolving zero or the timing of rounding. Counts therefore measure these declared references, not unconditional correctness rankings.\n\nExamples: 3 km yields 15 + 2×5 = 25; eligible discount yields 20. At 1.75 km, 18.75×0.8 = 15 exactly. At 1.751 km, exact subtotal 18.755 and discounted 15.004 give final-only 15.00; staged subtotal 18.76 minus rounded 3.75 discount gives 15.01. At 3.333 km, exact subtotal 26.665 and discounted 21.332 give 21.33; staged 26.67 minus rounded discount 5.33 gives 21.34. Those are policy differences, not manufactured arithmetic defects.\n\n## Observed differences\n\n| Common case | Baseline | Engineered |\n|---|---|---|\n`;
for (const r of differences) findings += `| ${[r.id, actual(r.baseline), actual(r.engineered)].map(esc).join(' | ')} |\n`;
findings += `\nZero distance: baseline requires a strictly positive finite number and throws RangeError at zero; its browser distance field also has min=0.01. Engineered accepts a finite non-negative number and returns the minimum fare at zero, consistent with its existing explicit zero-distance test. Four baseline reference failures at zero represent an input-contract difference, not incorrect fare arithmetic. Negative, nonnumeric, NaN and infinite inputs are tested independently. Exception class/message differences are preserved but not scored as defects.\n\nIntermediate versus final rounding: baseline exposes unrounded additional charge, subtotal and discount, with final Math.round only. Engineered rounds each monetary stage using Number.EPSILON, and also rounds reported additional_km to three decimals without using that rounded display value for charging. Raw common outputs are in case-results.md and results.json. For example, at 1.75125 km baseline reports approximately 0.75125 extra km while engineered reports 0.751. Discount-rate units differ in the original APIs (fraction versus percentage); those fields are deliberately not numerically transformed by the adapters.\n\nBinary floating-point effects also occur independently of rounding policy. Exact decimal 1.003 km implies a 0.015 extra charge and total 15.015 → 15.02, yet both return 15.01. Exact decimal 2.005 km implies 20.025 → 20.03, yet both return 20.02. Engineered adds Number.EPSILON, but a fixed epsilon cannot reliably correct intermediate binary errors at all magnitudes. These fail both decimal reference policies, unlike the policy-driven discount differences.\n\nLarge distances: ordinary large values (10^12 km) are tested. At 10^306 km the baseline's subtotal is finite but its final multiplication by 100 overflows, returning Infinity; the engineered service detects a nonfinite calculated fare and rejects. At Number.MAX_VALUE both reject. The baseline overflow is an observed missing final-finiteness check under an intentionally extreme input; no realistic route claim is made. Neither implementation establishes a practical maximum route distance.\n\nConfigurable rates, included distance, minimum, discounts, missing/invalid settings and MySQL DECIMAL strings are tested only as extended engineered capabilities. Decimal strings are in-memory literals: no MySQL connection is used. The baseline has no configuration contract, so passing it a settings object would misalign its passenger argument and manufacture an irrelevant failure. Extended baseline cases are skipped instead.\n\n## Integrity and limitations\n\nAll four original SHA256 hashes match original-source-hashes.txt before and after the test run. The manifest and the four inspected engineered files also retain identical before/after hashes. See hash-verification.json for complete evidence. No baseline or engineered source edits were made. Git working tree status was clean on branch feat/responsive-frontend before testing. Initial Git status/branch checks encountered dubious ownership; the subsequent read-only commands used per-command safe.directory and did not change Git configuration.\n\nNo dependencies installed, no private .env read, no database connection, no external API calls, no server started/stopped, and no commit, push or deployment. Only the isolated original fare service unit file was run, not npm test or integration suites which could exceed the user's restrictions. This does not test browser behavior, route accuracy, authentication, persistence, UI accessibility, system performance, or deployment. No algorithm fixes were attempted. Findings are preliminary; rounding and zero-distance policy require the instructor's actual specification for a normative verdict.\n\n## Reproduce and artifacts\n\nFrom C:\\trike-ai-slop-baseline run:\n\n\`\`\`powershell\nnode comparison/run.cjs\n\`\`\`\n\nThe runner verifies integrity before and after tests, saves both actual TAP streams, and regenerates JSON, tables and this report. It exits 1 if comparison assertions fail (as they do in this recorded run), while still writing the complete artifacts. Exact child commands and exit codes are in commands.json. cases.cjs contains the independently specified inputs/expectations; comparison.test.cjs contains the adapters and node:test assertions. results.json preserves observations; case-results.md gives one row per case.\n`;
const rawTapTotals = fs.readFileSync(path.join(__dirname, 'common-and-extended.tap'), 'utf8')
  .split(/\r?\n/).filter(line => /^# (tests|pass|fail|skipped) /.test(line)).join('; ');
findings += `\n## Raw node:test accounting\n\nComparative TAP summary: ${rawTapTotals}. This includes 160 common leaf assertions, 43 engineered extended assertions, 43 unsupported baseline skips, and two parent containers. There are 19 failed common leaf assertions (7 baseline + 12 engineered) plus the failed common parent container, producing 20 TAP failures. The successful extended parent adds one TAP pass. Diagnostic staged-policy matches are calculated from saved observations; they are not extra executed test assertions.\n`;
fs.writeFileSync(path.join(__dirname, 'findings.md'), findings);
console.log(`Common baseline: ${counts('baseline', 'pass')}`);
console.log(`Common engineered: ${counts('engineered', 'pass')}`);
console.log(`Staged baseline: ${counts('baseline', 'stagedPass')}`);
console.log(`Staged engineered: ${counts('engineered', 'stagedPass')}`);
console.log(`Extended engineered: ${extPass}/${capabilities.length} pass; baseline ${capabilities.length} unsupported skips`);
console.log(`Existing engineered tests: ${totals}`);
console.log(`All original hashes unchanged: ${unchanged}`);
process.exitCode = commands.some(c => c.exitCode !== 0) ? 1 : 0;
