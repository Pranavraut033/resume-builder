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
- Shared rules and the reusable plain-HTML banner live in `~/Documents/Workspace/GDPR.md`; this site's audit is in the gitignored `gdpr-audit-reports/GDPR.md`.
