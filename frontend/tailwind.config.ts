import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        surface: {
          950: "#07090f",
          900: "#0c101b",
          850: "#111726",
          800: "#171f33",
        },
      },
      boxShadow: {
        glow: "0 0 32px -8px rgba(99, 102, 241, 0.35)",
      },
    },
  },
  plugins: [],
};

export default config;
