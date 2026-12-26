// The site's AI Catalog, the domain wide list an app reads at /.well-known/ai-catalog.json to find the MCP Server
// Card without opening a page.

import { SERVER_CARD_PATH, SITE_URL } from '../../../lib/site.ts';

export const dynamic = 'force-static';

const catalog = {
  specVersion: '1.0',
  entries: [{
    identifier: `urn:air:${new URL(SITE_URL).host}:mcp:gex`,
    type: 'application/mcp-server-card+json',
    url: SERVER_CARD_PATH,
  }],
};

export function GET(): Response {
  return new Response(JSON.stringify(catalog), {
    headers: { 'content-type': 'application/ai-catalog+json', 'cache-control': 'public, max-age=3600' },
  });
}
