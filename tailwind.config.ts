import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        nero: "#070707",
        avorio: {
          DEFAULT: "#F0EDE8",
          90: "rgba(240, 237, 232, 0.90)",
          75: "rgba(240, 237, 232, 0.75)",
          60: "rgba(240, 237, 232, 0.60)",
          40: "rgba(240, 237, 232, 0.40)",
          25: "rgba(240, 237, 232, 0.25)",
          15: "rgba(240, 237, 232, 0.15)",
          '08': "rgba(240, 237, 232, 0.08)",
          '04': "rgba(240, 237, 232, 0.04)",
        },
        caldo: {
          DEFAULT: "#E5A93C",
          glow: "rgba(229, 169, 60, 0.25)",
        },
        smeraldo: {
          DEFAULT: "#10B981",
          glow: "rgba(16, 185, 129, 0.25)",
        },
        elettrico: {
          DEFAULT: "#0090FF",
          glow: "rgba(0, 144, 255, 0.25)",
        },
      },
      fontFamily: {
        sans: ["Archivo", "Syne", "system-ui", "-apple-system", "sans-serif"],
        display: ["Archivo", "Syne", "sans-serif"],
        mono: ["JetBrains Mono", "Geist Mono", "Menlo", "monospace"],
      },
      transitionTimingFunction: {
        "lorenzo-drop": "cubic-bezier(0.55, 0, 1, 0.45)",
        "lorenzo-release": "cubic-bezier(0.55, 0, 0.75, 0.2)",
        "lorenzo-apple": "cubic-bezier(0.16, 1, 0.3, 1)",
      },
      animation: {
        "reticle-spin": "reticleSpin 12s linear infinite",
        "pulse-subtle": "pulseSubtle 4s ease-in-out infinite",
        "shutter-up": "shutterUp 0.85s cubic-bezier(0.16, 1, 0.3, 1) forwards",
      },
      keyframes: {
        reticleSpin: {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
        pulseSubtle: {
          "0%, 100%": { opacity: "0.4" },
          "50%": { opacity: "0.8" },
        },
        shutterUp: {
          "0%": { transform: "translateY(100%)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
