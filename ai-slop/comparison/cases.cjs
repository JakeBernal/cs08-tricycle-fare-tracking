// ELEC 3 / CS-08 comparison, December 10, 2026. No contributor identity inferred.
// Independently specified decimal, half-up expected totals; no production function is an oracle.
const cases = [];
function fare(id, distance, passenger, expected, staged = expected) {
  cases.push({ id, distance, passenger, expected, staged, kind: 'fare' });
}
function reject(id, distance, passenger = 'regular') {
  cases.push({ id, distance, passenger, kind: 'reject' });
}
for (const passenger of ['regular', 'student', 'senior', 'pwd']) {
  fare(`${passenger}: below first km`, 0.5, passenger, 15);
  fare(`${passenger}: first km`, 1, passenger, 15);
  fare(`${passenger}: 3 km`, 3, passenger, passenger === 'regular' ? 25 : 20);
  fare(`${passenger}: 5 km`, 5, passenger, passenger === 'regular' ? 35 : 28);
  fare(`${passenger}: fractional 2.5 km`, 2.5, passenger, passenger === 'regular' ? 22.5 : 18);
  fare(`${passenger}: zero-distance contract`, 0, passenger, 15);
}
fare('default passenger', 3, undefined, 25);
fare('none/regular mapping', 3, 'none', 25);
fare('just below included boundary', 0.9999, 'regular', 15);
fare('just above included boundary', 1.0001, 'regular', 15);
for (const passenger of ['student', 'senior', 'pwd']) {
  fare(`${passenger}: below minimum crossover`, 1.749, passenger, 15);
  fare(`${passenger}: exact minimum crossover`, 1.75, passenger, 15);
  fare(`${passenger}: above minimum crossover`, 1.751, passenger, 15, 15.01);
  fare(`${passenger}: above crossover rounding tie`, 1.75125, passenger, 15.01);
}
for (const [d, total, staged] of [
  [1.001, 15.01, 15.01], [1.003, 15.02, 15.02], [1.007, 15.04, 15.04],
  [2.001, 20.01, 20.01], [2.003, 20.02, 20.02], [2.005, 20.03, 20.03],
  [3.333, 26.67, 26.67], [3.335, 26.68, 26.68]
]) fare(`regular rounding ${d}`, d, 'regular', total, staged);
fare('student rounding 2.003', 2.003, 'student', 16.01, 16.02);
fare('student rounding 3.333', 3.333, 'student', 21.33, 21.34);
fare('senior rounding 3.333', 3.333, 'senior', 21.33, 21.34);
fare('pwd rounding 3.333', 3.333, 'pwd', 21.33, 21.34);
fare('large distance regular', 1e12, 'regular', 5000000000010);
fare('large distance student', 1e12, 'student', 4000000000008);
reject('rounding multiplication overflow', 1e306);
reject('subtotal multiplication overflow', Number.MAX_VALUE);
for (const [id, value] of [
  ['negative', -1], ['negative fraction', -0.001], ['NaN', NaN],
  ['Infinity', Infinity], ['negative Infinity', -Infinity], ['numeric string', '3'],
  ['text', 'abc'], ['empty string', ''], ['null', null], ['undefined', undefined],
  ['boolean true', true], ['boolean false', false], ['array', [3]],
  ['object', {}], ['boxed number', new Number(3)], ['bigint', 3n]
]) reject(`invalid distance: ${id}`, value);
for (const [id, passenger] of [
  ['unknown', 'vip'], ['uppercase', 'Student'], ['empty', ''], ['null', null],
  ['number', 1], ['boolean', false], ['array', ['student']], ['object', {}]
]) reject(`invalid passenger: ${id}`, 3, passenger);

const settings = Object.freeze({ base_fare: 15, included_km: 1, rate_per_km: 5,
  minimum_fare: 15, student_discount: 20, senior_discount: 20, pwd_discount: 20 });
const extended = [];
function ext(id, config, distance = 3, passenger = 'regular', expected = 25, pattern) {
  extended.push({ id, config, distance, passenger, expected, pattern });
}
ext('configured additional rate', { ...settings, rate_per_km: 6 }, 3, 'regular', 27);
ext('configured base fare', { ...settings, base_fare: 20 }, 3, 'regular', 30);
ext('configured included distance', { ...settings, included_km: 2 }, 3, 'regular', 20);
ext('configured minimum', { ...settings, minimum_fare: 30 }, 3, 'student', 30);
ext('configured student discount', { ...settings, student_discount: 50 }, 5, 'student', 17.5);
ext('configured senior discount', { ...settings, senior_discount: 50 }, 5, 'senior', 17.5);
ext('configured PWD discount', { ...settings, pwd_discount: 50 }, 5, 'pwd', 17.5);
ext('zero-valued settings', Object.fromEntries(Object.keys(settings).map(k => [k, 0])), 3, 'regular', 0);
ext('100 percent discount with minimum', { ...settings, student_discount: 100 }, 5, 'student', 15);
const decimals = { base_fare: '15.00', included_km: '1.000', rate_per_km: '5.00',
  minimum_fare: '15.00', student_discount: '20.00', senior_discount: '20.00', pwd_discount: '20.00' };
for (const passenger of ['regular', 'student', 'senior', 'pwd']) {
  ext(`MySQL decimal strings: ${passenger}`, decimals, 3, passenger, passenger === 'regular' ? 25 : 20);
}
for (const [id, config] of [['undefined', undefined], ['null', null], ['string', 'settings'], ['number', 15]]) {
  ext(`missing or non-object settings: ${id}`, config, 3, 'regular', undefined, /Fare settings/);
}
ext('empty settings object', {}, 3, 'regular', undefined, /Invalid fare setting/);
for (const field of Object.keys(settings)) {
  const config = { ...settings }; delete config[field];
  ext(`missing setting: ${field}`, config, 3, 'regular', undefined, /Invalid fare setting/);
}
for (const [id, value] of [['negative', -1], ['NaN', NaN], ['Infinity', Infinity],
  ['blank', ' '], ['text', 'abc'], ['null', null], ['boolean', true], ['object', {}], ['array', []]]) {
  ext(`invalid base setting: ${id}`, { ...settings, base_fare: value }, 3, 'regular', undefined, /Invalid fare setting/);
}
for (const field of ['included_km', 'rate_per_km', 'minimum_fare', 'student_discount', 'senior_discount', 'pwd_discount']) {
  ext(`negative setting: ${field}`, { ...settings, [field]: -1 }, 3, 'regular', undefined, /Invalid fare setting/);
}
for (const field of ['student_discount', 'senior_discount', 'pwd_discount']) {
  ext(`discount above 100: ${field}`, { ...settings, [field]: 100.01 }, 3, 'regular', undefined, /Discount/);
}
module.exports = { cases, settings, extended };
