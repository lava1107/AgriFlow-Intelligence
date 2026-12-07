/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        warmWhite: "#FFFDF8",
        agriGreen: "#2E7D4F",
        deepGreen: "#174D35",
        softGreen: "#E8F3E9",
        warmOrange: "#F29A38",
        lightYellow: "#FFF2C6",
        softPeach: "#FCE8DC",
        inkMain: "#25332B",
        inkSecondary: "#66736B",
      },
      fontFamily: {
        heading: ["Poppins", "sans-serif"],
        sans: ["Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 2px 10px -2px rgba(23, 77, 53, 0.06), 0 1px 3px 0 rgba(37, 51, 43, 0.04)",
      },
    },
  },
  plugins: [],
};
