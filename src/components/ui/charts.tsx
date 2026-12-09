import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { chartColors } from '@/design/tokens'
import { EVIDENCE_LABELS } from '@/domain/constants'
import type { EvidenceSource } from '@/domain/types'

const axisStyle = { fontSize: 12, fill: chartColors.axis }

export function ScoreTrendChart({
  data,
}: {
  data: { label: string; health: number | null; coverage: number; confidence: number }[]
}) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
          <CartesianGrid stroke={chartColors.grid} vertical={false} />
          <XAxis dataKey="label" tick={axisStyle} axisLine={{ stroke: chartColors.grid }} tickLine={false} />
          <YAxis domain={[0, 100]} tick={axisStyle} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E4E7E2', fontSize: 12 }} />
          <Line type="monotone" dataKey="health" name="Health score" stroke={chartColors.series[0]} strokeWidth={2} dot={{ r: 3 }} connectNulls />
          <Line type="monotone" dataKey="coverage" name="Data coverage" stroke={chartColors.series[2]} strokeWidth={1.5} strokeDasharray="4 3" dot={false} />
          <Line type="monotone" dataKey="confidence" name="Confidence" stroke={chartColors.series[3]} strokeWidth={1.5} strokeDasharray="4 3" dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export function CategoryComparisonChart({
  data,
}: {
  data: { category: string; current: number | null; previous: number | null }[]
}) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }} barGap={2}>
          <CartesianGrid stroke={chartColors.grid} vertical={false} />
          <XAxis dataKey="category" tick={axisStyle} axisLine={{ stroke: chartColors.grid }} tickLine={false} interval={0} />
          <YAxis domain={[0, 100]} tick={axisStyle} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E4E7E2', fontSize: 12 }} />
          <Bar dataKey="previous" name="Previous" fill="#D8DCD5" radius={[4, 4, 0, 0]} />
          <Bar dataKey="current" name="Current" fill={chartColors.series[0]} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

const EVIDENCE_COLORS: Record<EvidenceSource, string> = {
  verified: '#27865A',
  client_provided: '#4788CE',
  assumption: '#D99A35',
  missing: '#D95757',
}

export function EvidenceDonut({ mix }: { mix: Record<EvidenceSource, number> }) {
  const data = (Object.keys(mix) as EvidenceSource[])
    .filter((key) => mix[key] > 0)
    .map((key) => ({ name: EVIDENCE_LABELS[key], value: mix[key], key }))

  if (data.length === 0) {
    return <p className="py-10 text-center text-meta text-muted">No findings recorded yet.</p>
  }

  return (
    <div className="flex items-center gap-4">
      <div className="h-40 w-40 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={44} outerRadius={68} paddingAngle={2}>
              {data.map((entry) => (
                <Cell key={entry.key} fill={EVIDENCE_COLORS[entry.key]} />
              ))}
            </Pie>
            <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E4E7E2', fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="flex flex-col gap-1.5">
        {data.map((entry) => (
          <li key={entry.key} className="flex items-center gap-2 text-meta">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: EVIDENCE_COLORS[entry.key] }} />
            <span className="text-ink">{entry.name}</span>
            <span className="tabular text-muted">{entry.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
