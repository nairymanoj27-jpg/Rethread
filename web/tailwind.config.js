/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        forest: {
          50: "#f0f7f2",
          100: "#dcefe2",
          200: "#b9dec6",
          300: "#8cc6a2",
          400: "#57a777",
          500: "#2f8a57",
          600: "#226f45",
          700: "#1c5838",
          800: "#18462e",
          900: "#123623",
        },
        navy: { 700: "#22324a", 800: "#17243a", 900: "#0f1b2d" },
        canvas: "#f7f8f5",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
      boxShadow: { card: "0 1px 2px rgba(15,27,45,0.06), 0 1px 3px rgba(15,27,45,0.04)" },
    },
  },
  plugins: [],
};
