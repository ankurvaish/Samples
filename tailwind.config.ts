import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef6ff',
          100: '#d9ebff',
          200: '#bcdcff',
          300: '#8ec6ff',
          400: '#59a6ff',
          500: '#3385fc',
          600: '#1f66f1',
          700: '#1850dd',
          800: '#1a43b3',
          900: '#1b3c8d',
        },
        positive: '#16a34a',
        negative: '#dc2626',
        warn: '#d97706',
      },
    },
  },
  plugins: [],
};

export default config;
