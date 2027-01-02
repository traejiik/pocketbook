'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CsvImportRow } from '@/components/import/CsvImportRow';
import { RecurringImportReview } from '@/components/import/RecurringImportReview';
import { TransactionImportReview } from '@/components/import/TransactionImportReview';
import { ActionRow, InfoRow, LinkRow, SettingsCard } from '@/components/settings/rows';
import { QuestionCard } from '@/components/ui/question-panel';
import { downloadCsv } from '@/lib/download-csv';
import type { BackupStatus } from '@/lib/operations/backup';
import { plural } from '@/lib/format';
import { clearBell, notify } from '@/lib/ui-notify';
import { exportRecurringCsv } from '@/server-actions/export';
import { previewTransactionImport, previewRecurringImport, type TransactionImportPreview, type RecurringImportPreview } from '@/server-actions/import';
import { clearAllData } from '@/server-actions/settings';
import { BackupSettings } from './BackupSettings';

interface DataSettingsProps {
  backupStatus: BackupStatus | null;
  nextBackupRun: string;
  dbSize: string;
  /** How many auto-file rules there are. */
  ruleCount: number;
}

export function DataSettings({ backupStatus, nextBackupRun, dbSize, ruleCount }: DataSettingsProps) {
  const [asking, setAsking] = useState(false);
  const [exporting, startExport] = useTransition();
  const [clearing, startClear] = useTransition();
  const router = useRouter();

  const exportRules = () => startExport(async () => {
    try {
      const { filename, csv, count } = await exportRecurringCsv();
      downloadCsv(filename, csv);
      notify.success(`Exported ${plural(count, 'recurring rule')}`);
    } catch {
      notify.error('Recurring rules not exported', { detail: 'Try again.' });
    }
  });

  const clear = () => startClear(async () => {
    try {
      await clearAllData();
      clearBell();
      notify.success('All data cleared');
      setAsking(false);
      router.refresh();
    } catch {
      notify.error('Data not cleared', { detail: 'Nothing was deleted. Try again.' });
    }
  });

  return (
    <>
      <BackupSettings status={backupStatus} nextRun={nextBackupRun} dim={asking} />

      <SettingsCard title="Import" dim={asking}>
        <CsvImportRow<Extract<TransactionImportPreview, { ok: true }>>
          id="import-transactions"
          title="Transactions"
          sub="You review it before it saves"
          fileLabel="Transactions CSV"
          noun="transaction"
          hint={<>Columns: <span className="mono">date, description, amount, currency, type, category</span> (name) or <span className="mono">category_id</span>, optional <span className="mono">recurring_rule_name</span> and <span className="mono">note</span>. You review every row before anything is saved; an export from the Transactions page re-imports as duplicates.</>}
          preview={previewTransactionImport}
          renderReview={(p, { open, onOpenChange, done }) => (
            <TransactionImportReview
              open={open}
              onOpenChange={onOpenChange}
              filename={p.filename}
              rows={p.rows}
              categories={p.categories}
              onImported={done}
            />
          )}
        />
        <CsvImportRow<Extract<RecurringImportPreview, { ok: true }>>
          id="import-recurring"
          title="Recurring rules"
          sub="From a recurring export"
          fileLabel="Recurring rules CSV"
          noun="rule"
          hint={<>Required columns are <span className="mono">name, amount, currency, cycle, next_due, kind</span>. Use the recurring CSV export as a template for interval, billing day, category, and installment fields. The review shows any past charges each rule will log.</>}
          preview={previewRecurringImport}
          renderReview={(p, { open, onOpenChange, done }) => (
            <RecurringImportReview
              open={open}
              onOpenChange={onOpenChange}
              filename={p.filename}
              rows={p.rows}
              categories={p.categories}
              onImported={done}
            />
          )}
        />
        <LinkRow href="/settings/data/auto-file-rules" label="Auto-file rules" sub="File imports with no category" value={ruleCount} />
      </SettingsCard>

      <SettingsCard title="Export" dim={asking}>
        <ActionRow id="export-recurring" label="Recurring rules" sub="As a CSV file" action="Download" pending={exporting} onPress={exportRules} />
        <InfoRow label="Database size" value={dbSize} />
      </SettingsCard>

      {asking ? (
        <QuestionCard
          title="Clear all data?"
          description="This deletes every transaction, recurring rule, category, insight and notification, and your auto-file rules. Your profile and settings stay. This cannot be undone."
          confirmLabel="Clear"
          pending={clearing}
          returnTo="clear-data"
          onKeep={() => setAsking(false)}
          onConfirm={clear}
        />
      ) : (
        <SettingsCard className="ring-1 ring-destructive/60">
          <ActionRow id="clear-data" tone="danger" label="Clear all data" sub="Your profile and settings stay" action="Clear" onPress={() => setAsking(true)} />
        </SettingsCard>
      )}
    </>
  );
}
