// Portable integration: JesseZero2 | ELEC 3 - Node.js | December 10, 2026
// ELEC 3 / CS-08 comparison, December 10, 2026. Runs actual source modules unchanged.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { cases, settings, extended } = require('./cases.cjs');
const baseline = require('../script.js').calculateFare;
const enginePath = path.resolve(__dirname, '../../src/services/fareService.js');
const outputDirectory = process.env.TRIKE_COMPARISON_OUTPUT_DIR;
if (!outputDirectory || !path.isAbsolute(outputDirectory)) throw new Error('Invoke node ai-slop/comparison/run.cjs to record a separate run.');
const results = [];
const capabilities = [];
const display = value => typeof value === 'string' ? JSON.stringify(value) :
  typeof value === 'bigint' ? `${value}n` : value === undefined ? 'undefined' :
  typeof value === 'number' ? String(value) : JSON.stringify(value);
const json = value => JSON.stringify(value, (_, v) =>
  typeof v === 'number' && !Number.isFinite(v) ? String(v) :
  typeof v === 'bigint' ? `${v}n` : v, 2);

// Adapters change only signatures, regular/none mapping, and field names.
function baselineAdapter(d, p) {
  const r = baseline(d, p === 'none' ? 'regular' : p);
  return { base: r.baseFare, additionalKm: r.additionalKm, additional: r.additionalFare,
    subtotal: r.subtotal, discount: r.discount, total: r.total };
}
function engineeredAdapter(calculate, d, p, config = settings) {
  const r = calculate(d, config, p === 'regular' ? 'none' : p);
  return { base: r.base_fare, additionalKm: r.additional_km, additional: r.additional_charge,
    subtotal: r.subtotal, discount: r.discount_amount, total: r.total_fare };
}
function observe(fn) {
  try { return { outcome: 'returned', value: fn() }; }
  catch (error) { return { outcome: 'rejected', error: { name: error.name, message: error.message } }; }
}
function conforms(observation, c, expected) {
  return c.kind === 'reject' ? observation.outcome === 'rejected' :
    observation.outcome === 'returned' && Number.isFinite(observation.value.total) && observation.value.total === expected;
}
test('Common fare comparison: independent final-rounding reference', async t => {
  const { calculateFare } = await import(pathToFileURL(enginePath).href);
  for (const c of cases) {
    const row = { id: c.id, distance: display(c.distance), passenger: display(c.passenger),
      expected: c.kind === 'reject' ? 'reject' : c.expected,
      stagedExpected: c.kind === 'reject' ? 'reject' : c.staged };
    for (const [name, fn] of [['baseline', () => baselineAdapter(c.distance, c.passenger)],
      ['engineered', () => engineeredAdapter(calculateFare, c.distance, c.passenger)]]) {
      const observed = observe(fn);
      row[name] = { ...observed, pass: conforms(observed, c, c.expected),
        stagedPass: conforms(observed, c, c.staged) };
      await t.test(`${name}: ${c.id}`, () => {
        if (c.kind === 'reject') assert.equal(observed.outcome, 'rejected', 'unsafe or invalid input must be rejected');
        else {
          assert.equal(observed.outcome, 'returned', 'reference accepts this input');
          assert.ok(Number.isFinite(observed.value.total), 'total must be finite');
          assert.equal(observed.value.total, c.expected, 'independent final-rounding expected total');
        }
      });
    }
    results.push(row);
  }
});
test('Extended settings capabilities: separate from common arithmetic', async t => {
  const { calculateFare } = await import(pathToFileURL(enginePath).href);
  for (const c of extended) {
    const observed = observe(() => calculateFare(c.distance, c.config, c.passenger === 'regular' ? 'none' : c.passenger));
    const row = { id: c.id, settings: c.config, distance: c.distance, passenger: c.passenger,
      expected: c.pattern ? `reject /${c.pattern.source}/` : c.expected, observed, baseline: 'unsupported', pass: false };
    await t.test(`engineered: ${c.id}`, () => {
      try {
        if (c.pattern) {
          assert.equal(observed.outcome, 'rejected');
          assert.match(observed.error.message, c.pattern);
        } else {
          assert.equal(observed.outcome, 'returned');
          assert.equal(observed.value.total_fare, c.expected);
        }
        row.pass = true;
      } finally { capabilities.push(row); }
    });
    await t.test(`baseline unsupported: ${c.id}`, { skip: 'No settings parameter: hardcoded rates; not an arithmetic failure.' }, () => {});
  }
});
test.after(() => {
  fs.writeFileSync(path.join(outputDirectory, 'results.json'), json({ results, capabilities }) + '\n');
});
