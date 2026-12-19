# Recipes Guide & Schema

This directory holds the recipe engine, modular recipe stylesheets, CLI scaffolder, and individual recipe folders for **The Kitchen**.

Recipe pages intentionally load `../../../index.css` plus the four files under `kitchen/recipes/css/` (without `kitchen/kitchen.css`), keeping recipe routes self-contained.

---

## Directory Layout

```text
kitchen/
├── ingredients/
│   ├── ingredients.py              # Central registry of ingredients, forms, units, and tools
│   ├── export_catalog.py           # Exports ingredients.py -> catalog.js
│   ├── catalog.js                  # Generated static catalog loaded by recipe pages
│   └── images/                     # Transparent PNGs for the floating ingredient stage
└── recipes/
    ├── css/
    │   ├── recipe-base.css         # Navbar breadcrumbs, mode switcher, hero, base typography
    │   ├── recipe-side-by-side.css # "tl;dr" two-column view, step cards, mobile swipe tabs
    │   ├── recipe-step-by-step.css # "the journey" mise-en-place, sticky stage, step slides
    │   └── recipe-progress-bar.css # Vertical (desktop) & horizontal (mobile) Qalam track
    ├── js/
    │   ├── floating-stage.js       # Hover lens, ambient Urdu flips, mobile tap-to-focus
    │   └── qalam-progress.js       # Step progress bar & milestone ink blots
    ├── recipe-engine.js            # Parses RECIPE_DATA YAML and builds both recipe views
    ├── new.js                      # CLI scaffolder for new recipe folders
    └── <slug>/
        ├── index.html              # Minimal HTML shell (~50 lines)
        ├── recipe.js               # YAML inside `const RECIPE_DATA = \`...\`;`
        └── assets/                 # Optional dish-specific sketches or photos
```

---

## Adding a Recipe

1. **Scaffold the folder** from the repo root:
   ```bash
   # Import an existing YAML file (absolute `image:` paths are copied into assets/)
   node kitchen/recipes/new.js <dish-slug> path/to/recipe.yaml

   # Or start from a blank template
   node kitchen/recipes/new.js <dish-slug> "Dish Name" "Short description."
   ```
   If you started from a template, fill in `kitchen/recipes/<dish-slug>/recipe.js`.

2. **Register it in [`config.js`](../../config.js)** under `KITCHEN_CONFIG.recipes` (the script prints the exact snippet):
   ```javascript
   {
       category: "veg",              // "chicken" | "meat" | "veg" | "dessert"
       categoryUrdu: "سبزی",          // "مرغ" | "گوشت" | "سبزی" | "میٹھی"
       name: "yellow daal",
       url: "recipes/yellowdaal/",
       description: "Quintessential tarka."
   }
   ```

3. **Run the test suite** to check links, shell tags, and unique titles:
   ```bash
   node tests/run_all.js
   ```

---

## Recipe Data Format (`recipe.js`)

Each recipe stores YAML inside a JS template literal (`const RECIPE_DATA = \`...\`;`) and is parsed client-side by the vendored `assets/js-yaml.min.js`. Using `.js` instead of `.yaml` lets recipe pages open directly over `file:///` without CORS errors.

### Classic Recipe Example (Static Sketches)

```javascript
const RECIPE_DATA = `
title: "Dish Name"
subtitle: "نام / Secondary Name"
description: "A short summary of the dish or memory behind it."
image: "../../../assets/kitchen_sketch.png" # Or local "assets/my_sketch.png"

ingredients:
  - section: "Tempering / Base"
    items:
      - "2 tbsp Ghee (گھی)"
      - "1 tsp Cumin Seeds (سفید زیرہ)"
      - "1 medium Onion, finely chopped (پیاز)"

steps:
  - section: "Preparation"
    image: "../../../assets/kitchen_sketch_step1.png" # Optional; inherits recipe.image if omitted
    items:
      - "Chop vegetables into bite-sized pieces."
      - "Measure out all spices."

  - section: "Cooking"
    items:
      - "Heat ghee in a pan over medium heat."
      - "Sauté onions until golden brown."
`;
```

### Structured Recipe Example (Floating Ingredient Stage)

Steps can also declare structured `ingredients:` and `tools:` entries backed by `kitchen/ingredients/ingredients.py`:

```yaml
steps:
  - section: "Build the Karahi Base"
    tools:
      - karahi
    ingredients:
      - name: onion
        form: sliced
        amount: "1/2"
        unit: medium
      - name: garlic
        form: paste
        amount: 2
        unit: tsp
    items:
      - "In the karahi, sauté the sliced onion with garlic paste until fragrant."
```

**When does the floating ingredient stage activate?**
`floating-stage.js` checks `hasCompleteAssets()` before replacing the classic sketches:
- Every step must declare at least one `ingredient` or `tool`.
- Every referenced ingredient form and tool must have an existing PNG listed in `catalog.js` (`existingAssets`).
- If any PNG is missing, the page falls back cleanly to static sketches. You can force-preview the floating stage with placeholders by appending `?floating=1` to the URL.

After adding images or entries in `kitchen/ingredients/ingredients.py`, rebuild `catalog.js`:

```bash
python3 kitchen/ingredients/export_catalog.py
```

---

## Field Reference

| Field | Type | Description |
|---|---|---|
| `title` | `string` | Display name of the recipe. |
| `subtitle` | `string` | Secondary title or Urdu name. |
| `description` | `string` | Short intro shown on the recipe cover. |
| `image` | `string` | Hero illustration (`assets/sketch.png` or `../../../assets/kitchen_sketch.png`). |
| `ingredients` | `list` | Grouped ingredient sections (`section:` + `items:` list of strings). |
| `steps` | `list` | Step sections (`section:` + `items:`), with optional `image:`, `ingredients:`, and `tools:`. |

---

## Local Preview

```bash
./serve.sh
```

Then visit `http://localhost:8000/kitchen/` or a specific recipe such as `http://localhost:8000/kitchen/recipes/yellowdaal/`.
