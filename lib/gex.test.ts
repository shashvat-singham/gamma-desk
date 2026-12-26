// The views of the GEX records, run on a saved copy of the feed with five instruments: NIFTY, BTC, GLD, SPY and SOL.

import assert from 'node:assert/strict';
import test from 'node:test';
import sample from './fixtures/gex.sample.json' with { type: 'json' };
import {
  findRecord, levelSheet, marketOf, moneyText, recordsOf, searchInstruments, strikeGamma,
} from './gex.ts';

const records = recordsOf(sample);
const symbolsOf = (rows: { symbol: string }[]) => rows.map((row) => row.symbol);
const record = (symbol: string) => {
  const found = findRecord(records, symbol);
  assert.ok(found, `the sample holds ${symbol}`);
  return found;
};

test('the feed\'s records are read, and one cut short is left out', () => {
  assert.deepEqual(records.map((item) => item.sym), ['NIFTY', 'BTC', 'GLD', 'SPY', 'SOL']);
  const broken = { recs: [...sample.recs, { sym: 'HALF', name: 'Half a record', spot: 10 }, null, 'text'] };
  assert.equal(recordsOf(broken).length, 5);
  assert.deepEqual(recordsOf(null), []);
  assert.deepEqual(recordsOf({ recs: 'none' }), []);
});

test('each instrument falls in its market', () => {
  assert.deepEqual(records.map(marketOf), ['india', 'crypto', 'us', 'us', 'crypto']);
});

test('a search with no filter lists every instrument, and each filter narrows it', () => {
  assert.equal(searchInstruments(records).length, 5);
  assert.deepEqual(symbolsOf(searchInstruments(records, { market: 'crypto' })), ['BTC', 'SOL']);
  assert.deepEqual(symbolsOf(searchInstruments(records, { regime: 'negative' })), ['GLD', 'SOL']);
  assert.deepEqual(symbolsOf(searchInstruments(records, { market: 'us', regime: 'negative' })), ['GLD']);
  assert.deepEqual(searchInstruments(records, { market: 'india', regime: 'negative' }), []);
});

test('a query reads the symbol, the name and the names visitors use', () => {
  const found = (query: string) => symbolsOf(searchInstruments(records, { query }));
  assert.deepEqual(found('gold'), ['GLD']);
  assert.deepEqual(found('s&p'), ['SPY']);
  assert.deepEqual(found('S&P 500'), ['SPY']);
  assert.deepEqual(found('sp500'), ['SPY']);
  assert.deepEqual(found('bitcoin'), ['BTC']);
  assert.deepEqual(found('  nifty 50 '), ['NIFTY']);
  assert.deepEqual(found('xauusd'), ['GLD']);
  assert.deepEqual(found('solana'), ['SOL']);
  assert.deepEqual(found('tesla'), []);
  // One letter starts a word of two instruments, and an exact symbol comes first.
  assert.deepEqual(found('s'), ['SPY', 'SOL']);
  assert.deepEqual(found('sol'), ['SOL']);
});

test('a row gives the regime, the flip and where spot sits against it', () => {
  const [nifty] = searchInstruments(records, { query: 'nifty' });
  assert.deepEqual(nifty, {
    symbol: 'NIFTY', name: 'NIFTY 50', market: 'india', currency: 'INR', spot: 25280.4, regime: 'positive',
    zero_gamma_flip: 25211.44, spot_vs_flip_pct: 0.27, call_wall: 25400, put_wall: 25400,
    updated_at: '2026-12-26T07:27:37.620Z',
  });
});

test('a symbol is found whatever its case and spacing', () => {
  assert.equal(findRecord(records, 'nifty')?.sym, 'NIFTY');
  assert.equal(findRecord(records, ' Btc ')?.sym, 'BTC');
  assert.equal(findRecord(records, 'NIFTY 50'), undefined);
  assert.equal(findRecord(records, ''), undefined);
});

test('the sheet of an instrument gives each level with its distance from spot, from the highest down', () => {
  const nifty = record('NIFTY');
  const sheet = levelSheet(nifty, nifty.at + 7 * 60_000 + 20_000);
  assert.equal(sheet.minutes_old, 7);
  assert.equal(sheet.regime, 'positive');
  assert.match(sheet.regime_meaning, /^Positive gamma/);
  assert.deepEqual(sheet.net_gex, { per_1pct_move: 211848181306, text: 'INR 21,184.82 crore per 1% move' });
  const prices = sheet.levels.map((level) => level.price);
  assert.deepEqual(prices, [...prices].sort((a, b) => b - a));
  const byName = Object.fromEntries(sheet.levels.map((level) => [level.level, level]));
  assert.equal(byName.call_wall.price, 25400);
  assert.equal(byName.call_wall.pct_from_spot, 0.47);
  assert.equal(byName.zero_gamma_flip.pct_from_spot, -0.27);
  assert.match(byName.zero_gamma_flip.meaning, /^Spot is above it/);
  assert.match(byName.max_pain.meaning, /2026-12-29/);
  assert.deepEqual(sheet.expected_move, {
    one_day: 120.75, one_week: 319.46, to_expiry: 212.72, expiry: '2026-12-29', atm_iv_pct: 9.12,
  });
  assert.deepEqual(sheet.open_interest, { calls: 251245430, puts: 166646275, put_call_ratio: 0.663 });
  assert.deepEqual(sheet.expiries, ['2026-12-29', '2027-01-05', '2027-01-12']);
  assert.equal(sheet.page, 'https://alephixintelligence.com/gex');
});

test('spot below the flip reads as the side where dealers chase moves', () => {
  const gold = record('GLD');
  const flip = levelSheet(gold, gold.at).levels.find((level) => level.level === 'zero_gamma_flip');
  assert.ok(flip && flip.pct_from_spot > 0);
  assert.match(flip.meaning, /^Spot is below it/);
  assert.equal(levelSheet(gold, gold.at - 5000).minutes_old, 0);
});

test('the strikes nearest spot come from the lowest up, the same number on each side', () => {
  const nifty = record('NIFTY');
  const { strikes, unit } = strikeGamma(nifty);
  assert.equal(strikes.length, 10);
  assert.deepEqual(strikes.map((row) => row.strike), [25050, 25100, 25150, 25200, 25250, 25300, 25350, 25400, 25450,
    25500]);
  assert.ok(strikes[4].pct_from_spot < 0 && strikes[5].pct_from_spot > 0);
  for (const row of strikes) {
    assert.equal(row.net_gamma, row.call_gamma + row.put_gamma);
    assert.ok(row.call_gamma >= 0 && row.put_gamma <= 0);
  }
  assert.match(unit, /^INR/);
  assert.equal(strikeGamma(nifty, 2).strikes.length, 4);
  assert.equal(strikeGamma(nifty, 12).strikes.length, 24);
});

test('an amount reads in crore for rupees and in millions or billions for dollars', () => {
  assert.equal(moneyText(211848181306, 'INR'), 'INR 21,184.82 crore');
  assert.equal(moneyText(-2_340_000_000, 'USD'), '-USD 2.34 billion');
  assert.equal(moneyText(56_780_000, 'USD'), 'USD 56.78 million');
  assert.equal(moneyText(12_345.6, 'USD'), 'USD 12,346');
});
