'use client';

import { type MouseEvent, useRef, useState, useTransition } from 'react';
import { X } from 'lucide-react';
import { MATCH_LABEL, hitsLabel, type AutoFileRule } from '@/components/categories/AutoFileRules';
import { CardNote, SETTINGS_ROW, SettingsCard, SettingsField } from '@/components/settings/rows';
import { Button } from '@/components/ui/button';
import { notify } from '@/lib/ui-notify';
import { deleteCategoryRule } from '@/server-actions/category-rules';

export type AutoFileRuleRow = AutoFileRule & { category: { name: string; color: string } };

const HOW_TO_ADD = 'Add rules from a category, or keep Remember on while reviewing an import.';

/**
 * Every auto-file rule in one place, to look through and clean up. Rules are added from
 * a category's form or remembered during a CSV import, never here.
 */
export function AutoFileRulesSettings({ rules: saved }: { rules: AutoFileRuleRow[] }) {
  const [removed, setRemoved] = useState<readonly string[]>([]);
  const [query, setQuery] = useState('');
  const [, startTransition] = useTransition();
  const removing = useRef(new Set<string>());
  const rules = saved.filter((r) => !removed.includes(r.id));

  if (rules.length === 0) return <SettingsCard title="No rules yet"><CardNote id="no-rules" tabIndex={-1} className="outline-hidden">{HOW_TO_ADD}</CardNote></SettingsCard>;

  const q = query.trim().toLowerCase();
  const found = rules.filter((r) => r.pattern.toLowerCase().includes(q) || r.category.name.toLowerCase().includes(q));

  function remove(rule: AutoFileRuleRow, event: MouseEvent<HTMLButtonElement>) {
    // Not switched off while it saves, because the next one takes the focus. Only a second press on this one is ignored.
    if (removing.current.has(rule.id)) return;
    removing.current.add(rule.id);
    const row = event.currentTarget.closest('li');
    const next = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector('button');
    startTransition(async () => {
      try {
        const result = await deleteCategoryRule(rule.id);
        // An error here means it was gone already, so the row goes either way.
        if ('error' in result) notify.error(result.error);
        setRemoved((ids) => [...ids, rule.id]);
        requestAnimationFrame(() => {
          // Another row may have gone in the meantime.
          (next?.isConnected ? next : document.getElementById('rule-search') ?? document.getElementById('no-rules'))?.focus();
        });
      } catch {
        removing.current.delete(rule.id);
        notify.error('Could not remove that rule. Try again.');
      }
    });
  }

  return (
    <>
      <SettingsCard title={`${rules.length} rule${rules.length === 1 ? '' : 's'}`}>
        <SettingsField id="rule-search" label="Search rules" type="search" autoComplete="off" placeholder="Merchant or category" value={query} onChange={(e) => setQuery(e.target.value)} />
        <ul>
          {found.map((rule) => (
            <li key={rule.id} data-row className={SETTINGS_ROW}>
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-medium leading-5 [overflow-wrap:anywhere]">{rule.pattern}</span>
                <span className="tabular block text-[13px] leading-[18px] text-muted-foreground">{MATCH_LABEL[rule.match]}, {hitsLabel(rule).toLowerCase()}</span>
              </span>
              <span className="flex max-w-[40%] shrink-0 items-center gap-2 text-sm leading-5">
                <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: rule.category.color }} />
                <span className="truncate">{rule.category.name}</span>
              </span>
              <Button variant="ghost" size="icon" aria-label={`Remove rule ${rule.pattern}`} onClick={(event) => remove(rule, event)} className="-mr-3 text-muted-foreground">
                <X className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
        {found.length === 0 && <CardNote role="status">No rules match.</CardNote>}
      </SettingsCard>
      <SettingsCard><CardNote>{HOW_TO_ADD}</CardNote></SettingsCard>
    </>
  );
}
