/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        shell: '#f6f7f4',
        ink: '#142022',
        mist: '#dbe2dd',
        tag: {
          green: '#206d37',
          plain: '#9c8b67',
          misc: '#c1e803',
        },
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'ui-sans-serif', 'sans-serif'],
        body: ['"Space Grotesk"', 'ui-sans-serif', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        card: '0 14px 40px -24px rgba(10, 21, 23, 0.28)',
      },
      backgroundImage: {
        'soft-radial':
          'radial-gradient(circle at top, rgba(32, 108, 74, 0.12) 0, rgba(255, 255, 255, 0) 52%)',
      },
      keyframes: {
        rise: {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        rise: 'rise 650ms ease-out both',
      },
    },
  },
  plugins: [],
}
