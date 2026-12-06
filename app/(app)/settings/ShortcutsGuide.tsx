'use client';

import { useState, type ReactNode } from 'react';
import { Check, ChevronDown, Copy, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Button } from '@/components/ui/button';

/**
 * How to build the iOS shortcuts by hand (plan 07). Signed `.shortcut` files
 * would embed the URL and token, so the steps are written out instead, in the
 * Shortcuts editor's own words.
 *
 * Shortcuts stops a whole shortcut when a request cannot reach the server, so
 * there is no "if it failed" branch to hang a fallback on. The Wallet
 * automation therefore saves each payment to an outbox file before sending it
 * and deletes the file once Pocketbook has answered; a second automation sends
 * whatever is left. Every answer carries `message`, which the shortcut shows as
 * is, so neither one needs an If block.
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
        <div className="px-6 pb-6 space-y-6 text-[12.5px] leading-relaxed">
          <div className="space-y-2">
            <p>
              Two automations log your Apple Pay payments: the first runs after every payment, the second sends any
              payment the first could not. A third shortcut, optional, logs cash by asking you.
            </p>
            <p className="text-muted-foreground">
              Why two: when Pocketbook can&apos;t be reached, Shortcuts stops the whole shortcut at that request, so
              nothing after it runs. The first automation therefore saves each payment to a file <i>before</i> sending
              it, and deletes the file once Pocketbook has answered. Anything left in the folder is a payment still to
              send.
            </p>
          </div>

          <div className="space-y-3">
            <Label>You&apos;ll need</Label>
            <CopyField label="Address" value={tx} />
            <div className="space-y-1">
              <div className="text-muted-foreground">Header (add it to every Get Contents of URL)</div>
              <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-[10px] border border-border/60 px-3 py-2">
                <span className="text-muted-foreground">Key</span>
                <code className="mono">Authorization</code>
                <span className="text-muted-foreground">Text</span>
                <code className="mono break-all">Bearer pb_…</code>
              </div>
              <p className="text-muted-foreground">
                The text is <code className="mono">Bearer</code>, one space, then your whole token from above.
              </p>
            </div>
            <p className="text-muted-foreground">
              In the steps, <Var>blue</Var> means a variable: tap the field and pick it from the menu that opens.{' '}
              <Code>Grey</Code> means type it exactly. To change a variable&apos;s date format, tap the variable after
              inserting it.
            </p>
            <p className="text-muted-foreground">
              <b className="text-foreground">First, one iPhone setting.</b> iOS asks before a shortcut deletes a file
              unless you allow it: Settings → Apps → Shortcuts → Advanced → turn on <b>Allow Deleting Without
              Confirmation</b>. Only then does Delete Files show its <b>Confirm Before Deleting</b> switch.
            </p>
          </div>

          <Recipe
            title="1 · After every Apple Pay payment"
            intro="Shortcuts → Automation."
          >
            <Step action="New automation">
              Tap <b>+</b>, then <b>Transaction</b> (called <b>Wallet</b> on some iOS versions). Keep <b>Any Card</b>{' '}
              or pick your cards. Choose <b>Run Immediately</b>, turn <b>Notify When Run</b> off, tap <b>Next</b>,
              then <b>New Blank Automation</b>.
            </Step>
            <Step action="Text">
              Type <Code>wallet-</Code>, then insert <Var>Current Date</Var>. Tap it: Date Format{' '}
              <b>Custom</b>, Custom Format <Code>yyyyMMdd-HHmmss</Code>. This names the payment; below it&apos;s the
              variable <Var>Text</Var>.
            </Step>
            <Step action="Dictionary">
              Tap <b>Add new item</b> → <b>Text</b> six times and fill in:
              <Fields
                rows={[
                  ['clientId', <Var key="v">Text</Var>],
                  ['amount', <><Var>Transaction</Var>, then tap it and choose <b>Amount</b></>],
                  ['merchant', <><Var>Transaction</Var> → <b>Merchant</b></>],
                  ['card', <><Var>Transaction</Var> → <b>Card or Pass</b></>],
                  ['date', <><Var>Current Date</Var>, Date Format <b>Custom</b>, <Code>yyyy-MM-dd</Code></>],
                  ['source', <Code key="c">wallet</Code>],
                ]}
              />
            </Step>
            <Step action="Save File">
              Save <Var>Dictionary</Var> to <b>Shortcuts</b>. Tap the arrow to expand:
              <Fields
                keys="setting"
                rows={[
                  ['Ask Where to Save', 'off'],
                  ['Subpath', <><Code>Pocketbook/outbox/</Code> <Var>Text</Var> <Code>.json</Code></>],
                  ['Overwrite If File Exists', 'on'],
                ]}
              />
              <Hint>On some iOS versions the path field is called Destination Path.</Hint>
            </Step>
            <Step action="Connect to your Tailscale network">From the Tailscale app.</Step>
            <Step action="Wait">
              <Code>2</Code> seconds, so the tunnel is up before the request.
            </Step>
            <Step action="Get Contents of URL">
              Paste the address. Tap the arrow to expand:
              <Fields
                keys="setting"
                rows={[
                  ['Method', <b key="b">POST</b>],
                  ['Headers', 'the Authorization header above'],
                  ['Request Body', <><b>File</b>, then <Var>Saved File</Var></>],
                ]}
              />
              <Hint>If Pocketbook can&apos;t be reached the automation stops here and the file waits for automation 2.</Hint>
            </Step>
            <Step action="Delete Files">
              <Var>Saved File</Var>. Expand it and turn <b>Confirm Before Deleting</b> off (the switch appears after the iPhone setting above). Only reached once
              Pocketbook has answered.
            </Step>
            <Step action="Get Dictionary Value">
              Get <b>Value</b> for <Code>message</Code> in <Var>Contents of URL</Var>.
            </Step>
            <Step action="Show Notification">
              <Var>Dictionary Value</Var>. Pocketbook writes the line, for example “Logged LIDL, 3490 Ft, under
              Groceries.” When it had to guess the category it adds “Check the category in Pocketbook.”, and if it
              refused the payment it starts “Not logged:”.
            </Step>
            <Step action="Disconnect from your Tailscale network" />
          </Recipe>
          <Hint>
            Built the earlier version? Delete its Repeat, End Repeat and Append steps, and the fields in Get Contents of
            URL&apos;s request body: the Dictionary replaces them.
          </Hint>

          <Recipe
            title="2 · Send what was missed"
            intro="Shortcuts → Automation. Make one payment first, so the outbox folder exists (or create iCloud Drive › Shortcuts › Pocketbook › outbox in Files)."
          >
            <Step action="New automation">
              Tap <b>+</b>, then <b>Wi-Fi</b>, and choose your home network (or <b>Time of Day</b>, daily). Choose{' '}
              <b>Run Immediately</b>, tap <b>Next</b>, then <b>New Blank Automation</b>.
            </Step>
            <Step action="Connect to your Tailscale network" />
            <Step action="Wait">
              <Code>2</Code> seconds.
            </Step>
            <Step action="Get Contents of Folder">
              Tap <b>Folder</b> and pick iCloud Drive › Shortcuts › Pocketbook › outbox.
            </Step>
            <Step action="Repeat with Each">
              <Var>Folder Contents</Var>. Put the next four steps between Repeat and <b>End Repeat</b>.
            </Step>
            <Step action="Get Contents of URL">
              As in automation 1, but Request Body <b>File</b> is <Var>Repeat Item</Var>.
            </Step>
            <Step action="Delete Files">
              <Var>Repeat Item</Var>, <b>Confirm Before Deleting</b> off.
            </Step>
            <Step action="Get Dictionary Value">
              Get <b>Value</b> for <Code>message</Code> in <Var>Contents of URL</Var>.
            </Step>
            <Step action="Show Notification">
              <Var>Dictionary Value</Var>, so each payment sent late tells you how it was filed.
            </Step>
            <Step action="Disconnect from your Tailscale network">After End Repeat.</Step>
          </Recipe>
          <Hint>
            If Pocketbook still can&apos;t be reached, this stops at the first file and tries again next time. Each file
            keeps its payment&apos;s name as <Code>clientId</Code>, so a payment that did arrive is never logged twice:
            Pocketbook answers “Already logged.”
          </Hint>

          <Recipe
            title="3 · Log cash by asking (optional)"
            intro="Shortcuts → Shortcuts tab → +. Name it “Log expense”, which is also what you say to Siri."
          >
            <Step action="Ask for Input">
              Tap <b>Text</b> and choose <b>Number</b>. Prompt <Code>Amount?</Code>
            </Step>
            <Step action="Get Contents of URL">
              <Code>{cats}</Code>. Expand it and add the Authorization header; leave Method as GET.
            </Step>
            <Step action="Get Dictionary Value">
              Get <b>Value</b> for <Code>categories</Code> in <Var>Contents of URL</Var>.
            </Step>
            <Step action="Repeat with Each">
              <Var>Dictionary Value</Var>. Inside it: <b>Get Dictionary Value</b>, Value for <Code>name</Code> in{' '}
              <Var>Repeat Item</Var>.
            </Step>
            <Step action="Choose from List">
              <Var>Repeat Results</Var> (after End Repeat). Prompt <Code>Category?</Code>
            </Step>
            <Step action="Ask for Input">
              Text. Prompt <Code>What for?</Code>
            </Step>
            <Step action="Text">
              <Code>shortcut-</Code> then <Var>Current Date</Var>, Custom Format <Code>yyyyMMdd-HHmmss</Code>.
            </Step>
            <Step action="Get Contents of URL">
              The address, Method <b>POST</b>, the header, and Request Body <b>JSON</b> with:
              <Fields
                rows={[
                  ['clientId', <>Text: <Var>Text</Var></>],
                  ['amount', <>Number: the first <Var>Provided Input</Var> (tap <b>Select Variable</b>, then the output of “Amount?”)</>],
                  ['currency', <>Text: <Code>HUF</Code>, or your currency</>],
                  ['merchant', <>Text: <Var>Provided Input</Var> from “What for?”</>],
                  ['categoryName', <>Text: <Var>Chosen Item</Var></>],
                  ['date', <>Text: <Var>Current Date</Var>, Custom <Code>yyyy-MM-dd</Code></>],
                ]}
              />
            </Step>
            <Step action="Get Dictionary Value">
              Value for <Code>message</Code> in <Var>Contents of URL</Var>.
            </Step>
            <Step action="Show Result">
              <Var>Dictionary Value</Var>.
            </Step>
          </Recipe>

          <div className="space-y-1.5 border-t border-border/60 pt-4 text-muted-foreground">
            <p>
              <b className="text-foreground">Test it.</b>{' '}Run each one once from the editor with ▶ so iOS can ask to
              allow the connection and the files; automations can&apos;t ask. With no payment, automation 1 shows “Not
              logged: Unreadable amount”, which means the connection works.
            </p>
            <p>
              A payment in a currency Pocketbook doesn&apos;t track is refused (“Not logged: Unsupported currency …”)
              and reported in Discord, so you can add it by hand.
            </p>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <div className="text-[11px] mono uppercase tracking-[0.12em] text-muted-foreground">{children}</div>;
}

/** A variable, drawn like the Shortcuts editor's blue tokens. */
function Var({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block rounded-[6px] bg-primary/12 px-1.5 text-primary font-medium whitespace-nowrap">
      {children}
    </span>
  );
}

/** Text to type exactly. */
function Code({ children }: { children: ReactNode }) {
  return <code className="mono rounded-[6px] bg-accent/60 px-1.5 break-words">{children}</code>;
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground text-[11.5px]">{children}</p>;
}

function Recipe({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div>
        <h3 className="font-semibold text-[13px]">{title}</h3>
        <p className="text-muted-foreground">{intro}</p>
      </div>
      <ol className="list-decimal pl-5 space-y-2.5 marker:text-muted-foreground">{children}</ol>
    </section>
  );
}

function Step({ action, children }: { action: string; children?: ReactNode }) {
  return (
    <li className="pl-1">
      <b>{action}</b>
      {children && <span className="text-muted-foreground"> · </span>}
      {children}
    </li>
  );
}

/** Key/value rows. `typed` keys are typed exactly (JSON keys); `setting` keys name an editor field. */
function Fields({ rows, keys = 'typed' }: { rows: [string, ReactNode][]; keys?: 'typed' | 'setting' }) {
  return (
    <dl className="mt-1.5 grid grid-cols-[minmax(0,auto)_1fr] gap-x-3 gap-y-1 rounded-[10px] border border-border/60 px-3 py-2">
      {rows.map(([key, value]) => (
        <div key={key} className="contents">
          <dt className={keys === 'typed' ? 'mono text-muted-foreground' : 'text-muted-foreground'}>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      toast.error('Copy failed. Select the address and copy it by hand.');
    }
  }
  return (
    <div className="space-y-1">
      <div className="text-muted-foreground">{label}</div>
      <div className="flex gap-2">
        <code className="mono flex-1 min-w-0 break-all rounded-[10px] border border-border/60 px-3 py-2">{value}</code>
        <Button variant="outline" onClick={copy} className="h-11 md:h-10 min-[1025px]:h-9 shrink-0">
          {copied ? <Check className="w-3.5 h-3.5 mr-1.5" /> : <Copy className="w-3.5 h-3.5 mr-1.5" />}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
    </div>
  );
}
