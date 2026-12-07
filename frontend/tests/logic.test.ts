import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isIndianMobile,
  isValidGSTIN,
  isValidPAN,
  isValidVehicleNumber,
  isValidDrivingLicence,
  normalizeIndianPhone10,
  normalizeIndianPhoneE164,
} from '../src/lib/validation.ts';
import { calculateFreightEstimate } from '../src/lib/freightCalculator.ts';

test('frontend validation rules handle valid and invalid Indian logistics identifiers', () => {
  assert.equal(isIndianMobile('9784800833'), true);
  assert.equal(isIndianMobile('+91 97848-00833'), true);
  assert.equal(isIndianMobile('1234567890'), false);

  assert.equal(normalizeIndianPhone10('+91 97848 00833'), '9784800833');
  assert.equal(normalizeIndianPhoneE164('9784800833'), '+919784800833');

  assert.equal(isValidGSTIN('08KEYPK3684A1ZV'), true);
  assert.equal(isValidGSTIN('BADGSTIN'), false);

  assert.equal(isValidPAN('ABCDE1234F'), true);
  assert.equal(isValidPAN('12345'), false);

  assert.equal(isValidVehicleNumber('RJ14GC1234'), true);
  assert.equal(isValidVehicleNumber('INVALID'), false);

  assert.equal(isValidDrivingLicence('RJ1420180012345'), true);
  assert.equal(isValidDrivingLicence('123'), false);
});

test('freightCalculator scales price accurately by selected truck type', () => {
  const smallTruck = calculateFreightEstimate('Jaipur', 'Mumbai', 'truck-14ft');
  const bigContainer = calculateFreightEstimate('Jaipur', 'Mumbai', 'container-32ft-mxl');

  assert.ok(smallTruck.distanceKm > 500, 'Expected Jaipur -> Mumbai distance > 500 km');
  assert.ok(smallTruck.minPrice > 0);
  assert.ok(
    bigContainer.minPrice > smallTruck.minPrice,
    `Expected 32ft Multi-Axle (${bigContainer.minPrice}) > 14ft truck (${smallTruck.minPrice})`
  );
});

