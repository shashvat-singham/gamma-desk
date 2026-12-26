// The MCP server as the page's McpToolSource meets it: each POST is answered on its own with no session, the list
// holds the four read only tools with bounded inputs, each tool answers from a saved copy of the feed, and a symbol
// the site does not measure, an input out of bounds and a feed that is down each give the model an error it can read.
// A client of the 2025 revisions is answered too, which the requests written by hand here are.

import assert from 'node:assert/strict';
import test from 'node:test';
import { McpToolSource } from '@tensorpass/aiconnect';
import sample from './fixtures/gex.sample.json' with { type: 'json' };
import { recordsOf } from './gex.ts';
import { answer, gexHandler } from './mcpServer.ts';
import type { GexSource } from './mcpServer.ts';

const MCP_URL = 'http://localhost:3000/api/mcp';
const records = recordsOf(sample);
// Twelve minutes after the sample's NIFTY record.
const NOW = 1798270057620 + 12 * 60_000;
const saved: GexSource = { load: async () => records, now: () => NOW };
const down: GexSource = { load: async () => { throw new Error('The GEX feed answered 503'); }, now: () => NOW };
let nextId = 1;

const post = (body: unknown, source: GexSource) => answer(new Request(MCP_URL, {
  method: 'POST',
  headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
  body: JSON.stringify(body),
}), source);

// Sends one JSON-RPC request and returns its result, read from the event stream the transport answers with.
async function rpc(method: string, params: Record<string, unknown> = {}, source = saved) {
  const response = await post({ jsonrpc: '2.0', id: nextId++, method, params }, source);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /^text\/event-stream/);
  assert.equal(response.headers.get('mcp-session-id'), null);
  const data = (await response.text()).split('\n').find((line) => line.startsWith('data: '));
  assert.ok(data, 'the stream carries the answer');
  return JSON.parse(data.slice('data: '.length)).result;
}

const call = (name: string, args: Record<string, unknown> = {}, source = saved) => (
  rpc('tools/call', { name, arguments: args }, source));

test('initialize answers with the server and no session', async () => {
  const result = await rpc('initialize', {
    protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' },
  });
  assert.equal(result.serverInfo.name, 'gamma-desk');
});

test('the list holds four tools, each read only, titled, described and bounded', async () => {
  const { tools } = await rpc('tools/list');
  assert.deepEqual(tools.map((tool: { name: string }) => tool.name),
    ['search_instruments', 'get_gex_levels', 'get_strike_gamma', 'get_methodology']);
  for (const tool of tools) {
    assert.deepEqual(tool.annotations, { readOnlyHint: true, openWorldHint: false });
    assert.ok(tool.title);
    assert.ok(tool.description.length >= 40);
    for (const [name, property] of Object.entries<Record<string, unknown>>(tool.inputSchema.properties ?? {})) {
      assert.ok(property.description, `${tool.name}.${name} is described`);
      if (property.type === 'string' && !property.enum) {
        assert.ok(Number.isFinite(property.maxLength), `${tool.name}.${name} has a longest length`);
      }
    }
  }
  const [search, levels, strikes] = tools;
  assert.deepEqual(search.inputSchema.properties.market.enum, ['india', 'us', 'crypto']);
  assert.deepEqual(search.inputSchema.properties.regime.enum, ['positive', 'negative']);
  assert.equal(search.inputSchema.required, undefined);
  assert.deepEqual(levels.inputSchema.required, ['symbol']);
  assert.equal(strikes.inputSchema.properties.strikes_each_side.type, 'integer');
  assert.equal(strikes.inputSchema.properties.strikes_each_side.maximum, 12);
});

test('a search returns the instruments as JSON, and one that finds nothing returns []', async () => {
  const all = await call('search_instruments');
  assert.equal(all.isError, false);
  assert.equal(JSON.parse(all.content[0].text).length, 5);
  const gold = await call('search_instruments', { query: 'gold' });
  assert.deepEqual(JSON.parse(gold.content[0].text).map((row: { symbol: string }) => row.symbol), ['GLD']);
  const none = await call('search_instruments', { query: 'tesla', market: 'us' });
  assert.equal(none.content[0].text, '[]');
});

test('a market the site does not hold is a tool error the model can read', async () => {
  const result = await call('search_instruments', { market: 'europe' });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /market/);
});

test('the levels of an instrument come with the data\'s age', async () => {
  const result = await call('get_gex_levels', { symbol: 'nifty' });
  assert.equal(result.isError, false);
  const sheet = JSON.parse(result.content[0].text);
  assert.equal(sheet.symbol, 'NIFTY');
  assert.equal(sheet.minutes_old, 12);
  assert.equal(sheet.levels.length, 5);
});

test('a symbol the site does not measure is an error that says where the symbols are', async () => {
  const result = await call('get_gex_levels', { symbol: 'TSLA<script>' });
  assert.equal(result.isError, true);
  assert.equal(result.content[0].text,
    'No instrument has the symbol TSLAscript. search_instruments lists the symbols this site measures.');
});

test('the strikes of an instrument are bounded on each side', async () => {
  const some = await call('get_strike_gamma', { symbol: 'BTC', strikes_each_side: 3 });
  assert.equal(JSON.parse(some.content[0].text).strikes.length, 6);
  const tooMany = await call('get_strike_gamma', { symbol: 'BTC', strikes_each_side: 50 });
  assert.equal(tooMany.isError, true);
  assert.match(tooMany.content[0].text, /strikes_each_side/);
});

test('the methodology says how the levels are made and that they are no advice', async () => {
  const result = await call('get_methodology');
  assert.equal(result.isError, false);
  assert.match(result.content[0].text, /Black-Scholes/);
  assert.match(result.content[0].text, /not advice/);
});

test('a feed that is down gives each tool an error, and the methodology still answers', async () => {
  for (const [name, args] of [['search_instruments', {}], ['get_gex_levels', { symbol: 'NIFTY' }],
    ['get_strike_gamma', { symbol: 'NIFTY' }]] as const) {
    const result = await call(name, args, down);
    assert.equal(result.isError, true, name);
    assert.match(result.content[0].text, /cannot be read right now/);
  }
  assert.equal((await call('get_methodology', {}, down)).isError, false);
});

test('the McpToolSource the chat builds lists the tools and calls one in three requests, none refused', async () => {
  const seen: string[] = [];
  const handler = gexHandler(saved);
  const tools = new McpToolSource(MCP_URL, 'test', {
    // The server's handler stands in for the network, so the test needs no server.
    fetch: async (url, init) => {
      const request = new Request(url, init);
      const body = await request.clone().text();
      const response = await handler.fetch(request);
      seen.push(`${request.method} ${body ? (JSON.parse(body) as { method: string }).method : ''} ${response.status}`);
      return response;
    },
    announce: false,
  });
  const listed = await tools.listTools();
  assert.equal(listed.length, 4);
  const levels = await tools.callTool('get_gex_levels', { symbol: 'SOL' });
  assert.equal(typeof levels, 'string');
  assert.equal(JSON.parse(levels as string).regime, 'negative');
  // The 2026-07-28 revision: the client finds the server, lists its tools and calls one. A server of the 2025
  // revisions takes six requests for the same, two of them refused.
  assert.deepEqual(seen, ['POST server/discover 200', 'POST tools/list 200', 'POST tools/call 200']);

  // The next question reads the list the client kept, and costs the one request of its tool call.
  assert.equal((await tools.listTools()).length, 4);
  await tools.callTool('get_methodology', {});
  assert.deepEqual(seen.slice(3), ['POST tools/call 200']);
});
