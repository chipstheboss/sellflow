import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: { extend: { colors: {
    ink: "var(--ink)", muted: "var(--muted)", edge: "var(--border)", canvas: "var(--canvas)",
    panel: "var(--panel)", soft: "var(--soft)", accent: "var(--accent)", "accent-soft": "var(--accent-soft)",
    positive: "var(--positive)", warning: "var(--warning)", danger: "var(--danger)",
  } } },
  plugins: [],
} satisfies Config;
