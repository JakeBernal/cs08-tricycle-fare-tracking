// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 10, 2026
// Description: Explicit, offline comparison runner; intentionally returns failed assertions.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const baseline = path.resolve(__dirname, '..');
const repository = path.resolve(__dirname, '../..');
const originals = ['index.html', 'styles.css', 'script.js', 'README.md'];
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase();
const manifest = fs.readFileSync(path.join(baseline, 'original-source-hashes.txt'), 'utf8');
const expected = Object.fromEntries(originals.map(name => {
    const block = manifest.split(/Path\s*:/i).find(part => part.split(/\r?\n/)[0].trim().split(/[\\/]/).pop() === name);
    const value = block?.match(/Hash\s*:\s*([A-Fa-f0-9]{64})/)?.[1].toUpperCase();
    if (!value) throw new Error('Missing original hash: ' + name);
    return [name, value];
}));
const inspected = ['src/services/fareService.js', 'tests/fareService.test.js', 'AGENTS.md', 'package.json'];
const snapshot = () => ({
    baseline: Object.fromEntries(originals.map(name => [name, hash(path.join(baseline, name))])),
    engineered: Object.fromEntries(inspected.map(name => [name, hash(path.join(repository, name))])),
    manifest: hash(path.join(baseline, 'original-source-hashes.txt'))
});
const before = snapshot();
for (const name of originals) {
    if (before.baseline[name] !== expected[name]) throw new Error('Original source hash mismatch; aborting: ' + name);
}
const runs = path.join(__dirname, 'runs');
fs.mkdirSync(runs, { recursive: true });
const output = fs.mkdtempSync(path.join(runs, 'run-' + new Date().toISOString().replace(/[:.]/g, '-') + '-'));
const commands = [];
function run(label, args, filename) {
    const child = spawnSync(process.execPath, args, {
        cwd: repository, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024,
        env: { ...process.env, RUN_FARE_API_INTEGRATION: '0', DB_SERVER_PUBLIC_KEY_PATH: '', TRIKE_COMPARISON_OUTPUT_DIR: output }
    });
    fs.writeFileSync(path.join(output, filename), (child.stdout || '') + (child.stderr || '') + (child.error ? String(child.error) : ''));
    commands.push({ label, command: ['node', ...args].join(' '), cwd: 'repository root', exitCode: child.status, signal: child.signal, output: filename });
}
run('common and extended assertions', ['--test', '--test-reporter=tap', '--test-concurrency=1', 'ai-slop/comparison/harness.cjs'], 'common-and-extended.tap');
run('unchanged engineered service unit tests', ['--test', '--test-reporter=tap', 'tests/fareService.test.js'], 'existing-engineered.tap');
const after = snapshot();
const unchanged = JSON.stringify(before) === JSON.stringify(after);
fs.writeFileSync(path.join(output, 'hash-verification.json'), JSON.stringify({ expected, before, after, unchanged }, null, 2) + '\n');
fs.writeFileSync(path.join(output, 'commands.json'), JSON.stringify({ node: process.version, platform: process.platform + '/' + process.arch, commands }, null, 2) + '\n');
if (!unchanged) throw new Error('Source changed during comparison; inspect hash-verification.json');
const observations = JSON.parse(fs.readFileSync(path.join(output, 'results.json'), 'utf8'));
const fixtures = require('./cases.cjs');
if (observations.results.length !== fixtures.cases.length || observations.capabilities.length !== fixtures.extended.length) {
    throw new Error('Incomplete observations; inspect the saved TAP output.');
}
const matches = (name, policy) => observations.results.filter(row => row[name][policy]).length;
const totals = name => fs.readFileSync(path.join(output, name), 'utf8').split(/\r?\n/).filter(line => /^# (tests|pass|fail|skipped) /.test(line));
const summary = {
    commonCases: observations.results.length,
    finalRounding: { baseline: matches('baseline', 'pass'), engineered: matches('engineered', 'pass') },
    stagedDiagnostic: { baseline: matches('baseline', 'stagedPass'), engineered: matches('engineered', 'stagedPass') },
    extended: { engineeredPassed: observations.capabilities.filter(row => row.pass).length, baselineUnsupported: observations.capabilities.length },
    comparativeTap: totals('common-and-extended.tap'), engineeredServiceTap: totals('existing-engineered.tap'),
    unchanged, commandsFailed: commands.some(command => command.exitCode !== 0)
};
fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
console.log('New evidence: ' + path.relative(repository, output));
// Known reference mismatches remain real failures, never converted to success.
process.exitCode = summary.commandsFailed ? 1 : 0;
