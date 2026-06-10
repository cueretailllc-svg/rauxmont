# Rauxmont Capital — site

Rebuild of rauxmontcapital.com: the firm's palette, fonts and content, restyled
into a brutalist engineered-drawing layout (in the spirit of blackboxvc.io) with
a real Three.js centerpiece — a point-cloud globe with live deal-flow arcs that
plays three acts down the page (hero → network → contact).

## Stack

- Vite + vanilla JS (no framework)
- three.js — the only runtime dependency, loaded via dynamic `import()` after
  first paint (the DOM headline is the LCP, never the canvas)
- Google Fonts: Host Grotesk (display), Instrument Sans (body), Geist (labels,
  tnum numerals), DM Serif Text (wordmark + italic accents)

## Commands

```
npm install
npm run dev        # dev server
npm run build      # production build -> dist/
npm run preview    # serve the production build
```

## Forms

All three forms (contact section, /contact page, footer briefings) post to
Web3Forms. Set the key in `.env`:

```
VITE_WEB3FORMS_KEY=...   # see .env.example
```

Without a key every form falls back to a composed `mailto:` — the site never
ships a broken form.

## WebGL notes

- One fixed transparent canvas (z-index 1) under all content (z ≥ 2); section
  surfaces paint beneath it. The globe lerps between acts driven by a single
  smoothed scroll singleton (`src/lib/scroll-state.js`) that also drives DOM
  parallax, so GL and DOM move on identical easing.
- Quality tiers (HIGH/MID/LOW) by device heuristics with a one-way runtime
  ratchet (drops a tier when mean frame time exceeds 19 ms).
- `prefers-reduced-motion`: intro skipped, marquees static, reveals instant,
  globe renders on demand (scroll only), no auto-rotation.
- No WebGL → canvas is removed; the page is fully designed to stand without it.
- `public/textures/landmask.png` is rasterized from public-domain world
  geometry (johan/world.geo.json, Natural Earth-derived) — regenerate with any
  equirectangular land raster at 2:1 aspect.

## Pages

`/` (the one-pager) · `/contact.html` · `/privacy-policy.html` · `/404.html` ·
`/rxr.html` (unlinked easter egg, reached from the footer monogram).

## Copy source

Section copy (hero, thesis, approach, platform, positioning line, band
pillars) is integrated from the fund-narrative prototype at
rauxmont-capital-site.vercel.app — its prototype meta-commentary ("draft
positioning line", "translate into Framer", compliance reminder) was
deliberately excluded. Stats, perspectives quotes, FAQ and legal footer carry
over from the original live site, elevated to institutional register.

## Deliberate content departures from the live site

- Copy elevated to institutional register (SPV/SAFE "Initiatives" → Platform
  capability grid; "premium investors" retail phrasing → qualification
  language; Trustpilot star strips dropped from testimonials).
- The J.P. Morgan / Fidelity / Alexander Capital / Rho logo strip is replaced
  by a brand marquee pending written confirmation those relationships may be
  named — the original list is preserved in a comment in `index.html` (§2).
- Live-site bugs fixed: "opportunties", "All rights reverved", "Janaury",
  `mailto:contact@profit.com`, dead "Our team" anchor, empty Strategies section.
