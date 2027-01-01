import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { DEFAULT_FX_RATES } from './bootstrap-state';

// Load .env.local then .env so PB_DATABASE_URL is available when
// run via tsx directly. `.env` matters because that is where PB_DATABASE_URL
// actually lives (see .env.example); reading only .env.local made `pnpm db:seed`
// fail locally for anyone who never created that optional override file.
// Earlier files win, and real environment variables win over both.
for (const file of ['.env.local', '.env']) {
  try {
    const contents = readFileSync(resolve(process.cwd(), file), 'utf-8');
    for (const line of contents.split('\n')) {
      const eq = line.indexOf('=');
      if (eq > 0 && !line.startsWith('#')) {
        const k = line.slice(0, eq).trim();
        const v = line.slice(eq + 1).trim();
        if (k && !(k in process.env)) process.env[k] = v;
      }
    }
  } catch {
    // File may not exist — rely on the environment already set.
  }
}

const connectionString = process.env.PB_DATABASE_URL;
if (!connectionString) {
  throw new Error('PB_DATABASE_URL must be set to run the seed script');
}
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function main() {
  console.log('Seeding database…');

  const existingSettings = await prisma.appSettings.findUnique({ where: { id: 'singleton' }, select: { id: true } });
  if (!existingSettings) {
    // ── Exchange rates ──────────────────────────────────────────────────────
    // On a first start only: a pair missing later was removed in Settings. Before the
    // settings row, which marks the start as done, so one cut short here runs again.
    for (const fx of DEFAULT_FX_RATES) {
      await prisma.exchangeRate.upsert({
        where: { fromCurrency_toCurrency: { fromCurrency: fx.fromCurrency, toCurrency: fx.toCurrency } },
        update: {},
        create: fx,
      });
    }
    console.log('  ✓ Seeded default FX rates.');

    // ── AppSettings ─────────────────────────────────────────────────────────
    await prisma.appSettings.create({
      data: {
        id: 'singleton',
        anchorCurrency: 'HUF',
        ollamaUrl: process.env.OLLAMA_BASE_URL ?? 'http://ollama:11434',
        ollamaModel: 'llama3.1:8b',
        fxAutoSync: true,
        autoInsightsMonthly: true,
      },
    });
    console.log('  ✓ AppSettings: singleton');
  } else {
    console.log('  Kept the existing settings and exchange rates.');
  }

  // ── Savings category ──────────────────────────────────────────────────────
  const existingSavingsCat = await prisma.category.findFirst({ where: { kind: 'SAVINGS' } })
  if (!existingSavingsCat) {
    await prisma.category.create({ data: { name: 'Savings', color: '#10b981', kind: 'SAVINGS' } })
    console.log('  ✓ Seeded Savings category')
  } else {
    console.log('  Skipped Savings category — already exists.')
  }

  // Run CSV importer if /seed/transactions.csv exists
  const csvPath = resolve(process.cwd(), 'seed', 'transactions.csv');
  if (existsSync(csvPath)) {
    console.log('  Running CSV importer…');
    // Imported lazily: the importer pulls in the app's shared `lib/prisma` client,
    // which connects eagerly in production. Loading it only when a CSV is present
    // and disconnecting it afterwards keeps the seed from holding a second pool
    // open (and the process alive) on every normal boot.
    const [{ importTransactions }, { prisma: appPrisma }] = await Promise.all([
      import('../lib/import/transactions'),
      import('../lib/prisma'),
    ]);
    try {
      const csv = readFileSync(csvPath, 'utf-8');
      const { imported, skipped, errors } = await importTransactions(csv);
      console.log(`  CSV import: ${imported} inserted, ${skipped} skipped.`);
      if (errors.length > 0) errors.forEach(e => console.warn('  ', e));
    } finally {
      await appPrisma.$disconnect();
    }
  }

  console.log('Seed complete.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
