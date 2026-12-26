// The limits of the MCP route: a window for each visitor address, and the gate that adds one for the route as a whole.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGate, createRateLimit, visitorAddress } from './rateLimit.ts';

const MINUTE = 60_000;
const DAY = 86_400_000;

test('an address gets its limit in a window, and a new window once that one ends', () => {
  const take = createRateLimit({ limit: 2, windowMs: MINUTE });
  assert.equal(take('a', 0).ok, true);
  assert.equal(take('a', 1000).ok, true);
  assert.deepEqual(take('a', 2000), { ok: false, retryAfterSeconds: 58 });
  assert.equal(take('b', 2000).ok, true);
  assert.equal(take('a', MINUTE).ok, true);
});

test('a limiter that follows as many addresses as it may refuses a new one', () => {
  const take = createRateLimit({ limit: 5, windowMs: MINUTE, maxAddresses: 2 });
  assert.equal(take('a', 0).ok, true);
  assert.equal(take('b', 0).ok, true);
  assert.equal(take('c', 1000).ok, false);
  assert.equal(take('c', MINUTE).ok, true);
});

test('the gate stops the route once it answered its day of requests, whatever the address', () => {
  const pass = createGate({ perMinute: 2, perDay: 3 });
  assert.equal(pass('a', 0).ok, true);
  assert.equal(pass('b', 0).ok, true);
  assert.equal(pass('c', 0).ok, true);
  const refused = pass('d', 1000);
  assert.equal(refused.ok, false);
  assert.equal(refused.retryAfterSeconds, 86_399);
  assert.equal(pass('d', DAY).ok, true);
});

test('a request the visitor limit refuses takes nothing from the day', () => {
  const pass = createGate({ perMinute: 1, perDay: 2 });
  assert.equal(pass('a', 0).ok, true);
  assert.equal(pass('a', 1).ok, false);
  assert.equal(pass('a', 2).ok, false);
  assert.equal(pass('b', 3).ok, true);
  assert.equal(pass('c', 4).ok, false);
});

test('the visitor address comes from the header the proxy sets', () => {
  assert.equal(visitorAddress(new Headers({ 'x-real-ip': ' 203.0.113.9 ' })), '203.0.113.9');
  assert.equal(visitorAddress(new Headers({ 'x-forwarded-for': '203.0.113.9' })), 'unknown');
});
