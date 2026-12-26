// The page, a server component: it reads the feed, renders the board of instruments in the server's HTML and hands
// the rows to the client component that holds the chat. Next.js rebuilds it at most once in five minutes, the feed's
// own pace.

import { loadGex, rowOf } from '../lib/gex.ts';
import type { InstrumentRow } from '../lib/gex.ts';
import { Desk } from './Desk.tsx';

export const revalidate = 300;

const REPO = 'https://github.com/shashvat-singham/gamma-desk';

// On a site with a site key, TensorPass answers a visitor who has no AI account three times in 24 hours.
const FREE_ANSWERS = Boolean(process.env.NEXT_PUBLIC_TENSORPASS_SITE_KEY);

// A feed that is down leaves the board empty and the chat in place: its tools say the same to the model.
async function rows(): Promise<InstrumentRow[]> {
  try {
    return (await loadGex()).map(rowOf);
  } catch {
    return [];
  }
}

export default async function Home() {
  return (
    <main className="gd">
      <header className="gd-top">
        <a className="gd-brand" href="/">
          <svg viewBox="0 0 64 64" width="28" height="28" aria-hidden="true">
            <rect width="64" height="64" rx="14" fill="#0e0f13" />
            <path d="M14 20c7 0 11 4 16 16l4 10M50 18 34 46c-2 4-2 8 0 10" fill="none" stroke="#0ab9f7"
              strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Gamma Desk
        </a>
        <nav className="gd-nav">
          <a href="#board">Board</a>
          <a href="#how">How it works</a>
          <a href={REPO}>Source</a>
        </nav>
      </header>

      <section className="gd-hero">
        <h1>Ask your own AI where dealer gamma sits.</h1>
        <p>
          Live gamma exposure levels for Indian and US indices, gold, oil and coins. The chat below reads them through
          this site&apos;s tools and answers on your ChatGPT, Claude or Gemini account, so this site holds no AI key
          and pays for no answer.
        </p>
      </section>

      <Desk rows={await rows()} />

      <section id="how" className="gd-how">
        <h2>How it works</h2>
        <ol>
          <li>
            <strong>You ask.</strong> The question goes to the AI account you already have, through AI Wallet or a
            sign in.{FREE_ANSWERS ? ' Without one, you get three free answers in 24 hours.' : null}
          </li>
          <li>
            <strong>Your AI reads this site.</strong> The levels are served as four read only tools on an MCP server
            at <code>/api/mcp</code>. The model calls them from this page and reads the numbers, each with its
            distance from spot already worked out.
          </li>
          <li>
            <strong>You get the reading.</strong> The regime, the flip, the walls and the expected move, drawn as a
            card under the answer. The same server answers any other MCP client at that address.
          </li>
        </ol>
      </section>

      <footer className="gd-foot">
        <p>
          These are measurements, not advice and not trade signals. Dealer positioning is not published, so every
          level rests on a simple assumption: dealers are long call gamma and short put gamma.
        </p>
        <p>
          Levels from the public GEX feed of <a href="https://alephixintelligence.com/gex">Alephix Intelligence</a>,
          recomputed every five minutes from NSE, BSE, Deribit and delayed US option chains. Chat built with{' '}
          <a href="https://github.com/tensorpass/aiconnect">AI Connect</a>. <a href={REPO}>Source on GitHub</a>.
        </p>
      </footer>
    </main>
  );
}
