// GROMETRIX reading worker.
//
// The scan function holds a scan when the free models are out of quota for the
// day, and the app puts that scan in reading_queue. This worker drains the queue:
// it re-runs the same scan and writes the finished reading onto the scan the
// consultant already made, so the client link never changes.
//
// Woken by the deploy workflow every ten minutes; safe to call by hand. It never
// invents a reading: if the models are still out of quota the row goes back with a
// later time, and after six tries it is marked failed with the reason.

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '')
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const ANON_KEY = (Deno.env.get('SUPABASE_ANON_KEY') ?? '').replace(/\s+/g, '')

const MAX_ATTEMPTS = 6
const RETRY_MINUTES = 20

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  })
}

function rest(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  })
}

interface QueueRow {
  scan_id: string
  url: string
  attempts: number
}

Deno.serve(async (request: Request) => {
  if (!SUPABASE_URL || !SERVICE_KEY) return json({ error: 'the worker has no project credentials' }, 500)

  const url = new URL(request.url)
  const limit = Math.min(Number(url.searchParams.get('limit') ?? '3') || 3, 5)
  const now = new Date().toISOString()

  const due = await rest(
    `reading_queue?state=eq.pending&next_attempt_at=lte.${encodeURIComponent(now)}&order=next_attempt_at.asc&limit=${limit}&select=scan_id,url,attempts`,
  )
  if (!due.ok) {
    return json({ error: 'could not read the queue', status: due.status, body: (await due.text()).slice(0, 300) }, 500)
  }
  const rows = (await due.json()) as QueueRow[]
  const results: { scan_id: string; url: string; outcome: string; note?: string }[] = []

  for (const row of rows) {
    // Claim it: only one worker gets the row, even if two wake at once.
    const claim = await rest(`reading_queue?scan_id=eq.${row.scan_id}&state=eq.pending`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ state: 'running' }),
    })
    const claimed = claim.ok ? ((await claim.json()) as unknown[]) : []
    if (claimed.length === 0) {
      results.push({ scan_id: row.scan_id, url: row.url, outcome: 'skipped', note: 'another worker took it' })
      continue
    }

    let report: Record<string, unknown> | null = null
    let used = false
    let note = ''
    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/scan-site`, {
        method: 'POST',
        headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: row.url }),
      })
      if (!response.ok) note = `the scan answered ${response.status}`
      else {
        report = (await response.json()) as Record<string, unknown>
        used = Boolean((report.model as { used?: boolean } | undefined)?.used)
        if (!used) note = 'the reading did not land'
      }
    } catch (cause) {
      note = cause instanceof Error ? cause.message : 'the scan call failed'
    }

    if (used && report) {
      const written = await rest(`site_scans?id=eq.${row.scan_id}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ report }),
      })
      const count = written.ok ? ((await written.json()) as unknown[]).length : 0
      await rest(`reading_queue?scan_id=eq.${row.scan_id}`, {
        method: 'PATCH',
        body: JSON.stringify({ state: 'done', last_note: count ? null : 'the scan was not found to update' }),
      })
      results.push({ scan_id: row.scan_id, url: row.url, outcome: count ? 'done' : 'done_unattached' })
      continue
    }

    const attempts = (row.attempts ?? 0) + 1
    const failed = attempts >= MAX_ATTEMPTS
    await rest(`reading_queue?scan_id=eq.${row.scan_id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        state: failed ? 'failed' : 'pending',
        attempts,
        next_attempt_at: new Date(Date.now() + RETRY_MINUTES * 60_000).toISOString(),
        last_note: note.slice(0, 300),
      }),
    })
    results.push({ scan_id: row.scan_id, url: row.url, outcome: failed ? 'failed' : 'requeued', note })
  }

  return json({ drained: results.length, results })
})
