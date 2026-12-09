/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--color-bg)',
        surface: 'var(--color-surface)',
        'surface-elev': 'var(--color-surface-elev)',
        correct: 'var(--color-correct)',
        pending: 'var(--color-pending)',
        error: 'var(--color-error)',
        accent: 'var(--color-accent)',
        'accent-ink': 'var(--color-accent-ink)',
        ok: 'var(--color-ok)',
        drs: 'var(--color-drs)',
      },
      fontFamily: {
        display: ['var(--font-display)'],
        mono: ['var(--font-mono)'],
      },
      borderRadius: {
        none: '0px',
        DEFAULT: '0px',
      },
      borderColor: {
        hairline: 'var(--color-hairline)',
      },
    },
  },
  plugins: [],
};
