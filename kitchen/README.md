# The Kitchen (`/kitchen/`)

Bilingual English/Urdu (`اردو`) culinary notebook for family recipes, essays, and hand-drawn ingredient illustrations.

## Directory Layout

```text
kitchen/
├── cli.py              # Interactive inline catalog, fuzzy finder & status CLI (via uv)
├── index.html          # Main Kitchen landing page & categorized recipe menu
├── kitchen.css         # Kitchen-specific styles, Urdu Nastaliq layout, menu grid
├── kitchen.js          # Menu renderer, split bilingual headers, essay loaders
├── customs/            # /kitchen/customs/ — essay page (this_space.md)
├── ammi/               # /kitchen/ammi/ — family essay & photos (us.md)
├── ingredients/        # Central ingredient/tool/unit registry & PNG assets
│   ├── ingredients.py      # Source of truth for ingredients, forms, units, and tools
│   ├── export_catalog.py   # Generates catalog.js + INGREDIENTS.md
│   ├── INGREDIENTS.md      # Auto-generated Markdown reference table
│   ├── catalog.js          # Static catalog loaded by recipe pages
│   └── images/             # Transparent PNGs for the floating ingredient stage
└── recipes/            # Shared recipe engine, validator, scaffolder & recipe folders
    └── README.md           # Full recipe YAML schema & floating stage guide
```

---

## Interactive Kitchen TUI (`./kitchen/cli.py`)

Run `./kitchen/cli.py` (uses `prompt-toolkit`, `rich`, and `tyro` via `uv` PEP 723 inline metadata—no repo virtualenv required) to launch the full-screen split-pane Kitchen TUI:

```bash
./kitchen/cli.py
```

Key bindings inside the TUI:
- **`1`–`4` / `Tab`** — Switch tabs: **Recipes** (with PNG readiness & drafts), **Ingredients**, **Missing PNGs**, and **Tools & Units**.
- **`/`** — Neovim-style universal fuzzy search across recipes, ingredients, tools, units, and drafts with instant right-pane preview (`Enter` locks results, `Esc` clears).
- **`j` / `k` (or `↑` / `↓`)** — Move list selection; **`J` / `K`** (or `[` / `]`) scrolls the live preview pane.
- **`f` / `c`** — Cycle ingredient forms (`f`) and copy YAML snippet or missing PNG target path (`c`) to clipboard.
- **`v` / `r` / `q`** — Validate & sync exports (`v`), reload from disk (`r`), quit cleanly back to your shell (`q` or `Ctrl+C`).

Or run any view directly without entering the TUI:

```bash
./kitchen/cli.py status
./kitchen/cli.py recipes [query]
./kitchen/cli.py ingredients [query] [--section {ingredients,tools,units,all}] [--ready-only|--missing-only]
./kitchen/cli.py missing [--recipe dahi_bhagar] [--all]
./kitchen/cli.py show yellowdaal garlic --copy
./kitchen/cli.py validate [slug|path.yaml]
./kitchen/cli.py export
```

Most subcommands also accept `--json-output` for scripting.

---

## Updating the Ingredient Catalog

Check available ingredient keys, preparation forms, units, tools, and PNG readiness in [ingredients/INGREDIENTS.md](ingredients/INGREDIENTS.md) or via `./kitchen/cli.py`.

After editing `kitchen/ingredients/ingredients.py` or adding PNGs under `kitchen/ingredients/images/<key>/<form>.png`, regenerate both `catalog.js` and `INGREDIENTS.md`:

```bash
python3 kitchen/ingredients/export_catalog.py
# or: ./kitchen/cli.py export
```

`tests/test_ingredients.py` verifies that both `catalog.js` and `INGREDIENTS.md` stay in sync with `ingredients.py`.

---

## Adding & Validating Recipes

Scaffold a new recipe folder from the repo root:

```bash
# Import an existing YAML file (validates schema, passes through shared ../../../assets/ paths, and copies local images into assets/)
node kitchen/recipes/new.js biryani path/to/biryani.yaml

# Or create a starter template
node kitchen/recipes/new.js biryani "Ammi’s Biryani" "Fragrant layered basmati rice."
```

Then register the printed snippet in `KITCHEN_CONFIG.recipes` inside [`config.js`](../config.js).

Every recipe's `ingredients` and `steps[].ingredients` use the strict catalog-backed format (`{ name, form?, amount, unit?, note? }`). Validate any recipe file directly:

```bash
node kitchen/recipes/validate.js kitchen/recipes/yellowdaal/recipe.js
```

See [recipes/README.md](recipes/README.md) for the full recipe YAML schema, `note` footnotes, and floating ingredient stage behavior.

---

## Essays, Theme & Config

- **Essays**: Edit [customs/this_space.md](customs/this_space.md) or [ammi/us.md](ammi/us.md).
- **Theme pigments, Urdu font, tabs, floating lens physics, recipe list**: Edit `KITCHEN_CONFIG` in [`config.js`](../config.js).
- **Tests**: Run `node tests/run_all.js` from the repo root.
