// How the page writes prices, distances and times.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { price, signedPct, utcStamp, utcTime } from './format.ts';

test('a price takes the decimals its size needs', () => {
  assert.equal(price(25280.44, 'INR'), '25,280.4');
  assert.equal(price(332.444, 'USD'), '332.44');
  assert.equal(price(59.7364, 'USD'), '59.736');
  assert.equal(price(0.28581, 'USD'), '0.2858');
});

test('a rupee price groups its digits the Indian way', () => {
  assert.equal(price(125000, 'INR'), '1,25,000');
  assert.equal(price(125000, 'USD'), '125,000');
});

test('a distance carries its sign', () => {
  assert.equal(signedPct(0.274), '+0.27%');
  assert.equal(signedPct(-4.72), '-4.72%');
  assert.equal(signedPct(0), '0.00%');
});

test('a time is written in UTC, with its day for a card that is read later', () => {
  assert.equal(utcTime('2026-12-26T07:43:09.120Z'), '07:43 UTC');
  assert.equal(utcStamp('2026-12-26T07:43:09.120Z'), '26 Dec, 07:43 UTC');
  assert.equal(utcStamp('2027-01-03T23:05:00.000Z'), '3 Jan, 23:05 UTC');
});
