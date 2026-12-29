// @ts-check
import { existsSync } from "node:fs";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

// Custom domain (landing/public/CNAME) serves from "/"; without it GitHub
// Pages serves this project at github.io/resume-builder, so base must match.
const hasCustomDomain = existsSync(new URL("./public/CNAME", import.meta.url));

const base = hasCustomDomain ? "/" : "/resume-builder/";

// https://astro.build/config
export default defineConfig({
  output: "static",
  site: hasCustomDomain
    ? "https://udaan.pranavraut.dev"
    : "https://pranavraut033.github.io",
  base,
  // Pages that were merged into others; old links keep working.
  redirects: {
    "/features": `${base}#features`,
    "/demo": `${base}#ask`,
    "/install": `${base}download`,
    "/mcp": `${base}plugin`,
  },
  integrations: [sitemap()],
  vite: {
    plugins: [tailwindcss()],
  },
});
