// The board: every instrument the site measures, by market, with its spot, its gamma regime, where spot sits against
// the zero gamma flip, and its walls. A row's button sends the chat a question about that instrument.

import { price, signedPct, utcTime } from '../lib/format.ts';
import { MARKETS } from '../lib/gex.ts';
import type { InstrumentRow, Market } from '../lib/gex.ts';

const MARKET_NAMES: Record<Market, string> = {
  india: 'India, NSE and BSE index options',
  us: 'US indices and ETFs, with gold, silver and oil',
  crypto: 'Coins, Deribit options',
};

function Row({ row, onAsk }: { row: InstrumentRow; onAsk: (row: InstrumentRow) => void }) {
  return (
    <tr>
      <th scope="row">
        <span className="gd-symbol">{row.symbol}</span>
        <span className="gd-name">{row.name}</span>
      </th>
      <td className="gd-num gd-mid">{price(row.spot, row.currency)}</td>
      <td>
        <span className={`gd-pill gd-${row.regime}`}>{row.regime === 'positive' ? 'Positive' : 'Negative'}</span>
      </td>
      <td className="gd-num">
        {row.zero_gamma_flip === null ? 'none' : price(row.zero_gamma_flip, row.currency)}
        {row.spot_vs_flip_pct === null ? null : (
          <span className="gd-delta">spot {signedPct(row.spot_vs_flip_pct)}</span>
        )}
      </td>
      <td className="gd-num gd-wide">{price(row.put_wall, row.currency)}</td>
      <td className="gd-num gd-wide">{price(row.call_wall, row.currency)}</td>
      <td className="gd-ask">
        <button type="button" onClick={() => onAsk(row)} aria-label={`Ask about ${row.name}`}>Ask</button>
      </td>
    </tr>
  );
}

export function Board({ rows, onAsk }: { rows: InstrumentRow[]; onAsk: (row: InstrumentRow) => void }) {
  const latest = rows.reduce((newest, row) => (row.updated_at > newest ? row.updated_at : newest), '');
  return (
    <section id="board" className="gd-board">
      <div className="gd-board-head">
        <h2>The board</h2>
        {latest ? <p>{rows.length} instruments, last computed <time dateTime={latest}>{utcTime(latest)}</time></p> : null}
      </div>
      {rows.length === 0 ? (
        <p className="gd-empty">The levels cannot be read right now. The chat will say the same until they are back.</p>
      ) : MARKETS.map((market) => {
        const listed = rows.filter((row) => row.market === market);
        return listed.length === 0 ? null : (
          <div key={market} className="gd-market">
            <table>
              <caption>{MARKET_NAMES[market]}</caption>
              <thead>
                <tr>
                  <th scope="col">Instrument</th>
                  <th scope="col" className="gd-num gd-mid">Spot</th>
                  <th scope="col">Gamma</th>
                  <th scope="col" className="gd-num">
                    <span className="gd-long">Zero gamma flip</span>
                    <span className="gd-short">Flip</span>
                  </th>
                  <th scope="col" className="gd-num gd-wide">Put wall</th>
                  <th scope="col" className="gd-num gd-wide">Call wall</th>
                  <th scope="col"><span className="gd-hidden">Ask the chat</span></th>
                </tr>
              </thead>
              <tbody>
                {listed.map((row) => <Row key={row.symbol} row={row} onAsk={onAsk} />)}
              </tbody>
            </table>
          </div>
        );
      })}
    </section>
  );
}
