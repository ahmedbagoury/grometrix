import { validateAIResponse, type ValidatedAIFinding } from '@/domain/validation'
import type { AuditCategoryKey } from '@/domain/types'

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
  documents: { filename: string; category: string; note: string }[]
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
