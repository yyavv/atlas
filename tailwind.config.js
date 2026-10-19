/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      // Every color is a CSS variable (see src/index.css) so themes and the
      // accent color can be switched at runtime.
      colors: {
        surface: {
          0: 'rgb(var(--surface-0) / <alpha-value>)', // app background
          1: 'rgb(var(--surface-1) / <alpha-value>)', // panels / sidebar
          2: 'rgb(var(--surface-2) / <alpha-value>)', // raised cards, input
          3: 'rgb(var(--surface-3) / <alpha-value>)', // hover / active
        },
        border: {
          DEFAULT: 'var(--border)',
          strong: 'var(--border-strong)',
        },
        content: {
          primary: 'rgb(var(--content-primary) / <alpha-value>)',
          secondary: 'rgb(var(--content-secondary) / <alpha-value>)',
          tertiary: 'rgb(var(--content-tertiary) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--accent) / <alpha-value>)',
          hover: 'rgb(var(--accent-hover) / <alpha-value>)',
          subtle: 'rgb(var(--accent) / 0.12)',
        },
        code: 'var(--code-bg)',
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'Helvetica',
          'Arial',
          'sans-serif',
        ],
        serif: ['ui-serif', 'Georgia', 'Cambria', 'Times New Roman', 'serif'],
        mono: [
          'JetBrains Mono',
          'SF Mono',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      // rem-based so Settings → Appearance → interface size can scale the UI
      // by changing the root font size (16px = these exact pixel sizes).
      fontSize: {
        xs: ['0.75rem', { lineHeight: '1rem' }], // 12px
        sm: ['0.8125rem', { lineHeight: '1.25rem' }], // 13px
        base: ['0.875rem', { lineHeight: '1.375rem' }], // 14px
        md: ['0.9375rem', { lineHeight: '1.5rem' }], // 15px
        lg: ['1.0625rem', { lineHeight: '1.625rem' }], // 17px
      },
      borderRadius: {
        lg: '10px',
        xl: '14px',
        '2xl': '18px',
      },
      maxWidth: {
        chat: 'var(--chat-width)',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in-fast': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        // Message bubbles: user from the right, assistant rising up.
        'slide-in-right': {
          '0%': { opacity: '0', transform: 'translateX(12px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translateX(0) scale(1)' },
        },
        'rise-in': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        // Modals and popovers grow out of their anchor.
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'pop-in': {
          '0%': { opacity: '0', transform: 'translateY(6px) scale(0.97)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        // Icon confirmations (copied ✓, toggles).
        pop: {
          '0%': { transform: 'scale(0.5)', opacity: '0' },
          '60%': { transform: 'scale(1.2)', opacity: '1' },
          '100%': { transform: 'scale(1)' },
        },
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%, 60%': { transform: 'translateX(-6px)' },
          '40%, 80%': { transform: 'translateX(6px)' },
        },
        // "Model is warming up" typing dots.
        'dot-bounce': {
          '0%, 80%, 100%': { transform: 'translateY(0)', opacity: '0.35' },
          '40%': { transform: 'translateY(-4px)', opacity: '1' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-5px)' },
        },
        // Soft accent halo behind the logo on the start screen.
        halo: {
          '0%, 100%': { opacity: '0.35', transform: 'scale(0.9)' },
          '50%': { opacity: '0.7', transform: 'scale(1.15)' },
        },
        // 💡 switching on: a little wiggle.
        'bulb-on': {
          '0%': { transform: 'rotate(0) scale(1)' },
          '30%': { transform: 'rotate(-14deg) scale(1.2)' },
          '60%': { transform: 'rotate(10deg) scale(1.1)' },
          '100%': { transform: 'rotate(0) scale(1)' },
        },
        // Pulsing glow while the model is thinking.
        glow: {
          '0%, 100%': { filter: 'drop-shadow(0 0 0 rgb(251 191 36 / 0))' },
          '50%': { filter: 'drop-shadow(0 0 5px rgb(251 191 36 / 0.9))' },
        },
        'spin-in': {
          '0%': { transform: 'rotate(-90deg) scale(0.6)', opacity: '0' },
          '100%': { transform: 'rotate(0) scale(1)', opacity: '1' },
        },
        stripes: {
          '0%': { backgroundPosition: '0 0' },
          '100%': { backgroundPosition: '1rem 0' },
        },
        blink: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0' },
        },
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.18s ease-out',
        'fade-in-fast': 'fade-in-fast 0.12s ease-out',
        'slide-in-right': 'slide-in-right 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
        'rise-in': 'rise-in 0.35s cubic-bezier(0.22, 1, 0.36, 1) both',
        'scale-in': 'scale-in 0.18s cubic-bezier(0.22, 1, 0.36, 1)',
        'pop-in': 'pop-in 0.16s cubic-bezier(0.22, 1, 0.36, 1)',
        pop: 'pop 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
        shake: 'shake 0.4s ease-in-out',
        'dot-bounce': 'dot-bounce 1.2s ease-in-out infinite',
        float: 'float 4s ease-in-out infinite',
        halo: 'halo 4s ease-in-out infinite',
        'bulb-on': 'bulb-on 0.45s ease-out',
        glow: 'glow 1.6s ease-in-out infinite',
        'spin-in': 'spin-in 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
        stripes: 'stripes 0.6s linear infinite',
        blink: 'blink 1s step-end infinite',
        shimmer: 'shimmer 2.2s linear infinite',
      },
    },
  },
  plugins: [],
}
