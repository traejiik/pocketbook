'use client';

import { useMemo, useState, useTransition } from 'react';
import { Search, Wand2, X } from 'lucide-react';
import { toast } from 'sonner';
import { deleteCategoryRule } from '@/server-actions/category-rules';
import { Input } from '@/components/ui/input';
import { MATCH_LABEL, hitsLabel, type AutoFileRule } from '@/components/categories/AutoFileRules';

export type AutoFileRuleRow = AutoFileRule & { category: { name: string; color: string } };

/**
 * Every auto-file rule in one place, for cleanup (plan 03). Rules are added from
 * a category's edit form or remembered during a CSV import; this list only
 * searches and removes.
 */
export function AutoFileRulesSettings({ rules: serverRules }: { rules: AutoFileRuleRow[] }) {
  // The list follows the server: an import on this same page adds rules and
  // revalidates. Only removals are held locally, until the refresh arrives.
  const [removed, setRemoved] = useState<ReadonlySet<string>>(() => new Set());
  const rules = useMemo(() => serverRules.filter((r) => !removed.has(r.id)), [serverRules, removed]);
  const [query, setQuery] = useState('');
  const [isPending, startTransition] = useTransition();

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rules;
    return rules.filter((r) => r.pattern.includes(q) || r.category.name.toLowerCase().includes(q));
  }, [rules, query]);

  function remove(rule: AutoFileRuleRow) {
    startTransition(async () => {
      const result = await deleteCategoryRule(rule.id);
      if ('error' in result) toast.error(result.error);
      setRemoved((ids) => new Set(ids).add(rule.id));
    });
  }

  return (
    <section id="auto-file">
      <div className="flex items-center gap-2 mb-3">
        <Wand2 className="w-4 h-4 text-muted-foreground" />
        <h2 className="text-[14px] font-semibold tracking-tight">Auto-file rules</h2>
        <span className="mono text-[11px] text-muted-foreground tabular">{rules.length}</span>
      </div>
      <div className="calm-card p-6 space-y-4">
        <p className="text-[11.5px] text-muted-foreground">
          Imported transactions with no category are filed by these rules. Add rules from a category&apos;s edit form, or
          tick Remember while reviewing an import.
        </p>
        {rules.length === 0 ? (
          <p className="text-[12.5px] text-muted-foreground">No rules yet.</p>
        ) : (
          <>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" aria-hidden />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search merchants or categories"
                aria-label="Search auto-file rules"
                className="pl-9 h-11 md:h-10 min-[1025px]:h-9"
              />
            </div>
            <ul className="rounded-[10px] border border-border/60 divide-y divide-border/40">
              {visible.map((rule) => (
                <li key={rule.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 pl-3 pr-1 min-h-12">
                  <div className="min-w-0 text-[12.5px]">
                    <div className="truncate">
                      <span className="text-muted-foreground">{MATCH_LABEL[rule.match]} </span>
                      <span className="mono">{rule.pattern}</span>
                      <span className="text-muted-foreground"> → </span>
                      <span className="inline-flex items-center gap-1.5 align-middle">
                        <span className="size-2 rounded-full shrink-0" style={{ background: rule.category.color }} aria-hidden />
                        {rule.category.name}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted-foreground tabular">{hitsLabel(rule)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(rule)}
                    disabled={isPending}
                    aria-label={`Remove rule ${rule.pattern} → ${rule.category.name}`}
                    className="grid place-items-center size-10 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
              {visible.length === 0 && (
                <li className="px-3 py-3 text-[12.5px] text-muted-foreground">No rules match “{query}”.</li>
              )}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
