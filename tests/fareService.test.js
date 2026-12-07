// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: adolfojohn29-blip
// Full Name: Enter your full name
// Section: Enter your section
// Responsibility: Member 2 - Automated Testing
// Date: December 7, 2026

import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateFare } from '../src/services/fareService.js';

// Sample configurable DEMO fare settings.
const settings = {
    base_fare: 15,
    included_km: 1,
    rate_per_km: 5,
    minimum_fare: 15,
    student_discount: 20,
    senior_discount: 20,
    pwd_discount: 20
};

test('Regular fare for 1 km', () => {
    const result = calculateFare(1, settings);

    assert.equal(result.total_fare, 15);
});

test('Regular fare for 3 km', () => {
    const result = calculateFare(3, settings);

    assert.equal(result.additional_charge, 10);
    assert.equal(result.total_fare, 25);
});

test('Student discount for 3 km', () => {
    const result = calculateFare(3, settings, 'student');

    assert.equal(result.discount_amount, 5);
    assert.equal(result.total_fare, 20);
});

test('Senior citizen discount', () => {
    const result = calculateFare(5, settings, 'senior');

    assert.equal(result.total_fare, 28);
});

test('PWD discount', () => {
    const result = calculateFare(5, settings, 'pwd');

    assert.equal(result.total_fare, 28);
});

test('Minimum fare boundary', () => {
    const result = calculateFare(1, settings, 'student');

    assert.equal(result.discounted_fare, 12);
    assert.equal(result.minimum_fare_applied, true);
    assert.equal(result.total_fare, 15);
});

test('Zero distance', () => {
    const result = calculateFare(0, settings);

    assert.equal(result.total_fare, 15);
});

test('Fractional distance', () => {
    const result = calculateFare(1.5, settings);

    assert.equal(result.total_fare, 17.5);
});

test('Negative distance is rejected', () => {
    assert.throws(
        () => calculateFare(-1, settings),
        /Distance/
    );
});

test('Invalid distances are rejected', () => {
    for (const distance of ['abc', NaN, Infinity, null]) {
        assert.throws(
            () => calculateFare(distance, settings),
            /Distance/
        );
    }
});

test('Invalid discount type is rejected', () => {
    assert.throws(
        () => calculateFare(3, settings, 'invalid'),
        /discount type/
    );
});

test('Discount above 100 percent is rejected', () => {
    assert.throws(
        () => calculateFare(3, {
            ...settings,
            student_discount: 120
        }),
        /Discount/
    );
});

test('Updated fare settings are respected', () => {
    const updatedSettings = {
        ...settings,
        rate_per_km: 6
    };

    const result = calculateFare(3, updatedSettings);

    assert.equal(result.total_fare, 27);
});

test('MySQL decimal strings are supported', () => {
    const mysqlSettings = {
        base_fare: '15.00',
        included_km: '1.000',
        rate_per_km: '5.00',
        minimum_fare: '15.00',
        student_discount: '20.00',
        senior_discount: '20.00',
        pwd_discount: '20.00'
    };

    const result = calculateFare(3, mysqlSettings);

    assert.equal(result.total_fare, 25);
});

test('Missing settings are rejected', () => {
    assert.throws(
        () => calculateFare(3, null),
        /Fare settings/
    );
});
