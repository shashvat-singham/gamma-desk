// How the page writes prices, distances and times. The locale and the time zone are named, so the server's HTML and
// the browser's first render write the same text.

import type { Currency } from './gex.ts';

// A price with the decimals its size needs: an index near 25,000 takes one, a coin under a dollar four.
export function price(value: number, currency: Currency): string {
  // A row the source sent without a price (an instrument with no quote today) shows a dash, not a crash.
  if (typeof value !== 'number' || !Number.isFinite(value)) return '–';
  const size = Math.abs(value);
  const digits = size >= 1000 ? 1 : size >= 100 ? 2 : size >= 1 ? 3 : 4;
  return value.toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US', { maximumFractionDigits: digits });
}

// A distance in percent with its sign, such as +0.47% or -1.2%.
export function signedPct(value: number): string {
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;
}

// The hour and the minute of a time, in UTC.
export function utcTime(iso: string): string {
  return `${iso.slice(11, 16)} UTC`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// The day and the time of a moment, in UTC, such as 26 Dec, 07:43 UTC. The chat keeps a conversation for the visitor's
// next visit, and a card that said "9 min ago" would say so days later.
export function utcStamp(iso: string): string {
  return `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}, ${utcTime(iso)}`;
}
