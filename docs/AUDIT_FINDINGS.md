# Production polish audit — findings ledger

Executed per `docs/PRODUCTION_POLISH_PLAN.md`. Browser matrix: `/`,
`/contact.html`, `/privacy-policy.html`, `/404.html`, `/rxr.html` ×
1440/1024/768/400 (numeric sweeps: overflow, hidden text, text-overlap,
doc overflow, anchor occlusion) + 3 parallel static audits (spacing rhythm,
motion/a11y guards, HTML/JS contract). All fixes in one commit.

## P0 — fixed

| # | Finding | Fix |
|---|---------|-----|
| 1 | No `scroll-margin-top` anywhere: anchor nav tucked section tops under the fixed 48px bar; `#thesis`'s leading ticker strip fully occluded (measured first-text top = 18px) | `.sec, section[id] { scroll-margin-top: var(--bar-h) }` — re-measured: all anchors ≥ 68px |
| 2 | Menu focus trap excluded the burger (lives in the z-65 bar outside `#menu`): keyboard users couldn't reach the only visible close control | trap now includes `toggle` (menu.js) |

## P1 — fixed

| # | Finding | Fix |
|---|---------|-----|
| 3 | 404 body text near-invisible: `.body-soft` dark override only matched `.sec-dark`, not `[data-dark-bg]` (≈1.2:1 contrast on maroon) | selector extended to `[data-dark-bg] .body-soft` |
| 4 | `#process` dark band had no `data-spy` → header stayed light over maroon for ~300px of scroll | `data-spy="08 — CONTACT"` added |
| 5 | `.mini-row` overflowed narrow split columns at 768px (flex, no wrap) — measured +55px | `flex-wrap: wrap; gap: 4px 24px` |
| 6 | Focus ring invisible on the menu overlay and dark bar states (maroon-on-maroon) | `.menu / body.menu-open .bar / .bar-dark :focus-visible` → paper outline |
| 7 | Menu overlay wipe + link entrance not covered by reduced-motion | added to PRM block |
| 8 | Intro overlay permanently `aria-hidden` while showing the focusable SKIP button | `removeAttribute('aria-hidden')` on show (intro.js) |
| 9 | Thesis head→cards gap ~178px vs 88px on sibling sections (used `.sec-pad` where siblings use `.sec-head`) | `.statement-block` modifier: sec-pad air above, card rhythm (48–96) below |
| 10 | `.statement` and `.split-66` carried one-off margins stacking on already-sufficient rhythm | both deleted |
| 11 | Section-head eyebrow/heading/sub sets didn't stagger (no `data-reveal-group`) while every grid on the page does | groups added: thesis, approach, platform, statement-strip, faq, contact.html page-head |
| 12 | Bar anchors clickable above the open menu scrolled the page invisibly behind it | bar links close the menu (menu.js) |

## P2 — fixed

Scale consolidation in `main.css`: `.stat` 28/52→32/48 · hero eyebrow
20/36→16/32 · `.hero-foot`/`.menu-foot` maxes →48 · statement-strip
72/150→64/130 (matches `.sec-pad`) · `.foot-grid` maxes →96/64 ·
`.page-head` max →48 · `.foot-legal` 28→24 · `.ticker` 13→14 · `.faq-q`
min 20→24 · `.quote` min 36→32 (64 max kept: documented editorial
exception). Dead code: `.cards-3` rules and `serif-line` class removed.
Reveal stagger threshold `>6`→`>=6` (the 6-row FAQ now uses the fast row
step). Heading outline: network h3→h2, perspectives eyebrow→h2, rxr
SVG wrapped in h1. Privacy page-head now animates like contact's.
`.bar-burger span`, `.skip-link`, `.faq-a` added to the PRM block (with
an accordion.js guard since `transitionend` never fires under PRM).
`.bar-rule` mobile `visibility:hidden`→`display:none` (phantom overflow).

## Accepted (not defects)

- Hero H1 line-3/serif-line 13px **box** overlap: serif inline metrics;
  glyphs render clean (verified visually at 4 widths).
- rxr SVG `<text>` scrollWidth "overflow": SVG viewBox measurement quirk.
- `.quote` 64px max padding: sanctioned editorial-air exception (commented
  in CSS).

## Verification

- Re-swept home at 768 post-fix: zero overflow, all anchors ≥ 68px.
- All pages × 1440/1024/768/400: zero doc overflow, zero text overlap,
  zero hidden text (post force-reveal).
- Console clean (warn level) on every page. Production build passes.
