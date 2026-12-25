# bilalabbasi.github.io

Personal website of Bilal Abbasi (`www.bilalabbasi.com`), split into two intentionally separate spaces behind a minimal cover page (`/`):

1. **Office (`/office/`)** — Research background, bio, contact modal, and external links. Monochromatic paper-and-ink aesthetic.
2. **The Kitchen (`/kitchen/`)** — Childhood recipes, bilingual English/Urdu (`اردو`) typography, family photos, and essays. Warm spice pigments and procedural *qalam* (reed-pen) brush strokes.

The site is plain HTML5, CSS3, and ES6 JavaScript—no bundler, no build step, and no external JS dependencies. Third-party libraries (`marked.min.js`, `matter.min.js`, `js-yaml.min.js`) are vendored in `assets/` so every route works both on GitHub Pages and when opened locally via `file:///`.

---

## How the Site Fits Together

A few deliberate constraints explain why things are shaped the way they are:

- **World isolation**: `index.css` holds shared tokens, typography, and the base two-column grid. Office styles live exclusively in `office/office.css`; Kitchen styles live in `kitchen/kitchen.css` (and `kitchen/recipes/css/` for recipe pages). `js/theme.js` injects Kitchen theme variables from `config.js` only on `/kitchen/` and `/recipes/` routes—never on `/office/`.
- **`file:///` compatibility**: No CSS `@import` and no `?v=` cache-busting query strings on local assets. Recipe data is stored as YAML inside `recipe.js` template strings so browsers don't block it with `file:///` CORS errors.
- **Zero-shift layout baseline**: Primary page titles across `/office/`, `/kitchen/`, essays, and recipes all start at `top = 160px` on desktop (`40px` wrapper padding + `60px` navbar + `60px` top margin, with `scrollbar-gutter: stable` on `html`).
- **Client-side Kitchen tab navigation**: Switching tabs inside `/kitchen/` (`the kitchen`, `customs`, `ammi`) fetches the target HTML in `nav.js`, swaps the page body while keeping `<header class="navbar">` mounted so the Qalam underline glides smoothly, and re-runs `kitchen/kitchen.js`.

---

## Repository Map

### Content
- `config.js` — Configurable copy, gateway reel items/physics, Office links & contact trigger, Kitchen nav/spaces, theme colors, recipe mode labels, floating lens tuning, and the recipe directory.
- `office/bio.md` — Office biography (Markdown).
- `kitchen/customs/this_space.md` & `kitchen/ammi/us.md` — Kitchen essays (Markdown).
- `kitchen/recipes/<slug>/recipe.js` — Individual recipe data (YAML inside a JS template string).
- `assets/` — Sketches, family photos, favicons, and vendored JS libraries (`marked.min.js`, `matter.min.js`, `js-yaml.min.js`).

### Code & Styling
- **Gateway (`/`)**: `index.html`, `gateway.css`, `js/gateway.js` (descriptor reel), `js/gateway-transitions.js` (curtain & pot-rim exit orchestration), `js/kitchen-pot.js` (2D canvas wave/splash simulation)
- **Shared base**: `index.css`, `nav.js` (navbar rendering, Qalam ink indicator, Kitchen SPA transitions), `js/theme.js` (Kitchen CSS variable injection), `js/portal-enter.js` (pre-paint entrance animation after leaving the gateway)
- **Office (`/office/`)**: `office/index.html`, `office/office.css`, `office/office.js`
- **The Kitchen (`/kitchen/`)**: `kitchen/index.html`, `kitchen/kitchen.css`, `kitchen/kitchen.js`, `kitchen/customs/`, `kitchen/ammi/`, `kitchen/recipes/`, and `kitchen/ingredients/` (see [kitchen/README.md](kitchen/README.md) and [kitchen/recipes/README.md](kitchen/recipes/README.md))
- **Tooling & Tests**: `serve.sh` / `serve.js` (local server with LAN/Tailscale QR code) and `tests/` (`node tests/run_all.js`)

---

## Local Preview & Tests

Start the local dev server (prints a QR code for testing on a phone over LAN or Tailscale):

```bash
./serve.sh
```

Or serve directly with Python:

```bash
python3 -m http.server 8000
```

Run the full test suite (JS + Python checks):

```bash
node tests/run_all.js
```
