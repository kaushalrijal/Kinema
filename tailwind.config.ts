import type { Config } from 'tailwindcss'

const config: Config = {
  darkMode: "class",
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        poppins: ['var(--font-poppins)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-poppins)', 'system-ui', 'sans-serif'],
      },
      colors: {
        // The one action color — buttons, focus, active state. Never decoration.
        accent: 'rgb(var(--accent) / <alpha-value>)',
        'accent-strong': 'rgb(var(--accent-strong) / <alpha-value>)',
        'on-accent': 'rgb(var(--accent-contrast) / <alpha-value>)',

        // Ink & paper: the mark's polarity, retinted per theme.
        // paper = page ground, cell = raised surface (cards, caption cells),
        // ink = primary type + frames, ink-2 = secondary type.
        paper: 'rgb(var(--paper) / <alpha-value>)',
        cell: 'rgb(var(--cell) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        'ink-2': 'rgb(var(--ink-2) / <alpha-value>)',

        // Perf rails: band color and hole color of the sprocket divider.
        rail: 'rgb(var(--rail) / <alpha-value>)',
        perf: 'rgb(var(--perf) / <alpha-value>)',
      },
    },
  },
  plugins: [],
}

export default config
