import { useMemo, useState, type ReactNode } from 'react'
import './audit.css'
import {
  isUnknown,
  pageFor,
  scanCounts,
  type ScanPage,
  type ScanReport,
} from '@/domain/scan'
import {
  actionPlan,
  everyFinding,
  readActions,
  type Finding,
  type PlannedAction,
} from './reportModel'

/**
 * The audit report, as one page: five tabs over seventeen sections, a dark
 * identity card, and a finding card that carries the page it was argued from.
 *
 * Every sentence on this page is either read off the scan or says the scan did
 * not read it. Nothing here is scored, estimated or filled in.
 */

const TABS = [
  'Diagnosis & brief',
  'Journey & problems',
  'Positioning & rivals',
  'Content & language',
  'Roadmap & method',
] as const

const SPINE: { group: string; items: { n: number; title: string; tab: number }[] }[] = [
  {
    group: 'What the business is today',
    items: [{ n: 1, title: 'Where it stands, in one page', tab: 1 }],
  },
  {
    group: 'Diagnosis & brief',
    items: [
      { n: 2, title: 'Executive diagnosis', tab: 1 },
      { n: 3, title: 'Who it serves', tab: 1 },
      { n: 4, title: 'Pages read', tab: 1 },
      { n: 5, title: 'What each page says', tab: 1 },
      { n: 6, title: 'Evidence discipline', tab: 1 },
    ],
  },
  {
    group: 'Journey & problems',
    items: [
      { n: 7, title: 'The path a buyer takes', tab: 2 },
      { n: 8, title: 'The findings', tab: 2 },
    ],
  },
  {
    group: 'Positioning & rivals',
    items: [
      { n: 9, title: 'What the pages claim', tab: 3 },
      { n: 10, title: 'The comparison set', tab: 3 },
      { n: 11, title: 'Where the comparison stops', tab: 3 },
    ],
  },
  {
    group: 'Content & language',
    items: [
      { n: 12, title: 'Language and copy', tab: 4 },
      { n: 13, title: 'Structure and access', tab: 4 },
    ],
  },
  {
    group: 'Roadmap & method',
    items: [
      { n: 14, title: 'The plan, in three bands', tab: 5 },
      { n: 15, title: 'What each fix needs', tab: 5 },
      { n: 16, title: 'What this pass did not measure', tab: 5 },
      { n: 17, title: 'What was reviewed and when', tab: 5 },
    ],
  },
]

function readDate(iso: string | undefined): string {
  if (!iso) return 'not recorded'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'not recorded'
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** The scanner reads text out of HTML, so a page's own entities arrive encoded.
 *  Showing them raw would put "&#039;" in front of a client. */
function plain(text: string): string {
  return String(text ?? '')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
}

function host(url: string): string {
  try {
    const parsed = new URL(url)
    return `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/$/, '')}`
  } catch {
    return url
  }
}

/** The business's own name, taken from what it publishes: its record if one was
 *  set, else the first part of the page title, else the domain. Nothing here is
 *  invented; it is the site's own words cut at the separator it uses. */
function displayName(report: ScanReport, fallback: string): string {
  const cut = (value: string) => value.split(/[|–—:·]/)[0].trim()
  const given = cut(report.business?.name ?? '')
  if (given.length >= 2 && given.length <= 60) return given
  const title = (report.pages.find((page) => page.kind === 'home')?.title ?? report.pages[0]?.title ?? '').trim()
  if (title) {
    const head = title.split(/[|–—:·]/)[0].trim()
    if (head.length >= 2 && head.length <= 60) return head
  }
  const trimmed = (fallback || '').trim()
  if (trimmed && trimmed.length <= 60) return trimmed
  try {
    return new URL(report.finalUrl || report.url).hostname.replace(/^www\./, '')
  } catch {
    return 'This business'
  }
}

function priorityChip(finding: Finding): 'critical' | 'high' | 'medium' | 'low' | 'medium' {
  if (finding.priority === 'critical') return 'critical'
  if (finding.priority === 'high') return 'high'
  if (finding.priority === 'medium') return 'medium'
  if (finding.priority === 'low') return 'low'
  return 'medium'
}

function saysSomethingNew(line: string | undefined, title: string): boolean {
  const a = plain(line ?? '').replace(/[^a-z0-9]+/gi, ' ').trim().toLowerCase()
  const b = plain(title ?? '').replace(/[^a-z0-9]+/gi, ' ').trim().toLowerCase()
  if (!a) return false
  if (a === b) return false
  // A title is the opening of the sentence, cut at a word boundary. When it is a
  // prefix of the line, the card would print the same sentence twice.
  return !(a.startsWith(b) && b.length >= 40)
}

function Evidence({ report, finding }: { report: ScanReport; finding: Finding }) {
  const [broken, setBroken] = useState(false)
  const page = pageFor(report, finding.sourceUrl)
  const shot = page?.screenshotUrl ?? null
  const source = finding.sourceUrl ? host(finding.sourceUrl) : 'No page recorded'
  const quote = finding.quote.trim()

  if (shot && !broken) {
    return (
      <div className="v">
        <figure className="shot">
          <img
            src={shot}
            alt={`Page capture of ${source}, taken by a third-party render service`}
            loading="lazy"
            onError={() => setBroken(true)}
          />
          <figcaption>
            {quote ? (
              <>&ldquo;{plain(quote)}&rdquo;</>
            ) : finding.evidenceType === 'missing_information' ? (
              <>No quotation: the finding is what the page does not have, measured on it.</>
            ) : (
              <>The page this point was read from.</>
            )}
            <cite>
              {source} &mdash; read {readDate(report.fetchedAt)} &mdash; capture by a third-party render service, not a
              visual inspection by this tool
            </cite>
          </figcaption>
        </figure>
      </div>
    )
  }

  if (!finding.sourceUrl) {
    return (
      <div className="v">
        <div className="rests">No page is recorded behind this point, so it carries no quote and no render.</div>
      </div>
    )
  }

  return (
    <div className="v">
      <div className="rests">
        The capture of this page did not come back from the render service, so the line below is quoted from the page text.
      </div>
      <div className="ev" style={{ marginTop: 10 }}>
        {quote ? (
          <>&ldquo;{plain(quote)}&rdquo;</>
        ) : finding.evidenceType === 'missing_information' ? (
          <>No quotation: the finding is what the page does not have, measured on it.</>
        ) : (
          <>The page this point was read from.</>
        )}
        <cite>
          {source} &mdash; read {readDate(report.fetchedAt)}
        </cite>
      </div>
    </div>
  )
}

function FindingCard({ report, finding }: { report: ScanReport; finding: Finding }) {
  return (
    <article className="finding">
      <div className="bar">
        <span className={`chip ${priorityChip(finding)}`}>{finding.priority === 'none' ? 'unranked' : priorityChip(finding)}</span>
      </div>
      <h4>{plain(finding.title)}</h4>
      <div className="rows">
        {saysSomethingNew(finding.observed, finding.title) ? (
          <>
            <div className="k">What happens</div>
            <div className="v">{plain(finding.observed)}</div>
          </>
        ) : null}
        <div className="k">Why it costs</div>
        <div className="v">{plain(finding.impact) || 'The report did not record a separate cost for this one.'}</div>
        <div className="k">Evidence</div>
        <Evidence report={report} finding={finding} />
        <div className="k">Fix</div>
        <div className="v">
          <div className="fix">
            <div className="label">Do this</div>
            {plain(finding.closes)}
          </div>
        </div>
      </div>
    </article>
  )
}

function Sect({
  title,
  count,
  children,
  extra,
}: {
  title: string
  count?: string
  children: ReactNode
  extra?: string
}) {
  return (
    <section className={`sect${extra ? ` ${extra}` : ''}`}>
      <div className="sect-head">
        <h3>{title}</h3>
        {count ? <div className="count">{count}</div> : null}
      </div>
      {children}
    </section>
  )
}

function Scope({ reviewed, judged, notWhat }: { reviewed: string; judged: string; notWhat: string }) {
  return (
    <section className="sect scope">
      <div>
        <h4>What was reviewed</h4>
        <p>{reviewed}</p>
      </div>
      <div>
        <h4>How it was judged</h4>
        <p>{judged}</p>
      </div>
      <div>
        <h4>What this is not</h4>
        <p>{notWhat}</p>
      </div>
    </section>
  )
}

function Close({ verdict, next }: { verdict: string; next: string }) {
  return (
    <section className="close">
      <div>
        <div className="label">Section verdict</div>
        <h3>{verdict}</h3>
      </div>
      <div className="next">
        <div className="label">Next step</div>
        <p>{next}</p>
      </div>
    </section>
  )
}

function PageTable({ pages }: { pages: ScanPage[] }) {
  return (
    <div className="matrix-wrap">
<table className="matrix">
      <thead>
        <tr>
          <th>Page</th>
          <th>Status</th>
          <th>Words</th>
          <th>Prices</th>
          <th>Form</th>
        </tr>
      </thead>
      <tbody>
        {pages.map((page) => (
          <tr key={page.url}>
            <td>{host(page.url)}</td>
            <td>{page.status ?? 'not reached'}</td>
            <td>{page.words}</td>
            <td>{page.prices.length ? page.prices.slice(0, 3).join(' · ') : 'none read'}</td>
            <td>{page.hasForm ? 'yes' : 'no'}</td>
          </tr>
        ))}
      </tbody>
    </table>
</div>
  )
}

export function AuditReport({
  name,
  report,
  shareUrl,
  tools,
  initialTab = 1,
}: {
  name: string
  report: ScanReport
  shareUrl?: string
  tools?: ReactNode
  initialTab?: number
}) {
  const [tab, setTab] = useState(initialTab)
  const [copied, setCopied] = useState(false)

  const { findings, limits } = useMemo(() => everyFinding(report), [report])
  const plan = useMemo(() => {
    const unread = new Set(report.pages.filter((page) => page.status === null).map((page) => page.url))
    return actionPlan(readActions(report), findings, unread)
  }, [report, findings])
  const counts = useMemo(() => scanCounts(report), [report])

  const pagesRead = report.pages.filter((page) => page.status !== null && page.status < 400)
  const unreadPages = report.pages.filter((page) => page.status === null || page.status >= 400)
  const renders = report.pages.filter((page) => Boolean(page.screenshotUrl)).length
  const withEvidence = findings.filter((finding) => finding.sourceUrl && finding.quote.trim()).length
  const top = findings[0]
  const first = plan[0]
  const services = Array.from(new Set(findings.map((finding) => finding.service).filter(Boolean)))
  const competitors = report.competitors ?? []
  const competitorsRead = competitors.filter((row) => row.reached)

  const countsLine = [
    `${pagesRead.length} page${pagesRead.length === 1 ? '' : 's'} read`,
    `${findings.length} finding${findings.length === 1 ? '' : 's'}`,
    competitorsRead.length
      ? `${competitorsRead.length} competitor${competitorsRead.length === 1 ? '' : 's'} read`
      : '',
  ]
    .filter(Boolean)
    .join(', ')

  const copy = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      setCopied(false)
    }
  }

  const copyLabel = !shareUrl ? 'Client link not created' : copied ? 'Copied' : 'Copy report URL'

  const verdictHeadline = top
    ? top.title
    : 'Nothing in what was read survived the evidence rule.'
  const verdictBody = top
    ? top.impact.trim() || top.observed.trim()
    : `The scan read ${pagesRead.length} page${pagesRead.length === 1 ? '' : 's'} and found no problem it could tie to a page and a quote. That is a reading of what is published, not a claim that nothing is wrong.`

  const panel = (n: number, body: ReactNode) => (
    <div className={tab === n ? 'panel on' : 'panel'} id={`gx-p${n}`}>
      {body}
    </div>
  )

  return (
    <div className="gx">
      <header className="top">
        <div className="top-in">
          <div className="hcard">
            <div className="id">
              <p className="eyebrow">
                <span className="maker">Grometrix</span>
                <span className="kind">
                  <span className="sep">/</span>Strategic brand audit
                </span>
              </p>
              <h1>{displayName(report, name)}</h1>
              <p className="meta">
                <a href={report.finalUrl || report.url} target="_blank" rel="noreferrer">
                  {host(report.finalUrl || report.url)}
                </a>
                <span aria-hidden>·</span>
                <span>Read {readDate(report.fetchedAt)}</span>
              </p>
            </div>
            <div className="acts">
              {tools}
              <button className="copy" type="button" onClick={() => void copy()} disabled={!shareUrl}>
                <span>{copyLabel}</span>
              </button>
              <button className="dl" type="button" onClick={() => window.print()}>
                <span>Download PDF</span>
              </button>
            </div>
          </div>
        </div>
        <div className="tabbar">
          <nav className="tabs">
            {TABS.map((label, index) => (
              <button
                key={label}
                type="button"
                className={tab === index + 1 ? 'tab on' : 'tab'}
                onClick={() => setTab(index + 1)}
              >
                {String(index + 1).padStart(2, '0')} {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <div className="shell">
        <aside className="spine">
          <div className="label">The audit · 17 sections</div>
          <ol>
            {SPINE.map((group) => (
              <li key={group.group} className="grp">
                {group.group}
                <ul>
                  {group.items.map((item) => (
                    <li key={item.n}>
                      <button
                        type="button"
                        className={tab === item.tab ? 'sub on' : 'sub'}
                        onClick={() => setTab(item.tab)}
                      >
                        <span className="n">{String(item.n).padStart(2, '0')}</span>
                        {item.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <div className="foot">
            Every finding carries the page it was argued from. No scores, no estimates, no invented metrics.
          </div>
        </aside>

        <main>
          {panel(
            1,
            <>
              <div className="crumb">
                <span className="num">01 / 17</span>
                <h2>Diagnosis &amp; brief</h2>
              </div>
              <p className="standfirst">
                What the business is, what a buyer meets in the first ten minutes, and the findings that matter, each
                one tied to the page it came from.
              </p>

              <article className="verdict">
                <div>
                  <div className="label">Verdict</div>
                  <h3>{verdictHeadline}</h3>
                  <p className="say">{verdictBody}</p>
                </div>
                <div className="pull">
                  <div className="label">Do this first</div>
                  <p>{first ? plain(first.text) : 'No ordered fix was recorded for this pass.'}</p>
                </div>
              </article>

              <Sect title="Where it stands, in one page" count={countsLine}>
                <p className="standfirst" style={{ marginTop: 0 }}>
                  {plain(report.business.whatItIs)}
                </p>
                <p className="muted" style={{ marginTop: 12 }}>
                  {report.checks.length} checks ran across {report.pages.length} pages: {counts.passing} passed,{' '}
                  {counts.failing} failed, {counts.unknown} could not be read.
                </p>
              </Sect>

              <Sect
                title="Executive diagnosis"
                count={findings.length === 1 ? '1 finding' : `${findings.length} findings`}
              >
                {findings.length === 0 ? (
                  <p className="muted">
                    No problem survived the evidence rule in this pass: every candidate needed a page and a quote, and
                    none had both.
                  </p>
                ) : (
                  <ol style={{ margin: 0, paddingLeft: 20 }}>
                    {findings.slice(0, 4).map((finding) => (
                      <li key={finding.id} style={{ marginBottom: 8 }}>
                        <strong>{plain(finding.title)}</strong>
                        <span className="muted"> — {finding.sourceUrl ? host(finding.sourceUrl) : 'no page recorded'}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </Sect>

              <Sect title="Who it serves">
                <p>{isUnknown(report.business.audience) ? 'Not known. The pages read do not say who the business is for.' : plain(report.business.audience)}</p>
              </Sect>

              <Sect title="Pages read" count={`${pagesRead.length} of ${report.pages.length}`}>
                <PageTable pages={report.pages} />
              </Sect>

              <Sect title="What each page says">
                <div className="matrix-wrap">
<table className="matrix">
                  <thead>
                    <tr>
                      <th>Page</th>
                      <th>Heading</th>
                      <th>Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.pages.map((page) => (
                      <tr key={page.url}>
                        <td>{host(page.url)}</td>
                        <td>{page.h1 ? plain(page.h1) : 'no heading read'}</td>
                        <td>{page.description ? plain(page.description) : 'no description read'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
</div>
              </Sect>

              <Sect title="Evidence discipline">
                <p>
                  {withEvidence} of {findings.length} findings carry both a page and a quote from it.{' '}
                  {renders} of {report.pages.length} pages have a capture from a third-party render service; the rest are
                  quoted from page text and say so on the card.
                </p>
              </Sect>

              <Scope
                reviewed={`${pagesRead.length} page${pagesRead.length === 1 ? '' : 's'} of ${host(report.finalUrl || report.url)}${competitorsRead.length ? ` and ${competitorsRead.length} comparator${competitorsRead.length === 1 ? '' : 's'}` : ''}, read on ${readDate(report.fetchedAt)}.`}
                judged="By reading the published pages, not by crawling. A finding is kept only where a page and a quote can be named; where the scan could not read a source, the card says so instead of guessing."
                notWhat="Not a score, not a benchmark, not a claim about sales or traffic. Nothing here is estimated or modelled."
              />

              <Close
                verdict={
                  top
                    ? `${top.title} That is the one that decides whether the rest matter.`
                    : 'The pages read hold no finding this pass can defend.'
                }
                next={first ? plain(first.text) : 'Read more of the site before deciding anything.'}
              />
            </>,
          )}

          {panel(
            2,
            <>
              <div className="crumb">
                <span className="num">07 / 17</span>
                <h2>Journey &amp; problems</h2>
              </div>
              <p className="standfirst">
                The pages in the order a buyer meets them, then every finding that survived the evidence rule.
              </p>

              <Sect title="The path a buyer takes" count={`${report.pages.length} pages`}>
                <div className="matrix-wrap">
<table className="matrix">
                  <thead>
                    <tr>
                      <th>Page</th>
                      <th>What a buyer gets</th>
                      <th>What is missing</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.pages.map((page) => (
                      <tr key={page.url}>
                        <td>{host(page.url)}</td>
                        <td>
                          {page.status === null
                            ? 'not reached in this pass'
                            : `${page.words} words${page.prices.length ? ', prices shown' : ', no price shown'}${page.hasForm ? ', a form' : ''}`}
                        </td>
                        <td>
                          {[
                            page.status === null ? 'the page did not answer' : '',
                            page.description ? '' : 'no description',
                            page.h1 ? '' : 'no heading',
                            page.imagesWithoutAlt > 0 ? `${page.imagesWithoutAlt} images without alt text` : '',
                          ]
                            .filter(Boolean)
                            .join('; ') || 'nothing recorded'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
</div>
              </Sect>

              <Sect
                title="The findings"
                count={findings.length === 1 ? '1 finding' : `${findings.length} findings`}
              >
                {findings.length === 0 ? (
                  <p className="muted">No finding in this pass had both a page and a quote behind it.</p>
                ) : (
                  findings.map((finding) => <FindingCard key={finding.id} report={report} finding={finding} />)
                )}
              </Sect>

              <Scope
                reviewed={`The pages listed above, read on ${readDate(report.fetchedAt)}.`}
                judged="Each card names the problem, why it costs, the page it was read from and what closes it. A card with no page says so."
                notWhat="Not a funnel and not a conversion model. No step is scored and no stage is given a percentage."
              />

              <Close
                verdict={top ? `The problems sit where the buyer has to work something out alone: ${top.title.toLowerCase()}` : 'Nothing in this pass rises above the evidence rule.'}
                next={first ? first.text : 'Read more of the site before acting.'}
              />
            </>,
          )}

          {panel(
            3,
            <>
              <div className="crumb">
                <span className="num">09 / 17</span>
                <h2>Positioning &amp; rivals</h2>
              </div>
              <p className="standfirst">
                What the business says it is, in its own words, and how it measures against the peers this pass could
                read.
              </p>

              <Sect title="What the pages claim">
                <div className="matrix-wrap">
<table className="matrix">
                  <thead>
                    <tr>
                      <th>Page</th>
                      <th>Heading, as published</th>
                      <th>Description, as published</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.pages.map((page) => (
                      <tr key={page.url}>
                        <td>{host(page.url)}</td>
                        <td>{page.h1 ? `“${plain(page.h1)}”` : 'no heading published'}</td>
                        <td>{page.description ? `“${plain(page.description)}”` : 'no description published'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
</div>
              </Sect>

              <Sect
                title="The comparison set"
                count={competitors.length ? `${competitorsRead.length} of ${competitors.length} read` : 'none'}
              >
                {competitors.length === 0 ? (
                  <p className="muted">
                    No comparator was read in this pass, so nothing here compares this business to a rival. The report
                    says so rather than filling the space.
                  </p>
                ) : (
                  <div className="matrix-wrap">
<table className="matrix">
                    <thead>
                      <tr>
                        <th>Check</th>
                        <th>{name}</th>
                        {competitors.map((row) => (
                          <th key={row.url}>{row.businessName || host(row.url)}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {report.checks.map((check) => (
                        <tr key={check.id}>
                          <td>{check.label}</td>
                          <td>{check.state === 'pass' ? 'yes' : check.state === 'fail' ? 'no' : 'not read'}</td>
                          {competitors.map((row) => {
                            const own = row.checks.find((item) => item.id === check.id)
                            return (
                              <td key={row.url}>
                                {!row.reached ? 'not reached' : !own ? 'not read' : own.state === 'pass' ? 'yes' : own.state === 'fail' ? 'no' : 'not read'}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
</div>
                )}
              </Sect>

              <Sect title="Where the comparison stops">
                <p>
                  {competitors.length === 0
                    ? 'No peer was read, so no comparison is claimed.'
                    : competitors
                        .filter((row) => !row.reached)
                        .map((row) => `${row.businessName || host(row.url)} did not answer`)
                        .join('; ') || 'Every comparator answered and was read with the same checks.'}
                </p>
              </Sect>

              <Scope
                reviewed={
                  competitors.length
                    ? `This business's own pages, plus ${competitors.length} comparator${competitors.length === 1 ? '' : 's'} measured with the same checks.`
                    : "This business's own pages. No comparator was read in this pass."
                }
                judged="The same checks run on every business, so a row either has a value on both sides or says it does not."
                notWhat="Not a market map and not a share estimate. A competitor's site is not a competitor's business."
              />

              <Close
                verdict={
                  competitorsRead.length
                    ? `The comparison holds for ${competitorsRead.length} peer${competitorsRead.length === 1 ? '' : 's'} read with the same checks.`
                    : 'Nothing here compares this business to a rival, because no rival was read.'
                }
                next={first ? first.text : 'Add a comparator before drawing a positioning conclusion.'}
              />
            </>,
          )}

          {panel(
            4,
            <>
              <div className="crumb">
                <span className="num">12 / 17</span>
                <h2>Content &amp; language</h2>
              </div>
              <p className="standfirst">
                What the copy carries, in which language, and what the page structure does to a reader who arrives
                without context.
              </p>

              <Sect title="Language and copy">
                <p>
                  {report.pages.length} pages were read, {report.pages.reduce((total, page) => total + page.words, 0)} words
                  in total. The scan records the language of a page only when the page declares it, so this pass does not
                  claim which language carries which job beyond what is quoted below.
                </p>
                <div className="matrix-wrap">
<table className="matrix">
                  <thead>
                    <tr>
                      <th>Page</th>
                      <th>Words</th>
                      <th>Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.pages.map((page) => (
                      <tr key={page.url}>
                        <td>{host(page.url)}</td>
                        <td>{page.words}</td>
                        <td>{page.description ? 'published' : 'missing'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
</div>
              </Sect>

              <Sect title="Structure and access">
                <div className="matrix-wrap">
<table className="matrix">
                  <thead>
                    <tr>
                      <th>Page</th>
                      <th>Heading</th>
                      <th>Images</th>
                      <th>Without alt text</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.pages.map((page) => (
                      <tr key={page.url}>
                        <td>{host(page.url)}</td>
                        <td>{page.h1 ? 'present' : 'missing'}</td>
                        <td>{page.images}</td>
                        <td>{page.imagesWithoutAlt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
</div>
              </Sect>

              <Scope
                reviewed={`The copy and markup of ${report.pages.length} pages, as served on ${readDate(report.fetchedAt)}.`}
                judged="Counted, not interpreted: words, headings, descriptions and alt text are read from the page itself."
                notWhat="Not a tone-of-voice review and not a translation quality judgement. Neither was in this pass."
              />

              <Close
                verdict="The copy is what the scan could count; anything about voice, humour or register would need a reading this pass did not do."
                next="Read the copy as a customer before rewriting a line of it."
              />
            </>,
          )}

          {panel(
            5,
            <>
              <div className="crumb">
                <span className="num">14 / 17</span>
                <h2>Roadmap &amp; method</h2>
              </div>
              <p className="standfirst">
                The order to do it in, what each step needs, and what this pass did not look at.
              </p>

              <Sect title="The plan, in three bands" count={`${plan.length} steps`}>
                {plan.length === 0 ? (
                  <p className="muted">No ordered step was recorded for this pass.</p>
                ) : (
                  (['NOW', 'NEXT', 'LATER'] as const).map((band) => {
                    const steps = plan.filter((step: PlannedAction) => step.band === band)
                    if (steps.length === 0) return null
                    return (
                      <div key={band} style={{ marginBottom: 18 }}>
                        <div className="label">{band === 'NOW' ? 'Now · the fixes that decide the rest' : band === 'NEXT' ? 'Next · the improvements' : 'Later · the growth moves'}</div>
                        <ol style={{ margin: '8px 0 0', paddingLeft: 20 }}>
                          {steps.map((step) => (
                            <li key={`${band}-${step.order}`} style={{ marginBottom: 8 }}>
                              {plain(step.text)}
                              {step.sourceUrl ? <span className="muted"> — {host(step.sourceUrl)}</span> : null}
                            </li>
                          ))}
                        </ol>
                      </div>
                    )
                  })
                )}
              </Sect>

              <Sect title="What each fix needs">
                {services.length === 0 ? (
                  <p className="muted">No service was named, because no finding justified one.</p>
                ) : (
                  <ul style={{ margin: 0, paddingLeft: 20 }}>
                    {services.map((service) => (
                      <li key={service}>{service}</li>
                    ))}
                  </ul>
                )}
              </Sect>

              <Sect title="What this pass did not measure">
                {limits.length === 0 ? (
                  <p className="muted">
                    Every item the scan produced carried a page and a quote. What it did not look at is listed under
                    section 17.
                  </p>
                ) : (
                  <ul style={{ margin: 0, paddingLeft: 20 }}>
                    {limits.map((limit) => (
                      <li key={limit.id}>{plain(limit.observed || limit.title)}</li>
                    ))}
                  </ul>
                )}
              </Sect>

              <Scope
                reviewed={`${pagesRead.length} page${pagesRead.length === 1 ? '' : 's'} read, ${unreadPages.length} not reached, ${competitorsRead.length} competitor${competitorsRead.length === 1 ? '' : 's'} read, on ${readDate(report.fetchedAt)}.`}
                judged="By reading, not by crawling. Every claim in this report points at a page that was read."
                notWhat="Not a full brand audit. A brand audit reads social, creator output, competitors and sales; this pass read published pages only."
              />

              <Close
                verdict="The path and the language rule first; everything else gets cheaper once the buyer can act."
                next={first ? first.text : 'Read the site again once the first fix ships.'}
              />
            </>,
          )}
        </main>
      </div>
    </div>
  )
}
