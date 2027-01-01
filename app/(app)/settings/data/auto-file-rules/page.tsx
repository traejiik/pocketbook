export const dynamic = 'force-dynamic'

import { prisma } from '@/lib/prisma';
import { AutoFileRulesSettings } from '../../AutoFileRulesSettings';

export default async function AutoFileRulesPage() {
  const rules = await prisma.categoryRule.findMany({
    orderBy: [{ category: { name: 'asc' } }, { pattern: 'asc' }],
    select: {
      id: true, pattern: true, match: true, hitCount: true, lastMatchedAt: true,
      category: { select: { name: true, color: true } },
    },
  });
  return <AutoFileRulesSettings rules={rules.map((r) => ({ ...r, lastMatchedAt: r.lastMatchedAt?.toISOString() ?? null }))} />;
}
