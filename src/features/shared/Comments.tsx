import { useState } from 'react'
import { MessageSquare } from 'lucide-react'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import type { CommentEntity } from '@/domain/types'
import { relativeTime } from '@/domain/format'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Field'
import { EmptyState } from '@/components/ui/States'
import { useToast } from '@/components/ui/Toast'

export function Comments({ entityType, entityId, businessId }: { entityType: CommentEntity; entityId: string; businessId: string }) {
  const repo = useRepository()
  const toast = useToast()
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const comments = useAsync(() => repo.listComments(entityType, entityId), [entityType, entityId])

  const send = async () => {
    if (!body.trim()) return
    setBusy(true)
    try {
      await repo.createComment({ entityType, entityId, businessId, body: body.trim() })
      setBody('')
      comments.reload()
      toast.success('Message sent')
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not send the message.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <h4 className="flex items-center gap-1.5 text-meta font-medium text-ink">
        <MessageSquare size={15} aria-hidden /> Discussion
      </h4>
      {comments.loading ? (
        <p className="text-meta text-muted">Loading discussion…</p>
      ) : (comments.data?.length ?? 0) === 0 ? (
        <EmptyState title="No messages yet" description="Ask a question or add context for the consultant." />
      ) : (
        <ul className="flex flex-col gap-3">
          {comments.data?.map((comment) => (
            <li key={comment.id} className="rounded-card border border-line bg-canvas/60 px-3 py-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-meta font-medium text-ink">
                  {comment.authorName}
                  <span className="ml-1.5 text-micro font-normal text-muted">
                    {comment.authorRole === 'admin' ? 'Consultant' : 'Client'}
                  </span>
                </span>
                <span className="text-micro text-muted">{relativeTime(comment.createdAt)}</span>
              </div>
              <p className="mt-1 whitespace-pre-line text-meta text-ink/90">{comment.body}</p>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-2">
        <Textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Write a message"
          aria-label="Write a message"
          className="min-h-20"
        />
        <div className="flex justify-end">
          <Button size="sm" onClick={() => void send()} loading={busy} disabled={!body.trim()}>
            Send
          </Button>
        </div>
      </div>
    </div>
  )
}
