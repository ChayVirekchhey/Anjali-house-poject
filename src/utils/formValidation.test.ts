import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compactErrors,
  hasFieldErrors,
  validateDateRange,
  validateEmail,
  validateMinLength,
  validateNumberRange,
  validateRequired,
  validateTimeRangeSameDay,
} from './formValidation.ts';

test('validateRequired returns bilingual messages when empty', () => {
  assert.match(validateRequired('  ', 'en', 'Full Name', 'ឈ្មោះពេញ') ?? '', /Full Name is required/i);
  assert.match(validateRequired('', 'km', 'Full Name', 'ឈ្មោះពេញ') ?? '', /ឈ្មោះពេញ/);
  assert.equal(validateRequired('Sokha', 'en', 'Full Name', 'ឈ្មោះពេញ'), undefined);
});

test('validateEmail validates format in EN and KM', () => {
  assert.ok(validateEmail('not-an-email', 'en'));
  assert.ok(validateEmail('not-an-email', 'km'));
  assert.equal(validateEmail('sokha@anjalihouse.org', 'en'), undefined);
});

test('validateMinLength and validateNumberRange validate bounds', () => {
  assert.ok(validateMinLength('123', 6, 'en', 'Password', 'ពាក្យសម្ងាត់'));
  assert.equal(validateMinLength('123456', 6, 'km', 'Password', 'ពាក្យសម្ងាត់'), undefined);
  assert.ok(validateNumberRange('120', 0, 100, 'en', 'Score', 'ពិន្ទុ'));
  assert.equal(validateNumberRange('88', 0, 100, 'en', 'Score', 'ពិន្ទុ'), undefined);
});

test('validateDateRange and validateTimeRangeSameDay enforce schedule consistency', () => {
  assert.ok(validateDateRange('2026-12-10', '2026-12-09', 'en'));
  assert.equal(validateDateRange('2026-12-10', '2026-12-10', 'en'), undefined);
  assert.ok(validateTimeRangeSameDay('2026-12-10', '2026-12-10', '14:00', '13:00', 'km'));
  assert.equal(validateTimeRangeSameDay('2026-12-10', '2026-12-11', '14:00', '09:00', 'en'), undefined);
});

test('compactErrors and hasFieldErrors strip undefined fields', () => {
  const errs = compactErrors({ name: undefined, email: 'Invalid' });
  assert.deepEqual(errs, { email: 'Invalid' });
  assert.equal(hasFieldErrors(errs), true);
  assert.equal(hasFieldErrors(compactErrors({ name: undefined })), false);
});
