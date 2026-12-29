## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)

## Analytics and consent

- Google Analytics (Tag Manager `GTM-NQ9VQWB4`) loads only from `src/components/Consent.astro`, after the visitor presses Accept. Never paste Google's snippet into `Base.astro`'s `<head>`: a `<script src>` there calls Google before any choice. The Cloudflare beacon in `Base.astro` sets no cookies and is the only analytics that runs without consent.
- Adding or changing a tracker means updating `src/pages/privacy.astro` and the telemetry answer in `src/data/faqs.ts` in the same change. Merging to `main` auto-deploys, so the notice can't lag behind.
- Test the banner against `npm run build` output, not `astro dev`. The dev toolbar overlays the bottom of the page and blocks clicks on the banner in Playwright.
- GitHub Pages can't set response headers (HSTS, CSP), so those need a proxy or another host.
- Owner details for the privacy page (contact, retention, transfer basis) live in `~/Documents/Workspace/GDPR.md`.

## Layout and motion

- One left edge: use `max-w-site` when the side padding sits on a parent, `max-w-site-pad` when `px-5 lg:px-10` is on the same element. Mixing them up shifts that block off the shared edge. Both tokens are in `src/styles/global.css`.
- Keep the scale calm. A first pass with a 96rem container and display type up to 11rem was rejected as "huge and messy"; the current 72rem container and `--text-display` / `--text-title` values are the agreed ceiling.
- Section headers go through `src/components/SectionHead.astro` (left-aligned stack). Don't hand-roll a header per section.
- The hero is Flight path (`src/components/FlightPath.astro`): five sample cards from `src/data/demo.ts`, a draggable plane and one button per stop. Nothing pins or follows the scroll. Without JS the five cards are a plain grid; with reduced motion the plane jumps instead of gliding. The hero must still fit one screen at 1440×900.
- The home page (`src/components/home/`) is short on purpose: one idea per screen, each with something to press. A text-heavy version was rejected. There is no separate features page: `home/Features.astro` holds the rest of the app in one screen height, press a name to read about it, and anything another section already says stays out. `/features` and old `/#mcp`-style links lead there.
- `/download` holds the files and the install steps per system; `/install`, `/mcp` and `/demo` redirect (see `astro.config.mjs`). No walls of text: an FAQ answer is two or three short sentences, and pages show one choice at a time.
- `/plugin` shows the app's own connect step. `src/components/Connect.astro` keeps the choices, notes and steps of the app's `src/components/home/SetupConnect.tsx`; change both together. The site follows the code and doesn't wait for an app release. The tool count is read from `src/mcp/server.ts` at build time. Name more than one company's agent in general text, and publish an install command only once it works from the public plugin repo.
- Pictures of features are drawn in HTML and CSS (`src/components/home/art/`), never screenshots: a screenshot is out of date as soon as the app changes. Sample text comes from `src/data/demo.ts`.
- `hero-demo.webm` is not shown on any page.
- App screenshots use the in-app sample person (Katja Brennholz) and made-up companies, dark theme, 1440×883 at 2x, saved as palette PNGs.
- Every animation is gated on the `.motion-ok` class that JS adds. The resting state without it (no JS, reduced motion) must be the finished, readable page.
- Astro scopes component styles. To style inside a child component, wrap the whole selector in `:global(...)`; keyframes used from such a rule need the `@keyframes -global-name` form, or the animation silently never runs.
- Prettier in this repo has no Astro plugin: `prettier --write` on a `.astro` file fails with "No parser could be inferred". Format `.astro` files by hand.

## Build-time facts

- JSON-LD goes in through `Base.astro`'s `jsonLd` prop (only `/` passes it; `/faq` writes its own `FAQPage` block). It must describe what is visible on the page: no ratings, and `FAQPage` only on `/faq`.
- The cookie banner sits bottom-right from `sm` up so it doesn't cover the hero buttons. On phones it is still a bottom bar and overlaps them on first visit.
