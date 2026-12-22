/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "sans-serif"],
        display: ["Poppins", "sans-serif"],
      },
      colors: {
        // Utkal Group navy, sampled from the brochure logo
        brand: {
          50: "#EEF0FF",
          100: "#DFE2FF",
          200: "#C4C9FF",
          300: "#A5ACFF",
          400: "#7F86F5",
          500: "#3D43D6",
          600: "#0B0A8F",
          700: "#080674",
          800: "#06045C",
          900: "#050348",
          950: "#0E0D3A",
        },
        // Bright end of the brochure's navy-to-royal gradient
        royal: "#0012D2",
        // Orange and green from the logo flag
        accent: {
          orange: "#F57D20",
          green: "#4CAF3F",
        },
        // Neutrals with a navy tint so they sit well next to the brand blue
        ink: {
          50: "#F4F6FC",
          100: "#E5E9F4",
          200: "#CDD4E5",
          300: "#A8B0C8",
          400: "#687090",
          500: "#58617D",
          600: "#464E69",
          700: "#373E58",
          800: "#242B48",
          900: "#151A35",
          950: "#0B0F23",
        },
      },
      backgroundImage: {
        // Same direction and end colours as the brochure's title bands
        "brand-gradient": "linear-gradient(90deg, #0C007E 0%, #0012D2 100%)",
        "brand-panel": "linear-gradient(180deg, #0C007E 0%, #080056 100%)",
      },
      boxShadow: {
        card: "0 1px 2px rgba(12, 0, 126, 0.05), 0 6px 20px -10px rgba(12, 0, 126, 0.14)",
        lift: "0 2px 4px rgba(12, 0, 126, 0.06), 0 14px 28px -12px rgba(12, 0, 126, 0.28)",
      },
    },
  },
  plugins: [],
};
