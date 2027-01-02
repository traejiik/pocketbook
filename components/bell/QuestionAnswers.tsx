'use client'

import { useState } from 'react'
import { useNotifications } from '@/components/providers/notifications-context'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { cn } from '@/lib/utils'

/** The two answers to a question, on its toast or its row. What went wrong shows with them, and both stay. */
export function QuestionAnswers({ id, from, className }: { id: string; from: 'toast' | 'panel'; className?: string }) {
  const { answer } = useNotifications()
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function choose(remember: boolean) {
    if (pending) return
    setPending(true)
    setProblem(null)
    setProblem(await answer(id, remember, from))
    setPending(false)
  }

  return (
    <div className={cn('basis-full', className)}>
      <FormError className="mb-2">{problem}</FormError>
      {/* Not switched off while it saves: a button that goes off loses the focus. */}
      <div className="grid grid-cols-2 gap-2" aria-busy={pending}>
        <Button type="button" variant="secondary" className="bg-question-button hover:bg-foreground/15" onClick={() => choose(false)}>Not now</Button>
        <Button type="button" onClick={() => choose(true)}>Remember</Button>
      </div>
    </div>
  )
}
