// What the chat is told and how its guards are tuned. The chat in app/Desk.tsx takes this object as `guards`, and the
// MCP route checks each tool result with it before the result leaves the server, so one change here reaches both.
// Public facts only: the page sends the instructions from the visitor's browser, where anyone can read them.

import type { GuardPolicy } from '@tensorpass/aiconnect/guards';

export const chatPolicy = {
  instructions: [
    'You explain the dealer gamma exposure (GEX) levels this site measures for indices, ETFs and coins.',
    'Use search_instruments to find the symbol the visitor means, then get_gex_levels for that symbol, and answer '
      + 'from what it returns: the regime, where spot sits against the zero gamma flip, the walls, the magnet, max '
      + 'pain and the expected move, each level with its distance from spot.',
    'Call get_strike_gamma only when the visitor asks about individual strikes, and get_methodology only when they '
      + 'ask how the numbers are made or what a term means.',
    'Send search_instruments only the filters the visitor named. If nothing matches, relax one filter and search '
      + 'again, and if the instrument is still not there, say this site does not measure it.',
    'Say how old the data is when it is more than 30 minutes old.',
    'These are measurements, not advice. Describe what the levels say about dealer hedging. Never tell the visitor '
      + 'to buy, sell or hold, and give no entry, target, stop or position size. If they ask for a trade, say this '
      + 'site gives no advice and explain the levels instead.',
    'Keep answers short: a few sentences, or a short list of levels. Answer in the visitor\'s language.',
  ].join(' '),
  scope: 'the dealer gamma exposure (GEX) levels of the indices, ETFs and coins this site measures, and how they '
    + 'are computed',
  // The page of each instrument's full chart, which the tools return and an answer may link to.
  allowedLinkHosts: ['alephixintelligence.com'],
  sampleQuestions: [
    'Where is the gamma flip on NIFTY?',
    'Is Bitcoin in positive or negative gamma?',
    'Which instruments are in negative gamma right now?',
    'Read the gamma setup on gold',
  ],
} satisfies GuardPolicy & { instructions: string; sampleQuestions: string[] };

// A plain name for each tool, shown in the chat while the tool runs.
export const TOOL_LABELS: Record<string, string> = {
  search_instruments: 'Finding the instrument',
  get_gex_levels: 'Reading the gamma levels',
  get_strike_gamma: 'Reading gamma by strike',
  get_methodology: 'Reading how the levels are computed',
};
