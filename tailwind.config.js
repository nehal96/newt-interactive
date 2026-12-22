const plugin = require("tailwindcss/plugin");

// Neutrals read an "r g b" triple from globals.css, so a theme can swap them.
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const scale = (name, steps) =>
  Object.fromEntries(steps.map((step) => [step, token(`${name}-${step}`)]));

const UI_STACK = [
  "var(--font-ui)",
  "system-ui",
  "-apple-system",
  "Segoe UI",
  "sans-serif",
];

module.exports = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./ui/**/*.{js,ts,jsx,tsx,mdx}",
    "./viz/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      screens: {
        xs: "480px",
      },
      colors: {
        paper: token("paper"),
        white: token("white"),
        ink: scale("ink", [100, 200, 300, 400, 500, 600, 700, 800, 900]),
        glass: { pane: token("glass-pane"), edge: token("glass-edge") },
        card: { DEFAULT: token("card"), edge: token("card-edge") },
        pen: "#D9402B",
        "newt-blue": {
          50: "#e9f9ff",
          100: "#d5f5ff",
        },
        slate: scale("slate", [50, 100, 150, 200, 300, 400, 500, 600, 700, 800, 900, 950]),
        "evangelion-black": "#030001",
        "evangelion-orange": {
          50: "#fddcc9",
          100: "#faac7d",
          200: "#f99457",
          300: "#f87b31",
          400: "#f76f1e",
          500: "#E65B08",
          800: "#311302",
        },
        "evangelion-red": "#9f0000",
        "evangelion-green": "#55eeaa",
      },
      fontFamily: {
        // `avenir` is a local face, not a webfont — Inter catches the machines
        // that don't have it.
        body: ["avenir", "var(--font-ui)", "sans-serif"],
        ui: UI_STACK,
        // The default face for anything without a register class.
        sans: UI_STACK,
        mono: [
          "var(--font-mono)",
          "ui-monospace",
          "Menlo",
          "Consolas",
          "monospace",
        ],
        title: ["var(--font-title)", "Georgia", "serif"],
        "title-italic": ["var(--font-title-italic)", "Georgia", "serif"],
        logo: ["var(--font-logo)", "system-ui", "sans-serif"],
        quote: ["var(--font-quote)", "Georgia", "serif"],
        evangelion: ["var(--font-evangelion)", "Impact", "sans-serif"],
        campaign: ["var(--font-campaign)", "Georgia", "serif"],
      },
      maxWidth: {
        prose: "45rem",
        column: "46rem",
      },
      // `tailwindcss-animate` claims the `ease-*` namespace too, so an
      // `ease-[cubic-bezier(...)]` arbitrary value is ambiguous and emits
      // nothing. Curves have to be named here.
      transitionTimingFunction: {
        "out-quint": "cubic-bezier(0.22, 1, 0.36, 1)",
      },
      animation: {
        "protein-pulse":
          "protein-pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite",
      },
      keyframes: {
        "protein-pulse": {
          "0%, 100%": { transform: "scale(1)" },
          "50%": { transform: "scale(1.2)" },
        },
      },
    },
  },
  plugins: [
    require("tailwindcss-animate"),
    plugin(function ({ addUtilities }) {
      addUtilities({
        ".no-scrollbar": {
          /* Hide scrollbar for IE, Edge and Firefox */
          "-ms-overflow-style": "none" /* IE and Edge */,
          "scrollbar-width": "none" /* Firefox */,
          /* Hide scrollbar for Chrome, Safari and Opera */
          "&::-webkit-scrollbar": {
            display: "none",
          },
        },
      });
    }),
  ],
  safelist: [
    "bg-newt-blue-50",
    "bg-newt-blue-100",
    "bg-slate-50",
    "bg-slate-100",
    "bg-indigo-50",
    "bg-indigo-100",
  ],
};
