import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          green: '#006A4E',
          greenHover: '#00563F',
          crimson: '#E63950',
          bg: '#EDF2EE',
          text: '#17251E',
          muted: '#5B6B62',
        },
        status: {
          successText: '#14532D',
          successBg: '#DCFCE7',
          warningText: '#78350F',
          warningBg: '#FEF3C7',
          dangerText: '#7F1D1D',
          dangerBg: '#FEE2E2',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Hind Siliguri"', 'system-ui', 'sans-serif'],
        bangla: ['"Hind Siliguri"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        glass: '16px',
      },
      boxShadow: {
        glass: '0 14px 38px -12px rgba(23, 37, 30, 0.12), 0 2px 8px -2px rgba(23, 37, 30, 0.06)',
        glassSm: '0 8px 20px -8px rgba(23, 37, 30, 0.10), 0 1px 4px -1px rgba(23, 37, 30, 0.05)',
      },
    },
  },
  plugins: [],
};

export default config;
