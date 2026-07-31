import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "#0A1633", 2: "#26314E", 3: "#57617A", 4: "#8B92A6", 5: "#B7BCC9" },
        paper: { DEFAULT: "#F1F0EA", 2: "#EAE9E1" },
        card: "#FFFFFF",
        line: { DEFAULT: "#DFDDD3", 2: "#EBE9E0" },
        sig: { DEFAULT: "#2B48FF", 2: "#1F38D8", bg: "#EDF0FF" },
        ok: { DEFAULT: "#0E7A4B", bg: "#E5F1EB" },
        warn: { DEFAULT: "#B0620A", bg: "#F7EEDC" },
        bad: { DEFAULT: "#C02626", bg: "#F9E8E8" },
        vio: { DEFAULT: "#7C3AED", bg: "#F1ECFB" },
      },
      fontFamily: {
        sans: ["var(--font-geist)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "monospace"],
      },
      letterSpacing: { display: "-0.04em", tightish: "-0.02em" },
      boxShadow: {
        s1: "0 1px 2px rgba(10,22,51,.05)",
        s2: "0 6px 22px rgba(10,22,51,.09)",
        s3: "0 24px 70px rgba(10,22,51,.18)",
        inset: "inset 0 0 30px rgba(10,22,51,.04)",
      },
      keyframes: {
        vin: { "0%": { opacity: "0", transform: "translateY(4px)" }, "100%": { opacity: "1", transform: "none" } },
      },
      animation: { vin: "vin .22s ease" },
    },
  },
  plugins: [],
};
export default config;
