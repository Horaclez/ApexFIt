/** @type {import('tailwindcss').Config} */
// Paleta "Apex": negro OLED real, neutros con un toque verde-grafito y una sola señal de color (menta -> hielo),
// la misma del ícono. Se sobreescriben zinc/emerald/sky para que toda la app tome el nuevo look.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        zinc: {
          50: '#f3f7f5',
          100: '#e6eeea',
          200: '#cfdbd5',
          300: '#aebdb5',
          400: '#86978e',
          500: '#5f7068',
          600: '#44524b',
          700: '#2e3a34',
          800: '#1d2622',
          900: '#121815',
          950: '#0a0e0c',
        },
        emerald: {
          300: '#86efc8',
          400: '#3fe0a4',
          500: '#19c98a',
          600: '#0fa672',
          700: '#0c825a',
          800: '#0d6648',
          900: '#0c4f39',
          950: '#052e21',
        },
        sky: {
          300: '#9bdcff',
          400: '#52c1fb',
          500: '#1fa6ec',
          600: '#1285c4',
          900: '#0c3a57',
          950: '#082638',
        },
      },
      fontFamily: {
        sans: ['Figtree', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['"Barlow Condensed"', 'Figtree', 'system-ui', 'sans-serif'],
        // Los números en la app usan font-mono: ahora son condensados y de ancho fijo
        mono: ['"Barlow Condensed"', 'Figtree', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        pop: { '0%': { transform: 'scale(0.85)' }, '60%': { transform: 'scale(1.12)' }, '100%': { transform: 'scale(1)' } },
        rise: { '0%': { opacity: '0', transform: 'translateY(6px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
      },
      animation: {
        pop: 'pop 220ms ease-out',
        rise: 'rise 260ms ease-out both',
      },
    },
  },
  plugins: [],
};
