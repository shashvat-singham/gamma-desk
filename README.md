# Gamma Desk

Ask your own AI where dealer gamma sits on NIFTY, Bitcoin, gold, the S&P 500 and 18 more instruments.

**Live:** https://alephix-gamma-desk.vercel.app

![The Gamma Desk page, with the chat under the headline](docs/page.jpg)

Gamma Desk is a small Next.js site built with [AI Connect](https://github.com/tensorpass/aiconnect). Its chat runs
on the visitor's own ChatGPT, Claude or Gemini account, so the site holds no AI key and pays for no answer. What the
site brings is the data: it serves live gamma exposure (GEX) levels as four read only tools on an MCP server, and the
visitor's model calls them from the page.

## What you can ask

- Where is the gamma flip on NIFTY?
- Is Bitcoin in positive or negative gamma?
- Which instruments are in negative gamma right now?
- Show the gamma by strike around spot on SPY
- How is the zero gamma flip computed?

Each row of the board has an Ask button that sends the chat a question about that instrument.

![The chat's suggested questions above the board of instruments](docs/board.jpg)

An answer that reads an instrument's levels gets a card under it: every level on one price line, the negative and
positive gamma sides, the one day expected move as a band around spot, and the ladder of levels with each one's
distance from spot. The card is drawn from the tool's result, so it shows the numbers the model read.

![The card under an answer, drawn from the result of get_gex_levels](docs/level-card.png)

## How it works

```
 the visitor's browser                      this site                        the data
┌─────────────────────────┐  POST /api/mcp  ┌───────────────────┐  every 5 min  ┌──────────────────┐
│ AI Connect inline chat  │ ──────────────▶ │ MCP server        │ ────────────▶ │ public GEX feed  │
│ on the visitor's own AI │ ◀────────────── │ 4 read only tools │ ◀──────────── │ 22 instruments   │
└─────────────────────────┘  tool results   └───────────────────┘               └──────────────────┘
```

1. The visitor asks. AI Connect sends the question to the AI account the visitor already has, through the AI Wallet
   extension or a sign in.
2. The model picks a tool, and the call goes from the page to `/api/mcp` on this site.
3. The site answers with the levels, the model writes the reading, and the page draws the card from the same result
   through the chat's `renderToolResults`.

## The tools

| Tool | Input | Returns |
| --- | --- | --- |
| `search_instruments` | `query`, `market`, `regime`, all optional | A row for each instrument: spot, gamma regime, zero gamma flip, walls, and where spot sits against the flip |
| `get_gex_levels` | `symbol` | Every level with its distance from spot, the expected move, open interest, net GEX and the time the levels were computed |
| `get_strike_gamma` | `symbol`, `strikes_each_side` from 1 to 12 | Call, put and net gamma at the strikes around spot |
| `get_methodology` | none | How the levels are computed, the assumption behind them and the sources |

A few choices behind them:

- **The server does the arithmetic.** Each level comes with its distance from spot in percent and a line on what it
  means, and the net GEX comes as a written amount such as "USD 14.91 million per 1% move". The model reads the
  numbers and does not have to compute them.
- **Small, bounded results.** A search returns 25 rows at most and a strike reading 12 strikes a side. Every text
  input has a length, every number a range, and no tool takes an address.
- **Read only.** Every tool carries `readOnlyHint`, and nothing on the site writes.
- **Measurements, not advice.** The chat's instructions and its guard policy ([lib/chatPolicy.ts](lib/chatPolicy.ts))
  keep it to what the levels say about dealer hedging. It gives no entry, target or position size.
- **A bounded cost.** The route answers 40 requests a minute for each visitor address and 5,000 in 24 hours in all,
  and reads the feed once in five minutes however many questions arrive.
- **Three requests for a first question.** The server speaks the 2026-07-28 revision of MCP through
  `createMcpHandler` of `@modelcontextprotocol/server`, so the chat finds the server, lists its tools and calls one
  in a request each, none refused. The tool list carries a ten minute cache hint, and each later question costs one
  request for each tool the model calls. A test counts them ([lib/mcpServer.test.ts](lib/mcpServer.test.ts)).

## Use the MCP server from another client

The server speaks Streamable HTTP, answers clients of the 2025 revisions of MCP as well, and needs no sign in, so
any MCP client can add it:

```
https://alephix-gamma-desk.vercel.app/api/mcp
```

It describes itself in a Server Card at `/mcp/server-card`, linked from the page with `<link rel="mcp">`, and in an AI
Catalog at `/.well-known/ai-catalog.json`.

## Run it

Node 22.18 or later.

```bash
git clone https://github.com/shashvat-singham/gamma-desk
cd gamma-desk
npm install
npm run dev          # http://localhost:3000
```

```bash
npm test             # the views, the tools and the route, on a saved copy of the feed
npm run typecheck
npm run build
```

Two variables, both optional, go in `.env.local` ([.env.example](.env.example)):

| Variable | What it does |
| --- | --- |
| `NEXT_PUBLIC_TENSORPASS_SITE_KEY` | The site's public TensorPass key. With it, a visitor who has no AI account gets three free answers in 24 hours and can sign in with TensorPass. The site then states the key at `/.well-known/tensorpass-site.txt` on its own. Without it the chat answers through AI Wallet or a sign in to OpenRouter. |
| `NEXT_PUBLIC_SITE_URL` | The address the site is served at, written in the Server Card and the page's metadata. On Vercel the production domain is used when this is not set. |

## Check the MCP server

[calls.json](calls.json) lists ten calls with what each should give: results, an empty list or a refusal. AI
Connect's `mcp-check.mjs`, from its `aiconnect-mcp-tools` skill, reads the tools the way a model sees them and runs
the calls:

```bash
node mcp-check.mjs --url http://localhost:3000/api/mcp --calls calls.json
```

## Where things are

| Path | What it holds |
| --- | --- |
| [lib/gex.ts](lib/gex.ts) | The feed's records and the views of them: a row, a sheet of levels, the gamma by strike |
| [lib/mcpServer.ts](lib/mcpServer.ts) | The MCP server and its four tools |
| [app/api/mcp/route.ts](app/api/mcp/route.ts) | The route, with its limits |
| [lib/chatPolicy.ts](lib/chatPolicy.ts) | The chat's instructions and its guard policy |
| [app/Desk.tsx](app/Desk.tsx) | The chat, and the board's Ask buttons |
| [app/LevelCard.tsx](app/LevelCard.tsx) | The card under an answer |
| [app/Board.tsx](app/Board.tsx) | The board of instruments |

## The data

The levels come from the public GEX feed of [Alephix Intelligence](https://alephixintelligence.com/gex), recomputed
every five minutes from NSE and BSE option chains for the Indian indices, Deribit for the coins, and delayed chains
for the US indices and ETFs. Gold, silver and oil are read from the GLD, SLV and USO ETFs.

Dealer positioning is not published. The levels rest on the usual simple assumption that dealers are long call gamma
and short put gamma, and where customers trade the other way the sign flips. These are measurements, not advice and
not trade signals.

## License

MIT
