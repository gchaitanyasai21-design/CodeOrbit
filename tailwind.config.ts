import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#07080b',
          900: '#0b0d12',
          850: '#0f1219',
          800: '#141821',
          700: '#1b2030',
          600: '#252c40',
          500: '#343d57'
        },
        accent: {
          DEFAULT: '#8b5cf6',
          bright: '#a78bfa',
          soft: '#c4b5fd'
        },
        status: {
          green: '#34d399',
          yellow: '#fbbf24',
          red: '#f87171',
          gray: '#64748b'
        }
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['var(--font-jetbrains-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(139, 92, 246, 0.35), 0 0 42px -10px rgba(139, 92, 246, 0.65)',
        'glow-green': '0 0 0 1px rgba(52, 211, 153, 0.35), 0 0 42px -10px rgba(52, 211, 153, 0.65)',
        card: '0 1px 0 0 rgba(255, 255, 255, 0.04) inset, 0 20px 50px -30px rgba(0, 0, 0, 0.9)'
      },
      keyframes: {
        'pulse-soft': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.55' }
        },
        'dash-flow': {
          to: { strokeDashoffset: '-24' }
        },
        float: {
          '0%, 100%': { transform: 'translateY(-4px)' },
          '50%': { transform: 'translateY(4px)' }
        },
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' }
        },
        'flash-green': {
          '0%': { boxShadow: '0 0 0 0 rgba(52, 211, 153, 0.7)' },
          '100%': { boxShadow: '0 0 0 28px rgba(52, 211, 153, 0)' }
        }
      },
      animation: {
        'pulse-soft': 'pulse-soft 2.4s ease-in-out infinite',
        'dash-flow': 'dash-flow 1.2s linear infinite',
        float: 'float 7s ease-in-out infinite',
        'fade-up': 'fade-up 0.5s ease-out both',
        'flash-green': 'flash-green 0.9s ease-out 1'
      }
    }
  },
  plugins: []
}

export default config
