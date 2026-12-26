// The card the chat draws under an answer that read an instrument's levels: every level on one price rail, the side
// below the flip tinted as negative gamma and the side above it as positive, the one day expected move as a band
// around spot, then the ladder of levels from the highest price down. It is drawn from the tool's result alone, so
// the card and the model's words read the same numbers.

import { price, signedPct, utcStamp } from '../lib/format.ts';
import type { Level, LevelName, LevelSheet } from '../lib/gex.ts';

const LEVEL_NAMES: Record<LevelName, string> = {
  call_wall: 'Call wall',
  put_wall: 'Put wall',
  magnet: 'Magnet',
  zero_gamma_flip: 'Zero gamma flip',
  max_pain: 'Max pain',
};

// The share of the rail left free at each end, so a level at the edge keeps its marker whole.
const EDGE = 0.08;

// A place on the rail for each price, from the lowest thing drawn to the highest.
function railOf(sheet: LevelSheet) {
  const move = sheet.expected_move.one_day ?? 0;
  const prices = [...sheet.levels.map((level) => level.price), sheet.spot - move, sheet.spot + move];
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const span = high - low || sheet.spot * 0.01;
  const start = low - span * EDGE;
  const width = span * (1 + 2 * EDGE);
  const at = (value: number) => Math.min(100, Math.max(0, ((value - start) / width) * 100));
  return { at, move };
}

function Rail({ sheet }: { sheet: LevelSheet }) {
  const { at, move } = railOf(sheet);
  const flip = sheet.levels.find((level) => level.level === 'zero_gamma_flip');
  const split = flip ? at(flip.price) : sheet.regime === 'positive' ? 0 : 100;
  return (
    <div className="gd-rail" role="img"
      aria-label={`Levels of ${sheet.name} on a price line, spot at ${price(sheet.spot, sheet.currency)}`}>
      <span className="gd-zone gd-zone-neg" style={{ left: 0, width: `${split}%` }} />
      <span className="gd-zone gd-zone-pos" style={{ left: `${split}%`, right: 0 }} />
      {move > 0 ? (
        <span className="gd-move"
          style={{ left: `${at(sheet.spot - move)}%`, width: `${at(sheet.spot + move) - at(sheet.spot - move)}%` }} />
      ) : null}
      {sheet.levels.map((level) => (
        <span key={level.level} className={`gd-tick gd-${level.level}`} style={{ left: `${at(level.price)}%` }} />
      ))}
      <span className="gd-tick gd-spot" style={{ left: `${at(sheet.spot)}%` }} />
    </div>
  );
}

// The ladder's rows: the levels from the highest down, with spot in its place among them.
function ladderOf(sheet: LevelSheet): (Level | 'spot')[] {
  const below = sheet.levels.findIndex((level) => level.price < sheet.spot);
  const place = below === -1 ? sheet.levels.length : below;
  return [...sheet.levels.slice(0, place), 'spot', ...sheet.levels.slice(place)];
}

export function LevelCard({ sheet }: { sheet: LevelSheet }) {
  const { one_day: day, one_week: week, atm_iv_pct: iv } = sheet.expected_move;
  return (
    <article className="gd-card">
      <header>
        <div>
          <strong>{sheet.symbol}</strong>
          <span>{sheet.name}</span>
        </div>
        <span className={`gd-pill gd-${sheet.regime}`}>
          {sheet.regime === 'positive' ? 'Positive gamma' : 'Negative gamma'}
        </span>
      </header>
      <Rail sheet={sheet} />
      <ul className="gd-ladder">
        {ladderOf(sheet).map((row) => (row === 'spot' ? (
          <li key="spot" className="gd-ladder-spot">
            <i className="gd-dot gd-spot" />
            <span>Spot</span>
            <b>{price(sheet.spot, sheet.currency)}</b>
            <em />
          </li>
        ) : (
          <li key={row.level} title={row.meaning}>
            <i className={`gd-dot gd-${row.level}`} />
            <span>{LEVEL_NAMES[row.level]}</span>
            <b>{price(row.price, sheet.currency)}</b>
            <em>{signedPct(row.pct_from_spot)}</em>
          </li>
        )))}
      </ul>
      <p className="gd-card-foot">
        {day === null ? null : <>Expected move ±{price(day, sheet.currency)} a day</>}
        {week === null ? null : <>, ±{price(week, sheet.currency)} a week</>}
        {iv === null ? null : <>. ATM IV {iv}%</>}
        {day === null && week === null && iv === null ? null : '. '}
        {sheet.net_gex.text}. {sheet.source}, computed {utcStamp(sheet.updated_at)}.{' '}
        <a href={sheet.page} target="_blank" rel="noreferrer">Full chart</a>
      </p>
    </article>
  );
}
