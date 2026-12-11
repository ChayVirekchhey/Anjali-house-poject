import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeUsernameInput,
  suggestUsernameFromName,
  isValidUsername,
} from './usernameHelpers';

test('suggestUsernameFromName creates clean dot-free usernames', () => {
  assert.equal(suggestUsernameFromName('Sokha Chan'), 'sokhachan');
  assert.equal(suggestUsernameFromName('  Vireak Chhey 123 '), 'vireakchhey123');
  assert.equal(suggestUsernameFromName('សុខា ចាន់'), '');
});

test('normalizeUsernameInput removes spaces and lowercases without forcing dots', () => {
  assert.equal(normalizeUsernameInput('Sokha Chan'), 'sokhachan');
  assert.equal(normalizeUsernameInput('  dara123 '), 'dara123');
  assert.equal(normalizeUsernameInput('sokha.chan'), 'sokha.chan');
});

test('isValidUsername accepts plain alphanumeric usernames without dots', () => {
  assert.equal(isValidUsername('sokha123'), true);
  assert.equal(isValidUsername('sokhachan'), true);
  assert.equal(isValidUsername('sokha.chan'), true);
  assert.equal(isValidUsername('ab'), false);
  assert.equal(isValidUsername('sokha chan'), false);
});
