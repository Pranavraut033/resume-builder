# Udaan — Landing Page

Standalone marketing site for [Udaan](https://github.com/Pranavraut033/resume-builder),
built with Astro + Tailwind CSS v4. It has its own `package.json` and imports no app code, with
one exception: `src/data/toolCount.ts` reads the text of the app's `src/mcp/server.ts` at build
time to count the MCP tools, so the site has to be built from inside this repo.

## Commands

```sh
npm install       # install dependencies
npm run dev       # dev server at http://localhost:4321
npm run build     # static build to ./dist
npm run preview   # preview the production build locally
```

## Notes

- Static output only (`output: 'static'` in `astro.config.mjs`) — no SSR, no backend.
- The home page (`src/pages/index.astro`) is composed from `src/components/home/`, plus `Faq` and
  `FinalCta` from `src/components/sections/`. `/plugin` and `/download` are their own pages; old
  URLs (`/features`, `/demo`, `/install`, `/mcp`) redirect in `astro.config.mjs`.
- `src/content/blog/` is an Astro content collection (`src/content.config.ts`) rendered at
  `/blog` and `/blog/[...slug]`; `/faq` reads `src/data/faqs.ts`.
- Design tokens live in `src/styles/global.css` (`@theme` block); they are lifted from the
  main app's `src/styles/global.css` (primary blue scale, blocky yellow `#eab308` + its
  hard-offset shadow, agent-theme dark surfaces) but redefined here, not imported across
  the boundary.
- Fonts are self-hosted via Fontsource: Instrument Serif (display), Geist Sans (body),
  Geist Mono (diff/code) — Geist matches the app's typography.
- Section reveals use an IntersectionObserver (`src/components/HomeScript.astro`). Everything is
  gated on `.motion-ok`, so no-JS and reduced-motion get a static page.
- Layout, motion and picture rules are in [`AGENTS.md`](AGENTS.md).
