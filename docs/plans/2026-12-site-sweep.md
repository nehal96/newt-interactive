# Site sweep, December 2026

**Status:** in progress. P1 (#66) and P2 (#67) are merged; P3 and P4 are done in #68; P5 is next.

The sweep covers everything published from Systems Biology onward, and the shared `ui/`, `viz/` and `lib/` layers. Reading and Writing Proteins and First Structures are out of scope.

This plan lists only open work. When an item ships it comes off the list, and its phase gets one line under **Done** with the PR. When an item is dropped it comes off too, with one line under **Decisions**. When the sweep ends, the status becomes "closed" and the file stays as the record.

Marks: ✓ means the finding was checked against the code, data or source. ⚠ means it is a reviewer's claim that hasn't been checked yet, so check it before acting.

## Order

1. Bio pieces first: Systems Biology, Erdős–Rényi, Circuit Evolution, C1-FFL, Hemoglobin. Plassey comes last.
2. Within that: behaviour, then waste, then design consistency. Text and fact changes come last, one diff each for Nehal to review. Only mechanical slips (typos, self-contradictions, counts that disagree with the data) go in earlier.
3. One branch and one PR per phase, shown before committing.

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
- **Part titles:** the nav links and MDX titles ("Transcription Network Basics: Part Two") differ from `meta.ts` ("Activators and Repressors"). `definePart` now derives everything else, so the title is the last hand-typed field.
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

**Code:** one `engine/palette.ts`.

## Open questions for Nehal

- **Neutral drift:** accept equal-fitness mutations and allow longer runs? Today almost no run reaches fitness 1. (P5)
- **Mol\* LRU disposal:** do it in P5, or separately?
- **KaTeX at build time:** in scope?
- **Distal-His morph camera:** the O₂ crosses the His on screen mid-path, though it's ≥2.7 Å away in 3D. Change the camera?

## Decisions

- **2026-12-19:**
  - **Order:** text and facts last; Plassey last; bio first.
  - **Circuit Evolution wiring:** any wire that doesn't close a loop. Gates are evaluated in signal-flow order, matching Kashtan & Alon's logic-circuit model; G1's minimum is 10 NAND gates, and the block uses 11.
  - **NAR slides:** they show the short forms; the exact derivation lives in a side panel.
- **P2, not doing:**
  - Moving the Prism theme out of `globals.css`. It's ~2.9 KB gzipped, and Pages Router only allows global CSS from `_app`, so moving it means a CSS-module rewrite.
  - An immutable cache for public files: og cards and morph PDBs are regenerated under the same names, so they get a day's cache.
- **P4:**
  - Flow canvases and the blocks' simulator panels keep their `border-slate-200` frames (Nehal).
  - `Segmented` has two looks: `pill` on the paper, `tabs` inside a grey panel (Nehal). Part 3's n and the ER explorer use `tabs`.
  - Circuit Evolution's Evangelion theme stays and covers the whole page (Nehal). The neutrals became CSS-variable tokens and the theme swaps their values on `<html>`; the figure's own Evangelion classes still style its insides. Its theme picker keeps `Tabs`.
  - The BPG doorstop stays as drawn (Nehal).
  - "Tokens in place of hex" in the blocks became one `FLOW` palette in `viz/flow`, at the same zinc values: React Flow styles nodes inline, so they can't be classes, and a hue change would be a design change.
  - `Chip` forwards its ref so the hemoglobin chips keep their tooltips; `ParamSlider` took a `hint` slot for the ER explorer's "max: N".
  - Hemoglobin comment cleanup stopped at the files P4 touched: the palette and switch headers that contradicted the code, and the headers of the cooperativity and doorstop files. Older multi-paragraph headers elsewhere in the essay are untouched.
- **P3:**
  - Controls inside figures use `slate`, per CLAUDE.md; the plan's "Slider zinc → ink" was wrong, so zinc became slate.
  - Secondary small text (dates, counts, the footer) stays `ink-400`: Nehal preferred its step below the subtitle to AA (3.28:1). The wall and library keep it too.
  - Bold in body prose is weight 500: Avenir has no semibold, so 700 renders as Heavy.
  - The article subtitle is 17/19px in Inter, matching the size it had in the system face.
  - Footnotes keep the `TippyTooltip` name and props: MDX and article-export find them by it. Only the insides moved to Radix Popover.
  - Chart text never shrinks below its design size and grows at most 1.6×; it applies wherever a chart renders narrower than its viewBox.
- **Not doing:**
  - Dark mode: paper, the literal-hex covers and Mol\*'s clear colour make it large.
  - Tailwind v4: it needs Safari 16.4 and would break the 15.4 floor.
  - React 19: blocked until r3f 9 and drei 10.

## Done

- **P1:** behaviour and models (#66). NAR exact model, loop-free circuit wiring, the C1-FFL delay, timer and label, ER on load, the 2DN1-based heme morph, part-3 tabs, the art-or-cover type, and mechanical text.
- **P2:** quick waste (#67).
  - `.pdb` served as text with a day's cache; `/images` cached a day.
  - 2HHB slimmed: waters and header records out, every atom kept; 442 → 380 KB raw, 102 → 91 KB gzipped.
  - Tooltip provider moved per tooltip: shared JS 170 → 146 KB. Most pages load Radix for their own controls, so their totals moved ~0.5 KB.
  - SB parts 2, 3 and 5: −69 KB each; part 4: −27 KB.
  - Image `sizes`, 9 declared dimensions corrected, a 19 KB hemoglobin og card.
  - Dead code out; Hill curves cached; activator comparison curves now use the chosen β.
- **P3:** component kit and site-wide design (#68).
  - Untagged text in Inter at `ink-900`; contents links, the 404 eyebrow and the archive heading at `ink-500`; prose bold at Avenir Medium.
  - Global focus ring, reduced motion, skip link, `color-scheme: light`.
  - Slider/Switch/Accordion/Button/Dialog/Sheet/Tooltip reskinned; Sheet opens in 300 ms and closes in 200 ms, on out-quint.
  - Footnotes on Radix Popover (hover, tap, keyboard), `@tippyjs/react` removed: −12 KB on pages with footnotes, ~+1 KB elsewhere.
  - New `Segmented`, `Chip`, `Label`, `ParamSlider`, `Derivation`, `Figure`, `FlowCanvas`, chart text scaling, and the dev-only `/kit`.
- **P4:** the kit rolled through the bio pieces (#68).
  - Systems Biology: `Figure` on every figure; `ParamSlider`, `Derivation` (now keyboard-reachable buttons), `Segmented` for part 3's n, the shared Accordion; chart text holds 11 px on phones; `definePart` derives each part's url, og card, date and series link.
  - Erdős–Rényi, Circuit Evolution, C1-FFL: `FlowCanvas`, so the page scrolls over them; `Segmented` for graph type and mode; named icon buttons; the Evangelion theme now covers the whole page; one `FLOW` palette. C1-FFL stacks its panels on phones and has a Signal Sx switch that moves Sx as a drag does.
  - Hemoglobin: `Slider` for both ranges, `Chip` for the effectors, `Segmented` for T/R and the doorstop; P50 numbers at the dots; named 3D panes; chart text scaled.
  - The design rules moved out of CLAUDE.md into `docs/design-system.md`, which CLAUDE.md imports
    (now `.claude/rules/design-system.md`, loaded for UI files only).
  - Page JS, gzipped: +1.4 KB on every route, because the new components join the shared barrel chunk and the icon module splits out; +2.2 KB more on SB parts 2, 3 and 5 and +2.1 KB on hemoglobin, for the Radix controls.
