// The gamma exposure (GEX) records this site reads, and the views its page and its MCP tools give of them: a short
// row per instrument, the full sheet of one instrument's levels, and the gamma at the strikes around spot. The feed is
// Alephix Intelligence's public GEX feed, which a job recomputes every five minutes from free option chains. Every
// function here is pure and takes the records and the time as arguments, so the tests run them on a saved copy.

export type Regime = 'positive' | 'negative';
export type Market = 'india' | 'us' | 'crypto';
export type Currency = 'USD' | 'INR';

// One instrument as the feed sends it. `rows` holds [strike, call gamma, put gamma] and `total` the net of all of
// them, each in the instrument's currency for a 1% move of spot.
export interface GexRecord {
  sym: string;
  name: string;
  src: string;
  ccy: Currency;
  spot: number;
  at: number;
  total: number;
  flip: number | null;
  regime: Regime;
  call_wall: number;
  put_wall: number;
  magnet: number;
  expiries: number[];
  rows: [number, number, number][];
  call_wall2?: number | null;
  put_wall2?: number | null;
  gamma_ratio?: number | null;
  call_oi?: number;
  put_oi?: number;
  pcr?: number | null;
  atm_iv?: number;
  em_day?: number;
  em_week?: number;
  em_exp?: number;
  em_exp_ms?: number;
  max_pain?: number;
  max_pain_ms?: number;
}

export const GEX_FEED = 'https://alephixintelligence.com/api/gex';
export const GEX_PAGE = 'https://alephixintelligence.com/gex';
export const MARKETS = ['india', 'us', 'crypto'] as const;
export const REGIMES = ['positive', 'negative'] as const;

// The most instruments one search returns, and the most strikes one reading returns on each side of spot.
export const MAX_RESULTS = 25;
export const MAX_STRIKES_EACH_SIDE = 12;
export const DEFAULT_STRIKES_EACH_SIDE = 5;

const REFRESH_SECONDS = 300;
const FEED_TIMEOUT_MS = 8000;
const CRORE = 1e7;

// Names visitors use that the feed's own symbol and name do not hold.
const ALIASES: Record<string, string[]> = {
  BANKNIFTY: ['nifty bank'],
  FINNIFTY: ['fin nifty', 'nifty financial services'],
  MIDCPNIFTY: ['nifty midcap select', 'midcap nifty'],
  NIFTYNXT50: ['junior nifty'],
  BTC: ['xbt'],
  ETH: ['ethereum'],
  XRP: ['ripple'],
  SPY: ['spx', 'sp500', 'us500'],
  QQQ: ['nasdaq', 'nasdaq 100'],
  NDX: ['nasdaq', 'nas100', 'ustec'],
  DIA: ['dow', 'djia', 'us30'],
  IWM: ['small caps', 'us2000'],
  GLD: ['xauusd', 'xau'],
  SLV: ['xagusd', 'xag'],
  USO: ['crude', 'wti', 'usoil'],
};

const REGIME_MEANING: Record<Regime, string> = {
  positive: 'Positive gamma: dealers lean against moves, so ranges and mean reversion are more likely.',
  negative: 'Negative gamma: dealers trade with the move, so breaks run further and volatility is higher.',
};

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

// A record the views can read: the feed is this site's own, and a record cut short by a failed job is left out
// rather than drawn with holes.
function isRecord(value: unknown): value is GexRecord {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Partial<GexRecord>;
  return typeof record.sym === 'string' && typeof record.name === 'string' && typeof record.src === 'string'
    && (record.ccy === 'USD' || record.ccy === 'INR') && isNumber(record.spot) && record.spot > 0
    && isNumber(record.at) && isNumber(record.total) && (record.regime === 'positive' || record.regime === 'negative')
    && isNumber(record.call_wall) && isNumber(record.put_wall) && isNumber(record.magnet)
    && Array.isArray(record.rows) && Array.isArray(record.expiries);
}

// The records of a feed body, without the ones the views cannot read.
export function recordsOf(body: unknown): GexRecord[] {
  const records = (body as { recs?: unknown } | null)?.recs;
  return Array.isArray(records) ? records.filter(isRecord) : [];
}

// One reading of the feed. Next.js keeps the answer for five minutes where its data cache is shared between server
// instances.
async function readFeed(): Promise<GexRecord[]> {
  const response = await fetch(GEX_FEED, {
    next: { revalidate: REFRESH_SECONDS },
    signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
  } as RequestInit);
  if (!response.ok) {
    throw new Error(`The GEX feed answered ${response.status}`);
  }
  return recordsOf(await response.json());
}

let kept: { at: number; records: GexRecord[] } | null = null;
let reading: Promise<GexRecord[]> | null = null;

// The feed's records, read at most once in five minutes by a server instance, the feed's own pace, so the page and
// every tool call in that time share one request. Calls that arrive during a reading wait for the same one. When the
// feed fails, the last copy is served: each record carries its own time, which the tools report.
export async function loadGex(): Promise<GexRecord[]> {
  if (kept && Date.now() - kept.at < REFRESH_SECONDS * 1000) {
    return kept.records;
  }
  reading ??= readFeed()
    .then((records) => {
      kept = { at: Date.now(), records };
      return records;
    })
    .catch((error: unknown) => {
      if (kept) {
        return kept.records;
      }
      throw error;
    })
    .finally(() => {
      reading = null;
    });
  return reading;
}

// Indian index options trade in rupees, Deribit lists the coins, and the rest are US listed indices and ETFs,
// which is where gold, silver and oil are read from.
export function marketOf(record: Pick<GexRecord, 'ccy' | 'src'>): Market {
  if (record.ccy === 'INR') {
    return 'india';
  }
  return /deribit/i.test(record.src) ? 'crypto' : 'us';
}

const round = (value: number, digits = 2) => Number(value.toFixed(digits));

// How far a price is from spot, in percent of spot: positive above it.
export const pctFromSpot = (spot: number, price: number) => round(((price - spot) / spot) * 100);

const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

// An amount a person reads at a glance, since a model asked to restate 211848181306 often drops a digit.
export function moneyText(amount: number, currency: Currency): string {
  const sign = amount < 0 ? '-' : '';
  const size = Math.abs(amount);
  if (currency === 'INR') {
    return `${sign}INR ${(size / CRORE).toLocaleString('en-IN', { maximumFractionDigits: 2 })} crore`;
  }
  if (size >= 1e9) {
    return `${sign}USD ${round(size / 1e9)} billion`;
  }
  if (size >= 1e6) {
    return `${sign}USD ${round(size / 1e6)} million`;
  }
  return `${sign}USD ${Math.round(size).toLocaleString('en-US')}`;
}

export interface InstrumentRow {
  symbol: string;
  name: string;
  market: Market;
  currency: Currency;
  spot: number;
  regime: Regime;
  zero_gamma_flip: number | null;
  spot_vs_flip_pct: number | null;
  call_wall: number;
  put_wall: number;
  updated_at: string;
}

export function rowOf(record: GexRecord): InstrumentRow {
  return {
    symbol: record.sym,
    name: record.name,
    market: marketOf(record),
    currency: record.ccy,
    spot: record.spot,
    regime: record.regime,
    zero_gamma_flip: record.flip,
    // Positive when spot is above the flip.
    spot_vs_flip_pct: record.flip === null ? null : round(((record.spot - record.flip) / record.flip) * 100),
    call_wall: record.call_wall,
    put_wall: record.put_wall,
    updated_at: new Date(record.at).toISOString(),
  };
}

// Letters and digits only, in lower case, so "S&P 500", "s and p" typed without the sign and "Bank NIFTY" written
// as one word all meet the feed's names.
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const joined = (text: string) => plain(text).replaceAll(' ', '');

function searchText(record: GexRecord): string {
  return plain([record.sym, record.name, ...(ALIASES[record.sym] ?? [])].join(' '));
}

// The shortest query read as one run of letters: "sp" would otherwise sit inside any two words that meet on those
// letters.
const MIN_JOINED_QUERY = 4;

// Every word of the query starts a word of the instrument's symbol, name or other names, so "s&p" finds the S&P 500
// and "nifty" every NIFTY index. A query written as one word, such as "banknifty", is also read against the names
// written as one.
function matches(record: GexRecord, query: string): boolean {
  const text = searchText(record);
  const names = text.split(' ');
  const words = plain(query).split(' ').filter(Boolean);
  if (words.every((word) => names.some((name) => name.startsWith(word)))) {
    return true;
  }
  const whole = joined(query);
  return whole.length >= MIN_JOINED_QUERY && text.replaceAll(' ', '').includes(whole);
}

export interface SearchFilters {
  query?: string;
  market?: Market;
  regime?: Regime;
}

// The instruments that pass every filter given, an exact symbol first, then in the feed's own order. No filter lists
// them all.
export function searchInstruments(records: GexRecord[], filters: SearchFilters = {}): InstrumentRow[] {
  const query = filters.query?.trim() ?? '';
  const found = records.filter((record) => (
    (!filters.market || marketOf(record) === filters.market)
    && (!filters.regime || record.regime === filters.regime)
    && (!query || matches(record, query))
  ));
  const exact = (record: GexRecord) => (joined(record.sym) === joined(query) ? 0 : 1);
  return found.sort((a, b) => exact(a) - exact(b)).slice(0, MAX_RESULTS).map(rowOf);
}

// The record of a symbol, however the visitor's model wrote its case and spacing.
export function findRecord(records: GexRecord[], symbol: string): GexRecord | undefined {
  const wanted = joined(symbol);
  return records.find((record) => joined(record.sym) === wanted);
}

export type LevelName = 'call_wall' | 'put_wall' | 'magnet' | 'zero_gamma_flip' | 'max_pain';

export interface Level {
  level: LevelName;
  price: number;
  pct_from_spot: number;
  meaning: string;
}

export interface LevelSheet {
  symbol: string;
  name: string;
  market: Market;
  source: string;
  currency: Currency;
  updated_at: string;
  minutes_old: number;
  spot: number;
  regime: Regime;
  regime_meaning: string;
  net_gex: { per_1pct_move: number; text: string };
  levels: Level[];
  second_walls: { call: number | null; put: number | null };
  expected_move: { one_day: number | null; one_week: number | null; to_expiry: number | null; expiry: string | null;
    atm_iv_pct: number | null };
  open_interest: { calls: number | null; puts: number | null; put_call_ratio: number | null };
  call_to_put_gamma_ratio: number | null;
  expiries: string[];
  page: string;
  note: string;
}

const NOTE = 'Measured from open interest under a simple dealer model. Not advice and not a trade signal.';

function levelsOf(record: GexRecord): Level[] {
  const { spot, flip } = record;
  const level = (name: LevelName, price: number, meaning: string): Level => (
    { level: name, price, pct_from_spot: pctFromSpot(spot, price), meaning });
  const levels = [
    level('call_wall', record.call_wall, 'Most call gamma: dealers sell into rallies here.'),
    level('put_wall', record.put_wall, 'Most put gamma: dealers buy dips here.'),
    level('magnet', record.magnet, 'Most gamma either way: price is often pinned near it.'),
  ];
  if (flip !== null) {
    levels.push(level('zero_gamma_flip', flip, spot >= flip
      ? 'Spot is above it, where dealers damp moves. A break below turns them into chasers.'
      : 'Spot is below it, where dealers chase moves. Back above it they damp them.'));
  }
  if (isNumber(record.max_pain)) {
    const expiry = isNumber(record.max_pain_ms) ? ` (${isoDate(record.max_pain_ms)})` : '';
    levels.push(level('max_pain', record.max_pain, `Where the nearest expiry${expiry} costs option buyers the most.`));
  }
  // From the highest price down, as a ladder reads.
  return levels.sort((a, b) => b.price - a.price);
}

const orNull = (value: unknown, digits = 2) => (isNumber(value) ? round(value, digits) : null);

// Everything this site measures for one instrument, with each level's distance from spot worked out, so the model
// reads the numbers and does no arithmetic of its own.
export function levelSheet(record: GexRecord, now: number): LevelSheet {
  return {
    symbol: record.sym,
    name: record.name,
    market: marketOf(record),
    source: record.src,
    currency: record.ccy,
    updated_at: new Date(record.at).toISOString(),
    minutes_old: Math.max(0, Math.round((now - record.at) / 60_000)),
    spot: record.spot,
    regime: record.regime,
    regime_meaning: REGIME_MEANING[record.regime],
    net_gex: { per_1pct_move: Math.round(record.total), text: `${moneyText(record.total, record.ccy)} per 1% move` },
    levels: levelsOf(record),
    second_walls: { call: record.call_wall2 ?? null, put: record.put_wall2 ?? null },
    expected_move: {
      one_day: orNull(record.em_day),
      one_week: orNull(record.em_week),
      to_expiry: orNull(record.em_exp),
      expiry: isNumber(record.em_exp_ms) ? isoDate(record.em_exp_ms) : null,
      atm_iv_pct: isNumber(record.atm_iv) ? round(record.atm_iv * 100) : null,
    },
    open_interest: {
      calls: orNull(record.call_oi, 0), puts: orNull(record.put_oi, 0), put_call_ratio: orNull(record.pcr, 3),
    },
    call_to_put_gamma_ratio: orNull(record.gamma_ratio, 3),
    expiries: record.expiries.filter(isNumber).map(isoDate),
    page: GEX_PAGE,
    note: NOTE,
  };
}

export interface StrikeGamma {
  symbol: string;
  currency: Currency;
  spot: number;
  updated_at: string;
  unit: string;
  strikes: { strike: number; pct_from_spot: number; call_gamma: number; put_gamma: number; net_gamma: number }[];
}

// The gamma at the strikes nearest spot, `eachSide` of them below it and above it, from the lowest strike up.
export function strikeGamma(record: GexRecord, eachSide = DEFAULT_STRIKES_EACH_SIDE): StrikeGamma {
  const rows = record.rows
    .filter((row) => Array.isArray(row) && row.length >= 3 && row.every(isNumber))
    .sort((a, b) => a[0] - b[0]);
  const firstAbove = rows.findIndex(([strike]) => strike > record.spot);
  const middle = firstAbove === -1 ? rows.length : firstAbove;
  const near = rows.slice(Math.max(0, middle - eachSide), middle + eachSide);
  return {
    symbol: record.sym,
    currency: record.ccy,
    spot: record.spot,
    updated_at: new Date(record.at).toISOString(),
    unit: `${record.ccy} that dealers hedge for a 1% move. Call gamma is positive (dealers long), put gamma negative `
      + '(dealers short).',
    strikes: near.map(([strike, call, put]) => ({
      strike,
      pct_from_spot: pctFromSpot(record.spot, strike),
      call_gamma: Math.round(call),
      put_gamma: Math.round(put),
      net_gamma: Math.round(call + put),
    })),
  };
}

// How the numbers are made, for the visitor who asks. Public facts only, the same the site's own page states.
export const METHODOLOGY = [
  'Gamma of every option comes from Black-Scholes with the option\'s own implied volatility, times its open interest '
    + 'and contract size, times spot squared times 1%: what dealers would have to buy or sell for a 1% move.',
  'Dealer positioning is not published. The usual simple assumption is used: customers sell calls against what they '
    + 'hold and buy puts to protect it, so dealers are long call gamma and short put gamma. Where customers do the '
    + 'opposite, the sign flips.',
  'Zero gamma flip: the price at which net dealer gamma changes sign. Call wall and put wall: the strikes with the '
    + 'most call gamma and the most put gamma. Magnet: the strike with the most gamma either way.',
  'Expected move is spot times at the money implied volatility times the square root of days over 365, from the '
    + 'first expiry at least two days out. Max pain is the settlement price at which the nearest expiry\'s calls and '
    + 'puts are worth the least in total.',
  'Sources: NSE and BSE option chains for the Indian indices, Deribit for the coins, and delayed Yahoo Finance '
    + 'chains for the US indices and ETFs. Gold, silver and oil are read from the GLD, SLV and USO ETFs. Levels are '
    + 'recomputed every five minutes while a market is open.',
  'These are measurements, not advice and not trade signals. Alephix Intelligence\'s own backtests have not shown '
    + 'that trading gamma levels alone makes money.',
].join('\n');
