# Fe Trail design system — “Obsidian shell”

Fe Trail should feel like a serious, quietly expensive enterprise tool: a dark, full-height obsidian rail around a calm, lightly tinted canvas, with precise type and motion that rewards attention without demanding it. Steel is grey; Fe Trail is **steel plus one temper-blue accent and a single ember spark** (the brand dot, the trail end, the beams).

## 1. References (Mobbin research, Dec 2026)

| Product      | What we borrowed                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------- |
| Linear       | Obsidian sidebar, luminous active pill, numbered mono labels, dark bento sections, page fade-in    |
| Attio        | Quiet greeting on home, “Getting started 1/6” checklist with muted done items, trial line          |
| Vercel       | Workspace card with plan badge, “Find… ⌘K” trigger in the top bar, usage cards, dotted map texture |
| Mercury      | KPI tiles with sparklines and delta pills, tabular numerals everywhere                             |
| Stripe       | Gradient primary button with inset highlight, frosted toasts, layered shadows                      |
| Front/Twenty | Landing hero with a browser-framed product visual on a soft gradient                               |
| Magic UI     | Vocabulary for NumberTicker, AnimatedBeam, BorderBeam, Spotlight, Marquee, Grid/Dot backgrounds    |

Reference names stay in this doc and in code comments only. **No user-visible text may name infrastructure or third-party products.**

## 2. Tokens (`src/styles/tokens.css`)

- **Canvas** is tinted: `color-mix(temper-blue 2.5%, #f6f7f9)`. Surfaces are white; `surface-2` is the recessed fill. Borders are steel-150 nudged 3% toward blue.
- **Dark** (`[data-theme=dark]`, also the rail): `--obsidian-0/1/2` = canvas / surface / surface-2; borders are white alpha.
- **Accent**: `--accent` (temper blue) and `--accent-hi` (gradient top). `--ember` is reserved for brand moments; never use it for status.
- **Status** colours always ship with an icon or text (`success | warning | danger | info`, plus `-soft` fills).
- **Charts**: `--viz-1..5`. **Avatar tints**: `--hue-*`.
- **Radius**: control 8px, `--r-card` 12px, dialogs 14px, hero cards 18–20px, pills full.
- **Elevation**: `--elev-xs..xl` (two-layer shadows) plus `--elev-glow` for the primary button. Cards add `--highlight`, an inset 1px top light.
- **Surfaces**: `.card-surface`, `.card-hover`, `.glass` (top bar, toasts), `.grain`, `.gradient-border` (`--gb-from/via/to/angle`), `.bg-grid`, `.bg-dots`, `.skeleton`, `.focus-ring`.
- No raw hex values in components. Use tokens or `color-mix()` of tokens.

## 3. Typography

| Role                  | Style                                                         |
| --------------------- | ------------------------------------------------------------- |
| Body                  | Geist 14.5px/1.6, weight 400 (zh: Noto Sans SC, leading 1.72) |
| Label                 | 12.5px/500 (`text-label`); caption 13px                       |
| Eyebrow               | 11.5px/600, uppercase, tracked (zh: 12.5px/500, no caps)      |
| Page title            | `.page-title` sans 600, 28px, −0.026em (zh 26px)              |
| Headings              | `.heading-lg/md/sm` sans 600                                  |
| KPI                   | `.kpi` sans 600, 30px, tabular                                |
| Display (serif, rare) | `.display-xl/lg/md/sm` Newsreader (variable, opsz)            |
| Mono                  | Geist Mono with slashed zero — ids, UPIs, hashes, keys        |

Serif appears in **three places only**: the landing hero, the dashboard greeting and the public passport hero. Everything else is semibold sans. Numbers are always `tabular-nums`. In zh-CN, `--display-scale` is 0.88, italics are removed and tracking is reset.

## 4. Motion (`src/components/motion`)

- Easing is `--ease-fe` for UI and `--ease-spring` for entrances. Durations run 150–400ms; page transitions are a 4px rise over 0.4s.
- `MotionConfig reducedMotion="user"` wraps the app. Every CSS animation has a `motion-reduce` or `prefers-reduced-motion` fallback, and tickers show their final value.
- Motion explains state (counting up, data flowing along a chain, the active pill moving). It never decorates body copy.

| Component                      | API                                                               |
| ------------------------------ | ----------------------------------------------------------------- |
| `NumberTicker`                 | `value, from?, decimals?, duration?, delay?, prefix?, suffix?`    |
| `SpotlightCard`                | div props + `size?=320, surface?=true` (pointer radial highlight) |
| `BorderBeam`                   | `size?, duration?, delay?, radius?` (CSS, server-safe)            |
| `AnimatedBeam`                 | `containerRef, fromRef, toRef, curvature?, reverse?, duration?`   |
| `Shimmer`                      | text sheen                                                        |
| `FadeIn` / `Stagger(Item)`     | `delay?, y?, immediate?, as?`                                     |
| `TiltCard`                     | `max?=6, glare?=true`                                             |
| `Marquee`                      | `duration?, gap?, reverse?, pauseOnHover?`                        |
| `GridBackground/DotBackground` | `size?, fade?: radial \| top \| bottom \| none`                   |
| `Glow`                         | `tone?: accent \| ember \| mixed`                                 |

## 5. Component inventory (`src/components/ui`)

All earlier exports and props are kept. Additions:

- **Button**: gradient primary with glow, a pressed state (`translate-y-px scale-.985`), and sizes sm 32 / md 36 / lg 44.
- **Card**: `icon?`, `interactive?`, `spotlight?`, `divided?`, `tourId?`.
- **Stat**: `sparkline?`, `sparklineTone?`, `delta?` (number becomes ±%), `deltaInverted?`, `icon?`.
- **Sparkline** (new): `data, tone?, height?, area?, endDot?, label?`.
- **RadialProgress** (new): `value, max?, size?, thickness?, tone?, label?, children`.
- **Skeleton**, **SkeletonText**, **SkeletonCard** (new).
- **Table**: `density?: compact | default | comfortable`, `stickyHeader?`. Borders are now drawn on cells (`border-separate`).
- **PageHeader**: `display?` (serif title), `tourId?`.
- **EmptyState**: `illustration?`, `compact?`; the default emblem is ghost cards on a dot field.
- **Tabs** (now a client component): hover pill plus a layoutId underline. **Avatar**: xs to lg with a deterministic hue. **Badge**: dot halo. **Overlay**: blurred backdrop, 14px dialog.

## 6. Shell

- **Rail**: obsidian, 260px wide, sticky at full viewport height. It holds the brand tile, the workspace card (plan badge: sandbox, trial or full), grouped nav with a layoutId active pill, Beta chips, and partner credits at the foot.
- **Top bar**: glass, 56px. It holds breadcrumbs, the ⌘K search trigger, perspective, help, locale, theme and the user menu.
- **Tour anchors**: `nav-<key>`, `sidebar-nav`, `workspace-switcher`, `topbar-search`, `topbar-help`, `home-hero`.
- **`banner`** slot (sandbox banner) sits above `<main>`.

## 7. Pages

- **Dashboard**: serif greeting; KPI tiles with tickers and 30-day sparklines from real data; a dark supply-chain map with beams and real party names; a readiness ring; a passports-by-state bar; the getting-started checklist that opens tours; quick actions; an activity timeline.
- **Public passport `/p/[id]`**: rendered on the server, with no client JS above the fold. It has a serif hero, a seal, the headline figures, an EU-label A–E arrow gauge (labelled indicative, from a draft), a CBAM stacked bar, the origin trail and a trust section. It is designed for print first.
- **Landing**: centred serif hero, browser-framed preview with tilt, a standards marquee, a bento grid (passports, supplier beams, RBAC, CBAM Copilot Beta, bilingual), how it works, data sets, CBAM, China + EU, a dark CTA band with a border beam, and a credit footer. Mock figures in the preview are illustrative, never tenant data. No real company names.

## 8. Chinese

Every zh string follows `docs/I18N_ZH_STYLE.md`: it is native, short, uses full-width punctuation, puts a space between CJK and Latin text or digits, and uses the glossary terms.
