import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import type { Audit, AuditVersion, Business } from '@/domain/types'

export interface ClientScope {
  business: Business | null
  businesses: Business[]
  audits: Audit[]
  latestVersion: AuditVersion | null
  previousVersion: AuditVersion | null
}

/** Loads the signed-in client's business, its published audits and the newest published version. */
export function useClientScope() {
  const repo = useRepository()
  return useAsync<ClientScope>(async () => {
    const businesses = await repo.listBusinesses()
    const business = businesses[0] ?? null
    if (!business) return { business: null, businesses, audits: [], latestVersion: null, previousVersion: null }
    const audits = await repo.listAuditsByBusiness(business.id)
    const versions = (await Promise.all(audits.map((audit) => repo.listVersions(audit.id)))).flat()
    const sorted = versions
      .filter((version) => version.publishedAt !== null)
      .sort((a, b) => (a.publishedAt ?? '').localeCompare(b.publishedAt ?? ''))
    return {
      business,
      businesses,
      audits,
      latestVersion: sorted[sorted.length - 1] ?? null,
      previousVersion: sorted[sorted.length - 2] ?? null,
    }
  }, [repo])
}
