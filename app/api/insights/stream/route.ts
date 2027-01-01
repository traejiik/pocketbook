import { auth } from '@/lib/auth';
import type { InsightFacts } from '@/lib/insights/facts';
import { prepareInsight, saveInsight, writeNote, type NoteEvent } from '@/lib/insights/generation';
import { regenerateDay } from '@/lib/insights/period';
import { todayIso } from '@/lib/format';
import { logger } from '@/lib/logger';
import { prisma } from '@/lib/prisma';

const log = logger('insights');

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** What the page receives, in this order. `card` and `delta` repeat. */
export type StreamEvent =
  | { start: { coversTo: string; facts: InsightFacts | null } }
  | NoteEvent
  | { saved: { id: string; content: string } }
  | { error: string };

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    log.warn('insight stream refused', { reason: 'unauthorised' });
    return new Response('Unauthorised', { status: 401 });
  }

  // `?month=YYYY-MM`: the whole of a past month, or this month up to today. Today is
  // the server's calendar day, not the UTC one (AGENTS.md §13).
  const today = todayIso();
  const coversTo = regenerateDay(new URL(req.url).searchParams.get('month') ?? today.slice(0, 7), today);
  if (!coversTo) {
    log.warn('insight stream refused', { reason: 'not a month that has started' });
    return new Response('Not a month that has started', { status: 400 });
  }

  const settings = await prisma.appSettings.findUnique({ where: { id: 'singleton' } });
  if (!settings) {
    log.error('insight stream refused', { reason: 'settings row missing' });
    return new Response('Settings not found', { status: 500 });
  }

  const note = await prepareInsight(coversTo);
  const timer = log.start('insight generation', { coversTo, model: settings.ollamaModel, source: 'on-demand' });
  const encoder = new TextEncoder();
  let listening = true;

  const stream = new ReadableStream({
    async start(controller) {
      // Once the reader is gone, every enqueue throws. Leaving the page or locking a
      // phone used to lose the note that way, so from then on it is written unheard.
      const send = (event: StreamEvent) => {
        if (!listening) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          listening = false;
        }
      };

      try {
        send({ start: { coversTo, facts: note.facts } });
        const texts = await writeNote(note, settings, send);
        // `content` is what was saved. It differs from the streamed words where
        // grouping was repaired, so the page swaps it in for its live copy.
        const saved = await saveInsight(note, texts, settings.ollamaModel);
        timer.ok({ id: saved.id, chars: saved.content.length, cards: texts.length, heard: listening });
        send({ saved });
      } catch (err) {
        timer.fail(err);
        send({ error: err instanceof Error ? err.message : String(err) });
      } finally {
        if (listening) controller.close();
      }
    },
    cancel() {
      listening = false;
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
