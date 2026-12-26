// The address this site is served at. The MCP Server Card and the page's metadata name it in full, so a development
// server's card names that server and the production one the production domain. Vercel gives the production domain to
// every build, and NEXT_PUBLIC_SITE_URL sets it anywhere else.

const fromVercel = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : undefined;

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? fromVercel ?? 'http://localhost:3000').replace(/\/+$/, '');
export const SITE_NAME = 'Gamma Desk';
export const SITE_LINE = 'Ask your own AI where dealer gamma sits on NIFTY, Bitcoin, gold, the S&P 500 and 18 more.';
export { CALLBACK_PATH, MCP_PATH, SERVER_CARD_PATH } from './paths.ts';
