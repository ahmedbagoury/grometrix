// GROMETRIX audit analysis edge function (Phase 1 skeleton).
//
// Deploy with: supabase functions deploy analyze-audit
// The model call lives here, never in the browser bundle, so no API key is ever
// shipped to the frontend. This skeleton makes no model call and holds no key:
// until ANALYSIS_MODEL_URL and ANALYSIS_MODEL_KEY are set as function secrets it
// answers 501 with a clear message, and the app falls back to manual analysis.
//
// Contract: POST { business, categories, notes, documents } and return
// { findings: Finding[] }. Every finding must carry an evidence source; the
// client validates the response again and nothing is stored without review.

interface AnalysisRequest {
  business?: Record<string, string>
  categories?: string[]
  notes?: string
  documents?: { filename?: string; category?: string; note?: string }[]
}

const CATEGORIES = [
  'brand',
  'digital_ux',
  'marketing',
  'sales_growth',
  'finance',
  'operations',
  'market_competitor',
]
const EVIDENCE_SOURCES = ['verified', 'client_provided', 'assumption', 'missing']
const PRIORITIES = ['critical', 'high', 'medium', 'low']
const EFFORTS = ['low', 'medium', 'high']

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

/** Drops anything that does not match the finding contract, and says why. */
function sanitise(raw: unknown): { findings: unknown[]; rejected: { index: number; reason: string }[] } {
  const rejected: { index: number; reason: string }[] = []
  const list = Array.isArray((raw as { findings?: unknown[] })?.findings) ? (raw as { findings: unknown[] }).findings : []
  const findings: unknown[] = []
  list.forEach((item, index) => {
    const finding = item as Record<string, unknown>
    const text = (key: string) => (typeof finding[key] === 'string' ? (finding[key] as string).trim() : '')
    if (!text('title')) return rejected.push({ index, reason: 'missing title' })
    if (!CATEGORIES.includes(text('category'))) return rejected.push({ index, reason: 'unknown category' })
    if (!EVIDENCE_SOURCES.includes(text('evidenceSource'))) return rejected.push({ index, reason: 'unknown evidence source' })
    if (text('evidenceSource') !== 'missing' && !text('evidence')) {
      return rejected.push({ index, reason: 'evidence required unless the source is missing information' })
    }
    if (!text('problem') || !text('impact') || !text('recommendation')) {
      return rejected.push({ index, reason: 'problem, impact and recommendation are required' })
    }
    if (!PRIORITIES.includes(text('priority'))) return rejected.push({ index, reason: 'unknown priority' })
    if (!EFFORTS.includes(text('effort'))) return rejected.push({ index, reason: 'unknown effort' })
    findings.push({
      title: text('title'),
      category: text('category'),
      problem: text('problem'),
      evidence: text('evidence'),
      evidenceSource: text('evidenceSource'),
      evidenceReference: text('evidenceReference'),
      impact: text('impact'),
      recommendation: text('recommendation'),
      priority: text('priority'),
      effort: text('effort'),
      expectedImpact: text('expectedImpact'),
      service: text('service'),
    })
  })
  return { findings, rejected }
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405)

  let body: AnalysisRequest
  try {
    body = (await request.json()) as AnalysisRequest
  } catch {
    return json({ error: 'Body must be JSON.' }, 400)
  }
  if (!body.business || typeof body.business !== 'object') {
    return json({ error: 'A business object is required.' }, 400)
  }

  const modelUrl = Deno.env.get('ANALYSIS_MODEL_URL')
  const modelKey = Deno.env.get('ANALYSIS_MODEL_KEY')
  if (!modelUrl || !modelKey) {
    return json(
      {
        error:
          'Analysis is not configured. Set the ANALYSIS_MODEL_URL and ANALYSIS_MODEL_KEY function secrets, then redeploy. The app keeps working with manual analysis until then.',
      },
      501,
    )
  }

  const prompt = [
    'You audit small businesses. Return JSON: {"findings":[{"title","category","problem","evidence","evidenceSource","evidenceReference","impact","recommendation","priority","effort","expectedImpact","service"}]}.',
    `Allowed categories: ${CATEGORIES.join(', ')}.`,
    `evidenceSource must be one of ${EVIDENCE_SOURCES.join(', ')}. Use "missing" when the audit does not contain the evidence.`,
    'Never invent metrics, reviews or competitor claims. If the input lacks evidence, say so in the evidence field and set evidenceSource to "missing".',
    `Business: ${JSON.stringify(body.business)}`,
    `Categories in scope: ${JSON.stringify(body.categories ?? [])}`,
    `Consultant notes: ${body.notes ?? ''}`,
    `Documents: ${JSON.stringify(body.documents ?? [])}`,
  ].join('\n')

  try {
    const upstream = await fetch(modelUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${modelKey}` },
      body: JSON.stringify({ prompt, response_format: { type: 'json_object' } }),
    })
    if (!upstream.ok) return json({ error: `Model call failed with ${upstream.status}.` }, 502)
    const payload = await upstream.json()
    const raw = typeof payload === 'string' ? payload : (payload.findings ? payload : payload.output ?? payload)
    return json(sanitise(raw))
  } catch (error) {
    return json({ error: `Model call failed: ${(error as Error).message}` }, 502)
  }
})
