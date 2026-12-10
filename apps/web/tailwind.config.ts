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
        sans: [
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
          50: '#FAF9F6',
          100: '#F6F5F1',
          200: '#ECEAE3',
          300: '#E1DDD3',
          400: '#CFC9BC',
        },
        ink: {
          900: '#1A1917',
          700: '#423F39',
          500: '#6B665D',
          400: '#8F897E',
        },
        studio: {
          emerald: '#1F7A4C',
          amber: '#B4690E',
          brick: '#B43C2F',
          slate: '#2B5B84',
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
