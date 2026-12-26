// The page a web sign in comes back to. It does nothing but finish the sign in, so the sign in's popup never loads
// the whole site.

import type { Metadata } from 'next';
import { FinishSignIn } from './FinishSignIn.tsx';

export const metadata: Metadata = { title: 'Signing in', robots: { index: false, follow: false } };

export default function SignInCallback() {
  return <FinishSignIn />;
}
