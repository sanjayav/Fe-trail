# Fe Trail · Steel Passport: product, build and go-live plan

**Status:** draft v3 for approval · **Date:** 18 Dec 2026
**Inputs:** 9 reviews: steel regulation, VolTrail reference, architecture, data model, code quality, UX and demo, hosting and security, real steel DPP pilots (with a China addendum), and the design system (with a China addendum).

Nothing has been built yet. Work starts after the decisions in **§1**.

---

## 0. Summary

**Fe Trail** is a steel product passport platform.

- **Product owner:** **Aeiforo**.
- **China frontrunner and partner:** **SmartESG**. It brings the product to Chinese steel producers.
- **First client:** a steel mill in mainland China. It sells both into the **EU**, where it faces ESPR and CBAM, and into the **Chinese domestic** market (GB grades, the China Iron and Steel Association (CISA) EPD platform, and China's national emissions trading scheme (ETS)).

Fe Trail launches as a **free trial (pilot)**. The mill loads its own data, invites its suppliers, sub-suppliers and partners, and creates real, publishable passports. It then converts to the **full platform**.

1. **One clear flow:**
   1. Onboard the organisation and set up roles.
   2. Build the product catalogue.
   3. Enter master data.
   4. Map the steel process.
   5. Invite suppliers and sub-suppliers, and collect their data.
   6. Create a passport from a chosen **data set version** (1.0 / 1.5 / 2.0).
   7. Review and publish.
   8. Show it on the branded public passport page.
   9. Manage it over its life.
2. **The pain point the client feels most: CBAM.** Exporters must send EU importers verified embedded-emissions data. Today most Chinese mill reports fail verification ([Eurometal, Apr 2026](https://eurometal.net/eu-steel-imports-ex-asia-risk-failed-cbam-verifications/)). Fe Trail turns ETS monitoring data plus supplier precursor data into a passport footprint **and** a verifier-ready CBAM operator communication.
3. **Deep role-based access** at the level of the organisation, product, master-data area, process step, supplier, and field-level tier. Clear rules control who can delegate what.
4. **One place.** A single Next.js app on Vercel with Supabase Pro, both in **Singapore**. It is built to be portable, so it can move inside mainland China later without a rewrite (§11).
5. **Brand:** "Fe Trail, powered by Aeiforo, in partnership with SmartESG", shown with both logos on an animated product tile, the login page, the trial pages and the passport footer (§5.4).
6. **Lead capture and our own admin dashboard** for sign-ups, tenants and usage.
7. **A premium, Chinese-first design system.** Typography pairs Latin and Chinese faces deliberately. The accent is "Temper Blue". Motion is refined.
8. **English and Simplified Chinese.** Producers and suppliers default to 中文. The public passport follows the reader's language.
9. **A clean repo.** Everything unnecessary is deleted. Everything is renamed to Fe Trail. Strict quality gates apply.

**Cost:** about $57/month during the trial and about $211/month in production (§11).

## 1. Decisions

### Already decided (18 Dec 2026)

| #   | Decision                                                                                                                                |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- |
| D0  | The product name is **Fe Trail**                                                                                                        |
| D1  | **Host in Singapore** (Vercel `sin1` + Supabase `ap-southeast-1`), and build it portable so it can move into mainland China later (§11) |
| D3  | **Passport readers are EU and Chinese domestic.** Both rule sets apply, and the language follows the reader                             |
| —   | Client: a mainland-China steel producer. Owner: Aeiforo. China frontrunner: SmartESG. The first phase is a free trial                   |

### Open

| #   | Decision                                                                               | Recommendation                                                                                                                                                                                                                                              |
| --- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D2  | Client name and logo for the trial tenant                                              | Use a placeholder (e.g. "华钢 Huagang Steel", fictional) until the client shares theirs                                                                                                                                                                     |
| D4  | New schema v2.0.0 (material-neutral core plus a steel profile) and versioned data sets | Approve. CLAUDE.md requires approval for this                                                                                                                                                                                                               |
| D5  | Fix the BPN check-digit rule                                                           | Approve. The current minter fails public Catena-X BPNs (verified)                                                                                                                                                                                           |
| D6  | JCS (RFC 8785) canonicalisation for signatures                                         | Approve. The database is fresh, so nothing has to be re-signed                                                                                                                                                                                              |
| D7  | Deletion list (§13), including the Railway files                                       | Approve                                                                                                                                                                                                                                                     |
| D8  | Commit the current redesign and tag it `hzl-final` before deleting anything            | Approve                                                                                                                                                                                                                                                     |
| D9  | Chinese scope                                                                          | Simplified Chinese now. Show GB grade equivalents as info chips. **SmartESG's team does the native review**                                                                                                                                                 |
| D10 | Budget                                                                                 | Trial tier now. Turn on PITR, Sentry and Resend paid at go-live                                                                                                                                                                                             |
| D11 | Rewrite CLAUDE.md for Fe Trail, steel and the new stack                                | Approve                                                                                                                                                                                                                                                     |
| D12 | Rename the local folder `vedanta Passport` → `fe-trail`                                | Optional                                                                                                                                                                                                                                                    |
| D13 | Free-trial limits and length (§4.3)                                                    | 90 days, 3 products, 100 passports, 25 supplier organisations                                                                                                                                                                                               |
| D14 | ~~Brand wording~~                                                                      | ✅ Decided: "Fe Trail — powered by Aeiforo, in partnership with SmartESG", logos only, no taglines. **Still needed: both logo files (SVG).**                                                                                                                |
| D15 | **Default theme**                                                                      | Console and passport default to **light**, with a dark ("Obsidian") toggle. The login hero panel stays dark. Light suits printing, PDFs and tenant brand colours                                                                                            |
| D16 | **Fonts**                                                                              | Option A, free: Newsreader + Geist + Geist Mono, with Noto Serif SC + Noto Sans SC. Option B, premium: STK Bureau Serif/Sans, the faces summation.com uses, about €1,200+ depending on headcount. Start with A; B can be swapped in later as a token change |
| D17 | Inside-China hosting for production                                                    | Decide after the client's legal team reviews cross-border data rules (PIPL) and whether ICP filing is needed (§11.2)                                                                                                                                        |

## 2. The product flow

```
 ┌─ PLATFORM (us) ───────────────────────────────────────────────────────────────┐
 │ Landing ─▶ "Request full platform / early access" form ─▶ leads table ─▶ Admin  │
 │ Admin: provision pilot org ─▶ invite org owner                                  │
 └────────────────────────────────────────────────────────────────────────────────┘
 ┌─ PRODUCER ORG (pilot tenant) ──────────────────────────────────────────────────┐
 │ 1 Onboard org      company · identifiers (LEI/CIN/EORI) · BPNL minted · brand   │
 │ 2 Team & roles     invite people · org / product / master-data / step roles     │
 │ 3 Catalogue        product families → products/grades · product admin · default │
 │                    data set version (1.0 / 1.5 / 2.0)                           │
 │ 4 Master data      sites & units · input materials · suppliers & sub-suppliers  │
 │                    · certificates · emission factors — each area has stewards;  │
 │                    can be delegated to an internal person or to a supplier      │
 │ 5 Process map      pick route template (Scrap-EAF / DRI-EAF / BF-BOF + coating) │
 │                    → customise steps → assign each step to a user, a supplier   │
 │                    or a third party (lab, inspector, verifier)                  │
 │ 6 Collect data     tasks generated from map + data set → suppliers fill & attach │
 │                    evidence → sub-suppliers via delegation → review & accept    │
 │ 7 Create passport  choose product + data set version + batch (heat/coil)        │
 │                    → completeness check → review → approve → sign → publish     │
 │ 8 Public passport  branded page (logo, colours, cover, type preset) · QR · PDF  │
 │                    · EN/中文 · audience tiers                                    │
 │ 9 Manage           versions · revise · data-set upgrade · transfer · suspend ·  │
 │                    revoke · analytics · "Unlock full platform" CTA              │
 └────────────────────────────────────────────────────────────────────────────────┘
 ┌─ EXTERNAL PARTIES ─────────────────────────────────────────────────────────────┐
 │ Supplier admin: own profile & master data · own users · invite sub-suppliers ·  │
 │   delegate tasks · answer requests     Sub-supplier: same, one tier down         │
 │ Third party (lab / inspector / verifier): assigned steps & passports, attest     │
 │ Customer: received passports, MTC, CBAM data     Public: scans QR                │
 └────────────────────────────────────────────────────────────────────────────────┘
```

### 2.1 Step details

**1. Onboard the organisation**

- **Who:** the org owner, invited by our admin after the lead converts.
- **They do:** fill the company profile and identifiers, then get a BPNL minted live. Set the brand basics. Run the "Getting started" checklist.
- **Result:** a tenant in `active (pilot)` status.

**2. Team and roles**

- **Who:** the org owner or an org admin.
- **They do:** invite users by email and give each a role at a scope (§3). Each role can be time-limited.
- **Result:** memberships and role assignments, all audited.

**3. Product catalogue**

- **Who:** an org admin, or a catalogue manager they appoint.
- **They do:**
  - Create product families: HR coil, HDG coil, rebar.
  - Create products and grades: S355JR, DX54D+Z100, B500B. Each records its standard, CN code, product form, route, GTIN, images and bilingual description.
  - Assign a **product admin** per product.
  - Pick the **default data set version** for each product.
- **Result:** the catalogue. Each product admin then manages their product's map, data and passports.

**4. Master data**

- **Who:** data stewards, one per area. A supplier can be the steward of its own area.
- **The areas:**
  - **Sites and units:** mine, DRI, EAF shop, caster, mill, coating line, lab. Each gets a BPNS.
  - **Input materials:** scrap grades, DRI, ferroalloys, zinc.
  - **Suppliers and sub-suppliers:** a tier-n tree.
  - **Certificates:** ISO, ResponsibleSteel, EPD.
  - **Emission factors:** each must cite its source.
- **Delegation:** "Assign someone to onboard" sends an invite or task to an internal user or a supplier admin. That person can only add records inside the area they were given.
- **Result:** master-data records, each with a steward, a status and an audit history.

**5. Process map**

- **Who:** the product admin.
- **They do:**
  - Start from a route template, then add, remove or reorder steps.
  - Link each step to a site, its inputs and outputs, and the **attributes it must provide**, taken from the chosen data set version.
  - Assign each step an owner: a user, a supplier party or a third party.
  - Set a cadence: per heat, monthly or annual.
- **Result:** a versioned process map for each product.

**6. Collect data**

- **Who:** step owners, suppliers and sub-suppliers.
- **How it works:**
  - The map and the data set automatically generate tasks and data requests.
  - Owners fill typed forms (units, validation, evidence upload).
  - Suppliers can delegate a task to a sub-supplier.
  - A reviewer accepts or rejects each submission.
- **Result:** data points with full provenance (§7).

**7. Create the passport**

- **Who:** the product admin or a contributor.
- **They do:**
  1. Choose the product, the **data set version** and the batch (a heat, plus coils or bundles).
  2. The completeness panel shows which attributes are present, verified or still missing.
  3. Submit for review. The reviewer approves, and the publisher signs and publishes.
- **Result:** a passport version with every value pinned to its data point.

**8. Public passport**

- **Who:** anyone who scans the QR.
- **They get:** a branded, server-rendered page with the EN/中文 toggle, audience tiers, PDF, verify button and genealogy.

**9. Manage passports**

- **Who:** the product admin or publisher.
- **They can:** create a revision with a reason, upgrade the data set (1.0 → 1.5 makes a new version), transfer ownership, suspend or revoke (a public banner appears), and view scan and access stats.
- **Result:** a version history, status lists and access logs.

---

## 3. Role-based access (deep and scoped)

### 3.1 Model

Access is also set **per field**, not only per passport. Each data-set attribute carries an access tier: public / legitimate interest / authority. This follows the JRC steel-DPP proposal and the Battery Regulation Art. 77 model.

- **Permissions** are fine-grained capabilities, such as `product.manage`, `masterdata.sites.edit`, `supplier.invite`, `supplier.delegate`, `process.map.edit`, `task.assign`, `data.submit`, `data.review`, `passport.create`, `passport.approve`, `passport.publish`, `passport.revoke`, `brand.manage`, `team.manage` and `audit.read`.
- **Roles** are named bundles of permissions. The pilot ships fixed roles. The full platform adds custom roles.
- **Role assignments:**
  - Stored as `(user, role, scope_type, scope_id, granted_by, valid_from, valid_until)`.
  - **Scope types:** `org` · `product_family` · `product` · `masterdata_area` (sites / materials / suppliers / certificates / factors, optionally narrowed to one site) · `process_step` · `party` (a supplier org) · `passport`.
  - **Inheritance runs downward:** org → family → product → step/passport. A product admin of "HR coil S355JR" has nothing on other products.
- **Delegation rule:** you can only grant roles and scopes you hold yourself, and only if you have `*.delegate`. Every grant and revocation is audited.
- **Enforcement:**
  1. Postgres RLS isolates tenants and external parties (fail-closed).
  2. A single server function, `can(user, permission, scope)`, checks every server action and route.
  3. The UI hides what you can't do, but that is convenience only, never the security.

### 3.2 Roles

| Side               | Role                             | Scope                     | Can                                                                                                                     |
| ------------------ | -------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Platform (Aeiforo) | Platform owner                   | platform                  | everything in /admin: leads, tenants, plans, feature flags                                                              |
| Partner (SmartESG) | Partner manager                  | the tenants they sourced  | /admin view limited to their leads and tenants, provisioning trials. Content access only through audited support access |
|                    | Platform support                 | platform                  | read-only /admin. "Support access" to a tenant needs a reason, is time-boxed and is audited.                            |
| Producer           | Org owner                        | org                       | everything, including billing/plan and deleting the org                                                                 |
|                    | Org admin                        | org                       | team, roles, brand, catalogue, master data, all products                                                                |
|                    | Compliance manager               | org                       | compliance views, CBAM, approve passports                                                                               |
|                    | Auditor                          | org                       | read-only, including the audit trail                                                                                    |
|                    | **Product admin**                | product / family          | the product's map, data set choice, tasks, contributors, create/revise passports                                        |
|                    | **Data steward**                 | master-data area (± site) | create and edit records in that area; delegate onboarding                                                               |
|                    | **Step owner**                   | process step              | submit data for that step; delegate to a supplier                                                                       |
|                    | Contributor                      | product / step / passport | fill assigned tasks                                                                                                     |
|                    | Reviewer                         | product                   | accept/reject submissions; approve drafts                                                                               |
|                    | Publisher                        | product                   | sign and publish, revise, suspend                                                                                       |
|                    | Brand manager                    | org                       | passport page designer                                                                                                  |
| Supplier           | **Supplier admin**               | party                     | own profile, users, master data delegated to them, **invite sub-suppliers**, delegate tasks                             |
|                    | Supplier contributor             | party + task              | fill tasks, upload evidence                                                                                             |
|                    | Sub-supplier admin / contributor | child party               | the same, one tier down (tier-n through `parent_party_id`)                                                              |
|                    | Precursor supplier (CBAM)        | party + task              | submit the CBAM precursor sheet: pig iron, DRI or ferroalloy embedded emissions                                         |
| Third party        | Lab / inspector                  | step / passport           | submit test results and attest EN 10204 3.2                                                                             |
|                    | Verifier                         | passport / org            | verify PCF and recycled content, issue credentials                                                                      |
| Customer           | EU importer / customer viewer    | received passports        | MTC, CBAM operator communication, documents (legitimate-interest tier)                                                  |
|                    | Re-processor                     | received passports        | create a **linked child passport** (e.g. HRC → galvanised coil)                                                         |
|                    | Recycler / repairer              | passports                 | legitimate-interest fields for end of life                                                                              |
| Authority          | Authority                        | lookup                    | authority tier                                                                                                          |

The pilot ships with a **role matrix screen**: roles × permissions, read-only in the pilot and editable in the full platform. It also has a **"who can do what on this product"** view for each product.

---

## 4. Data sets, process maps and pilot packaging

### 4.1 Versioned data sets

A **data set** is a published, immutable list of attributes from the steel schema profile. Each attribute records:

- its key and bilingual label
- its access tier
- whether it is mandatory, conditional or optional
- its validation rule and unit
- whether evidence is required
- its default owner (role, step or supplier)
- the process step that supplies it

The 1.0 / 1.5 / 2.0 labels are ours; no pilot uses them. The split follows the draft ESPR steel delegated act (DA) and what real pilots did. The Swedish Swerim pilots began with "simple, limited" sets.

| Version | Name                    | Contents                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1.0** | Regulatory minimum      | Draft DA Annex VII at model level. Covers: UPI, model ID, CN/TARIC code, ESPR category, grade and designation (EN 10027 / GB/T), technology route, operator and facility IDs (UOI/UFI; the operator's Unified Social Credit Code (USCC) is the UOI source), country of origin, country of melt & pour, manufacturing date, PCF with performance class A–E, recycled content %, substances of concern (Cu, Pb, Sn above threshold), QR code                                                                          |
| **1.5** | Batch and CBAM-ready    | Adds: heat/cast number as the UPI basis (JRC proposal); link to the upstream passport; a **digital EN 10204 3.1 mill certificate** (EN 10168 groups A/B/C/D/Z: chemistry, mechanical properties, dimensions); pre/post-consumer recycled split; **CBAM block** (installation ID, direct/indirect specific embedded emissions, precursor emissions, actual vs default) in the Commission's operator-communication template; EPD reference (CISA platform or International EPD System); REACH declaration; energy mix |
| **2.0** | Multi-tier and verified | Adds: supplier and sub-supplier declarations with evidence; precursor CBAM sheets from each upstream supplier; a verifier statement (ISO 14064-3); classifications under C2F (China), ResponsibleSteel and LESS (Europe); a mass-balance certificate (worldsteel chain-of-custody v1.2); PCF per tier with primary-data share and DQR (PACT / Catena-X); signed credentials; coil-level serials; end-of-life guidance                                                                                               |

- Each passport records the data set and version it used (`data_set@version`).
- Upgrading a product to a newer data set does not change passports already published. The next revision uses the new version.
- In the full platform, tenants can clone a data set and extend it. Custom attributes sit outside the regulated payload, because the draft DA does not allow "voluntary information" inside it.

### 4.2 Process maps

- **Templates per route:**
  - **Scrap-EAF:** scrap intake → EAF → ladle → caster → rolling.
  - **DRI-EAF:** pellets → DRI → EAF → …
  - **BF-BOF:** ore/coke → BF → BOF → …
  - **Downstream add-ons:** pickling, cold rolling, annealing, HDG coating, slitting.
- Each step has: a site/unit, inputs and outputs, attributes required by the selected data set, an owner, a cadence and the evidence types it expects.
- A map is versioned for each product. Editing a map that has open tasks shows a warning.
- **Editor UI:** a horizontal flow with drag-to-reorder, a side panel for each step's details, and an "assign" picker covering users, supplier parties and third parties.

### 4.3 Free trial vs full platform

|               | Free trial (pilot)                                                            | Full platform                                                                                                                 |
| ------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Duration      | 90 days, extendable by Aeiforo or SmartESG from /admin                        | Subscription                                                                                                                  |
| Products      | ≤ 3                                                                           | Unlimited                                                                                                                     |
| Data sets     | 1.0, 1.5, 2.0 (fixed)                                                         | Plus custom data sets                                                                                                         |
| Roles         | Fixed roles                                                                   | Custom roles                                                                                                                  |
| Passports     | ≤ 100 published                                                               | Unlimited                                                                                                                     |
| Supplier orgs | ≤ 25, tier depth ≤ 3                                                          | Unlimited                                                                                                                     |
| Integrations  | CSV import + manual                                                           | ERP/MES/LIMS connectors, API keys, webhooks                                                                                   |
| Login         | Email + password with authenticator-app MFA; magic link as a secondary option | Adds SSO (Microsoft/SAML for EU buyers), phone SMS sign-in (+86) and WeChat QR sign-in. The last two need an ICP-filed domain |
| Branding      | Logo, colours, cover, 3 type presets                                          | Plus custom domain for the passport page and white-label                                                                      |
| Upsell        | "Unlock full platform" CTA creates a lead with the tenant attached            | —                                                                                                                             |

Plans and limits are stored on the tenant. They are enforced in `can()` and shown in the UI as friendly limit messages.

---

## 5. Design system and experience

### 5.1 Foundations

**Typography: deliberate contrast, Chinese as a first-class pair**

- **Reference: summation.com** (verified from its CSS).
  - It uses one commercial grotesk, _STK Bureau Sans_, set unusually light (weight 300) at large sizes, with tight tracking (−4%) and 100–105% line height.
  - The palette is monochrome with a single sparing accent.
  - Mono is used only for "credential" badges.
  - The foundry's serif twin, _Bureau Serif_, is loaded on the site but unused. The sans/serif pairing you liked is the superfamily idea.
- **Option A, free (recommended for the trial):**

  | Role                        | Latin                                                     | Chinese                                 |
  | --------------------------- | --------------------------------------------------------- | --------------------------------------- |
  | Display / document headings | **Newsreader**: variable serif, weight 300 at large sizes | **Noto Serif SC** (思源宋体) 500/600    |
  | UI / body                   | **Geist** 400/500/600                                     | **Noto Sans SC** (思源黑体) 400/500/700 |
  | Identifiers only            | **Geist Mono**, with a slashed zero                       | —                                       |

  Noto Sans SC and Noto Serif SC are the matched superfamily from Source Han. All five fonts are SIL OFL, self-hosted via `next/font`, and split into about 100 unicode-range slices. A page downloads only the slices it uses, so an English-only page pays zero CJK bytes.

  A roughly 10 KB punctuation alias face makes Chinese quotes and dashes render full-width.

- **Option B, premium:** STK Bureau Serif/Sans/Mono, about €1,200 at the 3–10 employee tier. We'd confirm the web-app licence with the foundry first. Swapping fonts is a token change.
- **Where each face is used:**
  - **Serif:** the login headline, page titles, passport document headings, empty-state headlines and the trial panel. Never in tables, forms, buttons, navigation or charts. Chinese console titles use Noto Sans SC 600; Song-style serif headings in dense UI read like government forms.
  - **Mono:** heat numbers, BPNs, DIDs, hashes and lot IDs only.
  - **Sans:** everything else. Numbers use `tabular-nums`.
- **Type scale:**
  - English: display 56 / 44 / 32 at −0.035 to −0.02em; headings 22 / 17 / 14; body 14/1.57; label 12; data KPI 32.
  - Chinese:
    - display is about 0.85–0.9× the English size, with tracking 0
    - body is 14/1.71 (24px line height)
    - no italics or uppercase
    - `font-synthesis: none`
    - `line-break: strict`
    - labels never go below 12px

**Colour: light by default, Obsidian dark as a toggle (D15)**

- **Accent: "Temper Blue"**, the oxide colour steel turns when tempered at about 300 °C. Light `#2D5BD0` (5.6:1), dark `#7E9CF2`. It is used for actions, selection and focus only.
  - This also fixes today's bug where the accent and the success green were the same colour.
- **"Forge ember" `#E8622C`** appears in the logo mark only.
- **Neutrals:** a cool steel ramp from `#FFFFFF` to `#0B0D11`.
- **Status colours:** success `#12734F`, warning `#9A5B00`, danger `#C0362C`, info `#0E6B85`. All pass AA in both themes. Status is always shown with colour plus a tint, an icon and a text label.
- **Charts:** 8 categorical colours, all at least 3:1. Emissions are never shown red versus green; they use a steel-to-temper-blue sequential scale.
- **Tenant override:** a tenant sets only `--brand`. The system derives `--brand-ink` (a 4.5:1 text tint) and `--on-brand`. Semantic colours, focus rings and the verified seal can't be overridden.

**Tokens:** one `tokens.css` in the Tailwind v4 `@theme`, covering:

- a 4px spacing grid
- radii 4/6/8/12/16
- 3 elevation levels (dark mode uses lighter surfaces instead of shadows)
- easing `cubic-bezier(.16,1,.3,1)` and durations 100/150/200/300/400ms
- a z-index scale and breakpoints

The 5 legacy themes are deleted.

**Motion** uses `motion/react` with `LazyMotion` and `MotionConfig reducedMotion="user"`.

- **What animates:**
  - drawers (spring 400/40)
  - modals and ⌘K (scale .98→1, 180ms)
  - route fades (150ms)
  - list reorder (50 rows or fewer)
  - the stepper connector
  - KPI tickers, on data change only, never on first paint
  - Sonner toasts
  - the passport-verified seal, drawn once per session
- **Never animated:** load choreography, tables, navigation, charts on first paint, or anything above the fold on the public passport.
- Remove the duplicate framer-motion v12 and motion v11 packages; keep one `motion@12`.

**No blocked runtime dependencies in mainland China.** These are banned:

- Google Fonts CSS
- reCAPTCHA
- unpkg and jsDelivr
- Google Analytics / Tag Manager
- Gravatar
- Maps and YouTube embeds

Everything is bundled. Bot protection on forms uses a honeypot, a minimum fill time and per-IP/per-email rate limits stored in the database. A CI step greps the build output and fails if any banned host appears.

**Components and where each pattern comes from** (Mobbin links in `docs/DESIGN.md`):

| Component                    | Pattern source                                                     |
| ---------------------------- | ------------------------------------------------------------------ |
| Sidebar                      | Linear, plus Attio quick actions                                   |
| Breadcrumb switchers         | Vercel                                                             |
| ⌘K command palette           | Linear (built with `cmdk`)                                         |
| Tables                       | Attio and Stripe (TanStack, virtualised)                           |
| Filter chips and saved views | Contractbook                                                       |
| Wizards                      | Mercury and Remote, with a Melio vertical stepper                  |
| Drawers                      | Linear peek and Stripe sheet                                       |
| Toasts                       | Sonner                                                             |
| Status chips                 | Stripe                                                             |
| KPI cards                    | Stripe Home (one hero metric, not a grid of identical cards)       |
| Genealogy                    | React Flow + ELK                                                   |
| Role matrix                  | StackAI grid, with a Workable confirm step                         |
| Process-map editor           | workflow canvas with a configure panel, plus n8n version history   |
| Branding editor              | Stripe brand settings, Gorgias pickers, Deel light/dark logo slots |

### 5.2 Login and access screens

**References:**

- AirOps: SSO above the form, trust panel on the right.
- LangSmith: "last used" tag.
- Cal.com: 6-box one-time code with "lost access".
- PlanetScale: invite card.

**Layout:**

- **Desktop, split 5/7:**
  - Left: the form, 400px max width.
  - Right: a dark steel panel with the **animated Fe Trail brand tile** (§5.4) and the serif line "Every tonne, accounted for." / "每一吨，有据可查。".
- **Below 1024px:** the panel collapses to a 160px band.

**Sign-in flow (identifier-first):**

1. The user enters their email.
2. The domain decides what comes next: password, SSO (only if the tenant set it up; never Google for China users) or magic link (secondary, because delivery to QQ/163 mailboxes is unreliable).
3. Authenticator-app MFA: 6 boxes with paste support and a recovery code. Required for admins.

**States:**

- invited: "Join _Huagang Steel_ on Fe Trail as _Product admin · HR coil_", with Accept or Decline
- expired invite
- rate-limited
- SSO required
- password reset

**Other elements:**

- **Reserved tab row** for 手机号登录 / 微信扫码 (phone and WeChat sign-in), hidden until the full platform.
- **EN | 中文** switcher, persisted.
- **Early access:** "Not on Fe Trail yet? Start a free trial / request full platform →" opens a side sheet (§6.1).
- **Motion:** steps slide 8px with a fade (200ms); the card height animates. No shake effects.
- Every state is covered by a Playwright test.

### 5.3 Passport page designer (tenant branding)

**What the tenant controls:**

- logo (light and dark, sanitised SVG, at least 28px)
- accent colour, with contrast auto-derived
- cover image (shown below the title, never behind text)
- type preset: **Editorial** (serif display), **Industrial** (sans at −0.03em) or **Technical** (sans plus mono overlines)
- section order, within regulatory limits
- contacts
- the platform credit line (§5.4)

**Editor:** form on the left, live preview on the right (desktop/mobile and EN/中文). Drafts save automatically; then publish. Publishing is blocked if contrast fails.

**What doesn't change:** branding is presentation only, so a brand change never re-signs passports.

**Public page layout,** modelled on Zaporizhstal's live steel DPP sections:

1. tenant header band
2. serif title (e.g. "S355JR 热轧卷 · hot-rolled coil")
3. trust strip: verified seal, issuer, dates
4. identity → carbon (PCF and class) → composition and recycled content → mill certificate → genealogy → CBAM → certificates → integrity

The page also has an A4 print stylesheet, is fully server-rendered and must score Lighthouse a11y 100.

**Brand catalogue:** `/o/[org]` lists the producer's published products. A custom domain is available on the full platform.

### 5.4 Brand architecture: Fe Trail · Aeiforo · SmartESG (decided 18 Dec)

**Roles**

- **Fe Trail:** the product.
- **Aeiforo:** the product owner and technology provider.
- **SmartESG:** the frontrunner and partner for China.

**Wording**

- **Approved line:** **"Fe Trail — powered by Aeiforo, in partnership with SmartESG."**
- **No company taglines.** The two company logos carry the credit.

| Where                                                 | English                                                                        | 中文                                                              |
| ----------------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Lockup (tile, login, trial pages)                     | **Fe Trail** · Powered by [Aeiforo logo] · In partnership with [SmartESG logo] | **Fe Trail** · 技术支持 [Aeiforo logo] · 合作伙伴 [SmartESG logo] |
| Free trial badge                                      | Free trial                                                                     | 免费试用                                                          |
| Passport footer (small, under the tenant's own brand) | Issued on Fe Trail · Powered by Aeiforo · In partnership with SmartESG         | 由 Fe Trail 签发 · 技术支持 Aeiforo · 合作伙伴 SmartESG           |
| Legal footer                                          | Fe Trail is a product of Aeiforo, offered in partnership with SmartESG.        | Fe Trail 为 Aeiforo 旗下产品，与 SmartESG 合作提供。              |

**Animated product tile** (sidebar top, login hero and trial pages)

- **Layout**
  - Fe Trail mark: an "Fe" monogram drawn as a periodic-table cell (26 · Fe · 55.845).
  - Next to it, the _Fe Trail_ wordmark in the serif display face.
  - Below, a quiet credit row: "Powered by" + Aeiforo logo, a hairline divider, then "In partnership with" + SmartESG logo.
- **Sequence (≈1.6 s, plays once)**
  1. A **trail line** draws from the monogram: mine → melt → coil → passport, in Temper Blue (`pathLength` 0→1, 1.2 s, ease-out).
  2. An ember dot travels along the trail and settles on the "passport" node.
  3. The credit row fades up: Aeiforo first, then SmartESG 120 ms later (4 px rise, 300 ms).
- **After it plays**
  - The tile is static. Nothing loops.
  - Hovering or focusing the tile replays the trail.
  - In a collapsed sidebar, only the monogram shows, and the dot pulses once.
- **Logos**
  - Supplied as SVG, sanitised.
  - Shown in monochrome at rest, brand colour on hover.
  - Light and dark variants.
  - Each partner's clear-space rules are respected.
  - Both logos are the same optical height (about 16 px in the sidebar, 20 px on login).
- **Reduced motion:** the tile renders fully drawn, the dot sits at the end, and logos are visible straight away.
- **Accessibility:** the whole tile is one link labelled "Fe Trail, powered by Aeiforo, in partnership with SmartESG". The logo images have alt text.
- **Implementation:** pure SVG plus `motion/react`, with a static server-rendered fallback. About 6 KB excluding the logos.

**Needed from you:** the Aeiforo and SmartESG logo files (SVG, light and dark if available).

## 6. Platform side: lead capture and admin dashboard

### 6.1 "Request the full platform / early access"

- **Where it appears:**
  - the landing page hero and footer
  - the login page
  - an in-app "Unlock full platform" card for pilot tenants, which arrives with tenant context
  - the passport page footer (optional)
- **Fields:**
  - required: name, work email, company, role/title, country
  - optional: phone, company size, products of interest, number of suppliers, message
  - required consent checkbox, linked to the privacy notice
- **Protection:** honeypot field, minimum fill time and rate limits per IP and per email. No reCAPTCHA or Turnstile, because they're unreliable in mainland China. Free-mail domains such as QQ and 163 are flagged, not blocked.
- **Partner attribution:** each lead records whether it came via SmartESG (a `?partner=smartesg` link or a partner-entered lead) or direct. SmartESG sees its own leads and tenants in /admin.
- **Stored in a `leads` table** (platform-scoped, not tenant data) with source page, UTM, locale and the tenant ID if the lead came from inside the app.
  - Status pipeline: new → contacted → qualified → pilot provisioned → converted / lost.
  - Notes and owner per lead.
  - Every change is audited.
- On submit, our team gets a Resend email notification and the requester gets a confirmation email in their language.

### 6.2 Platform admin dashboard (`/admin`, our staff only)

| Page              | Shows                                                                                                                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Overview**      | Tenants (pilot/full), active users in 7/30 days, passports created and published (trend and per tenant), suppliers invited vs onboarded, data-request completion rate, new leads this week              |
| **Leads**         | Pipeline table with filters and CSV export. Lead detail with notes and timeline. "Provision pilot" creates the tenant and invites the org owner.                                                        |
| **Organisations** | One row per tenant: plan, limits used, status, owner, created date, last activity, passports, suppliers. Detail page: activity timeline, users, products, usage charts. Change plan or limits; suspend. |
| **Activity**      | Platform-wide event feed (sign-ups, invites, products created, passports published, revocations), filterable by tenant, actor or type                                                                   |
| **Users**         | Every user across tenants and external parties: role summary, last login, MFA on/off                                                                                                                    |
| **System**        | Cron status, audit-chain verification results, error rate (Sentry), email delivery, storage usage                                                                                                       |

This needs a `platform_events` table (a derived, non-sensitive activity stream) written by the same service layer that writes the tenant audit log. Admin pages read aggregates only. Tenant content requires audited support access.

---

## 7. Architecture and data

### 7.1 Stack

```
GitHub ──▶ Vercel (one project, functions pinned to sin1 Singapore) ── Next.js 15.5 (App Router, TS strict, `output: 'standalone'` for portability)
             ├─ public   landing · early-access · /dpp/… · /01/… (GS1) · /o/[org] brand catalogue
             ├─ app      /console (producer) · /portal (suppliers, sub-suppliers, customers)
             │           /verifier (third parties) · /authority · /admin (platform staff)
             ├─ backend  route handlers + server actions → src/server/* services
             ├─ did:web  /.well-known/did.json · /{BPNL}/did.json
             └─ cron     audit-chain verify · token expiry · staging reset · storage backup · usage rollups
           Supabase Pro (ap-southeast-1 Singapore): Postgres (FORCE RLS, fail-closed) · Auth · Storage
           Resend (+ Alibaba DirectMail later for CN mailboxes) · Sentry · Vercel Firewall
```

These surfaces stay inside CLAUDE.md's surface map: /console, /portal, /verifier, /authority, /admin.

**Portability rules,** so the app can be re-hosted on Alibaba or Tencent Cloud inside China without a rewrite:

- Plain Postgres plus our own RLS. No Supabase-only database features in domain logic.
- Auth sits behind `server/auth/*`. Supabase GoTrue can be self-hosted.
- Storage sits behind an S3-compatible interface (Supabase Storage now, Alibaba OSS later).
- No Vercel-only primitives: no KV, Blob or Edge Config. Cron goes through an HTTP endpoint any scheduler can call.
- Next.js is built as `standalone`, so it runs in a container.

**Key decisions:**

- **Database access:** server-only Drizzle through the Supavisor transaction pooler (6543, `prepare:false`), as the non-owner role `dpp_app`. Each transaction sets the tenant and party from the verified JWT claims.
- **RLS:** fail-closed (`nullif(current_setting(...), '')`).
- **Migrations:** Supabase CLI SQL is the source of truth, and Drizzle types are generated from it.
- **Audit chain:** a database trigger under an advisory lock.
- **Signing:** Ed25519 with JCS and a `kid`, and rotation through did.json.
- **Uploads:** signed upload URLs.
- **PDF:** react-pdf with a CJK font.

### 7.2 Tables

- **Platform:**
  - `leads`, `lead_events`
  - `tenants` (plan, limits, status)
  - `platform_events`
  - `feature_flags`
- **Identity and access:**
  - `profiles` (locale)
  - `memberships`, `invitations` (token hash, expiry, scope)
  - `roles`, `permissions`, `role_permissions`
  - **`role_assignments`** (scope_type, scope_id, granted_by, validity)
  - `api_keys`
- **Catalogue:** `product_families`, `products` (bilingual name/description, standard, CN, form, route, default data set, images)
- **Data sets:**
  - `data_sets`
  - `data_set_versions` (immutable)
  - `data_set_attributes` (key, tier, necessity, validation, evidence, default owner, step)
- **Master data:**
  - `parties`, `party_roles` (`parent_party_id` for tier-n), `party_identifiers`
  - `addresses`, `sites`, `site_units`
  - `materials`, `certificates`
  - `reference_factors` (with citation)
  - `data_sources`
  - `masterdata_stewardships` (area, scope, steward user/party)
- **Process:**
  - `process_templates`, `process_maps` (product, version)
  - `process_steps` (site/unit, inputs, outputs, cadence)
  - `step_attribute_requirements`
  - `step_assignments` (user / party / third party)
- **Collection:**
  - `tasks` (generated from map × data set × batch)
  - `data_requests` (token hash, expiry, delegation parent)
  - `submissions`
  - `data_points` (append-only: value, unit, locale, source kind, submitter, `supersedes_id`, verification, DQR, hash)
  - `evidence_files` (sha256), `data_point_evidence`
  - `calculation_runs`
- **Trace:**
  - `production_events`, `trace_units` (lot / heat / slab / coil / bundle / shipment)
  - `trace_edges` (mass balance)
  - `ownership_transfers`
- **Passports:**
  - `passports` (product, data set version, batch, state)
  - `passport_versions` (append-only, signed)
  - `passport_version_values` (each value pinned to a data point)
  - `passport_disclosures`, `passport_state_events`
  - `status_lists`, `access_logs`
- **Branding:** `brand_themes` (versioned), `brand_assets`
- **Audit:** `audit_events` (hash chain, trigger)
- **View:** `registry_index` lists every registration in one place

### 7.3 Steel domain (from the regulation review)

**Unit of traceability:**

- The heat is the parent.
- The passport covers one batch: a coil for flat products, or a heat-lot of bundles for long products.
- Further processing creates a new passport linked upstream.
- The draft ESPR steel act (v5.2, **not adopted**) and CBAM (definitive since 1 Jan 2026) define the required fields. EN 10204 / EN 10168 define the mill certificate.
- Performance classes A–E and other draft thresholds live in the steel profile as data, labelled "draft".

**China additions:**

- **Identifiers:** the **Unified Social Credit Code** (USCC, 统一社会信用代码). It has 18 characters and a mod-31 check character (GB 32100-2015), validated with the python-stdnum algorithm ported to TypeScript. It also serves as the UOI source value.
- **Other identifiers stored:** EORI of the EU importer, CBAM operator and installation numbers, LEI (optional), BPNL/BPNS.
- **Grades:** GB/T designations alongside EN, for example Q355B ≈ S355JR, shown as an info chip rather than a claim.
- **Data reuse:** steel joined China's national ETS in 2025 (CO2 only, intensity benchmarks), so installation monitoring data already exists. Fe Trail reuses it for the passport PCF and for CBAM.
- **CBAM export:** generate the Commission's **operator communication template** (Excel v2.1+: installation, emission sources, emissions and energy, purchased precursors, and the process and product summaries) from passport and master data.
  - Precursor suppliers of pig iron, DRI and ferroalloys fill their own sheets through supplier tasks.
  - Default values are allowed for less than 20% of emissions only, which is why multi-tier collection matters.
- **Classifications:**
  - CISA C2F low-carbon steel grades (thresholds still to verify)
  - ResponsibleSteel
  - LESS, the German low-emission steel label
  - In Nov 2026, CISA, ResponsibleSteel and LESS announced interoperable tools; Chinese pilots report in 2027
  - EPDs referenced from the CISA EPD platform or the International EPD System

**Demo products:**

| Product         | Grade           | PCF (t CO2e/t) | Recycled content |
| --------------- | --------------- | -------------- | ---------------- |
| Scrap-EAF rebar | B500B / Fe 500D | 0.35–0.85      | 90–98%           |
| BF-BOF HRC      | S355JR          | 2.0–2.5        | 10–20%           |
| HDG coil        | DX54D+Z100      | ≈2.3           | —                |

All presets cite their sources. No LCIA value is typed by hand.

---

## 8. Reference: real steel passport pilots

As of Dec 2026, no steel passport pilot has published end-to-end results. Each pilot below covers part of the flow, and we combine them. Sources are linked. Anything we couldn't verify is left out.

| Pilot                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | What it shows                                                                                                                                                                                                                             | What Fe Trail takes from it                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **Zaporizhstal live DPP** (2025): hot-rolled S235JR, CN 7208, "Version 1", QR code ([page](https://zaporizhstal.com/en-us/products/steel/digital-product-passport))                                                                                                                                                                                                                                                                                                                                                                                       | The only public, field-level steel DPP found. Sections: general, material (chemistry, mechanical, 13.12% recycled), production (energy mix, 2.145 t CO2e/t, ISO certificates), sustainability (EPD), documents (EN 10204 3.1, DoC, REACH) | **Public passport layout** and section order; a version field                           |
| **Catena-X verified PCF chain**: steel maker → stamper → BMW, verified by Deloitte ([case](https://www.deloitte.com/de/de/services/audit-assurance/case-studies/decarbonization-of-automotive-supply-chains.html))                                                                                                                                                                                                                                                                                                                                        | Steel can be up to 95% of a part's PCF. The value is verified once and reused downstream, so assurance costs fall                                                                                                                         | **Multi-tier supplier flow** with a verifier; a "verified" flag that travels downstream |
| **thyssenkrupp Rasselstein Digital Material Passport** (2024), on the S1SEVEN EN 10168 JSON format ([schema](https://s1seven.github.io/SEP/EN10168))                                                                                                                                                                                                                                                                                                                                                                                                      | Mill certificates are still PDF or paper. Their flow: compose from ERP → notarise → connect → anyone verifies free. Customers without an account receive an attachment                                                                    | **Digital mill certificate** as structured EN 10168 data; free public verification      |
| **SSAB DPP rollout** (2026+) ([page](https://www.ssab.com/en/support/digital-product-passport))                                                                                                                                                                                                                                                                                                                                                                                                                                                           | QR on the product, its packaging or its documents; opens with no app                                                                                                                                                                      | QR placement options; no app required                                                   |
| **SMARTChain** (Horizon Europe, 2024–27; Acerinox, Acciaierie d'Italia, SIJ, Philips…) ([CORDIS](https://cordis.europa.eu/project/id/101178919))                                                                                                                                                                                                                                                                                                                                                                                                          | Material passport plus an industrial data space linking process data to quality                                                                                                                                                           | Process-step data model                                                                 |
| **Swerim "Digitala metallvärden"** (26 partners, 4 pilots) ([page](https://www.swerim.se/node/1437))                                                                                                                                                                                                                                                                                                                                                                                                                                                      | "Simple, limited" DPPs come first                                                                                                                                                                                                         | Supports starting with data set 1.0                                                     |
| **GS1 UK × Tata Steel** QR laser-etch demo (2024) ([page](https://www.gs1uk.org/insights/news/GS1-UK-showcases-groundbreaking-QR-technology-at-the-UK-Metals-Expo-2024))                                                                                                                                                                                                                                                                                                                                                                                  | GS1 Digital Link on the steel itself                                                                                                                                                                                                      | GS1 Digital Link resolver                                                               |
| **China:** CISA EPD platform (since 2022, 115 EPDs: rebar, HRC, CRC, sections); Baosteel online LCA (per-coil footprints); HBIS hydrogen-route steel shipped to the EU with an EPD (2025) ([China Daily](https://www.chinadaily.com.cn/a/202205/19/WS6286085fa310fd2b29e5dcf4.html), [BigMint](https://bigmint.co/insights/detail/wsa-official-advocates-environmental-product-declaration-reporting-by-chinese-mills-554176), [SteelOrbis](https://www.steelorbis.com/steel-news/latest-news/chinas-hbis-group-to-supply-green-steel-to-eu-1401563.htm)) | No Chinese mill runs a public DPP yet. That is an opening for the client to be first                                                                                                                                                      | Link to CISA EPDs; China-first story                                                    |
| **Regulatory base:** draft ESPR steel DA v5.2; JRC 2026 DPP content proposal ([PDF](https://susproc.jrc.ec.europa.eu/product-bureau/sites/default/files/2026-03/Submission_ESPR%20Steel%20DPP%20Content%20Proposal_0.pdf)); worldsteel chain-of-custody v1.2 ([PDF](https://worldsteel.org/wp-content/uploads/worldsteel-chain-of-custody-guidelines_Version-1.2_Feb2026_FINAL.pdf))                                                                                                                                                                      | One passport per batch, heat number as the UPI, re-processing creates a linked child passport, access set per field, 15-year retention, mass balance only                                                                                 | Core of the data model and data sets                                                    |

**Demo example chosen:** a hot-rolled coil passport (CN 7208, the first product in the draft DA) from a fictional Chinese BF-BOF mill, issued per heat.

- **Public page:** laid out like Zaporizhstal.
- **Data:** per draft DA Annex VII.
- **Supply chain:** works like Catena-X: an ore/pellet supplier and a ferroalloy precursor supplier feed the mill; a processor sits downstream; an EU importer receives; an inspection body (e.g. SGS/BV/TÜV-type) verifies.
- **Mill certificate:** EN 10168.
- **CBAM:** exported in the Commission's operator template.
- **EPD:** referenced from CISA.

## 9. Demo script (≈14 min, bilingual)

The demo uses the trial tenant "华钢 Huagang Steel" (fictional) and real presets run through the real pipeline.

0. **Cold open.** Show the animated Fe Trail tile: the trail draws, then the "Powered by Aeiforo · In partnership with SmartESG" logos fade in. Then a phone scans a coil QR code and the passport opens in 中文: class chip, recycled %, "Verified by". Tap **EN** and it switches to English.
1. **Trial sign-up.** Fill the early-access / free-trial form. SmartESG approves the lead in /admin, which provisions the trial. The org owner accepts the invite on the login page.
2. **Onboard.** Enter the USCC (validated live), then BPNL minting, then CBAM installation IDs.
3. **Roles.** Invite a product admin for "HR coil Q355B / S355JR" and a data steward for Suppliers. Show the role matrix.
4. **Catalogue.** Create the product (EN + GB grade, CN 7208) and set data set **1.5** as the default.
5. **Master data.** Add sites and units: BF, BOF, caster and hot strip mill. Delegate supplier onboarding to the pellet supplier's admin.
6. **Process map.** Start from the BF-BOF template, add a coating step, and assign three owners:
   - pellets → the supplier
   - ferroalloy → the precursor supplier (CBAM sheet)
   - tensile test → a third-party lab
7. **Suppliers.** In the portal, in 中文, the pellet supplier fills its data and attaches evidence. It then **invites a sub-supplier** (a mine), which submits too. The precursor supplier submits its CBAM sheet.
8. **Production.** Fire a heat. Show heat → slabs → 3 coils, the mill certificate data validated against the grade, and the genealogy view.
9. **Create the passport.** Pick the product, data set 1.5 and a coil. The completeness panel flags one unverified value. The reviewer approves, then sign and publish.
10. **Brand.** The brand manager changes the accent and cover image with a live preview, then publishes. Rescan the QR to show the result.
11. **CBAM and verify.**
    1. Export the CBAM operator communication for the EU importer.
    2. The verifier checks the signature against did:web.
    3. Tamper test: change one byte and the check fails.
12. **Close.** The data registry shows every value with its source, evidence and verifier ("no number without a source"). Click "Unlock full platform", and the lead appears in the **admin dashboard** with trial usage.

## 10. Quality gates

| Gate                 | Tool                                                                                                                                                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Types                | `tsc` strict, `noUncheckedIndexedAccess`, no `any`                                                                                                                                                                                       |
| Lint                 | ESLint 9 flat config: typescript-eslint strictTypeChecked, Next core-web-vitals, react-hooks, jsx-a11y, no-literal-string, custom `require-tenant-scope` and `require-can-check`, no service-role key in client code, `--max-warnings 0` |
| Unit                 | Vitest: ≥ 90% on `server/trust`, `rbac`, `passport`, `provenance`, `compliance`                                                                                                                                                          |
| RBAC                 | Table-driven tests: every role × permission × scope, including delegation limits and tier-n supplier isolation                                                                                                                           |
| Vectors              | Public Catena-X BPNs; RFC 8785 JCS and RFC 8032 Ed25519 vectors; audit-chain fixtures                                                                                                                                                    |
| DB                   | `supabase start`, then a pgTAP RLS suite: cross-tenant and cross-party reads return 0, no-claim reads return 0, anonymous users see only published public fields                                                                         |
| Schema               | Ajv on schemas, data sets and presets                                                                                                                                                                                                    |
| i18n                 | Key parity, glossary lint, pseudo-locale screenshots                                                                                                                                                                                     |
| Security             | gitleaks, `pnpm audit`, Renovate (move to Next 15.5.x and stable React 19 first; 15.0.3 has published advisories)                                                                                                                        |
| E2E                  | Playwright on every Vercel preview, running the whole §9 flow plus: no-JS viewer render, unknown UPI → 404, login states, lead form → admin                                                                                              |
| A11y and performance | Lighthouse CI on the public passport: accessibility 100                                                                                                                                                                                  |
| Env                  | zod-validated `.env.example`, so the app fails fast                                                                                                                                                                                      |

Merges to main deploy to staging. Production deploys need manual approval through a GitHub Environment.

---

## 11. Hosting and cost

### 11.1 Trial: Singapore, built portable (decided)

- **Hosting:** Vercel functions pinned to `sin1`, with Supabase `ap-southeast-1`. Database round trips stay inside one region.
- **No ICP filing is needed,** because nothing is hosted inside mainland China.
- **Domains:**
  - Always use a **custom domain**, because `*.vercel.app` is intermittently blocked in China.
  - Use one domain for the app and the passport resolver, e.g. `app.fetrail.com` and `id.fetrail.com`. The domain is still to be chosen.
- **Test reachability from mainland China in week 1:**
  - SmartESG's team runs the login, console, upload and passport flows from Beijing/Shanghai/Guangzhou networks.
  - A third-party mainland probe (e.g. ITDOG / 17CE) runs on a schedule.
  - Pass bar: p75 page load ≤ 3 s, uploads succeed.
- **Email:** Resend for now. Deliverability to QQ, 163 and Aliyun mailboxes is uneven, so invites also show a copyable link in the console, and Alibaba DirectMail is the fallback.

| Item                                                    | Trial     | Production |
| ------------------------------------------------------- | --------- | ---------- |
| Vercel Pro (1 developer seat, +$20 per extra developer) | $20       | $20        |
| Supabase Pro, production (Micro → Small)                | $25       | $30        |
| Supabase staging                                        | $10       | $10        |
| Point-in-time recovery (PITR), 7 days                   | —         | $100       |
| Resend                                                  | $0        | $20        |
| Sentry                                                  | $0        | $29        |
| Domain                                                  | ~$2       | ~$2        |
| **Total / month**                                       | **≈ $57** | **≈ $211** |

Supabase Team ($599/month) is needed only if procurement demands SOC 2 or ISO reports. Database backups don't include Storage files, so a nightly copy job handles those.

### 11.2 Production in China: the path, if needed (D17)

**Legal questions for the client's counsel.** We can flag these; this is not legal advice.

- **PIPL cross-border transfer.** Under the March 2024 _Provisions on Promoting and Regulating Cross-Border Data Flows_, exporting non-sensitive personal information of fewer than 100,000 people per year is generally exempt from a security assessment or standard contract. User names, emails and phones in Fe Trail are well below that. Confirm whether the client is a critical information infrastructure operator.
- **"Important data."** Production, emissions or industrial data may fall under industrial important-data catalogues. If the client's data is classified as important, it can't simply leave China.
- **ICP filing.** If the service must be hosted inside China, the client's Chinese entity files the ICP licence, which takes weeks.

**If the answer is "host in China":**

- **Compute:** the same Next.js standalone container on Alibaba Cloud (SAE/ACK) or Tencent Cloud.
- **Database:** ApsaraDB RDS PostgreSQL, using the same migrations and RLS.
- **Auth:** self-hosted Supabase GoTrue, or the auth adapter.
- **Files:** OSS.
- **Global copy:** published passports for EU readers can still be served from Vercel as a read-only copy, i.e. the "hybrid" option.

Because the trial build follows the portability rules in §7.1, this becomes a deployment project rather than a rewrite.

## 12. Security issues the rebuild closes

**Critical**

- Anyone can become any role (unsigned cookie, no middleware).
- RLS fails open.
- The runtime connects as the database owner.

**High**

- The signing key regenerates on every deploy.
- The production config actually runs dev mode.
- The console renders empty on Vercel.
- The public viewer shows a **fake signed passport for unknown URLs**.
- did:web is unresolvable.
- The issuer DID is malformed.
- BPN check digits are wrong.

**Data bugs not to carry over**

- The aluminium average of 14,600 kg/t.
- Embodied CO2e overcounted N times.
- `/verify` handles only 3-part UPIs.
- Recycled % can go negative.
- Compliance figures are mixed up.
- LCIA values are typed by hand.
- Assignment tokens are plaintext and never expire.
- A hard-coded JWT secret.
- In-memory stores.
- No error pages and no timeouts.

---

## 13. Clean-up and rename (remove everything unnecessary)

Each line is one reviewable commit. The end state contains **only** what §7 describes.

| Commit                             | Content                                                                                                                                                                                                                                                                                                                                    | When                              |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| **C0 safeguard**                   | Commit the current redesign, including the untracked files, and tag `hzl-final`. Snapshot the Neon branch read-only. **Rotate the Neon owner password.**                                                                                                                                                                                   | First                             |
| **C1 hosting**                     | Delete Railway, Docker and k8s files: `Dockerfile.railway`, `railway.json`, `.railwayignore`, `apps/*/Dockerfile`, `infra/`, the per-app `vercel.json`. Delete `DEPLOY.md`.                                                                                                                                                                | P0                                |
| **C2 hygiene**                     | Delete the `.DS_Store` files, the empty packages, and the caches (`.venv`, `.ruff_cache`, `.turbo`, `.pnpm-store`). Untrack `.claude/settings.local.json`. Delete the dev `.pem` keys.                                                                                                                                                     | P0                                |
| **C3 docs and reference material** | Delete the root `public/` (25 MB: HZL/Chem-X PDFs and zinc imagery; useful standards move to a shared drive and are linked from `docs/standards.md`). Delete `docs/HZL_DATA_DOSSIER.md`, `docs/RUNBOOK_NEON_BOOTSTRAP.md`, `scripts/*` (Neon/zinc), `TEST_REWRITE_TODO.md`, both `dpp-assets` copies and the old ADRs, which are replaced. | P0                                |
| **C4 dead code**                   | Delete the unused components and dependencies, the 4 old themes, duplicate fonts, unused ui exports and the aluminium alias fields                                                                                                                                                                                                         | P0                                |
| **C5 rename**                      | Package and app names `fe-trail`. UI strings say "Fe Trail" and "Steel Passport". Remove all Vedanta, HZL, Hindustan Zinc, EcoZen, C6 Trail, EGA and `ega.local` references (about 109 files). New README and CLAUDE.md.                                                                                                                   | P1, as screens are rebuilt        |
| **C6 mock and demo data**          | Delete the integrations, batch-import and eu-registry mock pages, the `demo-export` route, `demo-passports.ts`, every demo fallback and synthesiser, `/dpp/sample/*`, and the zinc/lead presets                                                                                                                                            | P3–P4, as each real piece lands   |
| **C7 Python and monorepo**         | Delete `apps/api/` (17.8k LOC), `packages/sim`, turbo, pnpm workspaces and both old app folders                                                                                                                                                                                                                                            | When the new app passes its tests |

**End state:** one Next.js app, `supabase/`, `messages/`, `tests/`, `scripts/` (seed, demo-reset, keys and types only) and `docs/`. The only docs are PRODUCT, DESIGN, PORTAL-MAP, architecture, ADRs, runbook, demo script and standards links.

---

## 14. Delivery phases

| Phase                               | Scope                                                                                                                                                                                                                                                                                                                                                                                 | Exit criteria                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **P0 Safeguard and clean**          | C0–C4. Upgrade Next/React. Add the ESLint 9 config.                                                                                                                                                                                                                                                                                                                                   | Smaller repo. Current app still runs. CI is green.                                              |
| **P1 Foundation**                   | **Week 1: China reachability test on a hello-world deploy** (custom domain, sin1 + Supabase SG). Then scaffold one app at the root. Design system tokens and core components. Login and access screens. Supabase staging with baseline migrations, fail-closed RLS, auth hook and storage. **RBAC engine** (`can()`, role assignments, delegation). next-intl. Sentry. CI. C5 begins. | Login and invite flows work on a preview. RBAC and RLS suites pass.                             |
| **P2 Trust core**                   | Schema v2 + steel profile + **data sets 1.0/1.5/2.0**. Ajv. BPN (fixed), JCS, Ed25519, did:web, audit chain, status lists.                                                                                                                                                                                                                                                            | Vector tests pass. did.json resolves.                                                           |
| **P3 Organisation to collection**   | Org onboarding. Team and roles UI with role matrix. **Catalogue**. **Master data with stewardship and delegation**. **Suppliers and sub-suppliers** (invite, onboard, delegate). **Process map editor** with assignments. Tasks and data requests. Production events, trace and genealogy. Provenance and evidence.                                                                   | §9 steps 1–7 work end to end                                                                    |
| **P4 Passports**                    | Create (product + data set + batch). Completeness. Review FSM. Sign and publish. Versions and upgrades. Public viewer (SSR, 404). PDF/MTC. QR and GS1. Manage (revise, transfer, suspend, revoke). CBAM and class.                                                                                                                                                                    | §9 steps 8 and 10 work                                                                          |
| **P5 Brand, platform and language** | **Passport page designer** and brand catalogue. **Animated Fe Trail tile** and the Aeiforo / SmartESG logo lockups. **Lead capture** with partner attribution. **Platform admin dashboard** with a SmartESG partner view. Free-trial limits and the "Unlock" CTA. **CBAM operator-template export**. zh-CN native review by SmartESG. CJK fonts. Motion polish. Mobile.               | The full §9 demo passes in both languages. Lighthouse 100. The China reachability probe passes. |
| **P6 Go-live**                      | Production Supabase in the chosen region. Domain and SSL. Production signing key and rotation runbook. Resend SPF/DKIM. PITR and restore drill. Uptime monitoring. Firewall rules. Seed. `demo:reset`. DPAs and privacy notice. C6 and C7 complete. Tag and rollback drill.                                                                                                           | Go-live checklist signed off                                                                    |

**From the client before P4 is final:**

- sites
- grades
- route mix
- EPD/PCF figures
- supplier list
- CBAM installation IDs
- logo and colours

Presets with cited public sources stand in until these arrive.

---

## 15. Risks

| Risk                                                                | Mitigation                                                                                                                           |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| The ESPR steel act is not adopted, so fields and classes may change | Thresholds and data sets are data, not code, and versioned. "Draft" labels in the UI.                                                |
| RBAC complexity slows the build                                     | Fixed roles in the pilot. One `can()` function. Table-driven tests. Custom roles wait for the full platform.                         |
| Suppliers drop off during onboarding                                | Magic-link tasks, bilingual forms, a mobile-friendly supplier portal, reminders and visible progress                                 |
| Supabase region lock-in                                             | Decide D1 before creating projects                                                                                                   |
| Translation quality                                                 | Native reviewer and glossary lint. Release blocked on draft keys.                                                                    |
| Large rewrite                                                       | Phase gates with green CI. The old app stays runnable until C7. `hzl-final` tag for rollback.                                        |
| Lead form spam                                                      | Honeypot, minimum fill time and rate limits (no reCAPTCHA or Turnstile, because of China reachability)                               |
| **Vercel and Supabase reachability from mainland China**            | Custom domain, a week-1 probe and SmartESG field tests. The portable build leaves a fallback: re-host in China (§11.2)               |
| **PIPL / important-data rules**                                     | Client counsel reviews before production (D17). Keep personal data minimal. Production data can be re-hosted in China                |
| Chinese mailbox deliverability                                      | Copyable invite links in the console; Alibaba DirectMail as fallback; phone SMS in the full platform                                 |
| CBAM numbers challenged by verifiers                                | Every value carries provenance and evidence. Calculations follow 2025/2547 rules; we verify the Annex parameter list before P4 exits |
