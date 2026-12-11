import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMapsDirectionsUrl,
  buildMapsSearchUrl,
  CAMPUS_POSITION,
  formatRouteDistance,
  formatRouteDuration,
  isQuotaExceededError,
  isValidCoordinate,
  serializeRouteEndpoint,
} from './mapHelpers';

test('validates geographic coordinates accurately', () => {
  assert.equal(isValidCoordinate(CAMPUS_POSITION.lat, CAMPUS_POSITION.lng), true);
  assert.equal(isValidCoordinate(-90, 180), true);
  assert.equal(isValidCoordinate(91, 103.8), false);
  assert.equal(isValidCoordinate(13.3, -181), false);
  assert.equal(isValidCoordinate(Number.NaN, 103.8), false);
});

test('serializes string and coordinate route endpoints deterministically', () => {
  assert.equal(serializeRouteEndpoint('  Siem Reap  '), 'Siem Reap');
  assert.equal(serializeRouteEndpoint({ lat: 13.3633, lng: 103.8564 }), '13.363300,103.856400');
  assert.equal(serializeRouteEndpoint(null), '');
});

test('formats distances and durations in English and Khmer', () => {
  assert.equal(formatRouteDistance(850, 'en'), '850 m');
  assert.equal(formatRouteDistance(850, 'km'), '850 ម.');
  assert.equal(formatRouteDistance(2450, 'en'), '2.5 km');
  assert.equal(formatRouteDistance(2450, 'km'), '2.5 គ.ម.');

  assert.equal(formatRouteDuration(9 * 60000, 'en'), '9 min');
  assert.equal(formatRouteDuration(9 * 60000, 'km'), '9 នាទី');
  assert.equal(formatRouteDuration(75 * 60000, 'en'), '1 hr 15 min');
  assert.equal(formatRouteDuration(75 * 60000, 'km'), '1 ម៉ោង 15 នាទី');
});

test('builds encoded Google Maps directions and search links', () => {
  assert.equal(
    buildMapsDirectionsUrl(13.3633, 103.8564),
    'https://www.google.com/maps/dir/?api=1&destination=13.3633%2C103.8564'
  );
  assert.equal(
    buildMapsSearchUrl(13.3633, 103.8564),
    'https://www.google.com/maps/search/?api=1&query=13.3633%2C103.8564'
  );
});

test('detects Maps quota exhaustion signatures cleanly', () => {
  assert.equal(isQuotaExceededError(new Error('429 RESOURCE_EXHAUSTED')), true);
  assert.equal(isQuotaExceededError('OVER_QUERY_LIMIT from Places SDK'), true);
  assert.equal(isQuotaExceededError(new Error('Network timeout')), false);
  assert.equal(isQuotaExceededError(null), false);
});
