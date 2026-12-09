/**
 * Central design tokens. Components read from here (or the Tailwind theme)
 * rather than hardcoding values, per the design system rules in the brief.
 */
export const colors = {
  canvas: '#F5F6F3',
  surface: '#FFFFFF',
  ink: '#111318',
  muted: '#777F89',
  line: '#E4E7E2',
  dark: '#20242B',
  accent: '#B8F36B',
  accentSoft: '#EEFBD8',
  success: '#27865A',
  warning: '#D99A35',
  critical: '#D95757',
  info: '#4788CE',
  neutral: '#8B929C',
} as const

export const radius = { button: '8px', card: '12px' } as const

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, '2xl': 32, '3xl': 48 } as const

export const typeScale = {
  pageTitle: { size: 30, min: 28, max: 32 },
  sectionHeading: { size: 21, min: 20, max: 22 },
  cardHeading: { size: 16, min: 15, max: 16 },
  body: { size: 14 },
  secondary: { size: 13, min: 12, max: 13 },
  kpi: { size: 34, min: 30, max: 36 },
} as const

/** Recharts palette - semantic, not decorative. */
export const chartColors = {
  series: ['#20242B', '#B8F36B', '#4788CE', '#D99A35', '#27865A', '#8B929C', '#D95757'],
  grid: '#E4E7E2',
  axis: '#777F89',
} as const
