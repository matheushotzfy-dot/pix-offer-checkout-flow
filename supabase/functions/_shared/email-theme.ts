/** Resolved counterparts of src/index.css semantic tokens.
 * Email clients strip CSS variables and HSL, so outgoing HTML uses sRGB tokens.
 * Keep these roles aligned with the storefront; never put raw colors in templates.
 */
export const emailTheme = {
  background: "#eef2f9", surface: "#ffffff", surfaceAlt: "#f6f8fc", foreground: "#121a4a",
  muted: "#5e6278", border: "#e3e8f2", navy: "#0b1640", primary: "#1454db",
  primaryForeground: "#ffffff", primarySoft: "#ebf2ff", primaryBorder: "#b9cdf6",
  secondary: "#f9c7d8", secondarySoft: "#fef0f5", secondaryStrong: "#b4235a",
  accent: "#6ed5f7", accentSoft: "#e2f7fd", success: "#2d7657", successSoft: "#eaf6ef",
  warning: "#896317", warningSoft: "#fff8df",
} as const;
