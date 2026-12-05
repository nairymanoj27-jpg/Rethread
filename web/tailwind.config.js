/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Primary brand: forest green
        forest: {
          50: "#eef6f1", 100: "#d6eadd", 200: "#afd4bd", 300: "#7fb896", 400: "#4f9a70",
          500: "#2f7f55", 600: "#226845", 700: "#1c5439", 800: "#17432f", 900: "#113324", 950: "#0a2016",
        },
        // Supporting: sage
        sage: {
          50: "#f4f7f2", 100: "#e6ede1", 200: "#cfdcc6", 300: "#b0c5a3", 400: "#91ad80", 500: "#76936a",
          600: "#5d7653", 700: "#4a5d43", 800: "#3d4b38", 900: "#333f30",
        },
        // Warm neutrals
        sand: { 50: "#fbf9f4", 100: "#f5f1e8", 200: "#ebe4d4", 300: "#ddd2bb", 400: "#c7b796", 500: "#a8946c" },
        clay: { 100: "#f7e6d8", 400: "#d98a52", 500: "#c46f34", 600: "#a35826" },
        charcoal: { 400: "#6b7069", 500: "#545952", 600: "#3e423c", 700: "#2d302b", 800: "#20221f", 900: "#161815" },
        // Back-compat aliases used across pages
        navy: { 700: "#3e423c", 800: "#2d302b", 900: "#20221f" },
        canvas: "#faf8f3",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        display: ["\"Iowan Old Style\"", "\"Palatino Linotype\"", "Palatino", "Georgia", "serif"],
      },
      borderRadius: { xl: "0.875rem", "2xl": "1.25rem", "3xl": "1.75rem" },
      boxShadow: {
        card: "0 1px 2px rgba(32,34,31,0.04), 0 2px 8px -2px rgba(32,34,31,0.06)",
        lift: "0 10px 30px -12px rgba(23,67,47,0.25)",
        ring: "0 0 0 4px rgba(47,127,85,0.15)",
      },
      keyframes: {
        "fade-up": { "0%": { opacity: 0, transform: "translateY(6px)" }, "100%": { opacity: 1, transform: "none" } },
        "fade-in": { "0%": { opacity: 0 }, "100%": { opacity: 1 } },
        "slide-in": { "0%": { opacity: 0, transform: "translateX(16px)" }, "100%": { opacity: 1, transform: "none" } },
        "scale-in": { "0%": { opacity: 0, transform: "scale(.97)" }, "100%": { opacity: 1, transform: "none" } },
        shimmer: { "0%": { backgroundPosition: "-400px 0" }, "100%": { backgroundPosition: "400px 0" } },
        float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-6px)" } },
      },
      animation: {
        "fade-up": "fade-up .35s ease-out both",
        "fade-in": "fade-in .25s ease-out both",
        "slide-in": "slide-in .3s ease-out both",
        "scale-in": "scale-in .2s ease-out both",
        shimmer: "shimmer 1.4s linear infinite",
        float: "float 6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
