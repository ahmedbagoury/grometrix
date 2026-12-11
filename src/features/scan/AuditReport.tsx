import { useMemo, useState, type ReactNode } from 'react'
import './audit.css'
import { MessageCircle } from 'lucide-react'
import {
  isUnknown,
  pageFor,
  type ScanPage,
  type ScanReport,
} from '@/domain/scan'
import {
  actionPlan,
  checkAnswer,
  everyFinding,
  readActions,
  type Finding,
  type PlannedAction,
} from './reportModel'
import { AUTHOR, gateReport, pageWasRead, reportCopy, reportFacts, sortFindings } from './reportGate'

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

const SPINE: { group: string; tab: number; range: string; items: { n: number; title: string; tab: number }[] }[] = [
  {
    group: 'Diagnosis & brief',
    tab: 1,
    range: '01-06',
    items: [
      { n: 1, title: 'Where it stands, in one page', tab: 1 },
      { n: 2, title: 'Executive diagnosis', tab: 1 },
      { n: 3, title: 'Who it serves', tab: 1 },
      { n: 4, title: 'Pages read', tab: 1 },
      { n: 5, title: 'What each page says', tab: 1 },
      { n: 6, title: 'Evidence discipline', tab: 1 },
    ],
  },
  {
    group: 'Journey & problems',
    tab: 2,
    range: '07-08',
    items: [
      { n: 7, title: 'The path a buyer takes', tab: 2 },
      { n: 8, title: 'The findings', tab: 2 },
    ],
  },
  {
    group: 'Positioning & rivals',
    tab: 3,
    range: '09-11',
    items: [
      { n: 9, title: 'What the pages claim', tab: 3 },
      { n: 10, title: 'The comparison set', tab: 3 },
      { n: 11, title: 'Where the comparison stops', tab: 3 },
    ],
  },
  {
    group: 'Content & language',
    tab: 4,
    range: '12-13',
    items: [
      { n: 12, title: 'Language and copy', tab: 4 },
      { n: 13, title: 'Structure and access', tab: 4 },
    ],
  },
  {
    group: 'Roadmap & method',
    tab: 5,
    range: '14-17',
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

/** A business name with the scan's own qualifiers taken out of it. */
function brandName(name: string): string {
  return String(name ?? '')
    .replace(/\s*\(deterministic\)/gi, '')
    .replace(/\s*\((preview|staging|test)\)/gi, '')
    .trim()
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

/** What a finding with no recorded priority is labelled by: how it is evidenced. */
function evidenceWord(finding: Finding): string {
  if (finding.evidence.kinds.includes('measured')) return 'measured'
  if (finding.evidence.kinds.includes('quote')) return 'quoted'
  return 'rendered'
}

function saysSomethingNew(line: string | undefined, title: string): boolean {
  const a = plain(line ?? '').replace(/[^a-z0-9]+/gi, ' ').trim().toLowerCase()
  const b = plain(title ?? '').replace(/[^a-z0-9]+/gi, ' ').trim().toLowerCase()
  if (!a) return false
  return a !== b
}

function Evidence({ report, finding }: { report: ScanReport; finding: Finding }) {
  const [broken, setBroken] = useState(false)
  const page = pageFor(report, finding.sourceUrl)
  const shot = finding.evidence.renderUrl ?? page?.screenshotUrl ?? null
  const source = finding.sourceUrl ? host(finding.sourceUrl) : 'No page recorded'
  const { quote, measured, measuredBy, kinds, absent } = finding.evidence
  const mark = quote
    ? 'Quoted from the page'
    : measured
      ? 'Measured on the page'
      : absent
        ? 'Checked, and not there'
        : 'The page as it renders'

  const body = (
    <>
      {measured ? (
        <p className="meas">
          <span className="measby">{plain(measuredBy || 'Measured on the page')}</span>
          {plain(measured)}
        </p>
      ) : null}
      {quote ? <p className="quoteline">&ldquo;{plain(quote)}&rdquo;</p> : null}
      {absent ? (
        <p className="meas">
          <span className="measby">Requested in this pass</span>
          {plain(absent.url)}
          {absent.result && absent.result !== measured ? ` -> ${plain(absent.result)}` : ''}
        </p>
      ) : null}
    </>
  )

  if (shot && !broken) {
    return (
      <div className="v">
        <figure className="shot">
          <div className="frame">
            <img src={shot} alt={`Render of ${source}`} onError={() => setBroken(true)} />
            <span className={`mark${kinds.includes('measured') ? ' measured' : ''}`}>{mark}</span>
          </div>
          <figcaption>
            {body}
            <cite>
              {source} &mdash; {absent ? 'checked' : 'read'} {readDate(absent?.at || report.fetchedAt)}
            </cite>
          </figcaption>
        </figure>
      </div>
    )
  }

  // No render came back: the quote or the measurement stands on its own, with
  // the page it was read from. Nothing is printed about the missing render.
  return (
    <div className="v">
      <div className="ev">
        {body}
        <cite>
          {source} &mdash; {absent ? 'checked' : 'read'} {readDate(absent?.at || report.fetchedAt)}
        </cite>
      </div>
    </div>
  )
}

function FindingCard({ report, finding }: { report: ScanReport; finding: Finding }) {
  return (
    <article className="finding">
      <div className="bar">
        <span className={`chip ${finding.priority === 'none' ? 'evidence' : priorityChip(finding)}`}>
          {finding.priority === 'none' ? evidenceWord(finding) : priorityChip(finding)}
        </span>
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

function SpineList({ tab, onPick }: { tab: number; onPick: (tab: number) => void }) {
  return (
    <ol>
      {SPINE.map((group) => (
        <li key={group.group} className={tab === group.tab ? 'grp on' : 'grp'}>
          <span className="grp-head">
            <span className="grp-name">{group.group}</span>
            <span className="grp-range">{group.range}</span>
          </span>
          <ul>
            {group.items.map((item) => (
              <li key={item.n}>
                <button
                  type="button"
                  className={tab === item.tab ? 'sub on' : 'sub'}
                  onClick={() => onPick(item.tab)}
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
  )
}

/** The last block of the report: who wrote it, what he does, how to reach him. */
function AuthorBlock() {
  return (
    <section className="author">
      <div>
        <p className="label">The audit is by</p>
        <h3>{AUTHOR.name}</h3>
        <p>{AUTHOR.what}</p>
      </div>
      <a className="wa" href={AUTHOR.contact} target="_blank" rel="noreferrer">
        <MessageCircle size={18} aria-hidden />
        <span>{AUTHOR.contactLabel}</span>
      </a>
    </section>
  )
}

/** What a client sees instead of a report that failed its own assertions. */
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
        {pages.map((page) => {
          const read = pageWasRead(page)
          return (
            <tr key={page.url}>
              <td>{host(page.url)}</td>
              <td>{page.status ?? 'no answer'}</td>
              {read ? (
                <>
                  <td>{page.words}</td>
                  <td>{page.prices.length ? page.prices.slice(0, 3).join(' · ') : 'none read'}</td>
                  <td>{page.hasForm ? 'yes' : 'no'}</td>
                </>
              ) : (
                <td colSpan={3} className="unread">
                  Not read: {page.error ? plain(page.error) : `the page answered ${page.status ?? 'nothing'}`}. Nothing is
                  counted from it.
                </td>
              )}
            </tr>
          )
        })}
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
  const [railOpen, setRailOpen] = useState(false)

  const { findings: candidates, limits } = useMemo(() => everyFinding(report), [report])
  // Every finding is sorted before a line of it is shown: the verified ones are the
  // report, the rest are listed in their own section and never counted.
  const sort = useMemo(() => sortFindings(report, candidates), [report, candidates])
  const findings = sort.verified
  const facts = useMemo(
    () => reportFacts(report, findings, sort.unverified.length),
    [report, findings, sort.unverified.length],
  )
  const say = useMemo(() => reportCopy(facts), [facts])
  // The gate still runs on every finding and every sentence. It demotes rather than
  // withholds, so the report always renders.
  const gate = useMemo(() => gateReport(report, candidates, say), [report, candidates, say])
  const plan = useMemo(() => {
    const unread = new Set(report.pages.filter((page) => !pageWasRead(page)).map((page) => page.url))
    return actionPlan(readActions(report), findings, unread)
  }, [report, findings])

  // A wrong number is never printed: if the author assertions fail, the block is
  // left out rather than shown wrong.
  const authorOk = gate.issues.every((issue) => !issue.rule.startsWith('author'))
  const pagesRead = report.pages.filter(pageWasRead)
  const top = findings[0]
  const first = plan[0]
  const services = Array.from(new Set(findings.map((finding) => finding.service).filter(Boolean)))
  const competitors = report.competitors ?? []
  const competitorsRead = competitors.filter((row) => row.reached)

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

  const verdictHeadline = top ? top.title : 'No finding in this pass could carry evidence.'
  const verdictBody = top
    ? top.impact.trim() || top.observed.trim()
    : `The scan read ${say.counts}. Every candidate was checked against the page it came from and none of them could show one.`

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
                <span>Print / Save as PDF</span>
              </button>
            </div>
          </div>
        </div>
        <div className="tabbar">
          <button type="button" className="rail-open" onClick={() => setRailOpen(true)}>
            17 sections
          </button>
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
          <SpineList tab={tab} onPick={setTab} />
          <div className="foot">
            Every finding carries its evidence: a quote, a measured value or a render of the page. No scores, no
            estimates, no invented metrics.
          </div>
        </aside>

        {railOpen ? (
          <div className="rail-sheet" role="dialog" aria-label="The 17 sections">
            <div className="rail-sheet-in">
              <div className="rail-sheet-head">
                <span className="label">The audit · 17 sections</span>
                <button type="button" className="rail-close" onClick={() => setRailOpen(false)}>
                  Close
                </button>
              </div>
              <SpineList
                tab={tab}
                onPick={(next) => {
                  setTab(next)
                  setRailOpen(false)
                }}
              />
            </div>
          </div>
        ) : null}

        <main>
          {panel(
            1,
            <>
              <div className="crumb">
                <span className="num">Tab 01 · sections 01-06</span>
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

              <Sect title="Where it stands, in one page" count={say.counts}>
                <p className="standfirst" style={{ marginTop: 0 }}>
                  {plain(report.business.whatItIs)}
                </p>
                <p className="muted" style={{ marginTop: 12 }}>
                  {say.checks}
                </p>
                {pagesRead.length === 0 ? (
                  <p className="muted" style={{ marginTop: 12 }}>
                    {`The body of ${host(report.finalUrl || report.url)} could not be read in this pass: it answered ${
                      report.pages[0]?.status ?? 'nothing'
                    }. What follows is what the pass could read without it, and nothing is claimed about what the site says.`}
                  </p>
                ) : null}
              </Sect>

              <Sect
                title="Executive diagnosis"
                count={findings.length === 1 ? '1 finding' : `${findings.length} findings`}
              >
                {findings.length === 0 ? (
                  <p className="muted">{say.evidence}</p>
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
                        {pageWasRead(page) ? (
                          <>
                            <td>{page.h1 ? plain(page.h1) : 'No heading'}</td>
                            <td>{page.description ? plain(page.description) : 'No description'}</td>
                          </>
                        ) : (
                          <td colSpan={2} className="unread">
                            Not read: {page.error ? plain(page.error) : `the page answered ${page.status ?? 'nothing'}`}.
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
</div>
              </Sect>

              <Sect title="Evidence discipline">
                <p>{say.evidence}</p>
                <p className="muted" style={{ marginTop: 8 }}>
                  {say.renders} {say.unread}
                </p>
              </Sect>

              <Scope
                reviewed={`${pagesRead.length} page${pagesRead.length === 1 ? '' : 's'} of ${host(report.finalUrl || report.url)}${competitorsRead.length ? ` and ${competitorsRead.length} comparator${competitorsRead.length === 1 ? '' : 's'}` : ''}, read on ${readDate(report.fetchedAt)}.`}
                judged="By reading the published pages, not by crawling. A finding is kept only where it can show its evidence: a sentence quoted from the page, a value a check measured on it, or a render of it. A page that did not answer is shown as not read and counts for nothing."
                notWhat="Not a score, not a benchmark, not a claim about sales or traffic. Nothing here is estimated or modelled."
              />

              <Close
                verdict={
                  top
                    ? `${top.title} That is the one that decides whether the rest matter.`
                    : 'No finding in this pass could carry evidence.'
                }
                next={first ? plain(first.text) : 'Read more of the site before deciding anything.'}
              />
            </>,
          )}

          {panel(
            2,
            <>
              <div className="crumb">
                <span className="num">Tab 02 · sections 07-08</span>
                <h2>Journey &amp; problems</h2>
              </div>
              <p className="standfirst">
                The pages in the order a buyer meets them, then every finding that carries its evidence.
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
                          {!pageWasRead(page)
                            ? `Not read: ${page.error ? plain(page.error) : `the page answered ${page.status ?? 'nothing'}`}.`
                            : `${page.words} words${page.prices.length ? ', prices shown' : ', no price shown'}${page.hasForm ? ', a form' : ''}`}
                        </td>
                        <td>
                          {!pageWasRead(page)
                            ? 'nothing is claimed from a page that did not answer'
                            : [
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
                  <p className="muted">{say.evidence}</p>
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
                verdict={top ? `The problems sit where the buyer has to work something out alone: ${top.title.toLowerCase()}` : 'No finding in this pass could carry evidence.'}
                next={first ? first.text : 'Read more of the site before acting.'}
              />
            </>,
          )}

          {panel(
            3,
            <>
              <div className="crumb">
                <span className="num">Tab 03 · sections 09-11</span>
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
                        <th>
                          <span className="cmp-name">{brandName(name)}</span>
                          <a className="cmp-domain" href={report.finalUrl || report.url} target="_blank" rel="noreferrer">
                            {host(report.finalUrl || report.url)}
                          </a>
                        </th>
                        {competitors.map((row) => (
                          <th key={row.url}>
                            <span className="cmp-name">{brandName(row.businessName || host(row.url))}</span>
                            <a className="cmp-domain" href={row.finalUrl || row.url} target="_blank" rel="noreferrer">
                              {host(row.finalUrl || row.url)}
                            </a>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {report.checks.map((check) => (
                        <tr key={check.id}>
                          <td>{check.label}</td>
                          <td>{checkAnswer(check.id, check.state)}</td>
                          {competitors.map((row) => {
                            const own = row.checks.find((item) => item.id === check.id)
                            return (
                              <td key={row.url}>
                                {!row.reached || !own ? 'Not read' : checkAnswer(check.id, own.state)}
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
                <p>{say.comparison}</p>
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
                <span className="num">Tab 04 · sections 12-13</span>
                <h2>Content &amp; language</h2>
              </div>
              <p className="standfirst">
                What the copy carries, in which language, and what the page structure does to a reader who arrives
                without context.
              </p>

              <Sect title="Language and copy">
                <p>
                  {say.language} The scan records the language of a page only when the page declares it, so this pass
                  does not claim which language carries which job beyond what is quoted below.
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
                        {pageWasRead(page) ? (
                          <>
                            <td>{page.h1 ? 'Present' : 'Missing'}</td>
                            <td>{page.images}</td>
                            <td>{page.imagesWithoutAlt}</td>
                          </>
                        ) : (
                          <td colSpan={3} className="unread">
                            Not read: {page.error ? plain(page.error) : `the page answered ${page.status ?? 'nothing'}`}.
                          </td>
                        )}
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
                <span className="num">Tab 05 · sections 14-17</span>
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

              <Sect
                title="What this pass could not verify"
                count={
                  sort.unverified.length + sort.failed.length === 0
                    ? undefined
                    : `${sort.unverified.length + sort.failed.length} items`
                }
              >
                <p className="muted" style={{ marginTop: 0 }}>
                  {say.unverified}
                </p>
                {sort.unverified.length === 0 && sort.failed.length === 0 && limits.length === 0 ? (
                  <p className="muted">
                    Every item the scan produced carried its evidence. What it did not look at is listed under section 17.
                  </p>
                ) : (
                  <ul style={{ margin: 0, paddingLeft: 20 }}>
                    {sort.unverified.map((verdict) => (
                      <li key={verdict.finding.id} style={{ marginBottom: 8 }}>
                        <strong>{plain(verdict.finding.title)}</strong>
                        <span className="muted"> &mdash; {plain(verdict.reason)}</span>
                      </li>
                    ))}
                    {sort.failed.map((verdict) => (
                      <li key={verdict.finding.id} style={{ marginBottom: 8 }}>
                        <strong>{plain(verdict.finding.title)}</strong>
                        <span className="muted"> &mdash; dropped, because {plain(verdict.reason)}</span>
                      </li>
                    ))}
                    {limits.map((limit) => (
                      <li key={limit.id}>{plain(limit.observed || limit.title)}</li>
                    ))}
                  </ul>
                )}
              </Sect>

              <Scope
                reviewed={`${say.scope} Read on ${readDate(report.fetchedAt)}.`}
                judged="By reading, not by crawling. Every claim in this report points at a page that was read."
                notWhat="Not a full brand audit. A brand audit reads social, creator output, competitors and sales; this pass read published pages only."
              />

              <Close
                verdict="The path and the language rule first; everything else gets cheaper once the buyer can act."
                next={first ? first.text : 'Read the site again once the first fix ships.'}
              />

              {authorOk ? <AuthorBlock /> : null}
            </>,
          )}
        </main>
      </div>
    </div>
  )
}
