'use client';

// The desk: AI Connect's inline chat, answered by the visitor's own AI account with the tools of the MCP route, and
// the board of instruments under it. This file is the client boundary of the page. The provider holds React state and
// reaches the visitor's wallet, the chat builds its McpToolSource and calls the tools from the browser, and a row of
// the board sends the chat a question through the chat's handle.

import { useRef, useState } from 'react';
import { AiConnect } from '@tensorpass/aiconnect';
import { AiChatInline, AiConnectProvider } from '@tensorpass/aiconnect-react';
import type { AiModuleHandle, ChatTurn } from '@tensorpass/aiconnect-react';
import '@tensorpass/aiconnect-react/styles.css';
import { chatPolicy, TOOL_LABELS } from '../lib/chatPolicy.ts';
import type { InstrumentRow, LevelSheet } from '../lib/gex.ts';
import { CALLBACK_PATH, MCP_PATH } from '../lib/paths.ts';
import { Board } from './Board.tsx';
import { LevelCard } from './LevelCard.tsx';

// The site key is public, so the NEXT_PUBLIC_ prefix that inlines it in the browser bundle fits it. Without one the
// chat still answers through AI Wallet or a sign in to OpenRouter, and the console warns that the key is missing.
function createClient() {
  return new AiConnect({
    siteKey: process.env.NEXT_PUBLIC_TENSORPASS_SITE_KEY,
    signInCallback: CALLBACK_PATH,
  });
}

// Whether a tool's result is a sheet of levels. A refusal comes as plain text and has no card.
function isSheet(value: unknown): value is LevelSheet {
  const sheet = value as Partial<LevelSheet> | null;
  return typeof sheet === 'object' && sheet !== null && typeof sheet.symbol === 'string'
    && typeof sheet.spot === 'number' && Array.isArray(sheet.levels);
}

// The sheets a turn's tool calls returned, the last one read for each instrument.
function sheetsOf(turn: ChatTurn): LevelSheet[] {
  const sheets = new Map<string, LevelSheet>();
  for (const { call, result } of turn.tools) {
    if (call.name !== 'get_gex_levels' || !result) {
      continue;
    }
    try {
      const sheet: unknown = JSON.parse(result);
      if (isSheet(sheet)) {
        sheets.set(sheet.symbol, sheet);
      }
    } catch {
      // Not JSON: the tool refused the symbol.
    }
  }
  return [...sheets.values()];
}

function renderLevels(turn: ChatTurn) {
  const sheets = sheetsOf(turn);
  return sheets.length
    ? <div className="gd-cards">{sheets.map((sheet) => <LevelCard key={sheet.symbol} sheet={sheet} />)}</div>
    : null;
}

export function Desk({ rows }: { rows: InstrumentRow[] }) {
  // A lazy initial state builds one client for each page load. The server render builds one too, which sends
  // nothing and stays in the checking state until the browser takes over.
  const [client] = useState(createClient);
  const chat = useRef<AiModuleHandle>(null);

  const ask = (row: InstrumentRow) => {
    chat.current?.ask(`Read the gamma setup on ${row.name} (${row.symbol})`);
    document.getElementById('ask')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <AiConnectProvider client={client} locale="en">
      <section id="ask" className="gd-chat">
        <AiChatInline
          ref={chat}
          mcp={MCP_PATH}
          system={chatPolicy.instructions}
          guards={chatPolicy}
          title="Gamma Desk"
          intro="Ask where dealer gamma sits"
          placeholder="Ask about NIFTY or Bitcoin"
          suggestions={chatPolicy.sampleQuestions}
          toolLabels={TOOL_LABELS}
          renderToolResults={renderLevels}
          footer={<span>Measurements, not advice.</span>}
          credit
          analytics="chat"
        />
      </section>
      <Board rows={rows} onAsk={ask} />
    </AiConnectProvider>
  );
}
