import { validateAIResponse, type ValidatedAIFinding } from '@/domain/validation'
import type { AuditCategoryKey, Competitor, CompetitorAnalysis } from '@/domain/types'

/**
 * The audit analysis provider boundary.
 *
 * Phase 1 ships two providers:
 *  - `manual`: no model at all. The consultant writes findings in the Finding
 *    Editor, and the app validates each one. This is the default and the only
 *    provider that runs without extra configuration.
 *  - `function`: posts the audit context to a Supabase Edge Function the user
 *    deploys (`supabase/functions/analyze-audit`). The function owns the model
 *    call and the key, so no paid API key ever reaches the browser bundle.
 *
 * A provider only ever proposes findings. Every proposal is validated here and
 * again in the UI, and nothing is stored until a consultant reviews and saves it.
 */
export interface AnalysisContext {
  business: {
    name: string
    industry: string
    businessType: string
    businessModel: string
    location: string
    website: string
    description: string
    productsServices: string
    targetAudience: string
    competitors: string
    goals: string
    stage: string
  }
  categories: AuditCategoryKey[]
  notes: string
  /**
   * Uploaded files, with the text extracted from each in the browser. The provider
   * reads the excerpt, never the file itself, and never anything the consultant has
   * not already stored.
   */
  documents: { filename: string; category: string; note: string; excerpt?: string }[]
  /** Consultant-maintained competitor records, so analysis can compare against them. */
  competitors?: { name: string; website: string; relationship: string; notes: string; analysis: CompetitorAnalysis }[]
}

export interface AnalysisResult {
  provider: 'manual' | 'function'
  findings: ValidatedAIFinding[]
  rejected: { index: number; reason: string }[]
  /** Present when the provider could not run; the UI shows this verbatim. */
  message?: string
}

export interface AnalysisProvider {
  id: 'manual' | 'function'
  label: string
  available: boolean
  analyze(context: AnalysisContext, signal?: AbortSignal): Promise<AnalysisResult>
}

export const manualProvider: AnalysisProvider = {
  id: 'manual',
  label: 'Manual analysis',
  available: true,
  async analyze() {
    return {
      provider: 'manual',
      findings: [],
      rejected: [],
      message:
        'Manual analysis: write each finding in the Finding Editor. Every finding needs an evidence source, so nothing is recorded that the audit did not establish.',
    }
  },
}

export function createFunctionProvider(url: string): AnalysisProvider {
  const endpoint = url.trim()
  return {
    id: 'function',
    label: 'Edge function analysis',
    available: endpoint.length > 0,
    async analyze(context, signal) {
      if (!endpoint) {
        return { provider: 'function', findings: [], rejected: [], message: 'No analysis function URL is configured.' }
      }
      let payload: unknown
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(context),
          signal,
        })
        if (!response.ok) {
          return {
            provider: 'function',
            findings: [],
            rejected: [],
            message: `The analysis function returned ${response.status}. Findings were not imported.`,
          }
        }
        payload = await response.json()
      } catch (error) {
        return {
          provider: 'function',
          findings: [],
          rejected: [],
          message: `The analysis function could not be reached: ${(error as Error).message}`,
        }
      }
      const validated = validateAIResponse(payload)
      return { provider: 'function', findings: validated.findings, rejected: validated.rejected }
    },
  }
}

export function getAnalysisProvider(aiFunctionUrl: string): AnalysisProvider {
  const provider = createFunctionProvider(aiFunctionUrl)
  return provider.available ? provider : manualProvider
}

/**
 * Competitor analysis through the same edge function. The shape is fixed on both
 * sides (see docs/PHASE2.md): one analysis object per competitor id, with the same
 * six fields the consultant fills by hand. A model proposal is never stored until the
 * consultant saves it.
 */
export interface CompetitorAnalysisRequest {
  mode: 'competitors'
  business: { name: string; industry: string; businessType: string; location: string; description: string; targetAudience: string }
  competitors: Pick<Competitor, 'id' | 'name' | 'website' | 'socials' | 'relationship' | 'notes'>[]
  /** Text extracted from the business's own documents, so the proposal can cite them. */
  documents?: { filename: string; category: string; note: string; excerpt: string }[]
}

export interface CompetitorAnalysisProposal {
  id: string
  analysis: Omit<CompetitorAnalysis, 'source' | 'updatedAt'>
}

export interface CompetitorAnalysisResult {
  analyses: CompetitorAnalysisProposal[]
  rejected: { id: string; reason: string }[]
  message?: string
}

export const ANALYSIS_FIELD_KEYS = ['positioning', 'audience', 'pricing', 'strengths', 'weaknesses', 'channels'] as const

export function createCompetitorAnalyst(url: string) {
  const endpoint = url.trim()
  return {
    available: endpoint.length > 0,
    async analyse(request: CompetitorAnalysisRequest): Promise<CompetitorAnalysisResult> {
      if (!endpoint) {
        return { analyses: [], rejected: [], message: 'No analysis function URL is configured.' }
      }
      let payload: unknown
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
        })
        if (!response.ok) {
          return {
            analyses: [],
            rejected: [],
            message: `The analysis function returned ${response.status}. Nothing was imported.`,
          }
        }
        payload = await response.json()
      } catch (error) {
        return { analyses: [], rejected: [], message: `The analysis function could not be reached: ${(error as Error).message}` }
      }
      const body = payload as { analyses?: unknown; rejected?: unknown }
      const proposals: CompetitorAnalysisProposal[] = []
      const rejected: { id: string; reason: string }[] = []
      const known = new Set(request.competitors.map((competitor) => competitor.id))
      for (const raw of Array.isArray(body.analyses) ? body.analyses : []) {
        const entry = raw as { id?: unknown; analysis?: Record<string, unknown> }
        const id = typeof entry.id === 'string' ? entry.id : ''
        if (!id || !known.has(id)) {
          rejected.push({ id, reason: 'Unknown competitor id.' })
          continue
        }
        const analysis: Record<string, string> = {}
        for (const key of ANALYSIS_FIELD_KEYS) {
          const value = entry.analysis?.[key]
          analysis[key] = typeof value === 'string' ? value.trim() : ''
        }
        if (!Object.values(analysis).some((value) => value.length > 0)) {
          rejected.push({ id, reason: 'Every field was empty.' })
          continue
        }
        proposals.push({ id, analysis: analysis as unknown as CompetitorAnalysisProposal['analysis'] })
      }
      return {
        analyses: proposals,
        rejected: Array.isArray(body.rejected) ? (body.rejected as { id: string; reason: string }[]) : rejected,
      }
    },
  }
}
