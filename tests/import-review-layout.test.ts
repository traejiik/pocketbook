import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const source = (name: string) => readFileSync(`components/import/${name}.tsx`, 'utf8')
const sheet = source('ImportReviewSheet')

describe('import reviews', () => {
  it.each(['TransactionImportReview', 'RecurringImportReview'])('%s only supplies what differs', (name) => {
    expect(source(name)).toContain('<ImportReviewSheet')
    expect(source(name)).toContain('useImportReview({')
    expect(source(name)).not.toMatch(/Cancel|<SheetContent|<ul/)
  })

  it('the sheet has no Cancel, and a height of its own but no width', () => {
    expect(sheet).not.toMatch(/>\s*Cancel/)
    expect(sheet).toContain('className="data-[side=bottom]:h-[86dvh]"')
    expect(sheet).not.toMatch(/data-\[side=\w+\]:(w|max-w)-/)
  })

  it('nothing can be changed or closed while it imports', () => {
    expect(sheet).toContain('busy: review.busy')
    expect(sheet).toContain('inert={review.busy}')
  })

  it('says once, above the list, that an unknown recurring rule is not linked', () => {
    expect(source('TransactionImportReview')).toContain('Those transactions import without a link.')
  })
})
