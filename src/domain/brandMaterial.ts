/**
 * The brand's own material, pulled off the pages a scan reads.
 *
 * Nothing here interprets. It keeps what the brand published, verbatim, with the
 * page it came from, and the structure around it: the headings, the navigation
 * and where each link goes, the calls to action, the prices it shows. Everything
 * downstream argues from this and from nothing else, so a line that is not here
 * cannot appear in a report.
 */

export interface PublishedLine {
  /** The sentence, exactly as published. */
  text: string
  page: string
  /** The nearest heading above it, when the page had one. */
  heading: string
}

export interface BrandPageMaterial {
  page: string
  url: string
  title: string
  description: string
  headings: string[]
  nav: { text: string; href: string }[]
  callsToAction: string[]
  prices: string[]
  lines: PublishedLine[]
  words: number
  /** Letters by script, so "the site never speaks Arabic" is a count, not an opinion. */
  script: { latin: number; arabic: number }
}

export interface BrandMaterial {
  pages: BrandPageMaterial[]
  /** The offer as published: product names in the order the page lists them. */
  offer: { page: string; items: string[] }[]
  /** What the brand says it is: the lines that name the origin, the promise, the mantra. */
  claims: PublishedLine[]
  /** Where a new customer is asked to go. */
  paths: { label: string; href: string }[]
  /** Occasions the brand names, and the ones it never names. */
  occasions: { named: string[]; absent: string[] }
  /** What is shown and what is hidden, page by page. */
  shown: { prices: string[]; pagesWithPrices: string[]; pagesWithoutPrices: string[] }
}

const SKIP = /<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi
const BLOCK = /<\/(p|div|li|h1|h2|h3|h4|h5|h6|td|section|article)>/gi
const HEADING = /<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi
const LINK = /<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi
const TITLE = /<title[^>]*>([\s\S]*?)<\/title>/i
const META =
  /<meta\b[^>]*(?:property|name)="(og:title|og:description|description|og:site_name)"[^>]*?content="([^"]*)"[^>]*>|<meta\b[^>]*content="([^"]*)"[^>]*?(?:property|name)="(og:title|og:description|description|og:site_name)"[^>]*>/gi
const PRICE = /(?:EGP|E£|LE|\$|£)\s?\d[\d,.]*|\d[\d,.]*\s?(?:EGP|E£|LE)\b/gi

/** The claim words a brand uses when it says where it comes from or what it promises. */
const CLAIM_WORDS = /\b(we are|we're|our (?:mission|mantra|story|promise)|homegrown|founded|born in|proud|believe|simple|not basic|fresh)\b/i

/** Occasions a food brand either names or never names. */
const OCCASIONS: Record<string, RegExp> = {
  family: /\b(family|families|kids|children|little)\b/i,
  group: /\b(group|groups|sharing|share|table|friends|together)\b/i,
  occasion: /\b(birthday|celebration|party|catering|event|events)\b/i,
  office: /\b(office|lunch break|corporate|team)\b/i,
}

function decode(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
}

function textOf(html: string): string {
  return decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
}

function absolute(href: string, base: string): string {
  try {
    return new URL(href, base).toString()
  } catch {
    return href
  }
}

/** One page, as material rather than as a set of counts. */
export function readPageMaterial(page: string, url: string, html: string): BrandPageMaterial {
  const body = html.replace(SKIP, ' ')
  const title = TITLE.exec(body)?.[1] ?? ''
  const meta: Record<string, string> = {}
  for (const match of body.matchAll(META)) {
    const key = (match[1] ?? match[4] ?? '').toLowerCase()
    const value = decode(match[2] ?? match[3] ?? '').trim()
    if (key && value) meta[key] = value
  }

  const headings: string[] = []
  for (const match of body.matchAll(HEADING)) {
    const text = textOf(match[2])
    if (text) headings.push(text)
  }

  const nav: { text: string; href: string }[] = []
  for (const match of body.matchAll(LINK)) {
    const text = textOf(match[2])
    if (!text || text.length > 60) continue
    nav.push({ text, href: absolute(decode(match[1]), url) })
  }

  // Lines, each carrying the last heading it sat under.
  const lines: PublishedLine[] = []
  let heading = ''
  const parts = body.split(BLOCK)
  const headingOrder = [...body.matchAll(HEADING)].map((match) => textOf(match[2]))
  let headingAt = 0
  for (const part of parts) {
    const text = textOf(part)
    if (!text) continue
    const index = headingOrder.indexOf(text)
    if (index >= 0 && index >= headingAt) {
      heading = text
      headingAt = index + 1
      continue
    }
    if (text.length < 40 || text.length > 500) continue
    if (nav.some((link) => link.text === text)) continue
    if (lines.some((line) => line.text === text)) continue
    lines.push({ text, page, heading })
  }

  const prices = [...new Set([...textOf(body).matchAll(PRICE)].map((match) => match[0].trim()))]

  const callsToAction = nav
    .filter((link) => /^(order|order now|start order|book|reserve|shop|add to cart|get started)$/i.test(link.text))
    .map((link) => link.text)

  const plain = textOf(body)
  const latin = (plain.match(/[A-Za-z]/g) ?? []).length
  const arabic = (plain.match(/[\u0600-\u06ff]/g) ?? []).length

  return {
    page,
    url,
    title: textOf(title),
    description: meta['og:description'] ?? meta.description ?? '',
    headings,
    nav,
    callsToAction: [...new Set(callsToAction)],
    prices,
    lines,
    words: plain.split(/\s+/).filter(Boolean).length,
    script: { latin, arabic },
  }
}

/**
 * Everything the pages give an argument, in one object.
 *
 * The offer is the page's own headings in the order it lists them; the claims are
 * the lines where the brand talks about itself; the occasions are what it names
 * and, just as tellingly, what it never names.
 */
export function brandMaterial(pages: BrandPageMaterial[]): BrandMaterial {
  const claims = pages
    .flatMap((page) => page.lines)
    .filter((line) => CLAIM_WORDS.test(line.text))
    .slice(0, 12)

  const offer = pages
    .filter((page) => page.headings.length > 0)
    .map((page) => ({ page: page.page, items: page.headings }))

  const paths = pages.flatMap((page) => page.nav).filter((link) => /\/(order|menu|book|reserve)/i.test(link.href))
  const uniquePaths: { label: string; href: string }[] = []
  for (const link of paths) {
    if (!uniquePaths.some((entry) => entry.href === link.href)) uniquePaths.push({ label: link.text, href: link.href })
  }

  // Occasions are read where a customer meets them - the offer, the ordering path
  // and the product names - never in an about paragraph where the brand describes
  // itself. A mission sentence saying "great food brings families together" is not
  // the brand naming an occasion a customer can buy.
  const offerText = [
    ...pages.filter((page) => page.page === 'menu' || page.page === 'order').flatMap((page) => page.headings),
    ...pages.filter((page) => page.page === 'menu' || page.page === 'order').flatMap((page) => page.nav.map((link) => link.text)),
    ...pages.filter((page) => page.page === 'menu' || page.page === 'order').flatMap((page) => page.callsToAction),
  ].join(' ')
  const named = Object.entries(OCCASIONS)
    .filter(([, words]) => words.test(offerText))
    .map(([name]) => name)
  const absent = Object.entries(OCCASIONS)
    .filter(([, words]) => !words.test(offerText))
    .map(([name]) => name)

  const pagesWithPrices = pages.filter((page) => page.prices.length > 0).map((page) => page.page)
  const pagesWithoutPrices = pages.filter((page) => page.prices.length === 0).map((page) => page.page)

  return {
    pages,
    offer,
    claims,
    paths: uniquePaths,
    occasions: { named, absent },
    shown: {
      prices: [...new Set(pages.flatMap((page) => page.prices))],
      pagesWithPrices,
      pagesWithoutPrices,
    },
  }
}


/** One menu item and the prices the page prints beside it. */
export interface MenuItem {
  name: string
  prices: { label: string; price: string }[]
}

/**
 * The menu, read as item-and-price pairs rather than a list of prices.
 *
 * A price that is not read beside its item is a price the report cannot use: the
 * cheapest number on a menu page belongs to the fries, not to the burger, and a
 * writer given a flat list will bind them to whatever it likes.
 */
export function readMenuItems(html: string): MenuItem[] {
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
  const lines = body
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const items: MenuItem[] = []
  let current: MenuItem | null = null
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const price = line.match(/^(\d{2,4})\s*(EGP|LE)\b/i)
    if (price) {
      if (!current) continue
      // The label is the word before the price when the page prints one ("Single", "Double").
      const label = lines[index - 1] && /^(single|double|solo|combo|regular|large|small)$/i.test(lines[index - 1])
        ? lines[index - 1]
        : ''
      current.prices.push({ label, price: price[1] })
      continue
    }
    if (/^[A-Z][A-Za-z0-9' -]{3,48}$/.test(line) && !/^(single|double|solo|combo)$/i.test(line)) {
      current = { name: line, prices: [] }
      items.push(current)
    }
  }
  return items.filter((item) => item.prices.length > 0)
}
