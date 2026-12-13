'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, Icon, Notice } from '@/components/ui';
import { isSignedIn, sessionSubject, signOut } from '@/lib/session';

/**
 * Device session state for the account page: shows whether the current
 * backend session belongs to a signed-in email/password account or to an
 * anonymous device subject, with sign-in / sign-out actions.
 */
export function DeviceSessionCard() {
  const [signedIn, setSignedIn] = useState(false);
  const [subject, setSubject] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // localStorage is only readable after hydration; the server render
    // always shows the signed-out state (same pattern as the account page).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSignedIn(isSignedIn());
    setSubject(sessionSubject());
  }, []);

  const signOutNow = async () => {
    setBusy(true);
    try {
      await signOut();
      setSignedIn(false);
      setSubject(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4 rounded-xl border border-edge/70 bg-panel/60 p-4">
      <h2 className="flex items-center gap-2 text-sm font-medium text-slate-200">
        <Icon name="person" size={16} /> Device session
      </h2>
      {signedIn ? (
        <>
          <Notice tone="success">
            Signed in on this device session.
            {subject && (
              <>
                {' '}
                Subject: <span className="font-mono">{subject}</span>
              </>
            )}
          </Notice>
          <Button variant="danger" size="sm" loading={busy} onClick={() => void signOutNow()}>
            Sign out
          </Button>
        </>
      ) : (
        <>
          <Notice tone="info">
            This device uses an anonymous session. Signing in with an email and password
            links the session to your account on the configured backend. The app keeps
            working offline either way.
          </Notice>
          <Link href="/signin" className="hw-focus inline-block rounded-lg">
            <Button variant="secondary" size="sm">
              Sign in or create an account
            </Button>
          </Link>
        </>
      )}
    </section>
  );
}
