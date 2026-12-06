'use client';

import { useMemo, useState, useTransition } from 'react';
import { Check, Copy, KeyRound, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { API_SCOPES, API_SCOPE_LABELS, type ApiScope } from '@/lib/api/scopes';
import { createApiToken, revokeApiToken } from '@/server-actions/api-tokens';
import { fmtDate } from '@/lib/format';

export type ApiTokenRow = {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
};

const DEFAULT_NAME = 'iPhone Shortcuts';

/**
 * Bearer tokens for `/api/v1` (plan 07), used by the iOS Shortcuts that log
 * transactions. A new token is shown once, here, and never again: only its hash
 * is stored. Revoked tokens drop off the list.
 */
export function ApiTokenSettings({ tokens: serverTokens }: { tokens: ApiTokenRow[] }) {
  const [revoked, setRevoked] = useState<ReadonlySet<string>>(() => new Set());
  const tokens = useMemo(() => serverTokens.filter((t) => !revoked.has(t.id)), [serverTokens, revoked]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState(DEFAULT_NAME);
  const [scopes, setScopes] = useState<ReadonlySet<ApiScope>>(() => new Set(API_SCOPES));
  const [minted, setMinted] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState<ApiTokenRow | null>(null);
  const [isPending, startTransition] = useTransition();

  function toggleScope(scope: ApiScope, on: boolean) {
    setScopes((current) => {
      const next = new Set(current);
      if (on) next.add(scope);
      else next.delete(scope);
      return next;
    });
  }

  function resetForm() {
    setCreating(false);
    setName(DEFAULT_NAME);
    setScopes(new Set(API_SCOPES));
  }

  function create() {
    startTransition(async () => {
      const result = await createApiToken({ name, scopes: [...scopes] });
      if ('error' in result) { toast.error(result.error); return; }
      setMinted(result.token);
      setCopied(false);
      resetForm();
    });
  }

  async function copy() {
    if (!minted) return;
    try {
      await navigator.clipboard.writeText(minted);
      setCopied(true);
    } catch {
      toast.error('Copy failed. Select the token and copy it by hand.');
    }
  }

  function revoke(token: ApiTokenRow) {
    startTransition(async () => {
      const result = await revokeApiToken(token.id);
      if ('error' in result) toast.error(result.error);
      setRevoked((ids) => new Set(ids).add(token.id));
      setConfirming(null);
    });
  }

  return (
    <section id="api-tokens">
      <div className="flex items-center gap-2 mb-3">
        <KeyRound className="w-4 h-4 text-muted-foreground" />
        <h2 className="text-[14px] font-semibold tracking-tight">API tokens</h2>
        <span className="mono text-[11px] text-muted-foreground tabular">{tokens.length}</span>
      </div>
      <div className="calm-card p-6 space-y-4">
        <p className="text-[11.5px] text-muted-foreground">
          Let iOS Shortcuts log transactions, for example after every Apple Pay payment. Each token works until you revoke it.
        </p>

        {minted && (
          <div className="rounded-[10px] border border-border/60 bg-accent/40 p-3 space-y-2" role="status">
            <Label htmlFor="api-token-new">New token</Label>
            <div className="flex gap-2">
              <Input
                id="api-token-new"
                readOnly
                value={minted}
                onFocus={(e) => e.currentTarget.select()}
                className="mono text-[12px] h-11 md:h-10 min-[1025px]:h-9"
              />
              <Button variant="outline" onClick={copy} className="h-11 md:h-10 min-[1025px]:h-9 shrink-0">
                {copied ? <Check className="w-3.5 h-3.5 mr-1.5" /> : <Copy className="w-3.5 h-3.5 mr-1.5" />}
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11.5px] text-muted-foreground">You won&apos;t see this again. Paste it into your shortcut now.</p>
              <Button variant="ghost" size="sm" onClick={() => setMinted(null)}>Done</Button>
            </div>
          </div>
        )}

        {tokens.length === 0 ? (
          !creating && <p className="text-[12.5px] text-muted-foreground">No tokens yet.</p>
        ) : (
          <ul className="rounded-[10px] border border-border/60 divide-y divide-border/40">
            {tokens.map((token) => (
              <li key={token.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 pl-3 pr-1 min-h-12 py-1.5">
                <div className="min-w-0 text-[12.5px]">
                  <div className="truncate">
                    {token.name} <span className="mono text-muted-foreground">{token.prefix}…</span>
                  </div>
                  <div className="text-[11px] text-muted-foreground tabular md:truncate">
                    {token.scopes.map((s) => API_SCOPE_LABELS[s as ApiScope] ?? s).join(' · ')}
                    {' · created '}{fmtDate(token.createdAt, { short: true })}
                    {' · '}{token.lastUsedAt ? `last used ${fmtDate(token.lastUsedAt, { short: true })}` : 'never used'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirming(token)}
                  disabled={isPending}
                  aria-label={`Revoke token ${token.name}`}
                  className="grid place-items-center size-10 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {creating ? (
          <div className="space-y-4 border-t border-border/40 pt-4">
            <div>
              <Label htmlFor="api-token-name">Name</Label>
              <Input
                id="api-token-name"
                value={name}
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
                className="h-11 md:h-10 min-[1025px]:h-9"
              />
            </div>
            <fieldset className="space-y-2">
              <legend className="text-[12px] font-medium mb-1">Allow</legend>
              {API_SCOPES.map((scope) => (
                <label key={scope} className="flex items-center justify-between gap-3 min-h-11 md:min-h-10 text-[12.5px]">
                  <span>{API_SCOPE_LABELS[scope]}</span>
                  <Switch checked={scopes.has(scope)} onCheckedChange={(on) => toggleScope(scope, on)} aria-label={API_SCOPE_LABELS[scope]} />
                </label>
              ))}
            </fieldset>
            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={resetForm}>Cancel</Button>
              <Button size="sm" onClick={create} disabled={isPending || !name.trim() || scopes.size === 0}>
                <Check className="w-3.5 h-3.5 mr-1.5" />Create token
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={() => setCreating(true)}>
              <Plus className="w-3.5 h-3.5 mr-1.5" />New token
            </Button>
          </div>
        )}
      </div>

      <Dialog open={confirming !== null} onOpenChange={(open) => { if (!open) setConfirming(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke “{confirming?.name}”?</DialogTitle>
            <DialogDescription>
              Shortcuts using this token stop working straight away. Payments made after this are not logged until you set
              up a new token.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => confirming && revoke(confirming)} disabled={isPending}>Revoke</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
