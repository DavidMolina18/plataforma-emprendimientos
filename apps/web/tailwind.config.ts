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
        canvas: '#040714',
        abyss: '#010104',
        carbon: '#1e1f24',
        slateVeil: '#282a36',
        electricCyan: '#33ddff',
        tealPulse: '#02d6e8',
        luminous: '#fafafa',
        mist: '#b7b8bd',
        deepInk: '#02172a',
      },
    },
  },
  plugins: [],
};

export default config;

