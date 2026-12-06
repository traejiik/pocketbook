// GET /api/v1/categories?type=EXPENSE|INCOME: the manual "Log expense"
// shortcut's category picker (plan 07). Token-authenticated, read-only.

import { prisma } from '@/lib/prisma'
import { requireApiToken } from '@/lib/api/token'
import { kindForType } from '@/lib/transactions/type'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const auth = await requireApiToken(req, 'categories:read')
  if (auth instanceof Response) return auth

  const type = new URL(req.url).searchParams.get('type')?.toUpperCase() ?? 'EXPENSE'
  if (type !== 'EXPENSE' && type !== 'INCOME') {
    return Response.json({ error: 'Type must be EXPENSE or INCOME' }, { status: 422 })
  }
  const categories = await prisma.category.findMany({
    where: { kind: kindForType(type) },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  })
  return Response.json({ categories })
}
