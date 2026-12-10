/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F5F6F3',
        ink: '#111318',
        muted: '#666E79',
        line: '#E4E7E2',
        surface: '#FFFFFF',
        dark: '#20242B',
        accent: {
          DEFAULT: '#B8F36B',
          hover: '#A6E354',
          soft: '#EEFBD8',
          ink: '#2A3A0F',
        },
        success: '#27865A',
        warning: '#D99A35',
        critical: '#D95757',
        info: '#4788CE',
        neutral: '#8B929C',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        arabic: ['"IBM Plex Sans Arabic"', 'Inter', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      fontSize: {
        page: ['30px', { lineHeight: '38px', letterSpacing: '-0.02em', fontWeight: '600' }],
        section: ['21px', { lineHeight: '28px', letterSpacing: '-0.01em', fontWeight: '600' }],
        card: ['16px', { lineHeight: '24px', fontWeight: '600' }],
        body: ['14px', { lineHeight: '22px' }],
        meta: ['13px', { lineHeight: '20px' }],
        micro: ['12px', { lineHeight: '18px' }],
        kpi: ['34px', { lineHeight: '40px', letterSpacing: '-0.02em', fontWeight: '600' }],
      },
      borderRadius: {
        btn: '8px',
        card: '12px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(17, 19, 24, 0.04)',
        pop: '0 12px 32px rgba(17, 19, 24, 0.12)',
        focus: '0 0 0 3px rgba(184, 243, 107, 0.45)',
      },
      maxWidth: {
        shell: '1440px',
      },
      spacing: {
        sidebar: '240px',
      },
      transitionDuration: {
        DEFAULT: '150ms',
      },
    },
  },
  plugins: [],
}
