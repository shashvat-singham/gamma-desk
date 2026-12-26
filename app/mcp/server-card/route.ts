// The MCP Server Card: what an app that opens the site reads to find its MCP server, linked from the page's head and
// from the AI Catalog. The endpoint is written in full from the address the site is configured with, so a development
// server's card names that server.

import { MCP_PATH, SITE_URL } from '../../../lib/site.ts';

export const dynamic = 'force-static';

const card = {
  $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
  name: `${new URL(SITE_URL).host}/gex`,
  title: 'Gamma Desk GEX levels',
  version: '0.1.0',
  description: 'Dealer gamma exposure levels for Indian and US indices, ETFs and coins: the gamma regime, the zero '
    + 'gamma flip, the call and put walls, max pain and the expected move.',
  remotes: [{ type: 'streamable-http', url: `${SITE_URL}${MCP_PATH}` }],
};

export function GET(): Response {
  return new Response(JSON.stringify(card), {
    headers: { 'content-type': 'application/mcp-server-card+json', 'cache-control': 'public, max-age=3600' },
  });
}
