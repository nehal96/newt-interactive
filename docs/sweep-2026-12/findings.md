# Site sweep: December 2026

Scope: everything published from Systems Biology onward, on `origin/main` at
`6c846d4`: the Systems Biology series (5 parts), Erdős–Rényi, Circuit
Evolution, C1-FFL, Hemoglobin, Plassey. The shared `ui/`, `viz/` and `lib/`
layers are covered too. Reading and Writing Proteins and First Structures are
still in progress on their own branches and are left out.

Method: one reviewer per piece checked the facts against the standard sources
(Alon 2nd ed., Perutz and the hemoglobin literature, Dalrymple, Orme), read
the code and the prose, then measured the production build and the live site.
**✓ confirmed** means I re-checked the finding myself against the code, the
data or the live site. Everything else is the reviewer's claim, with its
reasoning, and still needs checking.

---

## 1. Correctness: things that are wrong today

### Systems Biology

| Where | Problem | Fix |
|---|---|---|
| tnb-3:32 ✓ | "from high to low for an activator, and from low to high for a repressor" is reversed. | Swap. |
| autoreg-2:60 ✓ | NAR production "is 0 when X < K, β when X > K" is reversed, and contradicts the equation directly below it. | Swap. |
| autoreg-1:130 ✓ | Alon quote: "one in a million per letter" × 10¹⁰ replications gives 10,000 mutants per letter, not 10. Alon's rate is ~10⁻⁹. | "one in a billion". |
| autoreg-1:144 ✓ | Prose says 14 nodes, 20 arrows; the figure draws 10 and 14. | Match one to the other. |
| NAR comparison tutorial, slide 6 ✓ | "Matching both promoter values, NAR is always a little bit faster", with ratio 2ln2·β_NAR/β_s ≈ 1.39. That ratio comes from the X ≈ βt approximation, which needs K ≪ β/α. At matched β with K = β/α, X never reaches K, and the exact ratio is 1. Sliders also allow β_NAR < αK, where NAR never reaches K, yet the chart draws it arriving. | Simulate the exact X(t) = (β/α)(1 − e^−αt) capped at K, use T = −ln(1 − αK/2β)/α, clamp β_NAR > αK, and say the speed-up needs β_NAR ≫ β_simple, as Alon does. |
| tnb-2:130, 148; StepFunctionTutorial | The Hill functions drop β, though the next lines define it and every later part uses it. | `βX*ⁿ/(Kⁿ+X*ⁿ)`. |
| FormulaReview:30, 115 | `dX/dt = f(X*) − αX*`: removal acts on total X, not the active form. | `f(X*) − αX`. |
| FormulaReview:72 | The repressor's K is called "activation coefficient". | "repression coefficient". |
| ActivatorTutorial:30 | Substitution written `X*ⁿ/(X*ⁿ+X*ⁿ)`. | `Kⁿ/(Kⁿ+Kⁿ)`. |
| autoreg-2:135 | Rosenfeld, Elowitz & Alon is 2002, not 2006; "Adaption". | 2002; "Adaptation". |
| autoreg-2:141–151 | The immune-cell expansion / CAR-T example is population-level feedback, not transcriptional NAR. | TetR (the Rosenfeld circuit) or LexA in the SOS response. |

### Hemoglobin

| Where | Problem | Fix |
|---|---|---|
| `heme-oxygenation-morph-distal-his.pdb` ✓ | Frame 1: O₂ atom O1 sits 1.63 Å from His58 NE2, inside the histidine. It ends at 2.53 Å, short of a real H-bond (~2.8). | Regenerate in `scripts/generate_heme_morph.py` with an approach that clears E7 and ends ~2.8 Å. |
| :42 ✓ (text) | "globin (for its round, globe-like shape)". Hoppe-Seyler named it in 1864 after *globulin*, a protein class; nobody knew its shape until 1959. | "from globulin, the class of proteins it belongs to". |
| :142 footnote ✓ (text) | "~95 mmHg … roughly an eighth of [760], oxygen's share of the air". Air is ~21% O₂ (~160 mmHg); 95 is the alveolar/arterial value after water vapour and CO₂. | Say both numbers. |
| :160 ✓ (text) | "older than bacteria" in a sentence about a single-celled origin. Globins are found in bacteria. | "as old as bacteria". |
| :162 footnote | "Nearly every animal carries hemoglobin … one exception: jawless fishes". Most invertebrates (insects, molluscs) and icefish carry none. | "Nearly every vertebrate". |
| :109 | O₂ + Fe²⁺ "combine into iron oxide, rust". Heme autoxidises to Fe³⁺ met-heme, the same oxidation, but not Fe₂O₃. | "oxidise the iron, the reaction that makes rust". |
| :109 CO footnote | CO discrimination put down to bending. Since Olson & Phillips 1997 it has been put down mostly to the distal His H-bonding O₂. | Reword; keep the numbers. |
| BpgDoorstopFigure:69 | BPG drawn dead centre between all four subunits. It binds between the two β chains. | Move to the β–β cleft. |
| AffinityShiftFigure:26 | The "2,3-BPG" toggle shifts the curve right, but :152 says the baseline already includes BPG. | "extra 2,3-BPG", or a "no BPG" curve at P50 ~12–15. |
| BohrFigure:33 | CO₂ "forms a near-identical clasp nearby". Carbamate forms at the Val1 N-termini, far from His146β. | Reword. |
| :103 | The switch after "one or two" bound. The textbook says two or three. | "two or three". |
| chart.tsx vs :142 | Model draws ~78% at 40 mmHg; prose says ~75%. | n ≈ 2.7 or P50 ≈ 26.8. |

### Plassey

| Where | Problem | Fix |
|---|---|---|
| :17 and `battle.ts` ✓ | "Distances compressed about 16 times", but `SCALE = 45` m/km is 22×. The flight map's note derives correctly from its own `SCALE`. | "about 22", or derive it. |
| :163, `flight.ts:175` | "middle of the Hughli" at Murshidabad, though the piece's own note says it's the Bhagirathi there. | Bhagirathi. |
| :157 | "He was twenty-five". Siraj was born 1733 and killed 2 July 1757, so 23–24. | Check Dalrymple, or say "about twenty-four". |
| :169, :204 | Remains paraded "7 July". The standard date is 2 July, right after the killing; 7 July fits the treasure leaving. | Check Dalrymple. |
| :161 | "Shortly afterwards" for Miran's killings, which ran into 1758–60 (the Dhaka drownings were in 1760). | "In the months and years that followed". |
| :49 | "After losing thirty sepoys". Most accounts give ~10 Europeans + ~20 sepoys. | "about thirty men", unless Dalrymple says sepoys. |
| :13 | 800 Europeans, 8 guns. Orme gives ~950–1,000 and 8 six-pounders plus 2 howitzers. | Add to "Where the sources disagree". |

### Blocks

| Where | Problem | Fix |
|---|---|---|
| Circuit evolution `utils.ts:162` ✓ | Sources can be any gate but the last, and targets any gate, so a later gate can feed an earlier one. Gates evaluate in id order, so that input reads `undefined` and NAND treats it as 1: a hidden constant. | Feed-forward only (`source < target`), as in Kashtan & Alon. |
| Circuit evolution `:24` ✓ | "10 gates (the minimum…)"; `data.ts` has 11. The minimum claim is unsourced. | 11; drop "minimum". |
| Circuit evolution | Strict hill-climbing with a 99-step cap. In the reviewer's simulation 0 of 100 runs reached fitness 1.0; "logarithmic slowdown" is really getting stuck. | Accept neutral moves (`>=`), allow longer runs, reword the claim. |
| C1-FFL `calculations.ts:63` | Delay readout ~1 s short (6.0 vs analytic 6.93 s): it starts a tick late. | Start at the previous tick; show the analytic T_on. |
| C1-FFL prose :10 | "allow it to function as a biological AND gate": the AND is Z's input function, and OR C1-FFLs delay OFF steps instead. Also "This two paths". | Reword; typo. |
| Erdős–Rényi | Canvas empty on load; meta says "watch the network rewire as you change them", but nothing changes until Generate. Self-loops on by default; G(n,M) is a simple graph. | Generate on mount and on change; self-loops off. |

Typos and small slips are listed per piece in §5.

---

## 2. Efficiency and resources

Measured on a production build (`next build --webpack`, gzipped JS):

| Route | First-load JS |
|---|---|
| Shared on every page (framework, main, _app) | ~115 KB |
| Systems Biology parts 2, 3, 5 | +203–218 KB |
| C1-FFL, Circuit evolution, Erdős–Rényi | +174–181 KB |
| Hemoglobin (before 3D) | +74 KB |
| Plassey (before the engine) | +54 KB |

The 3D (Mol\*) chunk is 944 KB gzipped and loads lazily.

| Finding | Effect | Fix |
|---|---|---|
| ✓ `/structures/*.pdb` is served as `application/vnd.palm`, uncompressed, `max-age=0` (checked on the live site). | 2HHB is 453 KB; gzipped it's 102 KB, and 88 KB with waters and headers stripped. It is refetched on every visit. | A `headers()` rule in next.config.js (`text/plain`, immutable cache) plus stripped PDBs. |
| ✓ The figures barrel puts React Flow (~70 KB) and Prism into SB parts 2, 3 and 5, which draw no graphs. | ~80 KB on three pages. | Deep-import `AutoregulationNetworks` in part 1 and drop it from the barrel; import `InlineCode` from its own file. |
| katex (~75 KB) ships to every page with maths, to render TeX that never changes. | 75 KB × 8 pages. | Render static TeX at build time (remark-math + rehype-katex, or a server-side `MathFormula`), and keep client katex only where TeX is built from live values. |
| Hemoglobin: 11 Mol\* viewers, each its own WebGL context with SSAO, paused but never disposed. | Chrome drops contexts past 16; iOS Safari can kill the tab on memory first. | Keep ~4 live (LRU), dispose the rest more than 2 viewports away; the boot queue makes re-boot cheap. Also unmount the React root Mol\* creates. |
| Plassey: 2.2 MB and 2.0 MB ground textures, sent to phones at full size, with the decoded bitmap kept alive. | ~56 MB GPU per map, both maps resident at once. | A half-size ground for `small`; close the bitmap after upload. |
| Plassey: idle loop renders at 15 Hz forever; the fog re-stamps every 0.1 s even when nothing moves; full-screen MSAA at 2× DPR; an AlphaFilter pass every frame. | Battery drain while reading. | Dirty flags, pause idle when nothing animates, `antialias` only below 2× DPR. |
| C1-FFL store and timer live at module scope; the interval keeps ticking after client-side navigation. | A leak, and stale state on return. | Clean up on unmount. |
| Images: `e-coli-goodsell.png` 1.5 MB at `sizes="100vw"` for a 450 px slot; hemoglobin cover/og PNG 1.6 MB at the wrong aspect for og. | | Correct `sizes`; a 1200×630 og card. |
| ✓ `_app` wraps every route in a Radix `TooltipProvider`, so the tooltip, popper and floating-ui code (~29 KB gz of the 115 KB shared) ships everywhere. | Every page, including the homepage. | Scope a Provider inside `ui/controls/Tooltip`. |
| Every public asset is served `max-age=0, must-revalidate`. | Images, sprites, PDBs, videos are revalidated on each visit. | Long immutable cache via `headers()`. |
| 8 tldraw SVGs in `public/images/` embed a base64 font each (200–500 KB). | ~2.5 MB across Systems Biology. | Re-export with outlined text. |
| `dna-6.gltf`: 900 KB of JSON with a base64 buffer (archived piece). | | `.glb` with meshopt, likely under 150 KB. |
| Tippy duplicates Radix Tooltip/Popover; `_app` adds a global resize listener feeding a dead homepage component; the Prism theme sits in global CSS. | Small, every route. | Fold footnotes onto Radix (see §3), delete the listener, move the theme into `Code`. |

---

## 3. Design and polish

- **✓ The site's default face is the system font, in pure black.** `tailwind.config.js` never sets `fontFamily.sans`, and `body` sets no font or colour. Everything without a register class therefore renders in system-ui at #000: article subtitles, dates, the nav "Subscribe" link, series next/previous, buttons and dialogs. Checked in the browser on the hemoglobin subtitle. Point `sans` at the ui stack and set `text-ink-900` on body.
- **✓ `ink-400` text is 3.28:1 on paper** (AA needs 4.5). It's used for dates, the footer, TOC links and the archive heading, 25 uses in all. Text goes to `ink-500` (5.17:1); 400 stays for rules.
- **Footnotes can't be reached by keyboard and aren't in the DOM.** Tippy markers are a `<sup>` with no tabindex, and the content is invisible to screen readers, print, search and article-export. Hemoglobin leans on them heavily. Move them to a `<button>` with Radix Popover, then drop Tippy.
- **Focus and motion in the shared controls.**
  - `Button` has no focus-visible style.
  - `Switch` shows a black focus ring on mouse clicks.
  - The Accordion chevron never rotates.
  - The subscribe inputs are `outline-none`.
  - There is no skip link.
  - tailwindcss-animate and `protein-pulse` ignore reduced motion; one global block in globals.css covers it.
- **Gray families.** Slider and Switch use zinc, ImageSeries uses gray, and Dialog uses shadcn tokens that generate nothing. Move all of them to slate.
- No dark mode; add `color-scheme: light` so Android's auto-dark leaves figures alone. No print stylesheet.
- **✓ Chart text on phones.** The hand-rolled SVG charts set text in viewBox units, so at 375 px the labels render at ~7 px (seen on SB part 2 and the hemoglobin curves). Fix it once in the shared chart primitives: scale font-size by the inverse of the rendered width, or set label sizes in CSS pixels.
- **React Flow scroll trap.** Every flow canvas (SB part 1, all three blocks) keeps `zoomOnScroll` and `preventScrolling` on, so the page stops scrolling under a finger or wheel. Mol\* panes do the same. Turn it off at a single wrapper in `viz/flow`.
- **Figures in frames.** `border rounded-md` and `bg-white` cards around figures in AutoregulationNetworks, RandomGraphExplorer, C1-FFL and Circuit evolution break "figures sit on the paper". Hemoglobin and Plassey already follow the rule.
- **Accessibility, mostly shared fixes:**
  - The derivation triggers are `<span>`s, so the keyboard can't reach them (SB, six copies). Use one `<button>` `DerivationTrigger`.
  - Slider labels aren't tied to their thumbs. A shared `ParamSlider` would set the `aria-label` (SB, ER, C1).
  - Icon-only buttons have no names (C1 pause, CE settings/info/close).
  - C1's experiment is drag-only. Add a Signal toggle.
  - The hemoglobin AffinityShift P50s live only in hover tooltips, which don't open on touch. Label them at the dots.
  - The TR-switch `<desc>` describes the colours wrongly.
  - The Plassey lightning flickers ~9 Hz for about a third of a second after the flash, close to the WCAG 2.3.1 limit. Use one soft fade.
  - Plassey's step dots are 6 px hit targets.
- **Mobile layout.** C1 puts two `w-1/2` accordions side by side at 375 px; stack them. Plassey's phone map offset ignores the iPhone safe area.
- **Reduced motion.** The TR-switch tween, Plassey glints and fire flicker, and `reduced` (read once, never updated) all ignore it.
- **Consistency.** Systems Biology part titles in the nav and MDX ("Part Two") differ from `meta.ts` ("Activators and Repressors"), and each part hand-types its `url`/`ogImage`, against the "derived, never typed" rule.

---

## 4. Codebase health

- **Systems Biology.**
  - Per-part metadata is typed by hand; derive it from `meta.parts`.
  - It imports `@radix-ui/react-accordion` and `@radix-ui/react-visually-hidden`, which only resolve through hoisting (`radix-ui` is the declared dependency).
  - `ErdosReyniAccordion` duplicates `@ui/controls` Accordion.
  - The same β/K/n slider block is copied three times.
  - Tabs are uncontrolled, so after navigation the tab no longer matches the curve.
- **Circuit evolution.**
  - Dead reset-warning state, and an unreachable `findDisconnectedInputs`.
  - The fitness formula is written out five times.
  - Side effects run inside a `setEdges` updater, so a double-click can corrupt state.
  - The "Evangelion" theme is threaded through ~40 class branches. That one is a design call.
- **Hemoglobin.**
  - Comments contradict the code: the palette and switch headers state the opposite of what the code does.
  - Multi-paragraph file headers break the comment policy.
  - Raw hex outside `palette.ts`.
  - Exports used only within their own file.
- **Plassey engine.**
  - Colours are duplicated across `runtime.ts`, `fog.ts`, `labels.ts` and `actors.ts`, and Plassey's own golds are hardcoded inside the engine. Pull them into one `engine/palette.ts`.
  - CLAUDE.md doesn't list `campaigns/` or its exceptions (full-screen background, IM Fell).
- **Guard rails that would have caught some of the above.** Add to `check-content.mjs`:
  - **og images:** every og image exists, is 1200×630 and under 500 KB. That would have caught hemoglobin.
  - **Heading levels:** no `#` / `##` in MDX, given the offset heading map.
  - **Paper sync:** `PAPER` equals Tailwind `paper`, which only a comment guards today.
  - **Featured:** one `featured` at most.
  - **Series parts:** a part's url, date and og match `meta.parts`, through a new `definePart`.
  - **Figure privacy:** another piece's figures are private, but the rule isn't enforced in MDX. ESLint ignores `.mdx`, which is where those imports live.
- **Robustness.**
  - **Pieces without art:** a piece with neither `art` nor `cover` crashes the homepage; type `art | cover` as a union.
  - **Subscribe endpoint:** the subscribe API answers a GET, and an existing subscriber, with a 500. The form has no pending state, no `aria-live`, and an unhandled rejection on network failure.
  - **404 page:** it sets a canonical and has no noindex.
  - **Code blocks:** each `Code` block calls `Prism.highlightAll()` on mount.
- **Types.** `strictNullChecks` gives 85 errors: 44 in two archived 2022 pieces, 4 in SubscribeForm. That's a few hours, not a rewrite. Worth doing; it also corrects CLAUDE.md's "doesn't type-check under it".
- **Platform.**
  - React 18.3 on Next 16.2. React 19 is blocked until r3f 9 / drei 10. Don't move to Tailwind v4: it needs Safari 16.4 and would break the 15.4 floor.
  - Two lockfiles confuse Next's workspace-root inference: the worktree build warns.
  - Two Tailwind classes trip the "ambiguous class" warning on every build.

---

## 5. Small slips, per piece

- **SB.**
  - "as as" (tnb-2:119)
  - "fluoroscent" (tnb-2:161)
  - "is the just the" (tnb-3:123)
  - "means of a change" (tnb-3:135)
  - "The phenomena works" (StepFunction:173)
  - "expontiate" (ProteinDecay:45)
  - "transcription without" → "transcription factors without" (autoreg-1:157)
  - "as simple regulation version" (autoreg-2:139)
  - *E. coli* spacing (autoreg-1, 4×)
  - "Yrises" (ProteinAccumulation:208)
  - Keywords copied from part 4 (autoreg-2:16)
  - A promised "next article on robustness" that doesn't exist (autoreg-2:153)
  - The Y→X notation switch, never explained (autoreg-2:62)
  - Declared image sizes that don't match the files (5 images; causes layout shift)
- **Hemoglobin.**
  - "Nearly each point" (:142)
  - `OperatingPointsFigure` sits before the paragraph that introduces its points (:140 → after :142)
  - "95mmHg" without a space
  - Straight apostrophes in :158–164
  - Stale MDX comments (:23–26, :88)
  - PDB 2HHB (Fermi et al. 1984) isn't credited
- **Plassey.**
  - "he had no way out by 8 a.m." reads as escape (:37)
  - An ambiguous "he" (:59)
  - "Mir Jafar's note" credited but never quoted (:185)
- **Blocks.**
  - "a Erdős-Rényi" → "an Erdős–Rényi"
  - "how many ever times" (C1:12)
  - CE keywords copied from ER
  - The CE mutation popover says "adding, removing, or modifying", but the code only rewires

---

## 6. Components: what the libraries already give us

Every Radix primitive ships in `radix-ui` 1.6.7, which is already installed, so none of this adds a dependency. The `ui/controls` wrappers are shadcn-style; shadcn has matching recipes for the new ones, to restyle on `ink`.

**In the library, not yet wrapped**

| Radix primitive | Replaces |
|---|---|
| `ToggleGroup` (single) | Hemoglobin's hand-built T/R segmented buttons (`aria-pressed`, no arrow keys). It is also the segmented control the older pieces lack. |
| `Toggle` / `ToggleGroup` (multiple) | The AffinityShift factor chips, which carry inline hex styles. |
| `Popover` (already wrapped) | Tippy footnotes and info markers. A focusable `<button>`, the content in the DOM, opens on tap. `@tippyjs/react` can then go. |
| `Label` | The bare `<label>`s that aren't tied to any slider or switch. |
| `AccessibleIcon` | Icon-only buttons with no name: C1 pause, CE settings, info and close, Flow regenerate, ImageSeries arrows. |
| `Toolbar` | Optional, for a slide deck's Reset / back / next row: arrow-key movement between controls. |

**Wrapped, but needs reskinning**
- **Slider:** zinc track and thumb. Move it to ink, and use it in hemoglobin too, which runs two native `<input type=range>` with `accent-[#E2533C]`.
- **Switch:** black focus ring on mouse clicks.
- **Accordion:** the chevron never rotates, and there's no focus ring.
- **Button:** no focus-visible style, no `type="button"` default.
- **Dialog:** classes that generate nothing.

**No library has these, so we build them** (all compositions of the above)
- **`Figure`:** a `<figure>` on paper with an optional caption, no frame. Hemoglobin has one (`ChartFigure`); the 2024 pieces have none, so article-export can't find their figures.
- **`ParamSlider`:** Label, Slider, a TeX symbol and a value readout, named for screen readers. It replaces ~8 hand-built β/K/n blocks.
- **`DerivationTrigger`:** a Button that opens the Sheet. It replaces 6 copied `<span>`s.
- **`FlowCanvas`:** React Flow with scroll-zoom, drag-pan and scroll-capture off, plus the house node and edge styles. It ends the scroll trap in 4 figures at once.
- **Chart text that holds its size on phones,** for the hand-rolled SVG charts.
- **One chart system.** There are three today: `viz/chart` (167 lines: C1-FFL, Circuit Evolution, Kalman), the Systems Biology `chart.tsx` (528 lines) and hemoglobin's `cooperativity/chart.tsx` (181 lines). Merge them into `viz/chart`; until then, the text fix goes in each.

---

## 7. Priorities (bio pieces; Plassey last)

Prose and fact changes wait until the end, one diff at a time, except the mechanical ones in P1. Each priority is one branch and one PR, shown before it's committed.

### P1: Make it work
Small, independent, no visual redesign.
- **Systems Biology.**
  - NAR comparison on the exact model; β_NAR clamped above αK. The slide-6 text comes as a diff.
  - Part-2 tabs stay in sync with the curve.
- **Circuit Evolution.**
  - Feed-forward wiring only.
  - Side effects out of the `setEdges` updater.
- **C1-FFL.**
  - Delay readout off by one tick.
  - Timer cleaned up on unmount.
  - K_yz kept on the chart.
- **Erdős–Rényi.**
  - Generate on load and on change.
  - Self-loops off by default.
- **Hemoglobin.**
  - Regenerate the distal-His morph.
  - BPG in the β–β cleft.
  - TR-switch screen-reader description.
- **Shared.** A piece with no art no longer crashes the homepage.
- **Mechanical text.**
  - Typos.
  - The two swapped Systems Biology statements.
  - Counts that disagree with code or data: 14/20, 10 gates.
  - β in the Hill functions.
  - The Rosenfeld year.

### P2: Quick waste
No visual change; an afternoon.
- `headers()`: `.pdb` as text so it's compressed, plus long caching for `/structures`, `/images` and fonts.
- Strip 2HHB to atoms and hemes: 453 → ~90 KB over the wire.
- `TooltipProvider` out of `_app`: ~29 KB off every page.
- The Systems Biology barrel and `InlineCode` imports: ~80 KB off parts 2, 3 and 5.
- Delete the dead resize listener; move the Prism theme into `Code`.
- Image `sizes`, a 1200×630 hemoglobin og card, and declared image dimensions that match the files.
- Dead code: the Circuit Evolution reset-warning state, its unreachable helper and its five copies of the fitness formula; the C1 cache that never hits; unused exports; `@mdx-js/react`.
- Memoise curve data recomputed on every slider tick.

### P3: The component kit and site-wide design
Built once, in `ui/` and `viz/`. Nothing in the pieces changes yet except what they inherit.
- Default font and body colour; `ink-400` → `ink-500` for text.
- Reskin Slider, Switch, Accordion, Button and Dialog; global focus rings and reduced motion; a skip link.
- New wrappers: `ToggleGroup`, `Toggle`, `Label`, footnote `Popover` (Tippy removed).
- New components: `Figure`, `ParamSlider`, `DerivationTrigger`, `FlowCanvas`, chart text that holds its size.

### P4: Roll the kit through the pieces
- **Systems Biology.**
  - Figures into `Figure`, off their frames and `bg-white`.
  - `ParamSlider` and `DerivationTrigger` throughout.
  - The shared Accordion in place of the one-off.
  - Per-part metadata derived from `meta.ts` (`definePart`).
- **Erdős–Rényi, Circuit Evolution, C1-FFL.**
  - `Figure` and `FlowCanvas`.
  - Tokens in place of hex.
  - Labelled icon buttons.
  - C1 panels stacked on phones, plus a keyboard Signal toggle.
- **Circuit Evolution.** The Evangelion theme, which needs your call.
- **Hemoglobin.**
  - Native ranges → Slider; chips → Toggle; T/R → ToggleGroup.
  - P50 labelled at the dots rather than in hover tooltips.
  - Names for the 3D panes.
  - Comment-policy cleanup.

### P5: Heavier work
Each item needs its own decision or testing.
- **One chart system:** merge the three into `viz/chart`.
- **Circuit Evolution:** neutral drift and longer runs. This changes behaviour, and the "logarithmic slowdown" text with it.
- **Hemoglobin Mol\*:** LRU disposal of off-screen viewers. The riskiest item; needs device testing.
- **KaTeX:** static TeX rendered at build time, ~75 KB off 8 pages.
- **Systems Biology SVGs:** re-export without embedded fonts, ~2.5 MB.
- **Guard rails:** `check-content` invariants (og size, heading levels, PAPER sync, MDX figure privacy) and `strictNullChecks` (85 errors).

### Last
- **Reviewed text and fact fixes:** §1 and §5, one diff each.
- **Plassey, all of it:** the lightning, hit targets, swipe, safe area, the ground textures and idle rendering, the engine palette, and its facts.

---

## P1 status (19 Dec)

Done, uncommitted on `sweep/2026-12`. `npm run check` passes.

- **NAR comparison.** Exact model: removal applies to both curves. β_NAR can't go below β_simple, and the free slides start at 28 so NAR always reaches K. At matched β the two curves coincide. The slide-6 text is pending review.
- **SB part 3.** The n tabs stay in sync across slides.
- **Circuit Evolution.**
  - Feed-forward wiring only, and a guard that throws if a gate ever reads an unevaluated gate.
  - Side effects moved out of the edges updater; one `fitnessOf` helper.
  - 2,000-mutation fuzz: no backward wires, no errors.
- **C1-FFL.**
  - The delay is now the exact crossing time: 6.931 s, matching the analytic value.
  - The store resets and the timer stops on unmount.
  - The Y chart's range now includes K_yz.
  - Removed the cache that never hit.
- **Erdős–Rényi.**
  - Draws on load and redraws on every control change.
  - Self-loops are a prop: off on the block, on in SB part 1, where they're the point.
- **Hemoglobin morph.**
  - The docked O₂ and the final distal His now come from 2DN1 (oxy, 1.25 Å) in the heme's frame.
  - The distal His moves ≤0.74 Å during the morph, as it does between deoxy and oxy.
  - The O₂ approaches 35° off the normal, away from the His.
  - Every frame's nearest non-Fe contact is ≥2.69 Å; it was 1.63 Å, through the His.
  - The final O–NE2 H-bond is 2.70 Å, the crystal value.
- **TR switch.** The `<desc>` no longer mis-assigns colours to halves.
- **Pieces.** A piece with neither `art` nor `cover` now fails the type check.
- **Mechanical text.**
  - The swapped activator/repressor and NAR production statements.
  - "one in a billion".
  - 10 nodes / 14 arrows; 11 gates.
  - β in the Hill functions; Kⁿ in the f(K) derivation.
  - Repression coefficient; Rosenfeld 2002.
  - Typos; *E. coli*; curly apostrophes in hemoglobin :158–164.

**Moved out of P1**
- **BPG doorstop.** The figure's β chains overlap in T, so there's no β–β gap to place BPG in. Moving it means redrawing the subunits: a P4 design call.
- **FormulaReview's `− αX*` and its X* definition.** These need wording, so they go to the reviewed text list.
- **Morph camera.** From the fixed edge-on camera, the O₂ still crosses the distal His on screen mid-path. It's ≥2.7 Å away in 3D. A camera change is a design call.
