'use client';

import { type FormEvent, useRef, useState } from 'react';
import { AuthField } from '@/components/auth/AuthField';
import { LogoMark } from '@/components/shell/LogoMark';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { trySignIn } from './sign-in';

interface LoginFormProps {
  displayName: string | null;
  /** As it may be shown: already shortened, unless Settings says otherwise. */
  email: string;
  version: string;
  instanceName: string;
  host: string;
  passwordChanged: boolean;
}

const LABEL = { idle: 'Sign in', checking: 'Signing in', done: 'Signed in' } as const;

export function LoginForm({ displayName, email, version, instanceName, host, passwordChanged }: LoginFormProps) {
  const [password, setPassword] = useState('');
  const [state, setState] = useState<keyof typeof LABEL>('idle');
  const [error, setError] = useState('');
  const field = useRef<HTMLInputElement>(null);

  function fail(message: string) {
    setError(message);
    setState('idle');
    field.current?.focus();
    field.current?.select();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (state !== 'idle') return;
    if (!password) return fail('Enter your password.');
    setState('checking');
    setError('');
    const message = await trySignIn(password);
    if (message) return fail(message);
    // The ribbon drops while the Dashboard loads. Signing in never waits for it.
    setState('done');
    // A full load on purpose: nothing the browser kept from before signing in is shown.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = '/dashboard';
  }

  return (
    <main
      id="main-content"
      className="flex min-h-dvh flex-col gap-2.5 px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1.25rem)] md:grid md:h-dvh md:grid-cols-[300px_360px] md:justify-center md:gap-14 md:overflow-y-auto md:p-0 desk:grid-cols-[360px_380px] desk:gap-24"
    >
      <div
        data-dropped={state === 'done' || undefined}
        className="auth-ribbon flex min-h-[220px] flex-1 flex-col justify-between gap-8 rounded-[26px] bg-tile px-7 pt-[30px] pb-7 text-tile-foreground md:flex-none md:self-start md:rounded-none md:px-8 md:pt-11 md:pb-[116px] desk:px-10"
      >
        <LogoMark size={56} />
        <h1 className="text-[44px] font-semibold leading-[49px] tracking-[-.035em] text-balance wrap-anywhere md:text-[38px] md:leading-[44px] desk:text-[44px] desk:leading-[50px]">
          Welcome back{displayName && `, ${displayName}`}
        </h1>
      </div>

      <div className="min-w-0 md:self-center md:py-8">
        <form method="post" onSubmit={submit} className="rounded-[26px] bg-card p-5 md:rounded-none md:bg-transparent md:p-0">
          {passwordChanged && (
            <p role="status" className="mb-[18px] rounded-[16px] bg-note-good px-4 py-3 text-sm font-medium leading-5 text-balance">
              Password updated. Sign in with your new one.
            </p>
          )}
          <p className="mb-5 hidden text-xl font-medium leading-7 tracking-[-.02em] wrap-anywhere md:block">{email}</p>
          <AuthField
            ref={field}
            id="password"
            name="password"
            label="Password"
            type="password"
            reveal
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(event) => { setPassword(event.target.value); setError(''); }}
            readOnly={state !== 'idle'}
            error={error || undefined}
          />
          {/* The message fits in the gap, so the button stays where it is. */}
          <Button type="submit" size="lg" disabled={state !== 'idle'} className={cn('w-full', error ? 'mt-2.5' : 'mt-9')}>
            {LABEL[state]}
          </Button>
        </form>
        <p className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-0.5 text-center text-[12.5px] leading-5 text-muted-foreground">
          {instanceName && <span className="min-w-0 wrap-anywhere">{instanceName}</span>}
          <span className="min-w-0 wrap-anywhere">{host}</span>
          <span className="mono">{version}</span>
        </p>
      </div>
    </main>
  );
}
