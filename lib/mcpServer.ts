// The site's MCP server and the handling of one request to it. The server is stateless: each POST gets a new McpServer,
// and nothing is kept between two requests. The handler serves the 2026-07-28 revision of MCP, where a client lists
// the tools and calls one in a request each, and still answers the handshake of the 2025 revisions for the clients
// that speak those. The four tools read published measurements, so the server asks for no login, and each result is
// checked against the chat policy before it leaves, since anyone can call the route without the page. The tools read
// the records and the time from a source, which the route leaves as the live feed and the tests replace with a saved
// copy.
// The imports are relative, with their extensions, so `npm test` can load this file in plain Node.

import { McpServer, createMcpHandler } from '@modelcontextprotocol/server';
import { checkToolResult } from '@tensorpass/aiconnect/guards';
import { z } from 'zod';
import { chatPolicy } from './chatPolicy.ts';
import {
  DEFAULT_STRIKES_EACH_SIDE, MARKETS, MAX_STRIKES_EACH_SIDE, METHODOLOGY, REGIMES, findRecord, levelSheet, loadGex,
  searchInstruments, strikeGamma,
} from './gex.ts';
import type { GexRecord } from './gex.ts';

// A JSON-RPC call to one tool is far below 16 KB. The handler counts the bytes as it reads them, whatever length
// the request declares.
const MAX_BODY_BYTES = 16_384;
const MAX_SYMBOL = 20;
const MAX_QUERY = 40;
const READ_ONLY = { readOnlyHint: true, openWorldHint: false };
const SAME_FOR_ALL = { ttlMs: 600_000, cacheScope: 'public' } as const;

// Where the tools read the records and the time from. The tests give a saved copy of the feed and a fixed time.
export interface GexSource {
  load: () => Promise<GexRecord[]>;
  now: () => number;
}

const liveSource: GexSource = { load: loadGex, now: Date.now };

const text = (value: string, isError = false) => ({ content: [{ type: 'text' as const, text: value }], isError });

// A result the chat's guards would withhold never leaves the server.
const checked = (value: string) => (checkToolResult(value, chatPolicy).ok
  ? text(value)
  : text('This result is not available.', true));

// What the model sent as a symbol, cut to what a symbol can hold before it is written back in a refusal.
const shown = (symbol: string) => symbol.replace(/[^A-Za-z0-9&. -]/g, '').slice(0, MAX_SYMBOL);

const SYMBOL = z.string().trim().min(1).max(MAX_SYMBOL)
  .describe('The instrument\'s symbol as search_instruments gives it, such as NIFTY, BTC or SPY.');

export function gexServer(source: GexSource = liveSource): McpServer {
  // The tools change only when the site is deployed, so a client may keep what it read of them for ten minutes and
  // ask its next questions with one request for each tool it calls.
  const server = new McpServer({ name: 'gamma-desk', version: '0.1.0' }, {
    cacheHints: { 'server/discover': SAME_FOR_ALL, 'tools/list': SAME_FOR_ALL },
  });

  // One record, or the refusal the model reads when the feed is down or the symbol is not measured.
  async function recordFor(symbol: string) {
    let records: GexRecord[];
    try {
      records = await source.load();
    } catch {
      return { refusal: text('The levels cannot be read right now. Try again in a minute.', true) };
    }
    const record = findRecord(records, symbol);
    return record
      ? { record }
      : { refusal: text(`No instrument has the symbol ${shown(symbol)}. search_instruments lists the symbols `
        + 'this site measures.', true) };
  }

  server.registerTool('search_instruments', {
    title: 'Search instruments',
    description: 'Find the instruments this site measures dealer gamma exposure for, as JSON with each one\'s '
      + 'symbol, name, market, spot, gamma regime, zero gamma flip and walls. Each filter narrows the results, so '
      + 'send only the ones the visitor named. With no arguments it lists every instrument. If nothing matches, the '
      + 'answer is [] and a relaxed filter is the next try.',
    inputSchema: {
      query: z.string().trim().max(MAX_QUERY).optional()
        .describe('Words of the instrument\'s symbol or name, such as "bank nifty", "gold" or "s&p". Leave it out '
          + 'to list every instrument.'),
      market: z.enum(MARKETS).optional()
        .describe('india: NSE and BSE index options, in rupees. us: US listed indices and ETFs, where gold, silver '
          + 'and oil are read from too. crypto: coins on Deribit. Leave it out for every market.'),
      regime: z.enum(REGIMES).optional()
        .describe('positive: net dealer gamma is positive, dealers damp moves. negative: it is negative, dealers '
          + 'amplify moves. Leave it out for either.'),
    },
    annotations: READ_ONLY,
  }, async (filters) => {
    try {
      return checked(JSON.stringify(searchInstruments(await source.load(), filters)));
    } catch {
      return text('The instruments cannot be read right now. Try again in a minute.', true);
    }
  });

  server.registerTool('get_gex_levels', {
    title: 'Read gamma levels',
    description: 'The gamma exposure sheet of one instrument as JSON: spot, the gamma regime and what it means, net '
      + 'GEX per 1% move, the call wall, put wall, magnet, zero gamma flip and max pain with each one\'s distance '
      + 'from spot in percent, the expected move for a day, a week and to the next expiry, open interest, and how '
      + 'many minutes old the data is. A symbol this site does not measure gives an error.',
    inputSchema: { symbol: SYMBOL },
    annotations: READ_ONLY,
  }, async ({ symbol }) => {
    const { record, refusal } = await recordFor(symbol);
    return record ? checked(JSON.stringify(levelSheet(record, source.now()))) : refusal;
  });

  server.registerTool('get_strike_gamma', {
    title: 'Read gamma by strike',
    description: 'The dealer gamma at the strikes nearest spot for one instrument, as JSON from the lowest strike '
      + 'up: call gamma, put gamma and their net at each strike, with the strike\'s distance from spot in percent. '
      + 'Use it when the visitor asks about individual strikes. A symbol this site does not measure gives an error.',
    inputSchema: {
      symbol: SYMBOL,
      strikes_each_side: z.number().int().min(1).max(MAX_STRIKES_EACH_SIDE).optional()
        .describe(`How many strikes to return below spot and above it. Leave it out for ${DEFAULT_STRIKES_EACH_SIDE}.`),
    },
    annotations: READ_ONLY,
  }, async ({ symbol, strikes_each_side: eachSide }) => {
    const { record, refusal } = await recordFor(symbol);
    return record ? checked(JSON.stringify(strikeGamma(record, eachSide))) : refusal;
  });

  server.registerTool('get_methodology', {
    title: 'Read the methodology',
    description: 'How this site computes its gamma exposure levels: the formula, the assumption about dealer '
      + 'positioning, what each level and the expected move mean, the data sources and how often they refresh. Use '
      + 'it when the visitor asks how a number is made or what a term means.',
    inputSchema: {},
    annotations: READ_ONLY,
  }, async () => checked(METHODOLOGY));

  return server;
}

// The handler of a source: a new server for each request it answers.
export function gexHandler(source: GexSource = liveSource) {
  return createMcpHandler(() => gexServer(source), { maxRequestBodySize: MAX_BODY_BYTES });
}

const live = gexHandler();

// One POST, answered from the live feed, or from the source a test gives.
export function answer(request: Request, source?: GexSource): Promise<Response> {
  return (source ? gexHandler(source) : live).fetch(request);
}
