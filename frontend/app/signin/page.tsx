'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, Card, Input, Notice } from '@/components/ui';
import { isSignedIn, registerWithPassword, sessionSubject, signInWithPassword, signOut } from '@/lib/session';

type Mode = 'signin' | 'register';

export default function SignInPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [needsTotp, setNeedsTotp] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [subject, setSubject] = useState<string | null>(null);

  useEffect(() => {
    // localStorage is only readable after hydration; the server render
    // always shows the signed-out state (same pattern as the account page).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSignedIn(isSignedIn());
    setSubject(sessionSubject());
  }, []);

  const resetForm = () => {
    setError('');
    setNeedsTotp(false);
    setTotp('');
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      if (mode === 'register') {
        const result = await registerWithPassword(email, password);
        if (result.ok) {
          setSignedIn(true);
          setSubject(result.subject ?? null);
          router.push('/account');
          return;
        }
        setError(result.error ?? 'Registration failed.');
        return;
      }

      const result = await signInWithPassword(email, password, needsTotp && totp ? totp : undefined);
      if (result.ok) {
        setSignedIn(true);
        setSubject(result.subject ?? null);
        router.push('/account');
        return;
      }
      if (result.requiresMfa) {
        setNeedsTotp(true);
        setError(result.error ?? 'Enter your authenticator code.');
        return;
      }
      if (result.alreadyExists) setMode('signin');
      setError(result.error ?? 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const signOutNow = async () => {
    setBusy(true);
    try {
      await signOut();
      setSignedIn(false);
      setSubject(null);
      resetForm();
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  if (signedIn) {
    return (
      <div className="mx-auto w-full max-w-md space-y-6 p-4 sm:p-6">
        <Card
          title="You are signed in"
          subtitle="This device session is linked to your account."
          glow
          padded
        >
          <div className="space-y-4">
            {subject && (
              <p className="text-xs text-slate-500">
                Session subject: <span className="font-mono text-slate-400">{subject}</span>
              </p>
            )}
            <Notice tone="info">
              Your profile and history stay on this device. Signing in links this device
              session to your account on the configured backend.
            </Notice>
            <div className="flex gap-2">
              <Button variant="secondary" fullWidth onClick={() => router.push('/account')}>
                Go to account
              </Button>
              <Button variant="danger" fullWidth loading={busy} onClick={() => void signOutNow()}>
                Sign out
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-md space-y-6 p-4 sm:p-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-slate-100">
          {mode === 'signin' ? 'Sign in' : 'Create an account'}
        </h1>
        <p className="text-sm text-slate-500">
          Optional. The app works fully offline without an account; signing in links this
          device session to an account on the configured backend.
        </p>
      </header>

      <Card padded>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy) void submit();
          }}
        >
          {error && (
            <Notice tone="error" onDismiss={resetForm}>
              {error}
            </Notice>
          )}

          <Input
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={busy}
            required
          />
          <Input
            label="Password"
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            placeholder="At least 8 characters"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy}
            minLength={8}
            required
          />
          {needsTotp && mode === 'signin' && (
            <Input
              label="Authenticator code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="6-digit code"
              value={totp}
              onChange={(event) => setTotp(event.target.value)}
              disabled={busy}
              minLength={6}
              maxLength={6}
              required
            />
          )}

          <Button type="submit" variant="primary" fullWidth loading={busy}>
            {mode === 'signin' ? 'Sign in' : 'Create account'}
          </Button>
        </form>
      </Card>

      <Card padded>
        <p className="text-sm text-slate-300">
          {mode === 'signin' ? 'No account yet?' : 'Already have an account?'}
        </p>
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => {
            setMode(mode === 'signin' ? 'register' : 'signin');
            resetForm();
          }}
        >
          {mode === 'signin' ? 'Create an account' : 'Sign in instead'}
        </Button>
      </Card>

      <p className="text-center text-xs text-slate-600">
        <Link href="/" className="hw-focus rounded hover:text-slate-400">
          Continue without an account
        </Link>
      </p>
    </div>
  );
}
