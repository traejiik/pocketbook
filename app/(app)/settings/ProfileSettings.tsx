'use client';

import { type FormEvent, useState, useTransition } from 'react';
import { CardNote, SettingsButtons, SettingsCard, SettingsField, SwitchRow } from '@/components/settings/rows';
import { useSaved } from '@/components/settings/use-saved';
import { Button } from '@/components/ui/button';
import { passwordMinLength } from '@/lib/owner/password-policy';
import { passwordStrength } from '@/lib/owner/password-strength';
import { notify } from '@/lib/ui-notify';
import { saveOwnerNames } from '@/server-actions/owner-names';
import { changePassword, setShowFullEmail } from '@/server-actions/settings';

export function ProfileSettings({ displayName, instanceName, showFullEmail }: { displayName: string; instanceName: string; showFullEmail: boolean }) {
  return (
    <>
      <Names displayName={displayName} instanceName={instanceName} />
      <SignInPage showFullEmail={showFullEmail} />
      <Password />
    </>
  );
}

function Names({ displayName, instanceName }: { displayName: string; instanceName: string }) {
  const [display, setDisplay] = useState(displayName);
  const [instance, setInstance] = useState(instanceName);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  const dirty = display.trim() !== displayName || instance.trim() !== instanceName;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError('');
    startTransition(async () => {
      try {
        const result = await saveOwnerNames(form);
        if (result.error !== undefined) return setError(result.error);
        setDisplay(result.names.displayName ?? '');
        setInstance(result.names.instanceName ?? '');
        notify.success('Names saved');
      } catch {
        setError('Could not save your names. Try again.');
      }
    });
  }

  return (
    <SettingsCard title="Identity">
      <form method="post" onSubmit={submit}>
        <div className="grid gap-x-4 md:grid-cols-2">
          <SettingsField id="owner-display-name" label="Display Name" name="displayName" autoComplete="name" maxLength={80}
            value={display} onChange={(e) => setDisplay(e.target.value)} readOnly={pending} />
          <SettingsField id="owner-instance-name" label="Instance name" name="instanceName" autoComplete="off" maxLength={80}
            value={instance} onChange={(e) => setInstance(e.target.value)} readOnly={pending} />
        </div>
        {error && <CardNote role="alert" className="text-destructive">{error}</CardNote>}
        <SettingsButtons><Button type="submit" disabled={pending || !dirty}>Save names</Button></SettingsButtons>
      </form>
    </SettingsCard>
  );
}

function SignInPage({ showFullEmail }: { showFullEmail: boolean }) {
  const [full, setFull] = useSaved(showFullEmail, setShowFullEmail, 'Email setting not changed');
  return (
    <SettingsCard title="Sign-in page">
      <SwitchRow id="show-full-email" label="Show full email" sub="Anyone who opens the sign-in page can see it" checked={full} onChange={setFull} />
    </SettingsCard>
  );
}

function Password() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  const differs = repeat.length >= next.length && repeat !== next;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    startTransition(async () => {
      try {
        const result = await changePassword({ current, next });
        if (result.error) return setError(result.error);
        // Every session ends with the old password, this one too.
        window.location.replace('/login?passwordChanged=1');
      } catch {
        setError('Could not change your password. Try again.');
      }
    });
  }

  return (
    <SettingsCard title="Password">
      <form method="post" onSubmit={submit}>
        <SettingsField id="pw-current" label="Current password" type="password" autoComplete="current-password"
          value={current} onChange={(e) => setCurrent(e.target.value)} readOnly={pending} />
        <div className="grid gap-x-4 md:grid-cols-2">
          <SettingsField id="pw-new" label="New password" type="password" autoComplete="new-password" placeholder={`At least ${passwordMinLength} characters`}
            value={next} onChange={(e) => setNext(e.target.value)} readOnly={pending}
            hint={next && <span role="status">Strength: {passwordStrength(next)}</span>} />
          <SettingsField id="pw-confirm" label="Repeat new password" type="password" autoComplete="new-password"
            value={repeat} onChange={(e) => setRepeat(e.target.value)} readOnly={pending}
            error={repeat && differs ? 'The two passwords are different.' : undefined} />
        </div>
        {error && <CardNote role="alert" className="text-destructive">{error}</CardNote>}
        <SettingsButtons>
          <Button type="submit" disabled={pending || !current || next.length < passwordMinLength || next !== repeat}>Update password</Button>
        </SettingsButtons>
      </form>
    </SettingsCard>
  );
}
