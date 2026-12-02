module.exports = {
  darkMode: "class",
  content: ["./index.html", "./landig.html", "./catalogo.html", "./paneladmin.html", "./panelmadre.html"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ['"Plus Jakarta Sans"', "Inter", "system-ui", "sans-serif"]
      },
      colors: {
        brand: {
          DEFAULT: "#18c8ff",
          bg: "#070b10",
          card: "#0d141d",
          cardAlt: "#15202b",
          border: "#1e293b",
          neon: "#18c8ff",
          neonHover: "#0ea5e9",
          whatsapp: "#25d366"
        },
        ink: "#070b10",
        card: "#0d141d",
        cardHover: "#15202b",
        line: "#1e293b"
      },
      boxShadow: {
        neon: "0 0 20px rgba(24, 200, 255, 0.32)",
        "neon-sm": "0 0 12px rgba(24, 200, 255, 0.22)",
        card: "0 8px 24px rgba(0, 0, 0, 0.45)"
      }
    }
  }
};
