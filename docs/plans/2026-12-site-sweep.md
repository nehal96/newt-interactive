# Site sweep, December 2026

**Status:** in progress. P1 is done (#66); P2 is next.

The sweep covers everything published from Systems Biology onward, and the shared `ui/`, `viz/` and `lib/` layers. Reading and Writing Proteins and First Structures are out of scope.

This plan lists only open work. When an item ships it comes off the list, and its phase gets one line under **Done** with the PR. When an item is dropped it comes off too, with one line under **Decisions**. When the sweep ends, the status becomes "closed" and the file stays as the record.

Marks: ✓ means the finding was checked against the code, data or source. ⚠ means it is a reviewer's claim that hasn't been checked yet, so check it before acting.

## Order

1. Bio pieces first: Systems Biology, Erdős–Rényi, Circuit Evolution, C1-FFL, Hemoglobin. Plassey comes last.
2. Within that: behaviour, then waste, then design consistency. Text and fact changes come last, one diff each for Nehal to review. Only mechanical slips (typos, self-contradictions, counts that disagree with the data) go in earlier.
3. One branch and one PR per phase, shown before committing.

## P2: Quick waste

No visual change.

- **Structure files:** in `next.config.js` `headers()`, serve `.pdb` as `text/plain` so Vercel compresses it, and give `/structures`, `/images` and fonts a long immutable cache. ✓ Live, every public asset is `max-age=0` and 2HHB is sent uncompressed as `application/vnd.palm`.
- **2HHB:** strip it to ATOM and HEM records: 453 → ~90 KB over the wire. ✓
- **Tooltip provider:** take the `TooltipProvider` out of `_app` and scope one inside `ui/controls/Tooltip`, saving ~29 KB on every route. ✓
- **SB figures barrel:** deep-import `AutoregulationNetworks` in part 1 and import `InlineCode` from its own file. That drops React Flow and Prism from parts 2, 3 and 5, about 80 KB each. ✓
- **Dead global work:** delete the resize listener in `_app`, which feeds a dead homepage component, and move the Prism theme from `globals.css` into `Code`.
- **Images:**
  - Fix `sizes` in `ImageSeries`: the 1.5 MB *E. coli* image is requested at 100vw.
  - Correct the declared dimensions of 5 SB images, which cause layout shift.
  - Make a 1200×630 og card for hemoglobin; it currently uses its 1.6 MB cover.
- **Dead code:**
  - Circuit Evolution's reset-warning state.
  - Exports that nothing uses.
  - The `@mdx-js/react` dependency.
- **Curve data:** memoise curve data that's recomputed on every slider tick (Activator, StepFunction tutorials).

## P3: Component kit and site-wide design

Built once in `ui/` and `viz/`. Every primitive comes from `radix-ui`, which is already installed.

- **Default type:** set Tailwind's `fontFamily.sans` to the ui stack, and `text-ink-900` on body. ✓ Untagged text currently renders in system-ui at #000: subtitles, dates, the nav.
- **Contrast:** move `ink-400` text to `ink-500`. ✓ 3.28:1 → 5.17:1; 400 stays for rules.
- **Reskins:**
  - Slider: zinc → ink.
  - Switch: shows its focus ring on mouse clicks.
  - Accordion: the chevron never rotates.
  - Button: needs focus-visible and `type="button"`.
  - Dialog: its classes generate nothing.
- **Site-wide:** global focus rings, a reduced-motion block, a skip link and `color-scheme: light`.
- **New wrappers:** `ToggleGroup` (segmented), `Toggle` (chip), `Label`, and a footnote `Popover` that replaces Tippy and removes `@tippyjs/react`.
- **New components:**
  - `Figure`: a `<figure>` on paper with optional caption. Article-export needs it.
  - `ParamSlider`.
  - `DerivationTrigger`: a button, like the NAR exact-ratio panel's.
  - `FlowCanvas`: no scroll-zoom or scroll capture.
  - Chart text that holds its size on phones. ✓ It renders ~7 px at 375 px wide.

## P4: Roll the kit through the pieces

- **SB:**
  - `Figure` everywhere, and off the `border rounded-md` / `bg-white` frames.
  - `ParamSlider` (~8 copies) and `DerivationTrigger` (6 spans).
  - The shared Accordion in place of `ErdosReyniAccordion`.
  - Per-part `url`/`ogImage` derived from `meta.ts` through a `definePart`.
  - Nav and MDX part titles matched to `meta.ts`.
  - The direct `@radix-ui/react-*` imports replaced with `radix-ui`.
- **ER, CE, C1-FFL:**
  - `Figure` and `FlowCanvas`.
  - Tokens in place of hex.
  - Labelled icon buttons.
- **C1-FFL:**
  - Stack the two panels on phones.
  - Add a keyboard toggle for Sx; today it's drag-only.
- **Hemoglobin:**
  - Native ranges → Slider; chips → Toggle; T/R → ToggleGroup.
  - P50 labelled at the dots, not only in hover tooltips.
  - Names for the 3D panes.
  - Comment-policy cleanup: headers that contradict the palette and switch code.

## P5: Heavier work

- **Charts:** merge the three chart systems (`viz/chart`, SB `chart.tsx`, hemoglobin `cooperativity/chart.tsx`) into `viz/chart`.
- **Hemoglobin:** dispose off-screen Mol\* viewers with an LRU of ~4. Today 11 WebGL contexts stay alive. Needs device testing.
- **KaTeX:** render static TeX at build time, ~75 KB off 8 pages.
- **SVGs:** re-export the SB SVGs without embedded fonts, ~2.5 MB.
- **`check-content` invariants:**
  - og size and weight.
  - No `#`/`##` in MDX.
  - `PAPER` equals Tailwind `paper`.
  - One `featured` piece.
  - Series part metadata.
  - MDX figure-import privacy.
- **Types:** `strictNullChecks`, currently 85 errors, 44 of them in two archived 2022 pieces.

## Text and facts (last, one diff each)

**Systems Biology**
- **FormulaReview:** `dX/dt = f(X*) − αX*` should be `− αX` ✓, and its X* definition ("the protein concentration") conflicts with part 2.
- **autoreg-2:141–151:** immune-cell expansion and CAR-T are population feedback, not transcriptional NAR. TetR (the Rosenfeld circuit) or LexA would fit. ⚠
- **autoreg-2:153:** promises a "next article … robustness" that doesn't exist. ✓
- **autoreg-2:62:** the switch from Y to X is never explained.
- **autoreg-2:16:** keywords copied from part 4.
- **tnb-3:119:** β is called an amount, then a rate.
- **NegativeAutoregAccumulation:** the overshoot curve is hand-tuned. Say "schematic".
- **ProteinAccumulation:** the popover's reason for the constant C is wrong. The real reason is Y(0) = 0 ⇒ C = −Y_st.

**Hemoglobin**
- **:42:** "globin … for its round, globe-like shape". Hoppe-Seyler named it after *globulin*; the shape was unknown until 1959. ✓
- **:142 footnote:** 95 mmHg is called oxygen's share of the air. Inspired O₂ is ~160 mmHg; 95 is the alveolar value. ✓
- **:160:** "older than bacteria". Globins occur in bacteria. ✓
- **:162:** "nearly every animal … one exception, jawless fishes". Most invertebrates carry none. ⚠
- **:109:**
  - O₂ + Fe²⁺ → "iron oxide, rust" is really oxidation to met-heme. ⚠
  - The CO-discrimination footnote rests on the bending story; Olson & Phillips 1997 put it down mostly to H-bonding. ⚠
- **:103:** the switch after "one or two" O₂ bound; textbooks say two or three. ⚠
- **cooperativity/chart.tsx:** n = 2.9 draws ~78% at 40 mmHg, against the prose's ~75%. ⚠
- **BohrFigure:33:** CO₂ "forms a near-identical clasp nearby". Carbamate forms at the Val1 N-termini. ⚠
- **AffinityShiftFigure:** the "2,3-BPG" toggle shifts the curve right, though the baseline already includes BPG. ⚠
- **:140:** `OperatingPointsFigure` sits before the paragraph that introduces its points. ✓
- **Credits and comments:**
  - 2HHB (Fermi et al. 1984) isn't credited.
  - Stale MDX comments at :23–26 and :88.

**Blocks**
- **C1-FFL:10:**
  - "allow it to function as a biological AND gate": the AND is Z's input function. ⚠
  - "8 possible combinations for 3 nodes".
  - :8 says Sx activates both genes.
  - :12 "how many ever times".
- **Circuit Evolution:**
  - The "logarithmic slowdown" claim (see P5's neutral-drift question).
  - The mutation popover says "adding, removing, or modifying"; the code only rewires.
  - Keywords copied from ER.
- **ER:**
  - G(n,p) is defined but not implemented.
  - "Erdős–Rényi" needs an en dash.

## Plassey (after the bio work)

**Facts: check against Dalrymple first**
- **:17:** "compressed about 16 times", but `SCALE = 45` m/km is 22×. ✓
- **:163, `flight.ts:175`:** "Hughli" at Murshidabad, which the piece's own note calls the Bhagirathi. ✓
- **:157:** Siraj "twenty-five"; born 1733, so 23–24. ⚠
- **:169, :204:** remains paraded "7 July". The usual date is 2 July. ⚠
- **:161:** "Shortly afterwards", for killings that ran into 1758–60. ⚠
- **:49:** "thirty sepoys", against ~10 Europeans + ~20 sepoys. ⚠
- **:13:** 800 Europeans and 8 guns, against Orme's ~950–1,000 and 8 guns + 2 howitzers. ⚠ Belongs under "Where the sources disagree".

**Behaviour and accessibility**
- `runtime.ts:600`: the lightning flickers at ~9 Hz after the flash. Use a single soft fade.
- The step dots are 6 px hit targets.
- A mouse drag to select text changes the step.
- The phone map ignores the safe-area inset.

**Resources**
- Half-size ground textures for phones (2.2 / 2.0 MB now); close the ground bitmap after upload.
- A fog dirty flag; no shadow `AlphaFilter` pass.
- `antialias` only below 2× DPR.
- Pause the 15 Hz idle render when nothing animates.

**Code:** one `engine/palette.ts`; CLAUDE.md to list `campaigns/` and its exceptions.

## Open questions for Nehal

- **Circuit Evolution's Evangelion theme:** keep it, or fold it onto site tokens? (P4)
- **Neutral drift:** accept equal-fitness mutations and allow longer runs? Today almost no run reaches fitness 1. (P5)
- **Mol\* LRU disposal:** do it in P5, or separately?
- **KaTeX at build time:** in scope?
- **BPG doorstop:** the β chains overlap in T, so there's no β–β cleft to put BPG in without redrawing the subunits. (P4)
- **Distal-His morph camera:** the O₂ crosses the His on screen mid-path, though it's ≥2.7 Å away in 3D. Change the camera?

## Decisions

- **2026-12-19:**
  - **Order:** text and facts last; Plassey last; bio first.
  - **Circuit Evolution wiring:** any wire that doesn't close a loop. Gates are evaluated in signal-flow order, matching Kashtan & Alon's logic-circuit model; G1's minimum is 10 NAND gates, and the block uses 11.
  - **NAR slides:** they show the short forms; the exact derivation lives in a side panel.
- **Not doing:**
  - Dark mode: paper, the literal-hex covers and Mol\*'s clear colour make it large.
  - Tailwind v4: it needs Safari 16.4 and would break the 15.4 floor.
  - React 19: blocked until r3f 9 and drei 10.

## Done

- **P1:** behaviour and models (#66). NAR exact model, loop-free circuit wiring, the C1-FFL delay, timer and label, ER on load, the 2DN1-based heme morph, part-3 tabs, the art-or-cover type, and mechanical text.
