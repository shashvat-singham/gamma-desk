// A fixed window limit per visitor address for the MCP route. The counts live in this process's memory, which bounds
// one warm server instance; a host that runs many instances at once keeps them in a shared store with the same
// window and limit. The memory it takes is bounded too: it follows `maxAddresses` addresses at most, drops a window
// once it ends, and refuses a new address while every place is taken.

export interface RateLimitOptions {
  limit?: number;
  windowMs?: number;
  maxAddresses?: number;
}

export interface RateVerdict {
  ok: boolean;
  retryAfterSeconds: number;
}

export function createRateLimit({ limit = 60, windowMs = 60_000, maxAddresses = 5000 }: RateLimitOptions = {}) {
  // In the order the windows started, which is the order a Map keeps.
  const windows = new Map<string, { start: number; count: number }>();
  const secondsLeft = (start: number, now: number) => Math.max(1, Math.ceil((start + windowMs - now) / 1000));

  return function take(address: string, now = Date.now()): RateVerdict {
    for (const [key, entry] of windows) {
      if (now - entry.start < windowMs) {
        break;
      }
      windows.delete(key);
    }
    const entry = windows.get(address);
    if (entry) {
      entry.count += 1;
      return { ok: entry.count <= limit, retryAfterSeconds: secondsLeft(entry.start, now) };
    }
    if (windows.size >= maxAddresses) {
      const [oldest] = windows.values();
      return { ok: false, retryAfterSeconds: secondsLeft(oldest.start, now) };
    }
    windows.set(address, { start: now, count: 1 });
    return { ok: true, retryAfterSeconds: 0 };
  };
}

export interface GateOptions {
  perMinute?: number;
  perDay?: number;
}

// The route's gate: a limit for each visitor address, then one for the route as a whole, which counts only the
// requests the first lets through. The second bounds what the route can cost its host, whoever sends the requests and
// from however many addresses. Like the first it lives in this process's memory, so it bounds each warm instance.
export function createGate({ perMinute = 40, perDay = 5000 }: GateOptions = {}) {
  const visitor = createRateLimit({ limit: perMinute, windowMs: 60_000 });
  const everyone = createRateLimit({ limit: perDay, windowMs: 86_400_000, maxAddresses: 1 });
  return function pass(address: string, now = Date.now()): RateVerdict {
    const own = visitor(address, now);
    return own.ok ? everyone('everyone', now) : own;
  };
}

// The visitor's address as the site's own proxy reports it. Vercel and nginx overwrite X-Real-IP with it; a header
// the visitor can send unchanged would let one visitor spread requests across invented addresses.
export function visitorAddress(headers: Headers, trustedHeader = 'x-real-ip'): string {
  return headers.get(trustedHeader)?.trim() || 'unknown';
}

export function tooManyRequests(retryAfterSeconds: number): Response {
  return Response.json(
    { jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Too many requests, retry later.' } },
    { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } },
  );
}
