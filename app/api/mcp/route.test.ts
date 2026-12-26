// The route around the MCP server: GET and DELETE get 405, an address past its 40 requests a minute gets 429 with
// Retry-After, and a body over 16 KB gets 413. The limiter keeps its counts for the whole file, so each test sends
// from its own address, and every request here lists the tools, which reads nothing from the feed.

import assert from 'node:assert/strict';
import test from 'node:test';
import { DELETE, GET, POST } from './route.ts';

const MCP_URL = 'http://localhost:3000/api/mcp';
const LIMIT = 40;
const MAX_BODY_BYTES = 16_384;
const LIST = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });

const postFrom = (address: string, body: string) => POST(new Request(MCP_URL, {
  method: 'POST',
  headers: {
    'content-type': 'application/json', accept: 'application/json, text/event-stream', 'x-real-ip': address,
  },
  body,
}));

test('GET and DELETE get 405', () => {
  assert.equal(GET().status, 405);
  assert.equal(GET().headers.get('allow'), 'POST');
  assert.equal(DELETE().status, 405);
});

test('a POST lists the tools', async () => {
  const response = await postFrom('203.0.113.1', LIST);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /search_instruments/);
});

test('an address gets 40 requests a minute, then 429 with Retry-After, and another address still gets through',
  async () => {
    for (let count = 0; count < LIMIT; count += 1) {
      const response = await postFrom('203.0.113.2', LIST);
      assert.equal(response.status, 200);
      await response.text();
    }
    const refused = await postFrom('203.0.113.2', LIST);
    assert.equal(refused.status, 429);
    assert.ok(Number(refused.headers.get('retry-after')) >= 1);
    assert.equal((await postFrom('203.0.113.3', LIST)).status, 200);
  });

test('a body over 16 KB gets 413', async () => {
  const large = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: { pad: 'x'.repeat(MAX_BODY_BYTES) } });
  assert.equal((await postFrom('203.0.113.4', large)).status, 413);
});
