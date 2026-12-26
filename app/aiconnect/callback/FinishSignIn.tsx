'use client';

// Hands the sign in's answer to the page that opened it, then closes the popup. Where the browser keeps the window
// open, the one line tells the visitor they can close it.

import { useEffect } from 'react';
import { finishSignIn } from '@tensorpass/aiconnect/callback';

export function FinishSignIn() {
  useEffect(() => {
    finishSignIn();
  }, []);
  return <p className="gd-callback">Signing in. You can close this window if it stays open.</p>;
}
