// Insight probe: write one note against a live Ollama, with reasoning off and on,
// persist nothing, and write a side-by-side report. A note with a story takes three
// requests, one per card, and each is measured on its own.
//
// Why this exists. `INSIGHT_REQUEST.think` is false because a reasoning run on
// qwen3.5:4b once spent the whole token budget thinking and produced a blank
// note (v2.13.1). Whether reasoning *improves* a note, and whether it fits the
// hardware, was never measured — the earlier replay was ad hoc and its command
// was lost. This script is that measurement, committed so it can be re-run.
//
// It uses the exact production requests: `buildRequests()` for the prompts,
// `INSIGHT_REQUEST` for the options (only `think` varies between arms), and
// `finaliseNote()` for the defect and invented-figure counts. It never calls
// `generateAndSaveInsight` and never writes an `AiInsight` row.
//
// Why it is bundled instead of run with tsx. Every aggregation behind the prompt
// goes through `unstable_cache`, which throws outside a Next.js process.
// `pnpm insights:probe:build` bundles this file with esbuild and aliases
// `next/cache` to `scripts/stubs/next-cache.ts`, producing one self-contained
// `.cjs` that also runs inside the production image (Node 24, no tsx).
//
//   pnpm insights:probe [--to 2026-08-31] [--arms off,on,low,medium,high] [--runs 1]
//                       [--timeout 1800] [--num-ctx 4096] [--out DIR]
//                       [--ollama URL] [--model NAME] [--skip-warmup]
//                       [--abs-deltas] [--no-state-verdict] [--no-prior-openings] [--no-story]
//   pnpm insights:probe --dump prompt.json           build the prompt only
//   pnpm insights:probe --prompt prompt.json ...     replay it; no database
//
// Production recipe — Ollama is reachable only from the server, and the point is
// the real ledger, so the whole thing runs inside `pocketbook-web`:
//
//   pnpm insights:probe:build
//   scp .data/insight-probe/probe.cjs SERVER:/tmp/
//   docker exec pocketbook-web mkdir -p /app/.probe
//   docker cp /tmp/probe.cjs pocketbook-web:/app/.probe/probe.cjs
//   docker exec -d pocketbook-web sh -c 'node /app/.probe/probe.cjs --to 2026-08-31 \
//     --out /app/.probe/out > /app/.probe/probe.log 2>&1'
//   docker exec pocketbook-web tail -f /app/.probe/probe.log
//   docker cp pocketbook-web:/app/.probe/out ./insight-probe-2026-08
//   docker exec pocketbook-web rm -rf /app/.probe
//
// Arms map to the request's `think`: `off` → false, `on` → true, and `low` /
// `medium` / `high` → that level, for models whose template understands one.
//
// The bundle must sit under /app so `@prisma/client` resolves from the standalone
// node_modules. Run it detached: the thinking arm can take 20–30 minutes and an
// SSH drop must not kill it. Compose delivers PB_POSTGRES_USER / PASSWORD / DB
// into the container, and the script rebuilds PB_DATABASE_URL from them the way
// entrypoint.sh does; if the password is missing from the exec environment, wrap
// the command in `sh -c 'set -a; . /data/.env-cache; set +a; node ...'`. The
// Ollama URL and model come from the AppSettings row unless overridden.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import type { NoteDefects } from '../lib/insights/generation';
import type { PromptVariants } from '../lib/insights/prompt';
import type { OllamaGenerateStats, OllamaStreamChunk, OllamaThink } from '../lib/insights/ollama';

// Load .env.local then .env so PB_DATABASE_URL is available when run on a dev
// machine. Earlier files win; a real environment variable wins over both.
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
    // File absent — rely on the environment already set.
  }
}

// Inside the container PB_DATABASE_URL exists only in the entrypoint's shell;
// `docker exec` sees the compose variables it was built from instead.
if (!process.env.PB_DATABASE_URL) {
  const user = process.env.PB_POSTGRES_USER;
  const password = process.env.PB_POSTGRES_PASSWORD;
  const db = process.env.PB_POSTGRES_DB;
  if (user && password && db) {
    const host = process.env.PB_POSTGRES_HOST ?? 'pocketbook-db';
    process.env.PB_DATABASE_URL = `postgresql://${user}:${encodeURIComponent(password)}@${host}:5432/${db}`;
  }
}

const USAGE = `insight-thinking-probe — compare an insight note with reasoning off and on

  --to YYYY-MM-DD   last day covered (default: the end of the newest month with
                    transactions, or today inside it)
  --arms LIST       arms to run, in order, from off,on,low,medium,high (default: off,on)
  --runs N          samples per arm (default: 1)
  --timeout S       per-run budget in seconds (default: 1800, the cron budget)
  --num-ctx N       context window (default: INSIGHT_MODEL_OPTIONS.numCtx)
  --out DIR         report directory (default: .data/insight-probe/<day>-<stamp>)
  --ollama URL      override the stored Ollama URL
  --model NAME      override the stored model
  --skip-warmup     do not load the model with a one-token request first
  --dump FILE       write the prompts as JSON and exit
  --prompt FILE     replay dumped prompts instead of reading the database

Prompt variants (combine freely, and pair each with a control run):
  --abs-deltas         give every delta its absolute size, not only a percentage
  --no-state-verdict   restore the old net line that leaves the sign unstated
  --no-prior-openings  drop the do-not-repeat block of recent note openings
  --no-story           one request with the full data instead of one per card
`;

const { values: args } = parseArgs({
  options: {
    to: { type: 'string' },
    ollama: { type: 'string' },
    model: { type: 'string' },
    arms: { type: 'string', default: 'off,on' },
    runs: { type: 'string', default: '1' },
    timeout: { type: 'string', default: '1800' },
    'num-ctx': { type: 'string' },
    out: { type: 'string' },
    dump: { type: 'string' },
    prompt: { type: 'string' },
    'skip-warmup': { type: 'boolean', default: false },
    'abs-deltas': { type: 'boolean', default: false },
    'no-state-verdict': { type: 'boolean', default: false },
    'no-prior-openings': { type: 'boolean', default: false },
    'no-story': { type: 'boolean', default: false },
    help: { type: 'boolean', default: false },
  },
});

type Arm = 'off' | 'on' | 'low' | 'medium' | 'high';

const ARMS: readonly Arm[] = ['off', 'on', 'low', 'medium', 'high'];

const thinkOf = (arm: Arm): OllamaThink => (arm === 'off' ? false : arm === 'on' ? true : arm);

type PromptFile = {
  coversTo: string;
  anchor: string;
  system: string;
  /** In card order, with `SAID[i]` where card `i`'s finished text goes. One for a plain note. */
  prompts: string[];
  model?: string;
  ollamaUrl?: string;
  builtAt: string;
  /** Which prompt variants built this text. Absent on files dumped before they existed. */
  variants?: ProbeVariants;
};

type ProbeVariants = PromptVariants & { story: boolean };

/** Stand-ins for the cards before, filled in from each run's own answers. */
const SAID = ['{{first card}}', '{{second card}}'];

type NoteScore = {
  content: string;
  repaired: number;
  defects: NoteDefects;
  defectCount: number;
  /** Amounts and percentages in the note that the prompt's data does not contain. */
  invented: string[];
};

type RunResult = {
  arm: Arm;
  run: number;
  /** From 1. */
  card: number;
  status: 'ok' | 'timed out' | 'error';
  detail?: string;
  wallMs: number;
  firstThinkingMs?: number;
  firstResponseMs?: number;
  thinkingChars: number;
  responseChars: number;
  /** `<think>`/`</think>` tags left inline in the prose: reasoning Ollama did not split out. */
  inlineThinkTags: number;
  stats?: OllamaGenerateStats;
  note: NoteScore;
  thinking: string;
  response: string;
};

type Generate = (opts: {
  baseUrl: string;
  model: string;
  prompt: string;
  system?: string;
  think?: OllamaThink;
  options?: Record<string, number | undefined>;
  timeoutMs?: number;
}) => AsyncGenerator<OllamaStreamChunk>;

type Context = {
  baseUrl: string;
  model: string;
  promptFile: PromptFile;
  options: Record<string, number | undefined>;
  numCtx: number;
  timeoutMs: number;
  generate: Generate;
  finalise: (raw: string, anchor: string, prompt: string) => NoteScore;
};

type ReportHeader = {
  ollamaVersion: string;
  arms: Arm[];
  runs: number;
  warmup: string;
};

function positiveInt(raw: string | undefined, name: string, fallback: number): number {
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error(`--${name} must be a positive integer, got "${raw}"`);
  }
  return n;
}

function parseArms(raw: string | undefined): Arm[] {
  const arms = (raw ?? 'off,on')
    .split(',')
    .map((arm) => arm.trim())
    .filter(Boolean);
  if (arms.length === 0) throw new Error(`--arms needs at least one of ${ARMS.join(', ')}`);
  for (const arm of arms) {
    if (!(ARMS as readonly string[]).includes(arm)) {
      throw new Error(`--arms accepts ${ARMS.join(', ')}; got "${arm}"`);
    }
  }
  return arms as Arm[];
}

/** `default` or `abs-deltas + no-state-verdict`, for the console line and the report. */
function describeVariants(v: ProbeVariants | undefined): string {
  if (!v) return 'none recorded (file predates variants; old net wording)';
  const on = [
    v.absoluteDeltas ? 'abs-deltas' : null,
    v.stateVerdict === false ? 'no-state-verdict' : null,
    v.priorOpenings === false ? 'no-prior-openings' : null,
    v.story === false ? 'no-story' : null,
  ].filter(Boolean);
  return on.length ? on.join(' + ') : 'default';
}

const variantFlagsPassed = (a: typeof args): boolean =>
  Boolean(a['abs-deltas'] || a['no-state-verdict'] || a['no-prior-openings'] || a['no-story']);

const secs = (ms: number | undefined): string => (ms === undefined ? '–' : (ms / 1000).toFixed(1));
const num = (n: number | undefined): string => (n === undefined ? '–' : String(n));
const stamp = (): string => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

async function fetchVersion(baseUrl: string): Promise<string> {
  try {
    const res = await fetch(`${baseUrl}/api/version`, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return `HTTP ${res.status}`;
    const json = (await res.json()) as { version?: string };
    return json.version ? `v${json.version}` : 'unknown version';
  } catch {
    return 'version unavailable';
  }
}

async function buildPromptFile(toArg: string | undefined, variants: ProbeVariants): Promise<PromptFile> {
  const { prisma } = await import('../lib/prisma');
  const { getLatestTransactionMonth } = await import('../lib/aggregations');
  const { collectInsightSnapshot } = await import('../lib/insights/data');
  const { regenerateDay } = await import('../lib/insights/period');
  const { buildRequests } = await import('../lib/insights/prompt');
  const { pickStory } = await import('../lib/insights/story');
  const { todayIso } = await import('../lib/format');

  const settings = await prisma.appSettings.findUnique({ where: { id: 'singleton' } });
  const today = todayIso();
  const coversTo = toArg ?? regenerateDay((await getLatestTransactionMonth()) ?? today.slice(0, 7), today) ?? today;
  const snapshot = await collectInsightSnapshot(coversTo);
  const { system, requests } = buildRequests(snapshot, variants.story ? pickStory(snapshot) : null, variants);
  return {
    coversTo,
    anchor: snapshot.anchor,
    system,
    prompts: requests.map((request, i) => request(SAID.slice(0, i))),
    model: settings?.ollamaModel,
    ollamaUrl: settings?.ollamaUrl,
    builtAt: new Date().toISOString(),
    variants,
  };
}

async function warmUp(ctx: Context): Promise<string> {
  // Same numCtx as the real runs: a different context size makes Ollama reload
  // the model, which would hand the cold load to the first arm after all.
  console.log('warm-up: loading the model with a one-token request…');
  const started = performance.now();
  let loadMs: number | undefined;
  for await (const chunk of ctx.generate({
    baseUrl: ctx.baseUrl,
    model: ctx.model,
    prompt: 'OK',
    think: false,
    options: { ...ctx.options, numPredict: 1 },
    timeoutMs: ctx.timeoutMs,
  })) {
    if (chunk.done) {
      loadMs = chunk.stats?.loadMs;
      break;
    }
  }
  const summary = `done in ${secs(performance.now() - started)} s (model load ${secs(loadMs)} s)`;
  console.log(`warm-up: ${summary}`);
  return summary;
}

/** One request. `said` holds the finished texts of this run's earlier cards. */
async function runOne(ctx: Context, arm: Arm, run: number, card: number, said: string[]): Promise<RunResult> {
  const { system, prompts, anchor } = ctx.promptFile;
  const prompt = said.reduce((text, t, i) => text.replaceAll(SAID[i], () => t), prompts[card - 1]);
  let response = '';
  let thinking = '';
  let firstThinkingMs: number | undefined;
  let firstResponseMs: number | undefined;
  let stats: OllamaGenerateStats | undefined;
  let status: RunResult['status'] = 'ok';
  let detail: string | undefined;

  const started = performance.now();
  const elapsed = () => performance.now() - started;
  // A thinking run is otherwise silent for many minutes; say something every 30 s.
  const heartbeat = setInterval(() => {
    console.error(
      `  [${arm} #${run} card ${card}] ${secs(elapsed())} s · thinking ${thinking.length} chars · prose ${response.length} chars`,
    );
  }, 30_000);

  console.log(`run: think=${thinkOf(arm)} #${run} card ${card} started`);
  try {
    for await (const chunk of ctx.generate({
      baseUrl: ctx.baseUrl,
      model: ctx.model,
      system,
      prompt,
      think: thinkOf(arm),
      options: ctx.options,
      timeoutMs: ctx.timeoutMs,
    })) {
      if (chunk.thinking && firstThinkingMs === undefined) firstThinkingMs = elapsed();
      if (chunk.response && firstResponseMs === undefined) firstResponseMs = elapsed();
      thinking += chunk.thinking;
      response += chunk.response;
      if (chunk.done) {
        stats = chunk.stats;
        break;
      }
    }
  } catch (err) {
    const name = (err as { name?: string })?.name;
    if (name === 'TimeoutError' || name === 'AbortError') {
      status = 'timed out';
      detail = `after ${secs(ctx.timeoutMs)} s`;
    } else {
      status = 'error';
      detail = err instanceof Error ? err.message : String(err);
    }
  } finally {
    clearInterval(heartbeat);
  }

  return {
    arm,
    run,
    card,
    status,
    detail,
    wallMs: Math.round(elapsed()),
    firstThinkingMs: firstThinkingMs === undefined ? undefined : Math.round(firstThinkingMs),
    firstResponseMs: firstResponseMs === undefined ? undefined : Math.round(firstResponseMs),
    thinkingChars: thinking.length,
    responseChars: response.length,
    inlineThinkTags: (response.match(/<\/?think>/gi) ?? []).length,
    stats,
    note: ctx.finalise(response, anchor, prompt),
    thinking,
    response,
  };
}

function outcome(result: RunResult): string {
  if (result.status === 'ok') return 'ok';
  return `${result.status} ${result.detail ?? ''}`.trim();
}

function summaryLine(result: RunResult): string {
  const s = result.stats;
  return [
    `run: think=${thinkOf(result.arm)} #${result.run} card ${result.card} ${outcome(result)}`,
    `${secs(result.wallMs)} s`,
    `thinking ${result.thinkingChars} chars`,
    `note ${result.note.content.length} chars`,
    `tokens ${num(s?.promptTokens)}+${num(s?.outputTokens)}`,
    `repaired ${result.note.repaired}`,
    `defects ${result.note.defectCount}`,
    `invented ${result.note.invented.length}`,
  ].join(' · ');
}

function writeRunFiles(outDir: string, result: RunResult): void {
  const base = join(outDir, `${result.arm}-${result.run}-${result.card}`);
  const { thinking, response, note, ...metrics } = result;
  writeFileSync(`${base}.response.md`, `${note.content}\n`);
  writeFileSync(`${base}.thinking.md`, `${thinking}\n`);
  writeFileSync(
    `${base}.json`,
    JSON.stringify({ ...metrics, note: { ...note, content: undefined }, rawResponseChars: response.length }, null, 2),
  );
}

function writeReport(outDir: string, ctx: Context, header: ReportHeader, results: RunResult[]): void {
  const { promptFile } = ctx;
  const lines: string[] = [];
  lines.push(`# Insight thinking probe — ${promptFile.coversTo}`, '');
  lines.push(
    `- Model: \`${ctx.model}\` at ${ctx.baseUrl} (${header.ollamaVersion}) · Node ${process.version}`,
    `- Requests: ${promptFile.prompts.map((p) => p.length).join(' + ')} chars user, each with ${promptFile.system.length} chars system · anchor ${promptFile.anchor} · built ${promptFile.builtAt}`,
    `- Prompt variants: ${describeVariants(promptFile.variants)}`,
    `- Options: \`${JSON.stringify(ctx.options)}\` · timeout ${secs(ctx.timeoutMs)} s · arms ${header.arms.join(', ')} × ${header.runs}`,
    `- Warm-up: ${header.warmup}`,
    '',
    'The prompts were built once; only `think` and the text of the cards before differ between',
    'runs. They read renewals and prior-note openings as of today, so they are not byte-identical',
    'to what the scheduled note was given. A model that wrote several paragraphs for one card is',
    'shown as it answered; the app joins them.',
    '',
    '`prompt + output` counts reasoning tokens in the output. When it nears `numCtx`, Ollama',
    'drops the front of the window — the system rules — and a worse note is a context',
    'overflow, not a verdict on reasoning. Rerun that arm with `--num-ctx 8192` to separate the two.',
    '',
    '| arm | run | card | outcome | wall s | first thinking s | first prose s | thinking chars | note chars | prompt tokens | output tokens | prompt + output / numCtx | tok/s | load s | done reason | repaired | defects spelled / foreign / renamed | invented figures |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  );
  for (const r of results) {
    const s = r.stats ?? {};
    const total =
      s.promptTokens !== undefined && s.outputTokens !== undefined
        ? `${s.promptTokens + s.outputTokens} / ${ctx.numCtx}`
        : '–';
    const tokPerSec = s.outputTokens && s.evalMs ? (s.outputTokens / (s.evalMs / 1000)).toFixed(1) : '–';
    const d = r.note.defects;
    lines.push(
      `| ${r.arm} | ${r.run} | ${r.card} | ${outcome(r)} | ${secs(r.wallMs)} | ${secs(r.firstThinkingMs)} | ${secs(r.firstResponseMs)} | ${r.thinkingChars} | ${r.note.content.length} | ${num(s.promptTokens)} | ${num(s.outputTokens)} | ${total} | ${tokPerSec} | ${secs(s.loadMs)} | ${s.doneReason ?? '–'} | ${r.note.repaired} | ${d.spelledNumbers} / ${d.foreignCurrency} / ${d.renamedCurrency} | ${r.note.invented.length} |`,
    );
  }
  lines.push('');

  for (const r of results) {
    lines.push(`## think=${thinkOf(r.arm)} · run ${r.run} · card ${r.card} — ${outcome(r)} in ${secs(r.wallMs)} s`, '');
    if (r.inlineThinkTags > 0) {
      lines.push(`> ${r.inlineThinkTags} \`<think>\` tag(s) arrived inline in the prose; this Ollama did not split reasoning into its own field. The note below has them stripped.`, '');
    }
    lines.push(r.note.content.length > 0 ? r.note.content : '_(no prose)_', '');
    if (r.note.invented.length > 0) {
      lines.push(`> **Invented figures (${r.note.invented.length}):** ${r.note.invented.map((f) => `\`${f}\``).join(', ')} — not in the prompt's data.`, '');
    }
    if (r.thinking.length > 0) {
      lines.push('<details>', `<summary>Reasoning (${r.thinking.length} chars)</summary>`, '', '```text', r.thinking, '```', '', '</details>', '');
    }
  }

  writeFileSync(join(outDir, 'report.md'), `${lines.join('\n')}\n`);
}

async function main(): Promise<void> {
  if (args.help) {
    console.log(USAGE);
    return;
  }
  const arms = parseArms(args.arms);
  const runs = positiveInt(args.runs, 'runs', 1);
  const timeoutMs = positiveInt(args.timeout, 'timeout', 1800) * 1000;
  if (args.to && (!/^\d{4}-\d{2}-\d{2}$/.test(args.to) || Number.isNaN(Date.parse(args.to)))) {
    throw new Error(`--to must be YYYY-MM-DD, got "${args.to}"`);
  }

  const variants: ProbeVariants = {
    absoluteDeltas: args['abs-deltas'],
    stateVerdict: !args['no-state-verdict'],
    priorOpenings: !args['no-prior-openings'],
    story: !args['no-story'],
  };

  let prisma: { $disconnect(): Promise<void> } | undefined;
  try {
    let promptFile: PromptFile;
    if (args.prompt) {
      // Replay touches no database. Under NODE_ENV=production `lib/prisma`
      // connects on import unless this build-phase guard is set, and inside the
      // container there may be no PB_DATABASE_URL to connect with.
      process.env.NEXT_PHASE = 'phase-production-build';
      promptFile = JSON.parse(readFileSync(resolve(args.prompt), 'utf-8')) as PromptFile;
      console.log(`prompt: replaying ${args.prompt} (${promptFile.coversTo}, built ${promptFile.builtAt})`);
      console.log(`         variants ${describeVariants(promptFile.variants)} — as dumped`);
      if (variantFlagsPassed(args)) {
        console.log('         note: variant flags are ignored on replay; the text is already built');
      }
    } else {
      prisma = (await import('../lib/prisma')).prisma;
      promptFile = await buildPromptFile(args.to, variants);
      console.log(`prompt: ${promptFile.prompts.length} request(s) built up to ${promptFile.coversTo} from the database (${promptFile.prompts.map((p) => p.length).join(' + ')} chars, system ${promptFile.system.length})`);
      console.log(`         variants ${describeVariants(variants)}`);
    }

    if (args.dump) {
      const target = resolve(args.dump);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, JSON.stringify(promptFile, null, 2));
      console.log(`wrote ${target}`);
      return;
    }

    const baseUrl =
      args.ollama ?? promptFile.ollamaUrl ?? process.env.OLLAMA_BASE_URL ?? process.env.PB_OLLAMA_BASE_URL;
    const model = args.model ?? promptFile.model;
    if (!baseUrl) throw new Error('No Ollama URL: pass --ollama, or run against a database with an AppSettings row');
    if (!model) throw new Error('No model: pass --model, or run against a database with an AppSettings row');

    const { INSIGHT_MODEL_OPTIONS, finaliseNote } = await import('../lib/insights/generation');
    const { streamGenerate } = await import('../lib/insights/ollama');
    const numCtx = positiveInt(args['num-ctx'], 'num-ctx', INSIGHT_MODEL_OPTIONS.numCtx ?? 4096);
    const ctx: Context = {
      baseUrl,
      model,
      promptFile,
      options: { ...INSIGHT_MODEL_OPTIONS, numCtx },
      numCtx,
      timeoutMs,
      generate: streamGenerate,
      finalise: finaliseNote,
    };

    const outDir = resolve(args.out ?? join('.data', 'insight-probe', `${promptFile.coversTo}-${stamp()}`));
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'prompt.json'), JSON.stringify(promptFile, null, 2));

    const ollamaVersion = await fetchVersion(baseUrl);
    console.log(`ollama: ${baseUrl} (${ollamaVersion}) · model ${model} · numCtx ${numCtx} · timeout ${secs(timeoutMs)} s`);
    console.log(`plan: arms ${arms.join(', ')} × ${runs} run(s) · report → ${outDir}`);

    const header: ReportHeader = {
      ollamaVersion,
      arms,
      runs,
      warmup: args['skip-warmup'] ? 'skipped' : await warmUp(ctx),
    };

    const results: RunResult[] = [];
    for (const arm of arms) {
      for (let run = 1; run <= runs; run++) {
        const said: string[] = [];
        for (let card = 1; card <= promptFile.prompts.length; card++) {
          const result = await runOne(ctx, arm, run, card, said);
          said.push(result.note.content);
          results.push(result);
          // Written after every request, so a failure later leaves what already finished.
          writeRunFiles(outDir, result);
          writeReport(outDir, ctx, header, results);
          console.log(summaryLine(result));
        }
      }
    }

    if (results.some((r) => r.status === 'error')) process.exitCode = 1;
    console.log(`report: ${join(outDir, 'report.md')}`);
  } finally {
    // The pg pool would otherwise keep the process alive after the last run.
    await prisma?.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack ?? err.message : String(err));
  process.exit(1);
});
