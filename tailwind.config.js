/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      screens: {
        // Laptop screens with little height (1366×768 and similar): denser sidebar so it fits without scrolling.
        short: { raw: '(min-width: 1024px) and (max-height: 820px)' },
        tiny: { raw: '(min-width: 1024px) and (max-height: 640px)' },
      },
      colors: {
        // Read from CSS variables so the system color can be changed at runtime (shared/branding/theme.ts).
        primary: Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
          .map((shade) => [shade, `rgb(var(--primary-${shade}) / <alpha-value>)`])),
        accent: {
          50: '#fdf2f5',
          100: '#f9dfe7',
          500: '#ba2e55',
          600: '#9e1c43',
          700: '#801535',
        },
        surface: {
          DEFAULT: '#f8fafc',
          muted: '#f1f5f9',
        },
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.25rem',
      },
      boxShadow: {
        card: '0 1px 2px 0 rgba(0,0,0,0.04), 0 1px 3px 0 rgba(0,0,0,0.06)',
        'card-hover': '0 4px 12px 0 rgba(0,0,0,0.08)',
      },
    },
  },
  plugins: [],
};
