import type { Config } from "tailwindcss";

// FairCycle design tokens, taken from AppCyclers' AYAT site (ayat.africa):
// deep green #00553A hero, lime #A4CE4E buttons with dark text, olive #6B8E23 bands,
// black footer, light grey #F9F9F9 sections, Montserrat type, 4px button corners.
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#333333",
        paper: "#F9F9F9",
        brand: {
          50: "#EAF4EE",
          100: "#CFE6D8",
          200: "#A9D2BA",
          600: "#1C7A55",
          700: "#0E6646",
          800: "#00553A",
          900: "#00432E",
        },
        // lime accent (AYAT buttons and highlights)
        sun: { 100: "#F1F8E2", 300: "#B8D766", 400: "#A4CE4E", 500: "#93BD41", 600: "#557219" },
        olive: "#557219", // AYAT uses #6B8E23; slightly deeper so white text is readable
        leaf: { 50: "#F1F8E2", 600: "#6B8E23", 700: "#557219" },
        clay: { 50: "#FBEDE9", 400: "#C9634A", 600: "#B6452C" },
      },
      fontFamily: {
        display: ['"Montserrat"', "ui-sans-serif", "system-ui", "sans-serif"],
        body: ['"Montserrat"', "ui-sans-serif", "system-ui", "sans-serif"],
      },
      maxWidth: { site: "1200px" },
    },
  },
  plugins: [],
};
export default config;
