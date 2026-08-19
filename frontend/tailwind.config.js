/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Poppins', '-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', '"SF Pro Text"', '"SF Pro"', '"Helvetica Neue"', 'Helvetica', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        panel: '0 1px 3px rgba(9, 30, 66, 0.08), 0 6px 16px rgba(9, 30, 66, 0.06)',
      },
      colors: {
        brand: {
          50: '#ecfdf5',
          100: '#d1fae5',
          300: '#6ee7b7',
          500: '#059669',
          700: '#047857',
          900: '#064e3b',
        },
        enterprise: {
          line: 'var(--border-light)',
          panel: 'var(--bg-card)',
          'panel-hover': 'var(--panel-hover)',
          bg: 'var(--bg-main)',
          text: 'var(--text-main)',
          muted: 'var(--text-muted)',
        },
      },
    },
  },
  plugins: [],
};
