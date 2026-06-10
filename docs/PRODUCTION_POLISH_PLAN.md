# Production Polish Plan — spacing, visibility, text formatting

Goal: take rauxmont-site from "built" to **production-ready**. A senior-dev
review of every page at every breakpoint, using the Claude preview tools to
screenshot each section, find hidden/overlapping text, and normalize spacing.
Each phase is self-contained and executable in a fresh context.

Project: `/Users/bowen/rauxmont-site` · CSS lives in ONE file:
`src/styles/main.css` (586 lines) · pages: `index.html`, `contact.html`,
`privacy-policy.html`, `404.html`, `rxr.html`.

---

## Phase 0 — Reference (read this before any phase)

### Tooling protocol (hard-won quirks — follow exactly)

1. Start the server with `preview_start` name **`rauxmont-dev`** (config in
   `/Users/bowen/trading/.claude/launch.json`, port 5180).
2. **The preview viewport resets on every navigation/reload.** Call
   `preview_resize` immediately before each screenshot batch and confirm with
   `preview_eval` → `innerWidth` before trusting any capture.
3. **Screenshots sometimes paint the page at ~0.2 scale in the top-left
   corner.** When that happens, do NOT chase ghosts — verify with numeric DOM
   measurements via `preview_eval` (getBoundingClientRect, getComputedStyle).
   Numbers are the source of truth; screenshots are advisory.
4. **Reveals are scroll-gated.** Before screenshotting any section, force
   them so "not yet animated" is never logged as "hidden text":
   `document.querySelectorAll('[data-reveal]').forEach(e => e.classList.add('is-in'))`
5. Kill smooth-scroll for deterministic captures:
   `document.documentElement.style.scrollBehavior = 'auto'` then `scrollTo`.
6. The custom cursor square floats at the headless pointer position — ignore
   it in screenshots (`.cursor`, z-80).

### File map (from the explored reference, exact line ranges)

- `src/styles/main.css`: tokens `:root` 8–29 · type roles 67–115 · layout
  primitives (.content/.sec/.split) 117–148 · mini-rows 150–159 ·
  grid-overlay 161–173 · header 175–215 · menu 217–241 · intro 243–277 ·
  cursor 279–287 · hero 289–306 · band/marquee 308–319 · ticker/statement/
  stats 321–343 · network 345–348 · cards-3 350–371 · cards-4 373–386 ·
  cards-2x2/cells-5/cards-dark 388–416 · statement-strip 418–423 · quotes
  425–435 · faq 437–464 · ghost 466–472 · contact 474–481 · forms 482–497 ·
  footer 499–523 · secondary pages 525–555 · **reveal/motion 557–574** ·
  reduced-motion 576–585.
- `index.html` sections (line ≈): hero 67 · band 93 · firm 104 · thesis 129 ·
  network 186 · approach 205 · platform 235 · statement-strip 270 ·
  perspectives 278 · faq 299 · process 369 · contact 379 · footer 406.
- Behavior modules `src/lib/`: reveal.js (`[data-reveal]`, `.is-in`),
  parallax.js (`[data-parallax]`, `data-speed`), scrollspy.js
  (`section[data-spy]`, `data-dark-bg`, html `data-theme`), accordion.js,
  cursor.js, menu.js, intro.js, forms.js, countup.js, scroll-state.js (the
  single rAF/damp singleton).
- WebGL acts: `src/webgl/acts.js` — hero/network/contact acts; visibility
  floor `(w − 0.25) × 2.2`; mobile dim `0.4` under 768px.

### Locked constraints (anti-patterns)

- **Palette is closed**: `#fafafa / #371b1f / #111` + `#eeedea` footer,
  `#fff` band. No new hues, no grays — de-emphasis is alpha only.
- **Never style via `preview_eval`** — source edits in `main.css` only.
- **No new dependencies, no `!important`, no per-element pixel nudges** —
  fix the system rule, not the instance.
- **Specificity trap (already bitten twice)**: any selector that sets a
  reveal initial state must not out-specify `[data-reveal].is-in`
  (main.css 557–574 has the explicit resets — extend that pattern).
- **IO trap**: `clip-path: inset(0 100% …)` kills IntersectionObserver in
  Chromium — initial wipes stay at 99%.
- Spacing scale: prefer steps from `8 / 16 / 24 / 32 / 48 / 64 / 96` (px or
  clamp endpoints) — flag any value off the scale.

---

## Phase 1 — Capture: full audit matrix → defect ledger

**Do:** for each page (`/`, `/contact.html`, `/privacy-policy.html`,
`/404.html`, `/rxr.html`) × each viewport (**1440×900, 1024×768, 768×1024,
400×800**):

1. resize → confirm `innerWidth` → force-reveal → disable smooth scroll.
2. Walk the section list (Phase 0 map) with `scrollIntoView` + screenshot
   each. On `/` also capture: menu overlay open, FAQ row expanded, a focused
   form input, and the hero ~50% scrolled (act transition).
3. Run the numeric sweeps per viewport and append results:
   - **Overflow**: `[...document.querySelectorAll('section *, footer *, header *')].filter(e => e.scrollWidth > e.clientWidth + 2 && !e.closest('.marquee'))`
   - **Hidden text**: visible-rect elements with computed `opacity == 0`
     (post force-reveal this means a bug), or `clip-path` ≠ none at rest.
   - **Overlap**: pairwise rect intersection between text-bearing leaf
     elements within each section (>8px overlap on both axes = defect).
   - **Doc overflow**: `document.documentElement.scrollWidth - innerWidth`.
   - **Anchor occlusion**: for each `#`-target section, `scrollIntoView`
     then check first text element top ≥ 48 (the fixed bar height) —
     currently sections have **no `scroll-margin-top`**, expect failures.

**Output:** `docs/AUDIT_FINDINGS.md` — one row per defect: page · viewport ·
section · selector · symptom · measurement (px) · screenshot taken (y/n).

**Verify:** ledger exists; every entry has a selector + a number; zero
entries that say only "looks off".

**Don't:** fix anything in this phase; screenshot mid-scroll; log
pre-reveal opacity-0 as hidden text.

---

## Phase 2 — Fix hidden text & occlusion (P0)

**Do:** work the ledger's visibility class. Known/likely fixes with exact
locations:

- **Anchor occlusion under the fixed bar**: add
  `.sec, section[id] { scroll-margin-top: var(--bar-h); }` near
  main.css:120 (`.sec` block). The thesis ticker hiding under the header on
  anchor nav was already observed in user screenshots.
- **Parallax collisions**: firm-stack `data-speed` values (index.html ≈110)
  are −24/−10/6/14; if Phase 1 shows line collisions at any viewport, halve
  the spread (−12/−6/4/8). Contact heading `data-parallax-x data-speed=50`
  may push the headline under the spy-rule edge at 1024 — measure, then cap.
- **Globe vs text contrast**: if any text sits over dense points at <4.5:1
  effective contrast, lower that act's `alphaMul` in `src/webgl/acts.js`
  (defs at top) or extend the `mobileDim` pattern to tablet widths.
- **Serif descender/ascender clipping**: `.display` line-height 0.94 with
  `em.serif` — if "growth." / "obvious." descenders clip against section
  edges, add bottom padding on the affected container, never reduce the
  serif size per-instance.
- Any element the hidden-text sweep catches post-force-reveal → trace to the
  reveal-variant specificity (main.css 557–574) and extend the explicit
  `.is-in` reset list.

**Verify:** re-run Phase 1 numeric sweeps on affected pages/viewports →
zero hidden, zero overlap, anchor-occlusion checks pass; screenshot each
fixed section.

**Don't:** add `!important`; change palette; touch webgl beyond
alpha/position constants.

---

## Phase 3 — Spacing rhythm & space usage (P1)

**Do:** normalize vertical rhythm site-wide:

1. Dump every section's real paddings/gaps at 1440 and 400 (one
   `preview_eval` loop over the Phase 0 section list reading computed
   padding/margins of `.sec-pad`, `.sec-head`, `.split-l/r`, card grids).
2. Compare against the scale (8/16/24/32/48/64/96) and the intended rhythm:
   section top padding ≈ 96–130 desktop / 56–64 mobile; eyebrow→heading
   16–28; heading→body 24–40; body→rows 28–48.
3. Known outliers to judge (don't auto-change — look first): `.split-66
   { margin-top: 16px }` (main.css ≈479), `.statement { margin-top: 8px }`,
   `.ghost` band height at 400px, `.sec-contact` 95vh + centered content
   (dead space between headline and columns at tall viewports), network
   stage `88vh` vs actual globe footprint at 768–1024.
4. Dead-space audit: any viewport where >45% of a section's height is empty
   surface with no compositional purpose → tighten its clamp endpoints.

**Verify:** rhythm dump after = all values on-scale (or documented
exception); before/after screenshots of every changed section at 1440 and
400.

**Don't:** equalize everything — the brutalist style WANTS generous air in
hero/contact/ghost; the target is *consistent* air, not less air.

---

## Phase 4 — Cross-page & interactive states

**Do:**

- `/contact.html`: column top alignment (rows vs form — the
  `.split-l > .mini-rows:first-child { margin-top: 0 }` rule must hold
  here too), select styling, focused/filled/success/error form states
  (submit with key absent → mailto hint visible, note `aria-live`).
- `/privacy-policy.html`: `.prose` heading rhythm (h2 2.2em/0.7em), list
  indents, measure 760px, date eyebrow.
- `/404.html` + `/rxr.html`: void layout at 400px (ghost marquee vertical
  centering, `.void-back`/`.void-mark` not colliding with content), RXR
  stroke animation end-state.
- Menu overlay: link sizes at 400px, focus trap order, `body.menu-open .bar`
  styling, Esc close.
- Keyboard pass on `/`: tab through; `:focus-visible` ring visible on BOTH
  surfaces (maroon ring on paper, paper ring on `[data-dark-bg]` — rule at
  main.css ≈54–55).

**Verify:** screenshot each page/state at 1440 and 400; tab-order list
recorded; form success + fallback states captured.

---

## Phase 5 — Final verification & ship

1. Re-run the FULL Phase 1 matrix (all pages × all viewports, numeric
   sweeps only) → expect a clean ledger.
2. `preview_console_logs` level=warn → empty, on every page.
3. Reduced-motion spot check (emulate via DevTools flag is unavailable in
   preview — verify by asserting the CSS block at main.css 576–585 still
   covers every animation added in Phases 2–4; grep for new `animation:`/
   `transition:` declarations and confirm each has a reduced-motion guard
   or is opacity/color-only).
4. `npm run build` → clean; `npm run preview` → spot-check `/` and one
   subpage from `dist`.
5. Update `docs/AUDIT_FINDINGS.md` marking every entry fixed-with-commit.
6. Single commit: `Production polish: spacing + visibility audit fixes`
   (end body with the Claude co-author line per repo convention).

---

### Execution note

Run phases in order; each is safe to start in a fresh session with only
this file + the repo. Phase 1's ledger is the contract for Phases 2–4 —
if a later phase finds a defect not in the ledger, add it to the ledger
first, then fix it.
