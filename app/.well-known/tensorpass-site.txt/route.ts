// The line that tells TensorPass this domain owns its site key, at /.well-known/tensorpass-site.txt. It is written at
// build time from the same variable the chat reads, so setting the key in the host's environment is the whole setup.
// Without a key there is nothing to state, and the address answers 404.

export const dynamic = 'force-static';

const TEXT = { 'Content-Type': 'text/plain; charset=utf-8' };

export function GET(): Response {
  const key = process.env.NEXT_PUBLIC_TENSORPASS_SITE_KEY?.trim();
  return key
    ? new Response(`tensorpass-key=${key}\n`, { headers: TEXT })
    : new Response('No site key is set.\n', { status: 404, headers: TEXT });
}
