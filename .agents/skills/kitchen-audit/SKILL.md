---
name: kitchen-audit
description: Run a full three-perspective audit of The Kitchen (code inspection by a senior web developer, visual inspection by a senior graphic designer, and workflow inspection by a senior home cook) using three independent agents, then consolidate their reviews and implement the agreed changes. Use whenever the user asks to audit, review, or critique The Kitchen, its recipe pages, essays, or CLI tooling.
---

# Kitchen Three-Perspective Audit Skill

Run a structured, zero-sycophancy full review of **The Kitchen** (`/kitchen/`, recipe pages, essays, and `kitchen/cli.py` / authoring tooling) from three independent expert lenses, consolidate their feedback, and implement the changes required to satisfy all three.

---

## Step 1: Launch Three Independent Auditors in Parallel

Invoke three separate subagents (`invoke_subagent`, `TypeName: "self"`) **in parallel** so none sees or anchors on the others' reviews. Instruct every auditor **not to edit any files**—inspect only, be blunt and technically rigorous (no filler praise), and return findings ranked **P0 / P1 / P2** with concrete evidence and actionable fixes.

### 1. Code Inspection — `Senior Web Developer`
- **Focus**: Correctness, architecture, performance, accessibility, and maintainability.
- **Inspect**: Relevant HTML, CSS, ES6 JS (`kitchen.js`, `recipe-engine.js`, `floating-stage.js`, `qalam-progress.js`, `nav.js`, `validate.js`), `kitchen/ingredients/`, and `kitchen/cli.py`.
- **Check**:
  - `file:///` compatibility (no CSS `@import`, no `?v=` query strings, vendored libs only).
  - Strict world isolation (zero Kitchen styling/theme bleed into `/office/`) and strict viewport isolation (mobile overrides encapsulated inside `@media` blocks).
  - 60fps animation hygiene (`requestAnimationFrame` settling, no layout thrashing), `prefers-reduced-motion`, semantic HTML/ARIA, keyboard ergonomics, interactive state stability (including mobile `/kitchen/#menu` category accordions and collapsible recipe sections toggling `aria-expanded` cleanly without scroll-snap jumps back to the hero), and edge-case bugs.
  - CLI/TUI performance, subprocess hygiene, and test coverage (`node tests/run_all.js`).
- **Evidence**: Exact file paths, line references, measured timings where relevant, and failing/missing test cases.

### 2. Visual Inspection — `Senior Graphic Designer`
- **Focus**: Editorial craft, typography, layout stability, color restraint, and visual polish across viewports.
- **Inspect**: Capture real screenshots against a local server via headless Chrome across **desktop (`1440×900`)** and **mobile (`390×844`)** viewports (and `80×24` / `120×32` PTY renders if auditing `kitchen/cli.py`), and inspect every screenshot directly with `read_file`. Never judge visual craft from code diffs alone.
- **Check**:
  - Alignment with `DESIGN.md` ("The Kitchen Notebook"): flat paper-and-ink hierarchy, warm culinary pigments, multiply-blended sketches, quiet editorial restraint.
  - Typography: `Lora` / `Inter` / RTL `Noto Nastaliq Urdu` balance, Nastaliq ascender/descender clearance (zero clipping), BiDi punctuation safety, contrast/legibility.
  - Layout stability: `top = 160px` vertical baseline, `scrollbar-gutter: stable`, grid proportions, responsive spacing, popovers/tooltips clamping cleanly within viewport bounds, zero collisions or awkward line wraps.
- **Evidence**: Specific visual defects observed directly in screenshots (with viewport and route).

### 3. Workflow Inspection — `Senior Home Cook`
- **Focus**: Real-world ease of use and usefulness—both **actively cooking** from the site and **authoring/maintaining** recipes in the repo.
- **Inspect**: Exercise the real user journeys (desktop browsing, phone-on-counter cooking in *tl;dr* and *the journey* / *mise en place*, expanding/collapsing `/kitchen/#menu` categories on mobile and collapsible recipe sections, crossing off ingredients & steps, reading footnotes, toggling modes, using `./kitchen/cli.py` and `validate.js` for recipe authoring).
- **Check**:
  - Discoverability of interactive features (crossing off ingredients, viewing footnotes, switching modes, Urdu reveals) without cluttered instructions.
  - Menu & section collapsibility/expandability: verify mobile `/kitchen/#menu` categories start collapsed by default, expand and collapse cleanly on tap/click with zero scroll jump back to the landing hero, and collapsible recipe sections behave predictably on both desktop and mobile.
  - Active-cooking ergonomics: glanceability, minimal scrolling/tapping, clear measurements/forms/notes, zero accidental triggers.
  - Authoring & art-readiness clarity: easy to see which ingredients/forms exist, which recipes are PNG-ready vs. blocked, and fast round-trips for adding/validating dishes.
- **Evidence**: Concrete friction points, confusing states, missing affordances, and keystroke/tap counts for common tasks.

---

## Step 2: Consolidate & Write an Untracked Audit Report (BEFORE Editing Code)

Once all three independent auditors report back, consolidate their reviews and **write an actual Markdown report before making any code changes**:

1. **Deduplicate & synthesize** overlapping defects across all three reviews into a single prioritized plan (**P0**, **P1**, **P2**).
2. **Resolve tensions explicitly** between the three lenses (for example: visual restraint vs. cook discoverability, or code simplicity vs. rich authoring UX) so every persona's core concerns are satisfied cleanly without over-engineering.
3. **Write the report as an untracked Markdown artifact AND print a dated PDF to `audits/`**:
   - Save the full consolidated Markdown report to the conversation's artifact directory (e.g., `<appDataDir>/brain/<conversation-id>/kitchen_audit_report.md`)—**never** tracked in git.
   - Render that consolidated report into a clean, print-styled HTML file (in scratch space, using vendored `assets/marked.min.js` or `pandoc` with editorial paper-and-ink print CSS) and print it to PDF inside the gitignored repo folder `audits/` (e.g., `audits/kitchen_audit_YYYY-MM-DD.pdf`, creating `audits/` if needed) via headless Chrome (`--headless --print-to-pdf=... --no-pdf-header-footer`). Ensure `audits/` remains listed in `.gitignore`.
   - The report must clearly document:
     - **Findings by Auditor**: Key findings from Code (Senior Web Developer), Visual (Senior Graphic Designer), and Workflow (Senior Home Cook).
     - **Tradeoffs Resolved**: How competing concerns across personas were reconciled.
     - **Proposed Changes**: Concrete P0/P1/P2 edits (target files + rationale) to satisfy all three perspectives, plus any explicitly deferred items.
4. Only **after** the report and PDF are written, proceed to Step 3.

---

## Step 3: Implement the Consolidated Changes

Execute all agreed P0/P1 (and lightweight P2) changes while strictly upholding `AGENTS.md` invariants:
- Preserve desktop vs. mobile viewport isolation (`@media`-scoped overrides).
- Keep Kitchen isolated from Office and compatible with `file:///`.
- Keep changes minimal, cohesive, and aligned with existing patterns and `config.js`.

---

## Step 4: Verify Across All Three Lenses

Before reporting completion, verify from every perspective:
1. **Code**: Run `node tests/run_all.js` (and PTY/CLI checks if `kitchen/cli.py` changed) and confirm all checks pass.
2. **Visual**: Re-capture and inspect desktop (`1440×900`) and mobile (`390×844`) screenshots directly with `read_file` to confirm every visual fix landed with zero regressions.
3. **Workflow**: Exercise each fixed cooking/authoring interaction end-to-end (menu accordion expand/collapse without scroll jumps, recipe section toggles, taps, hovers, popovers, keyboard shortcuts, dismissal/persistence).

---

## Step 5: Close-Out Report

Point the user to both the printed PDF in `audits/` (gitignored) and the untracked Markdown audit report artifact, and summarize concisely:
- What changed (with clickable `file://` links) relative to the proposed plan.
- Exact verification performed across all three lenses (tests, viewports inspected, interactive flows tested).
- Any items deferred or remaining open.
