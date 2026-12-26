// The site's MCP route, served on its own origin at /api/mcp, so the page's chat reaches it with no CORS setup. Each
// visitor address gets 40 requests a minute and the route as a whole answers 5,000 in 24 hours, so its cost to the
// host stays small whoever calls it. lib/mcpServer.ts answers the rest: a new stateless server for each POST, with the
// four tools that read the GEX feed. A visitor's first question takes three requests, to find the server, to list
// its tools and to call one, and each later question one request for each tool the model calls.

import { answer } from '../../../lib/mcpServer.ts';
import { createGate, tooManyRequests, visitorAddress } from '../../../lib/rateLimit.ts';

const gate = createGate({ perMinute: 40, perDay: 5000 });

export async function POST(request: Request): Promise<Response> {
  // X-Real-IP is the header Vercel overwrites with the visitor's address. Behind another proxy, name the header that
  // proxy sets, since a header the visitor sends unchanged lets one visitor invent addresses.
  const allowed = gate(visitorAddress(request.headers, 'x-real-ip'));
  return allowed.ok ? answer(request) : tooManyRequests(allowed.retryAfterSeconds);
}

// A stateless server opens no stream for GET and keeps no session for DELETE to end.
function methodNotAllowed(): Response {
  return Response.json({ error: 'Method not allowed' }, { status: 405, headers: { Allow: 'POST' } });
}

export const GET = methodNotAllowed;
export const DELETE = methodNotAllowed;
