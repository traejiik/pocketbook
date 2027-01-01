'use client';

import { type ChangeEvent, type FormEvent, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { useTheme } from 'next-themes';
import { AuthField } from '@/components/auth/AuthField';
import { Button } from '@/components/ui/button';
import type { SetupField } from '@/lib/owner/setup';
import { firstMissing, partOf, partsDone, passwordHint, SETUP_PARTS, type SetupValues } from '@/lib/owner/setup-parts';
import { createOwner, generateSetupCode, testSetupCode } from '@/server-actions/setup';
import { type Look, LookPicker } from './LookPicker';
import { SetupCover, SetupSection, SetupTabs, SetupTitle } from './SetupNotebook';

const EMPTY: SetupValues = { code: '', displayName: '', instanceName: '', email: '', password: '', confirmPassword: '' };
const WRONG_CODE = 'That code didn’t work. Check it and try again.';
const LAST = SETUP_PARTS.length - 1;
const never = () => () => {};
/** A new part starts at its title, so a screen reader says where you are. */
const focusTitle = (name: string) => document.getElementById(`setup-${name}`)?.focus();
const toSignIn = () => window.location.replace('/login');

export function SetupForm({ initialCodeExpiry }: { initialCodeExpiry: number | null }) {
  const { theme, setTheme } = useTheme();
  // The server does not know the saved theme, so the first render says Dark everywhere.
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  const look: Look = inBrowser && theme === 'light' ? 'light' : 'dark';

  const [values, setValues] = useState(EMPTY);
  const [at, setAt] = useState(0);
  const [lookPicked, setLookPicked] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState<'checking' | 'creating' | 'renewing' | null>(null);
  const [error, setError] = useState<{ field?: SetupField; message: string } | null>(null);
  /** The server's answer about the code in the field. Typing clears it. */
  const [verdict, setVerdict] = useState<'ok' | 'wrong' | null>(null);
  const [expiry, setExpiry] = useState(initialCodeExpiry);
  const [expired, setExpired] = useState(initialCodeExpiry === null);
  const [renewed, setRenewed] = useState(false);
  const [renewError, setRenewError] = useState('');

  const form = useRef<HTMLFormElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const renew = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (expiry === null) return;
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, expiry - Date.now()));
    return () => window.clearTimeout(timer);
  }, [expiry]);

  const input = (field: SetupField) => form.current?.elements.namedItem(field) as HTMLInputElement | null;
  /** Whether the notebook is what the reader sees. Asked on a press, and never used for layout. */
  const stepByStep = () => !!next.current?.offsetParent;

  function open(part: number) {
    if (busy) return;
    flushSync(() => { setAt(part); setError(null); });
    focusTitle(SETUP_PARTS[part]);
  }

  /** Go to the field that needs something and say what. */
  function ask(field: SetupField, message: string) {
    const part = SETUP_PARTS.indexOf(partOf(field));
    flushSync(() => { if (stepByStep()) setAt(part); setError({ field, message }); setBusy(null); });
    input(field)?.focus();
    // A code is pasted again, not corrected.
    if (field === 'code') input(field)?.select();
  }

  function askForNewCode() {
    flushSync(() => { if (stepByStep()) setAt(0); setExpired(true); setVerdict(null); setError(null); setBusy(null); });
    renew.current?.focus();
  }

  function change(event: ChangeEvent<HTMLInputElement>) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    // On phones all four parts are open, so a message about another part stays.
    setError((current) => (current?.field && partOf(current.field) !== partOf(name as SetupField) ? current : null));
    if (name === 'code') setVerdict(null);
  }

  const field = (name: SetupField) => ({
    id: name,
    name,
    value: values[name],
    onChange: change,
    readOnly: busy !== null,
    error: error?.field === name ? error.message : undefined,
  });

  async function checkCode(): Promise<'ok' | 'wrong' | 'expired' | 'moved' | { error: string }> {
    const sent = values.code;
    try {
      const answer = await testSetupCode(sent);
      // A late answer about a code that is no longer in the field says nothing about this one.
      if (input('code')?.value !== sent) return 'moved';
      if (answer.status === 'error') return { error: answer.error };
      if (answer.status === 'configured') {
        toSignIn();
        return 'moved';
      }
      if (answer.status !== 'expired') {
        setVerdict(answer.status);
        setExpired(false);
      }
      return answer.status;
    } catch {
      return { error: 'Could not check the code. Try again.' };
    }
  }

  /** On phones the code is checked when you leave its field, without moving you anywhere. */
  async function leaveCode() {
    if (busy || verdict || !values.code.trim() || stepByStep()) return;
    const answer = await checkCode();
    if (answer === 'expired') setExpired(true);
    else if (answer === 'wrong') setError({ field: 'code', message: WRONG_CODE });
    else if (typeof answer === 'object') setError({ field: 'code', message: answer.error });
  }

  async function getNewCode() {
    if (busy) return;
    setBusy('renewing');
    setRenewError('');
    try {
      const result = await generateSetupCode();
      if (result.status === 'configured') return toSignIn();
      if (result.status === 'error') setRenewError(result.error);
      else {
        flushSync(() => {
          setExpiry(result.expiresAt);
          setExpired(false);
          setRenewed(result.status === 'issued');
          setVerdict(null);
          setError(null);
          setValues((current) => ({ ...current, code: '' }));
        });
        input('code')?.focus();
      }
    } catch {
      setRenewError('Could not get a new code. Try again.');
    }
    setBusy(null);
  }

  async function create() {
    // At once, so a second press cannot start a second account and be told that one exists.
    flushSync(() => { setBusy('creating'); setError(null); });
    const data = new FormData();
    for (const [name, value] of Object.entries(values)) data.set(name, value);
    try {
      const refusal = await createOwner(data);
      if (refusal?.configured) return toSignIn();
      if (refusal?.expired) return askForNewCode();
      if (refusal?.field === 'code') {
        setVerdict('wrong');
        return ask('code', WRONG_CODE);
      }
      if (refusal?.field) return ask(refusal.field, refusal.error);
      if (refusal) setError({ message: refusal.error });
      else {
        setTheme(look);
        flushSync(() => {
          setDone(true);
          setValues((current) => ({ ...current, code: '', password: '', confirmPassword: '' }));
        });
        // Phones say it on the blue tile. A hidden title ignores the second call.
        focusTitle('cover');
        focusTitle('done');
      }
    } catch {
      setError({ message: 'Could not finish setup. Try again.' });
    }
    setBusy(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const oneStep = stepByStep() && at < LAST;
    const missing = firstMissing(values, oneStep ? SETUP_PARTS[at] : undefined);
    if (missing?.field === 'code' && expired) return askForNewCode();
    if (missing) return ask(missing.field, missing.message);
    if (!oneStep) return create();
    if (at === 0) {
      setBusy('checking');
      setError(null);
      const answer = await checkCode();
      if (answer === 'moved') return setBusy(null);
      if (answer === 'expired') return askForNewCode();
      if (answer === 'wrong') return ask('code', WRONG_CODE);
      if (answer !== 'ok') return ask('code', answer.error);
    }
    flushSync(() => { setBusy(null); setError(null); setAt(at + 1); });
    focusTitle(SETUP_PARTS[at + 1]);
  }

  const codeStuck = expired || verdict === 'wrong';
  const parts = partsDone(values, verdict === 'ok' && !expired, lookPicked);
  const allReady = !firstMissing(values) && !codeStuck;
  const stepReady = !firstMissing(values, SETUP_PARTS[at]) && !(at === 0 && codeStuck);
  const creating = busy === 'creating' ? 'Creating account' : 'Create account';
  const section = (i: number) => ({
    part: SETUP_PARTS[i],
    open: i === at,
    done: parts[SETUP_PARTS[i]],
  });
  const passwordError = error?.field === 'password' || error?.field === 'confirmPassword';

  return (
    <main
      id="main-content"
      className="flex min-h-dvh flex-col px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1.25rem)] md:h-dvh md:overflow-x-hidden md:overflow-y-auto md:py-16 md:pr-[60px] desk:pr-4"
    >
      <div className="flex flex-col gap-2.5 md:m-auto md:grid md:min-h-[600px] md:w-full md:max-w-[720px] md:grid-cols-[minmax(0,330fr)_minmax(0,390fr)] md:gap-0 desk:max-w-[880px] desk:grid-cols-[420px_460px]">
        <SetupCover
          at={done ? SETUP_PARTS.length : at}
          complete={done ? SETUP_PARTS.length : Object.values(parts).filter(Boolean).length}
          done={done}
        />
        <div className="flex flex-col md:relative md:rounded-[6px_28px_28px_6px] md:bg-card md:px-[30px] md:pt-9 md:pb-7 desk:px-10 desk:pt-10 desk:pb-8">
          {done ? (
            <>
              <div className="setup-page md:flex-1">
                <SetupTitle id="setup-done" title="You’re all set" line="Your account is ready. Sign in with the password you just chose." />
              </div>
              <Button type="button" size="lg" className="w-full" onClick={toSignIn}>Sign in</Button>
            </>
          ) : (
            <form ref={form} method="post" noValidate onSubmit={submit} className="flex flex-1 flex-col gap-2.5 md:gap-0">
              <SetupSection {...section(0)}>
                <AuthField
                  {...field('code')}
                  label="Setup code"
                  mono
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  onBlur={leaveCode}
                  error={expired ? undefined : field('code').error}
                  hint={expired ? (
                    <span className="flex items-center justify-between gap-3">
                      <span role={renewError ? 'alert' : undefined}>{renewError || 'Your setup code has expired.'}</span>
                      <Button ref={renew} type="button" variant="secondary" aria-disabled={busy !== null} onClick={getNewCode}>Get a new code</Button>
                    </span>
                  ) : renewed ? (
                    <>A new code is in the web container’s logs, under <code className="mono text-foreground">[setup]</code>.</>
                  ) : (
                    <>Look for <code className="mono text-foreground">[setup]</code> in the web container’s logs. The code works for 30 minutes.</>
                  )}
                />
              </SetupSection>
              <SetupSection {...section(1)}>
                <div className="grid gap-3.5">
                  <AuthField {...field('displayName')} label="Your name" type="text" autoComplete="name" maxLength={80} />
                  <AuthField {...field('instanceName')} label="Instance name" type="text" autoComplete="off" maxLength={80} />
                  <AuthField {...field('email')} label="Email" type="email" autoComplete="email" maxLength={254} />
                </div>
              </SetupSection>
              <SetupSection {...section(2)}>
                <div className="grid gap-3.5">
                  <AuthField {...field('password')} label="Password" type="password" autoComplete="new-password" />
                  <AuthField
                    {...field('confirmPassword')}
                    label="Repeat password"
                    type="password"
                    autoComplete="new-password"
                    hint={passwordError ? undefined : passwordHint(values.password, values.confirmPassword)}
                  />
                </div>
              </SetupSection>
              <SetupSection {...section(3)}>
                <LookPicker value={look} onPick={(picked) => { setTheme(picked); setLookPicked(true); }} />
              </SetupSection>

              {error && !error.field && (
                <p role="alert" className="mt-1.5 text-center text-[13.5px] font-medium leading-5 text-destructive md:text-left">{error.message}</p>
              )}
              {/* Never turned off for something missing: a button that is off cannot say why, and it
                  stops Enter. It looks faded, and a press goes to what is missing. */}
              <Button type="submit" size="lg" aria-disabled={!allReady || busy !== null} className="mt-1 w-full aria-disabled:opacity-40 md:hidden">
                {creating}
              </Button>
              <div className="mt-[22px] hidden gap-2 md:flex">
                {at > 0 && <Button type="button" variant="secondary" size="lg" aria-disabled={busy !== null} onClick={() => open(at - 1)}>Back</Button>}
                <Button ref={next} type="submit" size="lg" aria-disabled={!stepReady || busy !== null} className="flex-1 aria-disabled:opacity-40">
                  {at === LAST ? creating : busy === 'checking' ? 'Checking' : 'Continue'}
                </Button>
              </div>
            </form>
          )}
          <SetupTabs at={done ? SETUP_PARTS.length : at} onOpen={open} />
        </div>
      </div>
    </main>
  );
}
