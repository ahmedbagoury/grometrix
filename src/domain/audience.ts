import type { Business } from './types'

/**
 * Target audience help.
 *
 * The audience stays the client's own words. This module only proposes segments and
 * points at what the current text is missing, using fixed rules over the business
 * profile: no model, no invented facts. Every suggestion says why it was made, so a
 * client can judge it instead of trusting it. When an analysis key is configured the
 * assistant can propose the same shape of suggestion from the documents; these rules
 * stay the fallback that works without any key.
 */
/** The profile fields the rules read. A form value satisfies this too. */
export type AudienceContext = Pick<
  Business,
  'businessModel' | 'businessType' | 'industry' | 'productsServices' | 'targetAudience' | 'stage' | 'location'
>

export interface AudienceSuggestion {
  id: string
  label: string
  rationale: string
}

export interface AudienceGap {
  key: string
  label: string
  question: string
  present: boolean
}

const has = (haystack: string, ...needles: string[]): boolean =>
  needles.some((needle) => haystack.includes(needle))

const city = (location: string): string => {
  const first = location.split(/[,·|]/)[0]?.trim() ?? ''
  return first
}

export function suggestAudienceSegments(business: AudienceContext | null | undefined): AudienceSuggestion[] {
  if (!business) return []
  const model = business.businessModel.toLowerCase()
  const type = `${business.businessType} ${business.industry}`.toLowerCase()
  const products = business.productsServices.toLowerCase()
  const audience = business.targetAudience.toLowerCase()
  const suggestions: AudienceSuggestion[] = []
  const push = (id: string, label: string, rationale: string) => {
    if (suggestions.some((item) => item.label.toLowerCase() === label.toLowerCase())) return
    if (audience.includes(label.toLowerCase())) return
    suggestions.push({ id, label, rationale })
  }

  if (has(model, 'b2b', 'business to business')) {
    push('b2b-owner', 'Owner-operators and founders of businesses with 5-50 staff', 'Business model is B2B.')
    push('b2b-gatekeeper', 'The person who signs off the budget, alongside the person who uses it', 'B2B purchases usually have a user and an approver.')
  }
  if (has(model, 'b2c', 'direct to consumer')) {
    push('b2c-repeat', 'Repeat buyers from the last 12 months', 'Business model is B2C; repeat buyers are the cheapest segment to grow.')
    push('b2c-first', 'First-time buyers who have not purchased yet', 'B2C model with a first-purchase gap.')
  }
  if (has(model, 'b2b2c')) {
    push('b2b2c-partner', 'Partner businesses that resell to their own customers', 'Business model is B2B2C.')
  }

  if (has(type, 'retail', 'shop', 'store', 'e-commerce', 'ecommerce')) {
    push('retail-local', `Walk-in customers within a short drive of ${city(business.location) || 'the location'}`, 'Retail depends on local reach.')
    push('retail-online', 'Online shoppers who added to a cart and did not finish', 'Retail with an online store: abandoned carts are a measurable segment.')
  }
  if (has(type, 'restaurant', 'cafe', 'coffee', 'food', 'bakery')) {
    push('food-lunch', 'Office workers nearby at lunch on weekdays', 'Food businesses usually carry a weekday lunch peak.')
    push('food-weekend', 'Families and groups at weekends', 'Weekend demand is a different segment from weekday demand.')
  }
  if (has(type, 'saas', 'software', 'platform', 'app', 'tech')) {
    push('saas-team', 'Teams of 5-50 evaluating a tool like this', 'Software products sell into teams, not individuals.')
    push('saas-trial', 'Self-serve trial users who have not invited a colleague', 'Trial-to-paid conversion is the core software segment.')
  }
  if (has(type, 'agency', 'consult', 'studio', 'design', 'marketing')) {
    push('agency-trigger', 'Companies that just raised funding, launched a product or rebranded', 'Service demand spikes around a trigger event.')
    push('agency-retainer', 'Clients who bought a one-off project and could move to a retainer', 'Existing clients are the shortest path to recurring revenue.')
  }
  if (has(type, 'clinic', 'medical', 'health', 'dental', 'therapy')) {
    push('clinic-local', 'Patients within a 15-minute drive of the clinic', 'Healthcare demand is local and time-sensitive.')
    push('clinic-followup', 'Patients due for a follow-up or annual check', 'Follow-up care is a predictable recurring segment.')
  }
  if (has(type, 'school', 'education', 'training', 'course', 'academy')) {
    push('edu-parents', 'Parents choosing for their children', 'Education purchases are often made by a parent, not the learner.')
    push('edu-upskill', 'Working adults upskilling for a specific job outcome', 'Adult learners buy on a career outcome.')
  }
  if (has(type, 'real estate', 'property', 'broker')) {
    push('estate-first', 'First-time buyers within the target districts', 'First-time buyers are the largest repeatable segment.')
    push('estate-investor', 'Small investors holding two to five units', 'Investors buy on yield, not lifestyle.')
  }
  if (has(type, 'manufactur', 'industrial', 'factory', 'wholesale', 'distribut')) {
    push('ind-distributor', 'Distributors and resellers who carry the product line', 'Industrial revenue usually runs through channel partners.')
    push('ind-maintenance', 'Maintenance and operations engineers who specify the part', 'Technical buyers decide specification.')
  }

  if (has(products, 'delivery')) push('delivery', 'Customers who order for delivery rather than collection', 'Delivery is named in the products and services.')
  if (has(products, 'subscription', 'monthly', 'membership')) push('subscriber', 'Subscribers close to renewal', 'A subscription model makes renewal a distinct segment.')
  if (has(products, 'export')) push('export', 'Buyers outside the home market', 'Export is named in the products and services.')

  if (business.stage === 'idea' || business.stage === 'early') {
    push('early-adopter', 'Early adopters who feel the problem strongly today', 'Early-stage businesses win on a narrow, urgent segment first.')
  }
  if (business.stage === 'established' || business.stage === 'scaling') {
    push('expansion', 'Existing customers with room to buy more', 'At this stage expansion revenue is cheaper than new logos.')
  }

  if (business.location) {
    push('geo', `Buyers in ${city(business.location)} and the surrounding area`, 'A location is set on the profile.')
  }

  return suggestions.slice(0, 8)
}

const GAP_RULES: { key: string; label: string; question: string; test: (text: string) => boolean }[] = [
  {
    key: 'who',
    label: 'Who exactly',
    question: 'Name the role or type of person, not just a market.',
    test: (text) => /\b(owner|manager|director|parent|patient|buyer|shopper|team|student|customer|client|founder|engineer|household)/i.test(text),
  },
  {
    key: 'where',
    label: 'Where',
    question: 'Add the geography or channel where you reach them.',
    test: (text) => /\b(in|within|near|across|online|city|district|region|km|miles|governorate|cairo|alexandria|riyadh|dubai)\b/i.test(text),
  },
  {
    key: 'why',
    label: 'Why they buy',
    question: 'Say the need or trigger that makes them buy now.',
    test: (text) => /\b(because|need|needs|problem|looking for|want|wants|struggl|pain|deadline|growth|save|improve)\b/i.test(text),
  },
  {
    key: 'when',
    label: 'How often',
    question: 'Say how often they buy, or when the need comes back.',
    test: (text) => /\b(daily|weekly|monthly|quarterly|annual|yearly|season|repeat|once|per month|per year|renewal)\b/i.test(text),
  },
  {
    key: 'size',
    label: 'How big',
    question: 'Add size, budget or volume so the segment is measurable.',
    test: (text) =>
      /\b(\d+\s*(-|to)?\s*\d*\s*(people|staff|employees|units|orders|vehicles|trucks|rooms|projects|branches|seats|aed|egp|usd|sar|\$)|budget|revenue|small|medium|enterprise|smb|household)/i.test(
        text,
      ),
  },
]

export function audienceGaps(targetAudience: string): AudienceGap[] {
  const text = targetAudience ?? ''
  return GAP_RULES.map((rule) => ({
    key: rule.key,
    label: rule.label,
    question: rule.question,
    present: rule.test(text),
  }))
}

/** Append a suggested segment as its own line, unless it is already there. */
export function addAudienceLine(current: string, line: string): string {
  const trimmed = line.trim()
  if (!trimmed) return current
  const lines = current.split('\n').map((item) => item.trim().toLowerCase())
  if (lines.includes(trimmed.toLowerCase())) return current
  const base = current.trimEnd()
  return base ? `${base}\n${trimmed}` : trimmed
}
