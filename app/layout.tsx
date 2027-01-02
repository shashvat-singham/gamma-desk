// The root layout, a server component. The page's head links the MCP Server Card, so an app that opens the site finds
// its tools with nothing to set up, and `data-aic-theme="auto"` lets AI Connect's tokens, which the page's own styles
// use too, follow the visitor's light or dark setting.

import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SERVER_CARD_PATH, SITE_LINE, SITE_NAME, SITE_URL } from '../lib/site.ts';
import './globals.css';

const TITLE = `${SITE_NAME}: ask your own AI about dealer gamma levels`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: `${SITE_LINE} Live GEX levels, answered on your own AI account.`,
  applicationName: SITE_NAME,
  alternates: { canonical: '/' },
  openGraph: { title: TITLE, description: SITE_LINE, url: '/', siteName: SITE_NAME, type: 'website' },
  twitter: { card: 'summary', title: TITLE, description: SITE_LINE },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f7f9' },
    { media: '(prefers-color-scheme: dark)', color: '#0e0f13' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-aic-theme="auto">
      <head>
        <link rel="mcp" href={SERVER_CARD_PATH} />
      </head>
      <body>{children}{/* Admin → Demo sites (alephixintelligence.com/admin): notice, button, changed words */}
        <script async src="https://alephixintelligence.com/site-bridge.js" data-site="gamma-desk" />
      </body>
    </html>
  );
}
