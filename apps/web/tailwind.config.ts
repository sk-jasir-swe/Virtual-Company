import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      screens: {
        xs: '400px',
        '3xl': '1920px',
        '4xl': '2560px',
      },
      fontFamily: {
        serif: [
          '"Instrument Serif"',
          'Georgia',
          '"Times New Roman"',
          'serif',
        ],
        sans: [
          '"Plus Jakarta Sans"',
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Text"',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
        mono: [
          '"IBM Plex Mono"',
          '"SF Mono"',
          '"JetBrains Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'monospace',
        ],
      },
      colors: {
        paper: {
          50: '#FAF8F4',
          100: '#F4F1EA',
          200: '#EAE5DA',
          300: '#DDD7CA',
          400: '#CBC3B3',
        },
        ink: {
          950: '#11100E',
          900: '#171614',
          800: '#272522',
          700: '#403D37',
          500: '#696359',
          400: '#8E887C',
        },
        studio: {
          emerald: '#1E6E46',
          amber: '#B4690E',
          brick: '#B84A2E',
          slate: '#254E70',
          walnut: '#7F5934',
        },
      },
      boxShadow: {
        room: '0 1px 2px rgba(26, 25, 23, 0.04)',
        'room-active': '0 0 0 1.5px #1A1917, 0 4px 14px rgba(26, 25, 23, 0.07)',
        dock: '0 8px 30px rgba(26, 25, 23, 0.12), 0 1px 2px rgba(26, 25, 23, 0.06)',
      },
    },
  },
  plugins: [],
};

export default config;
