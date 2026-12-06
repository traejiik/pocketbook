'use client';

import { ChevronDown, Smartphone } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

/**
 * How to build the two iOS shortcuts by hand (plan 07). Signed `.shortcut`
 * files would embed the URL and token, so the steps are written out instead.
 * Reachability follows DEPLOY.md: the Wallet automation connects Tailscale
 * itself (A′) and queues payments it could not send (D).
 */
export function ShortcutsGuide({ baseUrl }: { baseUrl: string }) {
  const tx = `${baseUrl}/api/v1/transactions`;
  const cats = `${baseUrl}/api/v1/categories?type=EXPENSE`;
  return (
    <Collapsible className="calm-card">
      <CollapsibleTrigger className="group flex w-full items-center gap-2 px-6 min-h-12 text-left text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 rounded-[inherit]">
        <Smartphone className="w-4 h-4 text-muted-foreground" />
        Set up iOS Shortcuts
        <ChevronDown className="ml-auto w-4 h-4 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="px-6 pb-6 space-y-5 text-[12.5px] leading-relaxed">
          <p className="text-muted-foreground">
            Create a token above first. Every request sends the header{' '}
            <code className="mono text-foreground">Authorization: Bearer pb_…</code> and a JSON body. Action names differ
            a little between iOS and Tailscale versions.
          </p>

          <div className="space-y-1">
            <div className="text-[11px] mono uppercase tracking-[0.12em] text-muted-foreground">Endpoint</div>
            <code className="mono block break-all rounded-[10px] border border-border/60 px-3 py-2">{tx}</code>
          </div>

          <section className="space-y-2">
            <h3 className="font-semibold">Log expense (ask Siri)</h3>
            <ol className="list-decimal pl-5 space-y-1.5 marker:text-muted-foreground">
              <li><b>Ask for Input</b>, Number: “Amount?”</li>
              <li><b>Get Contents of URL</b>: <code className="mono break-all">{cats}</code>, with the header.</li>
              <li><b>Choose from List</b>: the <code className="mono">name</code> of each item in <code className="mono">categories</code>.</li>
              <li><b>Ask for Input</b>, Text: “What for?”</li>
              <li>
                <b>Get Contents of URL</b>: POST to the endpoint with JSON{' '}
                <code className="mono">clientId</code> = “shortcut-” + Current Date (ISO 8601, with seconds),{' '}
                <code className="mono">amount</code>, <code className="mono">currency</code> “HUF”,{' '}
                <code className="mono">merchant</code>, <code className="mono">categoryName</code>,{' '}
                <code className="mono">date</code> (Format Date, <code className="mono">yyyy-MM-dd</code>) and{' '}
                <code className="mono">source</code> “shortcut”.
              </li>
              <li><b>Show Result</b>: the reply’s <code className="mono">description</code> and <code className="mono">category.name</code>.</li>
            </ol>
          </section>

          <section className="space-y-2">
            <h3 className="font-semibold">Wallet → Pocketbook (after every Apple Pay payment)</h3>
            <ol className="list-decimal pl-5 space-y-1.5 marker:text-muted-foreground">
              <li>Automation → <b>Transaction</b> → pick your cards → <b>Run Immediately</b>.</li>
              <li><b>Tailscale: Connect</b>.</li>
              <li>
                <b>Repeat</b> up to 15 times: <b>Get Contents of URL</b> on the categories address; stop when it answers,
                otherwise <b>Wait</b> 1 second.
              </li>
              <li>
                <b>Get Contents of URL</b>: POST with <code className="mono">amount</code> = Shortcut Input’s Amount,{' '}
                <code className="mono">merchant</code> = Merchant, <code className="mono">card</code> = Card,{' '}
                <code className="mono">date</code> = today as <code className="mono">yyyy-MM-dd</code>,{' '}
                <code className="mono">source</code> “wallet” and{' '}
                <code className="mono">clientId</code> = “wallet-” + the minute (<code className="mono">yyyy-MM-dd&apos;T&apos;HH:mm</code>) + card + merchant + amount.
              </li>
              <li>
                If that failed, <b>Append to Text File</b> <code className="mono">Pocketbook/queue.txt</code> with the same
                JSON on one line. Nothing is lost; it is sent later.
              </li>
              <li>If the reply has <code className="mono">needsReview</code>, <b>Show Notification</b> “Check category for …”.</li>
              <li><b>Tailscale: Disconnect</b>, or leave it to time out if you often pay twice in a row.</li>
            </ol>
            <p className="text-muted-foreground">
              Replay the queue from a second automation (for example on joining home Wi-Fi): POST each line, then empty
              the file. The same <code className="mono">clientId</code> makes repeats harmless.
            </p>
          </section>

          <p className="text-muted-foreground">
            A payment in a currency Pocketbook does not track is refused and reported in Discord, so you can add it by hand.
          </p>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
