import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: { "2xl": "1400px" },
    },
    extend: {
      fontFamily: {
        // Títulos e preços: geométrica moderna, padrão de e-commerce premium
        display: ["Sora", "ui-sans-serif", "system-ui", "sans-serif"],
        // Texto corrido: limpa e muito legível no celular
        sans: ["Manrope", "ui-sans-serif", "system-ui", "sans-serif"],
        // Antigo script: agora vira o mesmo sans (os rótulos usam .eyebrow)
        hand: ["Manrope", "ui-sans-serif", "system-ui", "sans-serif"],
        // Plataforma (página de vendas + painéis): geométrica e sóbria
        pro: ["\"Admin Sora\"", "ui-sans-serif", "system-ui", "sans-serif"],
        "pro-body": ["\"Admin Manrope\"", "ui-sans-serif", "system-ui", "sans-serif"],
        // Mono / scientific labels
        mono: ["\"JetBrains Mono\"", "ui-monospace", "monospace"],
      },

      letterSpacing: {
        tightest: "-0.045em",
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        "surface-soft": "hsl(var(--surface-soft))",
        "surface-warm": "hsl(var(--surface-warm))",

        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
          shadow: "hsl(var(--primary-shadow))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        // Brand palette
        ink: "hsl(var(--ink))",
        stone: "hsl(var(--stone))",
        signal: "hsl(var(--signal))",
        "signal-soft": "hsl(var(--signal-soft))",
        warn: "hsl(var(--warn))",
        cobalt: {
          DEFAULT: "hsl(var(--cobalt))",
          soft: "hsl(var(--cobalt-soft))",
          shadow: "hsl(var(--cobalt-shadow))",
        },
        aqua: {
          DEFAULT: "hsl(var(--aqua))",
          soft: "hsl(var(--aqua-soft))",
        },
        lilac: {
          DEFAULT: "hsl(var(--lilac))",
          soft: "hsl(var(--lilac-soft))",
        },
        silver: {
          DEFAULT: "hsl(var(--silver))",
          soft: "hsl(var(--silver-soft))",
        },
        copper: {
          DEFAULT: "hsl(var(--copper))",
          soft: "hsl(var(--copper-soft))",
        },
        // Backwards-compat aliases
        terracotta: {
          DEFAULT: "hsl(var(--terracotta))",
          soft: "hsl(var(--terracotta-soft))",
          shadow: "hsl(var(--terracotta-shadow))",
        },
        honey: {
          DEFAULT: "hsl(var(--honey))",
          soft: "hsl(var(--honey-soft))",
        },
        moss: {
          DEFAULT: "hsl(var(--moss))",
          soft: "hsl(var(--moss-soft))",
        },
        pix: {
          DEFAULT: "hsl(var(--pix))",
          foreground: "hsl(var(--pix-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 6px)",
        sm: "calc(var(--radius) - 12px)",
      },
      keyframes: {
        "accordion-down": { from: { height: "0" }, to: { height: "var(--radix-accordion-content-height)" } },
        "accordion-up": { from: { height: "var(--radix-accordion-content-height)" }, to: { height: "0" } },
        "upsell-shine": {
          "0%": { transform: "translateX(-120%)" },
          "60%,100%": { transform: "translateX(220%)" },
        },
        "upsell-float": {
          "0%,100%": { transform: "translateY(0) rotate(-2deg)" },
          "50%": { transform: "translateY(-4px) rotate(2deg)" },
        },
        "upsell-sparkle": {
          "0%,100%": { opacity: "0.25", transform: "scale(0.85)" },
          "50%": { opacity: "1", transform: "scale(1.15)" },
        },
        "upsell-pop": {
          "0%": { opacity: "0", transform: "translateY(-4px) scale(0.97)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "upsell-shine": "upsell-shine 3.4s ease-in-out infinite",
        "upsell-float": "upsell-float 3.6s ease-in-out infinite",
        "upsell-sparkle": "upsell-sparkle 2.2s ease-in-out infinite",
        "upsell-pop": "upsell-pop 0.28s ease-out",
      },

    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
