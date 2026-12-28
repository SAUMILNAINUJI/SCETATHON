/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        forest: '#0F2925',
        'teal-deep': '#095C54',
        'teal-mid': '#12806F',
        mint: '#10B981',
        'mint-soft': '#B8E0D7',
        'mint-pale': '#E6F4F1',
        canvas: '#F6F9F8',
        ink: '#0F172A',
        muted: '#64748B',
        danger: '#B91C1C',
        emerald: {
          50: '#E6F4F1',
          100: '#B8E0D7',
          500: '#10B981',
          600: '#12806F',
          700: '#095C54',
          800: '#095C54',
          900: '#0F2925',
        },
        teal: {
          50: '#E6F4F1',
          500: '#12806F',
          600: '#095C54',
        },
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        display: ['Poppins', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
