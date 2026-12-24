#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = [
#   "tyro>=0.9",
#   "rich>=13.0",
#   "prompt-toolkit>=3.0",
# ]
# ///
"""Interactive inline Kitchen catalog, fuzzy finder, and recipe PNG-readiness CLI."""

from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass
from difflib import get_close_matches
import json
from pathlib import Path
import shutil
import subprocess
import sys
from typing import Literal

from rich import box
from rich.cells import cell_len
from rich.console import Console
from rich.padding import Padding
from rich.rule import Rule
from rich.syntax import Syntax
from rich.table import Table
from rich.text import Text

KITCHEN_DIR = Path(__file__).resolve().parent
REPO_ROOT = KITCHEN_DIR.parent
INGREDIENTS_DIR = KITCHEN_DIR / "ingredients"
RECIPES_DIR = KITCHEN_DIR / "recipes"

if str(INGREDIENTS_DIR) not in sys.path:
    sys.path.insert(0, str(INGREDIENTS_DIR))

from export_catalog import (  # noqa: E402
    build_catalog,
    export_catalog,
    export_markdown,
    render_ingredients_markdown,
)

console = Console()
err_console = Console(stderr=True)

_QUIT_SENTINEL = "__QUIT__"

# Loads config.js, parses every recipe.js via vendored js-yaml, and runs validate.js
# against the LIVE catalog passed via stdin (no split-brain with stale catalog.js).
_NODE_SNAPSHOT_SCRIPT = r"""
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const repoRoot = process.argv[1];
const recipesDir = path.join(repoRoot, 'kitchen', 'recipes');
const { loadYamlParser, validateRecipe } = require(path.join(recipesDir, 'validate.js'));

const catalog = JSON.parse(fs.readFileSync(0, 'utf8'));
const jsyaml = loadYamlParser();

const configSrc = fs.readFileSync(path.join(repoRoot, 'config.js'), 'utf8');
const cfgCtx = {};
vm.createContext(cfgCtx);
vm.runInContext(configSrc + '\nthis.__KITCHEN__ = KITCHEN_CONFIG;', cfgCtx);
const registeredList = (cfgCtx.__KITCHEN__ && cfgCtx.__KITCHEN__.recipes) || [];
const registeredBySlug = {};
for (const entry of registeredList) {
    const m = String(entry.url || '').match(/^recipes\/([^/]+)\/?$/);
    if (m) registeredBySlug[m[1]] = entry;
}

const recipes = [];
const draftFolders = [];

for (const dirent of fs.readdirSync(recipesDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!dirent.isDirectory() || dirent.name === 'css' || dirent.name === 'js') continue;
    const slug = dirent.name;
    const recipeJsPath = path.join(recipesDir, slug, 'recipe.js');
    if (!fs.existsSync(recipeJsPath)) {
        const assetsDir = path.join(recipesDir, slug, 'assets');
        const assetFiles = fs.existsSync(assetsDir)
            ? fs.readdirSync(assetsDir).filter(f => !f.startsWith('.')).sort()
            : [];
        draftFolders.push({ slug, assetFiles });
        continue;
    }

    let data = null;
    let errors = [];
    try {
        const src = fs.readFileSync(recipeJsPath, 'utf8');
        const rCtx = {};
        vm.createContext(rCtx);
        vm.runInContext(src + '\nthis.__YAML__ = RECIPE_DATA;', rCtx);
        data = jsyaml.load(rCtx.__YAML__);
        errors = validateRecipe(data, catalog, slug);
    } catch (err) {
        errors = [`Parse error: ${err && err.message ? err.message : err}`];
    }

    recipes.push({
        slug,
        registered: registeredBySlug[slug] || null,
        validationErrors: errors,
        data,
    });
}

process.stdout.write(JSON.stringify({ recipes, draftFolders }));
"""

_NODE_SINGLE_VALIDATE_SCRIPT = r"""
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const repoRoot = process.argv[1];
const targetPath = process.argv[2];
const label = process.argv[3];
const recipesDir = path.join(repoRoot, 'kitchen', 'recipes');
const { loadYamlParser, validateRecipe } = require(path.join(recipesDir, 'validate.js'));

const catalog = JSON.parse(fs.readFileSync(0, 'utf8'));
const jsyaml = loadYamlParser();
const raw = fs.readFileSync(targetPath, 'utf8');

let parsed;
if (/\.js$/i.test(targetPath)) {
    const ctx = {};
    vm.createContext(ctx);
    vm.runInContext(raw + '\nthis.__YAML__ = RECIPE_DATA;', ctx);
    parsed = jsyaml.load(ctx.__YAML__);
} else {
    parsed = jsyaml.load(raw);
}

const errors = validateRecipe(parsed, catalog, label);
process.stdout.write(JSON.stringify({ errors }));
"""


def _bidi(text: str) -> str:
    """Wrap text (especially RTL Urdu) in Unicode BiDi isolates when mixed with ASCII."""
    return f"\u2068{text}\u2069" if text else ""


def _plural(count: int, singular: str, plural: str | None = None) -> str:
    word = singular if count == 1 else (plural or f"{singular}s")
    return f"{count} {word}"


def _repo_rel_asset(rel_path: str) -> str:
    """Convert recipe-relative ../../ingredients/... path to repo-relative kitchen/ingredients/..."""
    if not rel_path:
        return "—"
    if rel_path.startswith("../../ingredients/"):
        return "kitchen/" + rel_path.removeprefix("../../")
    return rel_path


def _resolve_step_image_exists(slug: str, img_path: str | None) -> bool | None:
    """Check whether an explicit step image path resolves to a file on disk."""
    if not img_path:
        return None
    if img_path.startswith(("http://", "https://", "data:")):
        return True
    recipe_dir = RECIPES_DIR / slug
    return (recipe_dir / img_path).resolve().is_file()


def _cell_truncate(text: str, max_cells: int) -> str:
    """Truncate text to at most max_cells display columns with an ellipsis."""
    if max_cells <= 0:
        return ""
    if cell_len(text) <= max_cells:
        return text
    if max_cells == 1:
        return "…"
    out: list[str] = []
    used = 0
    for ch in text:
        w = cell_len(ch)
        if used + w > max_cells - 1:
            break
        out.append(ch)
        used += w
    return "".join(out).rstrip() + "…"


def _cell_pad(text: str, target_cells: int) -> str:
    """Truncate or right-pad text to exact display width in terminal cells."""
    clipped = _cell_truncate(text, target_cells)
    pad = max(0, target_cells - cell_len(clipped))
    return clipped + (" " * pad)


@dataclass
class StepSummary:
    """Compact per-step readiness metadata for recipe detail views."""

    index: int
    title: str
    structured: bool
    tools: list[str]
    image_path: str
    image_exists: bool | None


@dataclass
class RecipeStatus:
    """Computed status snapshot for one recipe."""

    slug: str
    title: str
    subtitle: str
    category: str
    registered: bool
    is_test: bool
    valid: bool
    validation_errors: list[str]
    ingredient_count: int
    footnote_count: int
    total_steps: int
    structured_steps: int
    step_summaries: list[StepSummary]
    ready_ingredient_pngs: list[str]
    missing_ingredient_pngs: list[str]
    missing_tool_pngs: list[str]

    @property
    def total_unique_ingredients(self) -> int:
        return len(self.ready_ingredient_pngs) + len(self.missing_ingredient_pngs)

    @property
    def total_missing_pngs(self) -> int:
        return len(self.missing_ingredient_pngs) + len(self.missing_tool_pngs)

    @property
    def pngs_ready(self) -> bool:
        return (
            self.total_unique_ingredients > 0
            and len(self.missing_ingredient_pngs) == 0
            and len(self.missing_tool_pngs) == 0
        )

    @property
    def floating_ready(self) -> bool:
        return self.total_steps > 0 and self.structured_steps == self.total_steps and self.pngs_ready


@dataclass
class DraftFolder:
    """A recipe folder without recipe.js yet."""

    slug: str
    asset_files: list[str]


@dataclass
class KitchenState:
    """Full live snapshot of catalog, recipes, and export freshness."""

    catalog: dict
    existing_assets: set[str]
    recipes: dict[str, RecipeStatus]
    draft_folders: dict[str, DraftFolder]
    ingredient_usage: dict[str, list[tuple[str, str]]]
    ingredient_test_usage: dict[str, list[tuple[str, str]]]
    tool_usage: dict[str, list[str]]
    unit_usage: Counter
    missing_art_impact: list[tuple[str, str, str, list[str]]]
    catalog_js_fresh: bool
    ingredients_md_fresh: bool


def _compute_state_fingerprint() -> tuple[int, int]:
    """Cheap stat() fingerprint across Kitchen files (<1ms) to avoid redundant Node reloads."""
    count = 0
    acc = 0
    watch_paths = [
        INGREDIENTS_DIR / "ingredients.py",
        INGREDIENTS_DIR / "catalog.js",
        INGREDIENTS_DIR / "INGREDIENTS.md",
        REPO_ROOT / "config.js",
    ]
    for p in watch_paths:
        if p.exists():
            st = p.stat()
            count += 1
            acc ^= (st.st_mtime_ns + st.st_size * 31)
    if RECIPES_DIR.is_dir():
        for entry in RECIPES_DIR.iterdir():
            if entry.is_dir() and entry.name not in ("css", "js"):
                rj = entry / "recipe.js"
                if rj.exists():
                    st = rj.stat()
                    count += 1
                    acc ^= (st.st_mtime_ns + st.st_size * 17)
    images_dir = INGREDIENTS_DIR / "images"
    if images_dir.is_dir():
        for p in images_dir.rglob("*.png"):
            st = p.stat()
            count += 1
            acc ^= st.st_mtime_ns
    return (count, acc)


def load_kitchen_state() -> KitchenState:
    """Load live catalog from Python and recipe/config state via Node (stdin catalog)."""
    catalog = build_catalog()
    existing = set(catalog["existingAssets"])

    proc = subprocess.run(
        ["node", "-e", _NODE_SNAPSHOT_SCRIPT, str(REPO_ROOT)],
        input=json.dumps(catalog),
        capture_output=True,
        text=True,
        check=True,
    )
    snap = json.loads(proc.stdout)

    recipes: dict[str, RecipeStatus] = {}
    ingredient_usage: dict[str, list[tuple[str, str]]] = defaultdict(list)
    ingredient_test_usage: dict[str, list[tuple[str, str]]] = defaultdict(list)
    tool_usage: dict[str, list[str]] = defaultdict(list)
    unit_usage: Counter = Counter()
    missing_art_recipes: dict[tuple[str, str, str], set[str]] = defaultdict(set)

    for raw in snap["recipes"]:
        slug = raw["slug"]
        data = raw.get("data") or {}
        reg = raw.get("registered")
        is_test = bool(reg and reg.get("isTest"))
        ing_sections = data.get("ingredients") or []
        steps = data.get("steps") or []

        ing_count = 0
        fn_count = 0
        ready_ings: set[str] = set()
        missing_ings: set[str] = set()
        missing_tools: set[str] = set()
        seen_ing_forms: set[tuple[str, str]] = set()

        for sec in ing_sections:
            if not isinstance(sec, dict):
                continue
            for item in sec.get("items") or []:
                if not isinstance(item, dict):
                    continue
                ing_count += 1
                if isinstance(item.get("note"), str) and item["note"].strip():
                    fn_count += 1
                name = str(item.get("name") or "").strip()
                ing_def = catalog["ingredients"].get(name)
                form = str(item.get("form") or (ing_def["default_form"] if ing_def else "whole")).strip()
                unit = str(item.get("unit") or "").strip()
                if unit and not is_test:
                    unit_usage[unit] += 1
                if name and (name, form) not in seen_ing_forms:
                    seen_ing_forms.add((name, form))
                    target_map = ingredient_test_usage if is_test else ingredient_usage
                    target_map[name].append((slug, form))
                if ing_def:
                    label = f"{name}/{form}"
                    rel_path = ing_def["forms"].get(form, "")
                    if rel_path and rel_path in existing:
                        ready_ings.add(label)
                    else:
                        missing_ings.add(label)
                        if not is_test:
                            missing_art_recipes[("ingredient", name, form)].add(slug)

        structured_steps = 0
        step_summaries: list[StepSummary] = []
        seen_tools: set[str] = set()

        for idx, sec in enumerate(steps, start=1):
            if not isinstance(sec, dict):
                step_summaries.append(StepSummary(idx, f"Step {idx}", False, [], "", None))
                continue
            s_title = str(sec.get("section") or sec.get("title") or f"Step {idx}")
            s_ings = sec.get("ingredients") or []
            s_tools = [t for t in (sec.get("tools") or []) if isinstance(t, str)]
            is_structured = bool(s_ings or s_tools)
            if is_structured:
                structured_steps += 1
            s_img = str(sec.get("image") or "")
            step_summaries.append(
                StepSummary(
                    index=idx,
                    title=s_title,
                    structured=is_structured,
                    tools=s_tools,
                    image_path=s_img,
                    image_exists=_resolve_step_image_exists(slug, s_img),
                )
            )
            for item in s_ings:
                if not isinstance(item, dict):
                    continue
                name = str(item.get("name") or "").strip()
                ing_def = catalog["ingredients"].get(name)
                form = str(item.get("form") or (ing_def["default_form"] if ing_def else "whole")).strip()
                if ing_def:
                    label = f"{name}/{form}"
                    rel_path = ing_def["forms"].get(form, "")
                    if rel_path and rel_path in existing:
                        ready_ings.add(label)
                    else:
                        missing_ings.add(label)
                        if not is_test:
                            missing_art_recipes[("ingredient", name, form)].add(slug)
            for tool_key in s_tools:
                if tool_key not in seen_tools:
                    seen_tools.add(tool_key)
                    if not is_test:
                        tool_usage[tool_key].append(slug)
                tool_def = catalog["tools"].get(tool_key)
                # Empty Tool.image means no artwork configured (optional), NOT missing art.
                if tool_def and tool_def.get("image"):
                    rel_path = tool_def["image"]
                    if rel_path not in existing:
                        missing_tools.add(tool_key)
                        if not is_test:
                            missing_art_recipes[("tool", tool_key, "vessel")].add(slug)

        recipes[slug] = RecipeStatus(
            slug=slug,
            title=str(data.get("title") or slug),
            subtitle=str(data.get("subtitle") or ""),
            category=str(reg.get("category") if reg else "unregistered"),
            registered=bool(reg),
            is_test=is_test,
            valid=len(raw["validationErrors"]) == 0,
            validation_errors=raw["validationErrors"],
            ingredient_count=ing_count,
            footnote_count=fn_count,
            total_steps=len(steps),
            structured_steps=structured_steps,
            step_summaries=step_summaries,
            ready_ingredient_pngs=sorted(ready_ings),
            missing_ingredient_pngs=sorted(missing_ings),
            missing_tool_pngs=sorted(missing_tools),
        )

    for key, ing in catalog["ingredients"].items():
        for form, rel_path in ing["forms"].items():
            if not rel_path or rel_path not in existing:
                missing_art_recipes.setdefault(("ingredient", key, form), set())
    for key, tool in catalog["tools"].items():
        rel_path = tool.get("image", "")
        if rel_path and rel_path not in existing:
            missing_art_recipes.setdefault(("tool", key, "vessel"), set())

    missing_art_impact = sorted(
        [(kind, name, form, sorted(slugs)) for (kind, name, form), slugs in missing_art_recipes.items()],
        key=lambda row: (-len(row[3]), row[0], row[1], row[2]),
    )

    catalog_js_path = INGREDIENTS_DIR / "catalog.js"
    catalog_js_fresh = False
    if catalog_js_path.is_file():
        raw_js = catalog_js_path.read_text(encoding="utf-8")
        if "const INGREDIENT_CATALOG =" in raw_js:
            try:
                parsed_js = json.loads(raw_js.split("const INGREDIENT_CATALOG =", 1)[1].strip().rstrip(";"))
                catalog_js_fresh = parsed_js == catalog
            except json.JSONDecodeError:
                catalog_js_fresh = False

    md_path = INGREDIENTS_DIR / "INGREDIENTS.md"
    ingredients_md_fresh = (
        md_path.is_file() and md_path.read_text(encoding="utf-8") == render_ingredients_markdown(catalog)
    )

    drafts = {
        d["slug"]: DraftFolder(slug=d["slug"], asset_files=d.get("assetFiles") or [])
        for d in snap["draftFolders"]
    }

    return KitchenState(
        catalog=catalog,
        existing_assets=existing,
        recipes=recipes,
        draft_folders=drafts,
        ingredient_usage=dict(ingredient_usage),
        ingredient_test_usage=dict(ingredient_test_usage),
        tool_usage=dict(tool_usage),
        unit_usage=unit_usage,
        missing_art_impact=missing_art_impact,
        catalog_js_fresh=catalog_js_fresh,
        ingredients_md_fresh=ingredients_md_fresh,
    )


def _fuzzy_score(query: str, text: str) -> int | None:
    """Simple subsequence fuzzy scorer (lower is better, None if no match)."""
    q = query.lower().strip()
    if not q:
        return 0
    t = text.lower()
    if q in t:
        return t.index(q)
    pos = 0
    gaps = 0
    for ch in q:
        found = t.find(ch, pos)
        if found == -1:
            return None
        gaps += found - pos
        pos = found + 1
    return 100 + gaps


# -------------------------------------------------------------------------
# Quiet Editorial Rich Views (borderless SIMPLE_HEAD tables, zero clutter)
# -------------------------------------------------------------------------
def _format_forms_cell(forms: dict[str, str], default_form: str, existing: set[str]) -> Text:
    text = Text()
    for idx, (form, rel_path) in enumerate(forms.items()):
        if idx > 0:
            text.append("  ")
        has_png = rel_path in existing
        dot = "●" if has_png else "○"
        style = "green" if has_png else "dim yellow"
        label = f"{form}*" if form == default_form else form
        # Non-breaking space keeps each bullet attached to its form name on wrap
        text.append(f"{dot}\u00a0{label}", style=style)
    return text


def _matches_query(query: str, *fields: str) -> bool:
    if not query:
        return True
    needle = query.lower()
    return any(needle in (f or "").lower() for f in fields)


def _default_amount_unit(key: str, form: str) -> tuple[str | int, str | None]:
    """Infer sensible starter amount/unit for an ingredient YAML snippet."""
    if key in ("ground_beef", "veal_lamb"):
        return 500, "g"
    if key == "garlic" and form != "paste":
        return 4, "cloves"
    if key in ("onion", "tomato", "potato"):
        return 1, "medium"
    if key == "ginger" and form != "paste":
        return 1, "piece"
    if key == "coconut_milk":
        return '"1/2"', "can"
    if key == "salt":
        return "to taste", None
    if form in ("dry", "cooked", "plain", "frozen"):
        return 1, "cup"
    if form in ("powder", "paste", "melted", "granulated"):
        return 1, "tsp"
    if form == "liquid":
        return 1, "tbsp"
    return 1, None


def _yaml_snippet_for_ingredient(key: str, ing: dict, form: str | None = None) -> str:
    chosen_form = form or ing["default_form"]
    amount, unit = _default_amount_unit(key, chosen_form)
    forms_comment = " | ".join(ing["forms"].keys())
    lines = [
        f"# forms: {forms_comment}",
        f"- name: {key}",
        f"  form: {chosen_form}",
        f"  amount: {amount}",
    ]
    if unit:
        lines.append(f"  unit: {unit}")
    return "\n".join(lines)


def _recipe_png_badge(r: RecipeStatus) -> tuple[str, str]:
    ready = len(r.ready_ingredient_pngs)
    total = r.total_unique_ingredients
    if r.pngs_ready:
        return f"● {ready}/{total} ready", "class:ok"
    if r.missing_tool_pngs and not r.missing_ingredient_pngs:
        return f"○ {len(r.missing_tool_pngs)} tool PNG", "class:warn"
    return f"○ {ready}/{total} PNGs", "class:warn"


def _copy_to_clipboard(text: str) -> str | None:
    """Copy text to system clipboard across macOS/Linux. Returns tool name or None."""
    for cmd in (["pbcopy"], ["wl-copy"], ["xclip", "-selection", "clipboard"]):
        exe = shutil.which(cmd[0])
        if exe:
            subprocess.run([exe, *cmd[1:]], input=text, text=True, check=True)
            return cmd[0]
    return None


def _prod_recipes(state: KitchenState) -> list[RecipeStatus]:
    return [r for r in state.recipes.values() if not r.is_test]


def _closest_recipe_to_ready(state: KitchenState) -> RecipeStatus | None:
    incomplete = [r for r in _prod_recipes(state) if not r.pngs_ready and r.total_unique_ingredients > 0]
    if not incomplete:
        return None
    return min(incomplete, key=lambda r: (r.total_missing_pngs, r.slug))


def render_recipes_table(state: KitchenState, query: str = "") -> None:
    """Print crisp single-line-per-recipe readiness table."""
    console.print()
    console.print(Rule("[bold #c55c00]recipes[/bold #c55c00]", align="left", style="dim"))

    table = Table(box=box.SIMPLE_HEAD, pad_edge=False, header_style="dim bold")
    table.add_column("Slug", style="bold", no_wrap=True)
    table.add_column("Title", no_wrap=True)
    table.add_column("Steps", style="dim", no_wrap=True)
    table.add_column("PNG Readiness", no_wrap=True)
    table.add_column("Valid", no_wrap=True)

    shown = 0
    for slug, r in state.recipes.items():
        if not _matches_query(query, slug, r.title, r.subtitle, r.category):
            continue
        ready = len(r.ready_ingredient_pngs)
        total = r.total_unique_ingredients
        if r.pngs_ready:
            png_cell = Text(f"● {ready}/{total} ready", style="green")
        else:
            missing_n = r.total_missing_pngs
            png_cell = Text(f"○ {ready}/{total} ({missing_n} missing)", style="yellow")
        valid_cell = Text("✓", style="green") if r.valid else Text(f"✗ {len(r.validation_errors)}", style="bold red")
        title_cell = f"{r.title} [dim](test)[/dim]" if r.is_test else r.title
        steps_cell = f"{r.structured_steps}/{r.total_steps}"
        table.add_row(slug, title_cell, steps_cell, png_cell, valid_cell)
        shown += 1

    console.print(table)
    prod = _prod_recipes(state)
    prod_ready = sum(1 for r in prod if r.pngs_ready)
    test_count = len(state.recipes) - len(prod)
    test_note = f" (+{test_count} test)" if test_count else ""
    console.print(
        f"[dim]{_plural(shown, 'recipe')} shown · {prod_ready}/{len(prod)} PNG-ready{test_note} · "
        f"{_plural(len(state.draft_folders), 'draft folder')}[/dim]\n"
    )


def render_status(state: KitchenState) -> None:
    """Print concise Kitchen status overview."""
    render_recipes_table(state)

    total_forms = sum(len(i["forms"]) for i in state.catalog["ingredients"].values())
    ready_forms = sum(
        1 for i in state.catalog["ingredients"].values() for p in i["forms"].values() if p in state.existing_assets
    )
    configured_tools = [t for t in state.catalog["tools"].values() if t["image"]]
    ready_tools = sum(1 for t in configured_tools if t["image"] in state.existing_assets)
    exports_str = (
        "[green]● synced[/green]"
        if (state.catalog_js_fresh and state.ingredients_md_fresh)
        else "[yellow]○ stale (run export)[/yellow]"
    )

    grid = Table.grid(padding=(0, 2))
    grid.add_column(style="dim", no_wrap=True)
    grid.add_column()
    grid.add_row(
        "Catalog",
        f"{_plural(len(state.catalog['ingredients']), 'ingredient')} ({ready_forms}/{total_forms} PNGs) · "
        f"{len(configured_tools)} tools ({ready_tools}/{len(configured_tools)} PNGs) · exports {exports_str}",
    )
    closest = _closest_recipe_to_ready(state)
    if closest:
        grid.add_row(
            "Closest",
            f"[bold]{closest.slug}[/bold] needs [yellow]{_plural(closest.total_missing_pngs, 'more PNG')}[/yellow] "
            f"to be 100% PNG-ready",
        )
    if state.draft_folders:
        grid.add_row("Drafts", ", ".join(sorted(state.draft_folders)))
    top_missing = [row for row in state.missing_art_impact if row[3]][:6]
    if top_missing:
        grid.add_row(
            "Top missing",
            ", ".join(
                f"[yellow]{name if kind == 'tool' else f'{name}/{form}'}[/yellow]\u00a0[dim]({len(slugs)})[/dim]"
                for kind, name, form, slugs in top_missing
            ),
        )
    console.print(Padding(grid, (0, 0, 1, 2)))


def render_ingredients_table(
    state: KitchenState,
    query: str = "",
    ready_only: bool = False,
    missing_only: bool = False,
) -> None:
    """Render clean ingredients table that never collapses at 80 columns."""
    console.print()
    console.print(Rule("[bold #c55c00]ingredients[/bold #c55c00]", align="left", style="dim"))

    show_urdu = console.width >= 105
    table = Table(box=box.SIMPLE_HEAD, pad_edge=False, header_style="dim bold")
    table.add_column("Key", style="bold", no_wrap=True)
    table.add_column("English")
    table.add_column("Use", justify="right", style="dim", no_wrap=True)
    table.add_column("Forms", min_width=24)
    if show_urdu:
        # Rightmost column so Urdu lam-alif ligature shaping never shifts downstream columns
        table.add_column("Urdu", justify="right", no_wrap=True)

    shown = 0
    total_forms = 0
    ready_forms = 0
    for key in sorted(state.catalog["ingredients"]):
        ing = state.catalog["ingredients"][key]
        forms = ing["forms"]
        has_any = any(p in state.existing_assets for p in forms.values())
        has_missing = any(p not in state.existing_assets for p in forms.values())
        if ready_only and not has_any:
            continue
        if missing_only and not has_missing:
            continue
        if not _matches_query(query, key, ing["en"], ing["ur"], *forms.keys()):
            continue

        used_count = len({s for s, _ in state.ingredient_usage.get(key, [])})
        row: list = [
            key,
            ing["en"],
            str(used_count) if used_count else "·",
            _format_forms_cell(forms, ing["default_form"], state.existing_assets),
        ]
        if show_urdu:
            row.append(_bidi(ing["ur"]))
        table.add_row(*row)
        shown += 1
        total_forms += len(forms)
        ready_forms += sum(1 for p in forms.values() if p in state.existing_assets)

    console.print(table)
    console.print(
        f"[dim]{_plural(shown, 'ingredient')} · {ready_forms}/{total_forms} forms ready · "
        f"● PNG ready  ○ missing  * default[/dim]\n"
    )


def render_tools_table(
    state: KitchenState,
    query: str = "",
    ready_only: bool = False,
    missing_only: bool = False,
) -> None:
    """Render tools table honoring ready_only and missing_only filters."""
    console.print()
    console.print(Rule("[bold #c55c00]tools[/bold #c55c00]", align="left", style="dim"))

    table = Table(box=box.SIMPLE_HEAD, pad_edge=False, header_style="dim bold")
    table.add_column("Key", style="bold", no_wrap=True)
    table.add_column("English", no_wrap=True)
    table.add_column("PNG", no_wrap=True)
    table.add_column("Urdu", justify="right", no_wrap=True)

    shown = 0
    for key in sorted(state.catalog["tools"]):
        tool = state.catalog["tools"][key]
        if not _matches_query(query, key, tool["en"], tool["ur"]):
            continue
        configured = bool(tool["image"])
        has_png = configured and tool["image"] in state.existing_assets
        is_missing = configured and not has_png
        if ready_only and not has_png:
            continue
        if missing_only and not is_missing:
            continue

        if not configured:
            status = Text("— optional", style="dim")
        elif has_png:
            status = Text("● ready", style="green")
        else:
            status = Text("○ missing", style="dim yellow")
        table.add_row(key, tool["en"], status, _bidi(tool["ur"]))
        shown += 1

    console.print(table)
    console.print(f"[dim]{_plural(shown, 'tool')}[/dim]\n")


def render_units_table(state: KitchenState, query: str = "") -> None:
    """Render units table."""
    console.print()
    console.print(Rule("[bold #c55c00]units[/bold #c55c00]", align="left", style="dim"))

    table = Table(box=box.SIMPLE_HEAD, pad_edge=False, header_style="dim bold")
    table.add_column("Key", style="bold", no_wrap=True)
    table.add_column("English", no_wrap=True)
    table.add_column("Uses", justify="right", style="dim", no_wrap=True)
    table.add_column("Urdu", justify="right", no_wrap=True)

    shown = 0
    for key, unit in state.catalog["units"].items():
        if not _matches_query(query, key, unit["en"], unit["ur"]):
            continue
        uses = state.unit_usage.get(key, 0)
        table.add_row(key, unit["en"], str(uses) if uses else "·", _bidi(unit["ur"]))
        shown += 1

    console.print(table)
    console.print(f"[dim]{_plural(shown, 'unit')}[/dim]\n")


def render_missing_art(state: KitchenState, include_unused: bool = False, recipe_slug: str = "") -> None:
    """Render missing PNG backlog ranked by recipe impact, optionally scoped to one recipe."""
    console.print()
    header = f"missing pngs · {recipe_slug}" if recipe_slug else "missing pngs"
    console.print(Rule(f"[bold #c55c00]{header}[/bold #c55c00]", align="left", style="dim"))

    if recipe_slug:
        if recipe_slug not in state.recipes:
            err_console.print(f'[yellow]Unknown recipe "{recipe_slug}".[/yellow]')
            return
        r = state.recipes[recipe_slug]
        rows: list[tuple[str, str, list[str]]] = []
        for label in r.missing_ingredient_pngs:
            name, form = label.split("/", 1)
            rows.append((f"kitchen/ingredients/images/{name}/{form}.png", "ingredient", [recipe_slug]))
        for tool_key in r.missing_tool_pngs:
            rows.append((f"kitchen/ingredients/images/tools/{tool_key}.png", "tool", [recipe_slug]))
        if not rows:
            console.print(f"  [green]● {recipe_slug} has all required PNGs ready.[/green]\n")
            return
        table = Table(box=box.SIMPLE_HEAD, pad_edge=False, header_style="dim bold")
        table.add_column("Target Path", style="yellow")
        table.add_column("Kind", style="dim", no_wrap=True)
        for target_path, kind, _ in rows:
            table.add_row(target_path, kind)
        console.print(table)
        console.print(f"[dim]{_plural(len(rows), 'missing PNG')} for {recipe_slug}[/dim]\n")
        return

    closest = _closest_recipe_to_ready(state)
    if closest:
        console.print(
            f"  [dim]Closest to 100%:[/dim] [bold]{closest.slug}[/bold] "
            f"[yellow]({_plural(closest.total_missing_pngs, 'PNG')} away)[/yellow]"
        )

    filtered = state.missing_art_impact if include_unused else [r for r in state.missing_art_impact if r[3]]
    table = Table(box=box.SIMPLE_HEAD, pad_edge=False, header_style="dim bold")
    table.add_column("Target Path", style="yellow")
    table.add_column("Recipes", justify="right", no_wrap=True)
    table.add_column("Used By", style="dim")

    for kind, name, form, slugs in filtered:
        asset_path = (
            f"kitchen/ingredients/images/tools/{name}.png"
            if kind == "tool"
            else f"kitchen/ingredients/images/{name}/{form}.png"
        )
        table.add_row(asset_path, str(len(slugs)), ", ".join(slugs) if slugs else "unused")

    console.print(table)
    used_missing = sum(1 for r in state.missing_art_impact if r[3])
    console.print(f"[dim]{_plural(used_missing, 'missing PNG')} referenced by published recipes[/dim]\n")


def render_recipe_detail(r: RecipeStatus) -> None:
    """Compact, high-signal recipe detail view (metadata, step checklist, ready/missing PNGs)."""
    console.print()
    title_line = f"[bold #c55c00]{r.title}[/bold #c55c00]" + (
        f"  [#b83b14]{_bidi(r.subtitle)}[/#b83b14]" if r.subtitle else ""
    )
    console.print(Rule(title_line, align="left", style="dim"))

    ready_n = len(r.ready_ingredient_pngs)
    total_n = r.total_unique_ingredients
    png_status = (
        f"[green]● ready ({ready_n}/{total_n} ingredients)[/green]"
        if r.pngs_ready
        else f"[yellow]○ {ready_n}/{total_n} ingredients ({_plural(r.total_missing_pngs, 'PNG')} missing)[/yellow]"
    )
    stage_status = (
        "[green]● floating stage ready[/green]"
        if r.floating_ready
        else f"[dim]classic sketch ({r.structured_steps}/{r.total_steps} structured steps)[/dim]"
    )
    valid_status = (
        "[green]✓ valid[/green]"
        if r.valid
        else f"[bold red]✗ {_plural(len(r.validation_errors), 'error')}[/bold red]"
    )
    cat_label = f"{r.category} (test)" if r.is_test else (r.category if r.registered else "unregistered")

    meta = Table.grid(padding=(0, 2))
    meta.add_column(style="dim", no_wrap=True)
    meta.add_column()
    meta.add_row("Recipe", f"{r.slug}  ·  {cat_label}  ·  {valid_status}")
    meta.add_row("PNGs", f"{png_status}  ·  {stage_status}")
    meta.add_row(
        "Content",
        f"{_plural(r.ingredient_count, 'ingredient')} ({_plural(r.footnote_count, 'footnote')}) · "
        f"{_plural(r.total_steps, 'step')} · [dim]kitchen/recipes/{r.slug}/recipe.js[/dim]",
    )
    console.print(Padding(meta, (0, 0, 1, 2)))

    if r.step_summaries:
        step_table = Table(box=box.SIMPLE_HEAD, pad_edge=False, header_style="dim bold")
        step_table.add_column("#", style="dim", no_wrap=True)
        step_table.add_column("Step")
        step_table.add_column("Struct", no_wrap=True)
        step_table.add_column("Tools", style="dim")
        step_table.add_column("Sketch", no_wrap=True)
        for st in r.step_summaries:
            struct_cell = Text("✓", style="green") if st.structured else Text("○", style="dim")
            tools_cell = ", ".join(st.tools) if st.tools else "—"
            if st.image_exists is True:
                img_cell = Text("✓", style="green")
            elif st.image_exists is False:
                img_cell = Text("✗ missing", style="red")
            else:
                img_cell = Text("hero", style="dim")
            step_table.add_row(f"{st.index:02d}", st.title, struct_cell, tools_cell, img_cell)
        console.print(Padding(step_table, (0, 0, 1, 2)))

    if r.ready_ingredient_pngs:
        console.print(f"  [green]● Ready PNGs[/green] [dim]({len(r.ready_ingredient_pngs)})[/dim]")
        console.print(Padding(Text(", ".join(r.ready_ingredient_pngs), style="dim"), (0, 0, 1, 4)))

    if r.missing_ingredient_pngs:
        console.print(f"  [yellow]○ Missing ingredient PNGs[/yellow] [dim]({len(r.missing_ingredient_pngs)})[/dim]")
        console.print(Padding(Text(", ".join(r.missing_ingredient_pngs)), (0, 0, 1, 4)))

    if r.missing_tool_pngs:
        console.print(f"  [yellow]○ Missing tool PNGs[/yellow]  {', '.join(r.missing_tool_pngs)}\n")

    if r.validation_errors:
        console.print("  [bold red]Validation errors[/bold red]")
        for err in r.validation_errors:
            console.print(Padding(Text(f"• {err}", style="red"), (0, 0, 0, 4)))
        console.print()


def render_ingredient_detail(state: KitchenState, key: str, form: str | None = None) -> None:
    """Print clean editorial detail view for a single ingredient."""
    ing = state.catalog["ingredients"][key]
    console.print()
    console.print(
        Rule(
            f"[bold #c55c00]{key}[/bold #c55c00]  [dim]{ing['en']}[/dim]  [#b83b14]{_bidi(ing['ur'])}[/#b83b14]",
            align="left",
            style="dim",
        )
    )

    table = Table(box=box.SIMPLE_HEAD, pad_edge=False, header_style="dim bold")
    table.add_column("Form", style="bold", no_wrap=True)
    table.add_column("PNG", no_wrap=True)
    table.add_column("Target Path", style="dim")

    for f_name, rel_path in ing["forms"].items():
        has_png = rel_path in state.existing_assets
        label = f"{f_name} *" if f_name == ing["default_form"] else f_name
        status = Text("● ready", style="green") if has_png else Text("○ missing", style="dim yellow")
        table.add_row(label, status, _repo_rel_asset(rel_path))

    console.print(table)

    used = state.ingredient_usage.get(key, [])
    test_used = state.ingredient_test_usage.get(key, [])
    parts = [f"[bold]{slug}[/bold]\u00a0[dim]({f})[/dim]" for slug, f in used]
    parts += [f"[dim]{slug}\u00a0({f}, test)[/dim]" for slug, f in test_used]
    if parts:
        console.print(Padding(Text.from_markup("[dim]Used in:[/dim] " + ", ".join(parts)), (0, 0, 1, 2)))
    else:
        console.print(Padding(Text("Not yet referenced in any recipe.", style="dim"), (0, 0, 1, 2)))

    chosen_form = form if (form and form in ing["forms"]) else ing["default_form"]
    console.print(
        Padding(
            Syntax(_yaml_snippet_for_ingredient(key, ing, form=chosen_form), "yaml", theme="ansi_dark", background_color="default"),
            (0, 0, 1, 2),
        )
    )
    console.print("  [dim]* default form[/dim]\n")


def render_draft_detail(draft: DraftFolder) -> None:
    """Print detail view for a draft folder without recipe.js."""
    console.print()
    console.print(Rule(f"[bold #c55c00]draft:{draft.slug}[/bold #c55c00]", align="left", style="dim"))
    console.print(f"  [dim]Folder:[/dim] kitchen/recipes/{draft.slug}/  [dim](no recipe.js yet)[/dim]")
    if draft.asset_files:
        console.print(f"  [dim]Assets ({len(draft.asset_files)}):[/dim] {', '.join(draft.asset_files)}")
    else:
        console.print("  [dim]Assets:[/dim] none")
    console.print(f"  [dim]Scaffold:[/dim] node kitchen/recipes/new.js {draft.slug} --force\n")


def _find_key_matches(state: KitchenState, key: str) -> list[str]:
    """Return all typed matches (e.g. ['ingredient:cloves', 'unit:cloves']) for an unprefixed key."""
    hits: list[str] = []
    if key in state.recipes:
        hits.append(f"recipe:{key}")
    if key in state.catalog["ingredients"]:
        hits.append(f"ingredient:{key}")
    if key in state.catalog["tools"]:
        hits.append(f"tool:{key}")
    if key in state.catalog["units"]:
        hits.append(f"unit:{key}")
    if key in state.draft_folders:
        hits.append(f"draft:{key}")
    return hits


def render_detail(state: KitchenState, raw_key: str, *, form: str | None = None) -> tuple[str | None, str | None]:
    """Render detail view for a recipe, ingredient, tool, unit, or draft. Returns (kind, key)."""
    key = raw_key.strip()
    kind_hint = ""
    if ":" in key and key.split(":", 1)[0] in ("recipe", "ingredient", "tool", "unit", "draft"):
        kind_hint, key = key.split(":", 1)

    all_hits = _find_key_matches(state, key) if not kind_hint else []

    resolved_kind: str | None = None
    if kind_hint in ("", "recipe") and key in state.recipes:
        render_recipe_detail(state.recipes[key])
        resolved_kind = "recipe"
    elif kind_hint in ("", "ingredient") and key in state.catalog["ingredients"]:
        render_ingredient_detail(state, key, form=form)
        resolved_kind = "ingredient"
    elif kind_hint in ("", "tool") and key in state.catalog["tools"]:
        tool = state.catalog["tools"][key]
        configured = bool(tool["image"])
        has_png = configured and tool["image"] in state.existing_assets
        status = (
            "[dim]— optional (no art configured)[/dim]"
            if not configured
            else ("[green]● ready[/green]" if has_png else "[dim yellow]○ missing[/dim yellow]")
        )
        used = state.tool_usage.get(key, [])
        console.print()
        console.print(
            Rule(
                f"[bold #c55c00]tool:{key}[/bold #c55c00]  [dim]{tool['en']}[/dim]  [#b83b14]{_bidi(tool['ur'])}[/#b83b14]",
                align="left",
                style="dim",
            )
        )
        console.print(f"  [dim]PNG:[/dim] {status}  [dim]{_repo_rel_asset(tool['image'])}[/dim]")
        console.print(f"  [dim]Used in:[/dim] {', '.join(used) if used else 'none'}\n")
        resolved_kind = "tool"
    elif kind_hint in ("", "unit") and key in state.catalog["units"]:
        unit = state.catalog["units"][key]
        console.print()
        console.print(
            Rule(
                f"[bold #c55c00]unit:{key}[/bold #c55c00]  [dim]{unit['en']}[/dim]  [#b83b14]{_bidi(unit['ur'])}[/#b83b14]",
                align="left",
                style="dim",
            )
        )
        console.print(f"  [dim]Uses across recipes:[/dim] {state.unit_usage.get(key, 0)}\n")
        resolved_kind = "unit"
    elif kind_hint in ("", "draft") and key in state.draft_folders:
        render_draft_detail(state.draft_folders[key])
        resolved_kind = "draft"

    if resolved_kind and len(all_hits) > 1:
        others = [h for h in all_hits if h != f"{resolved_kind}:{key}"]
        if others:
            console.print(f"  [dim]Also matches: {', '.join(others)} (run `show {others[0]}`)[/dim]\n")

    return resolved_kind, (key if resolved_kind else None)


def run_validate(state: KitchenState, target: str = "") -> tuple[bool, dict]:
    """Validate all recipes or a single target (slug or file path)."""
    if target:
        target_path = Path(target)
        if not target_path.exists():
            candidate = RECIPES_DIR / target / "recipe.js"
            if candidate.is_file():
                target_path = candidate
            else:
                err_console.print(f'[red]Target not found: "{target}"[/red]')
                return False, {"target": target, "valid": False, "errors": [f"Target not found: {target}"]}

        proc = subprocess.run(
            ["node", "-e", _NODE_SINGLE_VALIDATE_SCRIPT, str(REPO_ROOT), str(target_path.resolve()), target],
            input=json.dumps(state.catalog),
            capture_output=True,
            text=True,
            check=True,
        )
        errors = json.loads(proc.stdout)["errors"]
        return len(errors) == 0, {"target": target, "valid": len(errors) == 0, "errors": errors}

    results = {}
    all_ok = True
    for slug, r in state.recipes.items():
        results[slug] = {"valid": r.valid, "errors": r.validation_errors}
        if not r.valid:
            all_ok = False
    return all_ok, results


def print_validation_results(state: KitchenState, target: str = "") -> bool:
    """Run and pretty-print validation results."""
    ok, payload = run_validate(state, target=target)
    console.print()
    console.print(Rule("[bold #c55c00]validation[/bold #c55c00]", align="left", style="dim"))
    if target:
        if ok:
            console.print(f"  [green]✓[/green] [bold]{target}[/bold] is valid\n")
        else:
            console.print(f"  [red]✗[/red] [bold red]{target}[/bold red]")
            for err in payload.get("errors", []):
                console.print(Padding(Text(f"• {err}", style="red"), (0, 0, 0, 4)))
            console.print()
        return ok

    for slug, r in state.recipes.items():
        if r.valid:
            console.print(
                f"  [green]✓[/green] [bold]{slug}[/bold]  "
                f"[dim]{_plural(r.ingredient_count, 'ingredient')} · {_plural(r.total_steps, 'step')}[/dim]"
            )
        else:
            console.print(f"  [red]✗[/red] [bold red]{slug}[/bold red]")
            for err in r.validation_errors:
                console.print(Padding(Text(f"• {err}", style="red"), (0, 0, 0, 4)))
    console.print()
    return ok


def run_export(catalog: dict | None = None) -> None:
    """Regenerate catalog.js and INGREDIENTS.md using a single catalog build."""
    data = catalog if catalog is not None else build_catalog()
    js_path = export_catalog(catalog=data)
    md_path = export_markdown(catalog=data)
    console.print(f"\n  [green]✓[/green] Exported [bold]{js_path.name}[/bold] and [bold]{md_path.name}[/bold]\n")


# -------------------------------------------------------------------------
# Full-Screen Split-Pane Kitchen TUI (Neovim-style `/` fuzzy search)
# -------------------------------------------------------------------------
@dataclass
class _TuiItem:
    """One row in the left pane of the full-screen TUI."""

    kind: Literal["recipe", "draft", "ingredient", "missing", "tool", "unit", "divider"]
    key: str
    label: str
    badge: str = ""
    badge_style: str = "class:muted"
    search_text: str = ""
    meta: str = ""
    tab_origin: int = 0
    payload: tuple | None = None

    @property
    def selectable(self) -> bool:
        return self.kind != "divider"


def _wrap_comma_list(items: list[str], max_width: int) -> list[str]:
    """Wrap comma-separated strings cleanly to max_width cells."""
    if not items:
        return []
    width = max(16, max_width)
    lines: list[str] = []
    cur = ""
    for idx, item in enumerate(items):
        piece = item if idx == len(items) - 1 else f"{item}, "
        if cur and cell_len(cur) + cell_len(piece) > width:
            lines.append(cur.rstrip())
            cur = piece
        else:
            cur += piece
    if cur.strip():
        lines.append(cur.rstrip())
    return lines


def _build_tui_tabs(state: KitchenState) -> tuple[list[list[_TuiItem]], list[_TuiItem]]:
    """Build the 4 tab item lists plus the unified global search corpus."""
    # Tab 0: Recipes + Drafts
    recipes_tab: list[_TuiItem] = []
    for slug, r in state.recipes.items():
        ready = len(r.ready_ingredient_pngs)
        total = r.total_unique_ingredients
        badge = f"● {ready}/{total}" if r.pngs_ready else f"○ {ready}/{total}"
        style = "class:ok" if r.pngs_ready else "class:warn"
        if not r.valid:
            badge = f"✗ {len(r.validation_errors)} err"
            style = "class:err"
        recipes_tab.append(
            _TuiItem(
                kind="recipe",
                key=slug,
                label=f"{slug} (test)" if r.is_test else slug,
                badge=badge,
                badge_style=style,
                search_text=f"{slug} {r.title} {r.subtitle} {r.category}",
                tab_origin=0,
            )
        )
    if state.draft_folders:
        recipes_tab.append(_TuiItem(kind="divider", key="__drafts__", label="drafts"))
        for slug, d in state.draft_folders.items():
            recipes_tab.append(
                _TuiItem(
                    kind="draft",
                    key=slug,
                    label=slug,
                    badge="draft",
                    badge_style="class:muted",
                    search_text=slug,
                    tab_origin=0,
                )
            )

    # Tab 1: Ingredients
    ingredients_tab: list[_TuiItem] = []
    for key in sorted(state.catalog["ingredients"]):
        ing = state.catalog["ingredients"][key]
        forms = ing["forms"]
        ready = sum(1 for p in forms.values() if p in state.existing_assets)
        total = len(forms)
        badge = f"● {ready}/{total}" if ready == total else f"○ {ready}/{total}"
        style = "class:ok" if ready == total else ("class:warn" if ready > 0 else "class:muted")
        ingredients_tab.append(
            _TuiItem(
                kind="ingredient",
                key=key,
                label=key,
                badge=badge,
                badge_style=style,
                search_text=f"{key} {ing['en']} {ing['ur']} {' '.join(forms.keys())}",
                tab_origin=1,
            )
        )

    # Tab 2: Missing PNGs (ranked by recipe impact)
    missing_tab: list[_TuiItem] = []
    for kind, name, form, slugs in state.missing_art_impact:
        if not slugs:
            continue
        label = f"tools/{name}" if kind == "tool" else f"{name}/{form}"
        missing_tab.append(
            _TuiItem(
                kind="missing",
                key=label,
                label=label,
                badge=f"{len(slugs)} rec",
                badge_style="class:warn",
                search_text=f"{label} {name} {form} {' '.join(slugs)}",
                tab_origin=2,
                payload=(kind, name, form, slugs),
            )
        )

    # Tab 3: Tools & Units
    tools_tab: list[_TuiItem] = []
    for key in sorted(state.catalog["tools"]):
        tool = state.catalog["tools"][key]
        configured = bool(tool["image"])
        has_png = configured and tool["image"] in state.existing_assets
        badge = "— opt" if not configured else ("● ready" if has_png else "○ miss")
        style = "class:muted" if not configured else ("class:ok" if has_png else "class:warn")
        tools_tab.append(
            _TuiItem(
                kind="tool",
                key=key,
                label=key,
                badge=badge,
                badge_style=style,
                search_text=f"{key} {tool['en']} {tool['ur']}",
                tab_origin=3,
            )
        )
    tools_tab.append(_TuiItem(kind="divider", key="__units__", label="units"))
    for key, unit in state.catalog["units"].items():
        uses = state.unit_usage.get(key, 0)
        tools_tab.append(
            _TuiItem(
                kind="unit",
                key=key,
                label=key,
                badge=f"{uses}×" if uses else "·",
                badge_style="class:muted",
                search_text=f"{key} {unit['en']} {unit['ur']}",
                tab_origin=3,
            )
        )

    tabs = [recipes_tab, ingredients_tab, missing_tab, tools_tab]
    # Global search pool (all selectable entities across tabs, excluding duplicate missing entries)
    global_pool = [
        item
        for tab_idx, tab_items in enumerate(tabs)
        if tab_idx != 2
        for item in tab_items
        if item.selectable
    ]
    return tabs, global_pool


def _build_preview_lines(
    state: KitchenState,
    item: _TuiItem | None,
    right_w: int,
    selected_forms: dict[str, str],
) -> list[list[tuple[str, str]]]:
    """Build wrapped formatted-text lines for the right live-preview pane."""
    lines: list[list[tuple[str, str]]] = []
    content_w = max(24, right_w - 4)

    def add(*segs: tuple[str, str]) -> None:
        lines.append([("", "  "), *segs])

    def blank() -> None:
        lines.append([("", "")])

    if item is None:
        blank()
        add(("class:muted", "No item selected."))
        return lines

    blank()

    if item.kind == "recipe" and item.key in state.recipes:
        r = state.recipes[item.key]
        header: list[tuple[str, str]] = [("class:title", r.title)]
        if r.subtitle:
            header.append(("class:urdu", f"  {_bidi(r.subtitle)}"))
        add(*header)
        add(("class:rule", "─" * min(content_w, 68)))

        cat = f"{r.category} (test)" if r.is_test else (r.category if r.registered else "unregistered")
        v_style, v_text = ("class:ok", "✓ valid") if r.valid else ("class:err", f"✗ {_plural(len(r.validation_errors), 'error')}")
        add(("class:muted", "Slug     "), ("class:label", r.slug), ("class:muted", f"  ·  {cat}  ·  "), (v_style, v_text))

        ready_n = len(r.ready_ingredient_pngs)
        total_n = r.total_unique_ingredients
        if r.pngs_ready:
            p_style, p_text = "class:ok", f"● ready ({ready_n}/{total_n} ingredients)"
        else:
            p_style, p_text = "class:warn", f"○ {ready_n}/{total_n} ({_plural(r.total_missing_pngs, 'PNG')} missing)"
        add(("class:muted", "PNGs     "), (p_style, p_text))

        if r.floating_ready:
            s_style, s_text = "class:ok", f"● floating stage ready ({r.structured_steps}/{r.total_steps} steps)"
        else:
            s_style, s_text = "class:muted", f"classic sketch ({r.structured_steps}/{r.total_steps} structured steps)"
        add(("class:muted", "Stage    "), (s_style, s_text))
        add(
            ("class:muted", "Content  "),
            ("class:label", f"{_plural(r.ingredient_count, 'ingredient')} ({_plural(r.footnote_count, 'note')}) · {_plural(r.total_steps, 'step')}"),
        )
        add(("class:muted", "File     "), ("class:meta", f"kitchen/recipes/{r.slug}/recipe.js"))

        if r.step_summaries:
            blank()
            add(("class:section", "Steps"))
            wide_steps = content_w >= 58
            tools_w = 16 if wide_steps else 12
            sketch_w = 8 if wide_steps else 4
            # Prefix "  01  ✓  " = 9 cells + 2 gap after title + tools_w + 1 gap + sketch_w
            title_w = max(10, min(30, content_w - 9 - tools_w - sketch_w - 3))
            for st in r.step_summaries:
                s_dot = ("class:ok", "✓") if st.structured else ("class:muted", "○")
                tools_str = ", ".join(st.tools) if st.tools else "—"
                if st.image_exists is True:
                    sk = ("class:ok", "sketch ✓" if wide_steps else "img✓")
                elif st.image_exists is False:
                    sk = ("class:err", "sketch ✗" if wide_steps else "img✗")
                else:
                    sk = ("class:muted", "hero")
                add(
                    ("class:muted", f"  {st.index:02d}  "),
                    s_dot,
                    ("", "  "),
                    ("class:label", _cell_pad(st.title, title_w)),
                    ("", "  "),
                    ("class:meta", _cell_pad(tools_str, tools_w)),
                    ("", " "),
                    sk,
                )

        if r.ready_ingredient_pngs:
            blank()
            add(("class:ok", f"● Ready PNGs ({len(r.ready_ingredient_pngs)})"))
            for wrapped in _wrap_comma_list(r.ready_ingredient_pngs, content_w - 2):
                add(("class:meta", "  " + wrapped))

        if r.missing_ingredient_pngs or r.missing_tool_pngs:
            blank()
            add(("class:warn", f"○ Missing PNGs ({r.total_missing_pngs})"))
            miss_list = list(r.missing_ingredient_pngs) + [f"tool:{t}" for t in r.missing_tool_pngs]
            for wrapped in _wrap_comma_list(miss_list, content_w - 2):
                add(("class:label", "  " + wrapped))

        if r.validation_errors:
            blank()
            add(("class:err", "Validation errors"))
            for err in r.validation_errors:
                add(("class:err", "  • " + _cell_truncate(err, content_w - 4)))
        return lines

    if item.kind == "draft" and item.key in state.draft_folders:
        d = state.draft_folders[item.key]
        add(("class:title", f"draft · {d.slug}"))
        add(("class:rule", "─" * min(content_w, 68)))
        add(("class:muted", "Folder    "), ("class:label", f"kitchen/recipes/{d.slug}/  (no recipe.js yet)"))
        assets_str = ", ".join(d.asset_files) if d.asset_files else "none"
        add(("class:muted", "Assets    "), ("class:meta", assets_str))
        blank()
        add(("class:muted", "Scaffold  "), ("class:code", f"node kitchen/recipes/new.js {d.slug} --force"))
        return lines

    if item.kind == "ingredient" and item.key in state.catalog["ingredients"]:
        ing = state.catalog["ingredients"][item.key]
        active_form = selected_forms.get(item.key, ing["default_form"])
        if active_form not in ing["forms"]:
            active_form = ing["default_form"]

        add(("class:title", item.key), ("class:meta", f"  {ing['en']}  "), ("class:urdu", _bidi(ing["ur"])))
        add(("class:rule", "─" * min(content_w, 68)))
        add(("class:section", "Forms"), ("class:muted", "  (* default · press f to switch form)"))
        blank()

        path_budget = max(16, content_w - 28)
        for f_name, rel_path in ing["forms"].items():
            has_png = rel_path in state.existing_assets
            is_active = f_name == active_form
            ptr = ("class:pointer", "▸ ") if is_active else ("", "  ")
            lbl = f"{f_name}*" if f_name == ing["default_form"] else f_name
            st = ("class:ok", "● ready  ") if has_png else ("class:warn", "○ missing")
            add(
                ptr,
                ("class:selected" if is_active else "class:label", _cell_pad(lbl, 13)),
                st,
                ("", "  "),
                ("class:muted", _cell_truncate(_repo_rel_asset(rel_path), path_budget)),
            )

        blank()
        used = state.ingredient_usage.get(item.key, [])
        test_used = state.ingredient_test_usage.get(item.key, [])
        usage_strs = [f"{s} ({f})" for s, f in used] + [f"{s} ({f}, test)" for s, f in test_used]
        add(("class:section", "Used in recipes"))
        if usage_strs:
            for wrapped in _wrap_comma_list(usage_strs, content_w - 2):
                add(("class:meta", "  " + wrapped))
        else:
            add(("class:muted", "  Not yet referenced in any recipe."))

        blank()
        add(("class:section", f"YAML snippet ({active_form})"), ("class:muted", "  · press c to copy"))
        for yline in _yaml_snippet_for_ingredient(item.key, ing, form=active_form).splitlines():
            style = "class:muted" if yline.startswith("#") else "class:code"
            add((style, "  " + yline))
        return lines

    if item.kind == "missing" and item.payload:
        m_kind, m_name, m_form, m_slugs = item.payload
        target_path = (
            f"kitchen/ingredients/images/tools/{m_name}.png"
            if m_kind == "tool"
            else f"kitchen/ingredients/images/{m_name}/{m_form}.png"
        )
        add(("class:warn", item.label), ("class:muted", f"  ({m_kind})"))
        add(("class:rule", "─" * min(content_w, 68)))
        add(("class:muted", "Target Path  "), ("class:code", target_path))
        add(("class:muted", "Press c      "), ("class:meta", "copy target path to clipboard"))
        blank()
        add(("class:section", f"Needed by {_plural(len(m_slugs), 'recipe')}"))
        for slug in m_slugs:
            r = state.recipes.get(slug)
            if r:
                add(
                    ("class:label", "  " + _cell_pad(slug, 16)),
                    ("class:warn", f"○ {len(r.ready_ingredient_pngs)}/{r.total_unique_ingredients}"),
                    ("class:meta", f"  ({_plural(r.total_missing_pngs, 'PNG')} left)"),
                )

        incomplete = sorted(
            [r for r in _prod_recipes(state) if not r.pngs_ready],
            key=lambda r: (r.total_missing_pngs, r.slug),
        )
        if incomplete:
            blank()
            add(("class:section", "Closest dishes to 100% PNG-ready"))
            for r in incomplete:
                add(
                    ("class:label", "  " + _cell_pad(r.slug, 16)),
                    ("class:warn", f"{_plural(r.total_missing_pngs, 'PNG')} away"),
                    ("class:meta", f"  ({r.title})"),
                )
        return lines

    if item.kind == "tool" and item.key in state.catalog["tools"]:
        tool = state.catalog["tools"][item.key]
        configured = bool(tool["image"])
        has_png = configured and tool["image"] in state.existing_assets
        add(("class:title", item.key), ("class:meta", f"  {tool['en']}  "), ("class:urdu", _bidi(tool["ur"])))
        add(("class:rule", "─" * min(content_w, 68)))
        if not configured:
            add(("class:muted", "PNG      — optional (no art configured)"))
        elif has_png:
            add(("class:muted", "PNG      "), ("class:ok", "● ready"), ("class:meta", f"  {_repo_rel_asset(tool['image'])}"))
        else:
            add(("class:muted", "PNG      "), ("class:warn", "○ missing"), ("class:meta", f"  {_repo_rel_asset(tool['image'])}"))
        used = state.tool_usage.get(item.key, [])
        add(("class:muted", "Used in  "), ("class:label", ", ".join(used) if used else "none"))
        return lines

    if item.kind == "unit" and item.key in state.catalog["units"]:
        unit = state.catalog["units"][item.key]
        add(("class:title", item.key), ("class:meta", f"  {unit['en']}  "), ("class:urdu", _bidi(unit["ur"])))
        add(("class:rule", "─" * min(content_w, 68)))
        add(("class:muted", "Uses across published recipes  "), ("class:label", str(state.unit_usage.get(item.key, 0))))
        return lines

    return lines


def run_tui() -> None:
    """Full-screen split-pane Kitchen TUI with Neovim-style `/` fuzzy search."""
    from prompt_toolkit.application import Application
    from prompt_toolkit.application.current import get_app
    from prompt_toolkit.key_binding import KeyBindings
    from prompt_toolkit.layout import Dimension, HSplit, Layout, VSplit, Window
    from prompt_toolkit.layout.controls import FormattedTextControl
    from prompt_toolkit.styles import Style as PTStyle

    TAB_NAMES = ["Recipes", "Ingredients", "Missing", "Tools"]

    state_box: list[KitchenState] = [load_kitchen_state()]
    tabs_box, global_pool_box = _build_tui_tabs(state_box[0])
    tabs_ref: list[list[list[_TuiItem]]] = [tabs_box]
    pool_ref: list[list[_TuiItem]] = [global_pool_box]

    active_tab = 0
    selected_idx = [0, 0, 0, 0]
    search_mode = False
    search_query = ""
    search_idx = 0
    preview_scroll = 0
    selected_forms: dict[str, str] = {}
    toast_msg = ""
    toast_style = "class:ok"

    search_cache: list[tuple[tuple[str, int] | None, list[_TuiItem]]] = [(None, [])]

    def _term_size() -> tuple[int, int]:
        try:
            sz = get_app().output.get_size()
            return sz.columns, sz.rows
        except Exception:
            sz = shutil.get_terminal_size((100, 24))
            return sz.columns, sz.lines

    def _left_w() -> int:
        cols, _ = _term_size()
        return max(26, min(38, int(cols * 0.34)))

    def _reload_state(msg: str = "") -> None:
        nonlocal toast_msg, toast_style
        state_box[0] = load_kitchen_state()
        new_tabs, new_pool = _build_tui_tabs(state_box[0])
        tabs_ref[0] = new_tabs
        pool_ref[0] = new_pool
        search_cache[0] = (None, [])
        if msg:
            toast_msg = msg
            toast_style = "class:ok"

    def _is_searching() -> bool:
        return search_mode or bool(search_query.strip())

    def _current_items() -> list[_TuiItem]:
        if not _is_searching():
            return tabs_ref[0][active_tab]
        cache_key = (search_query, active_tab)
        if search_cache[0][0] == cache_key:
            return search_cache[0][1]
        scored = []
        for it in pool_ref[0]:
            score = _fuzzy_score(search_query, it.search_text or it.label)
            if score is not None:
                # Subtle preference for items from the tab you were already viewing
                adj = score - 5 if it.tab_origin == active_tab else score
                scored.append((adj, it))
        scored.sort(key=lambda pair: (pair[0], pair[1].label))
        res = [it for _, it in scored]
        search_cache[0] = (cache_key, res)
        return res

    def _get_cursor() -> int:
        return search_idx if _is_searching() else selected_idx[active_tab]

    def _set_cursor(val: int) -> None:
        nonlocal search_idx, preview_scroll
        if _is_searching():
            search_idx = val
        else:
            selected_idx[active_tab] = val
        preview_scroll = 0

    def _clamp_cursor(items: list[_TuiItem]) -> int:
        selectable_indices = [i for i, it in enumerate(items) if it.selectable]
        if not selectable_indices:
            return -1
        cur = _get_cursor()
        if cur in selectable_indices:
            return cur
        # Snap to nearest selectable item
        nearest = min(selectable_indices, key=lambda i: abs(i - cur))
        _set_cursor(nearest)
        return nearest

    def _move_cursor(delta: int) -> None:
        nonlocal toast_msg
        toast_msg = ""
        items = _current_items()
        selectable_indices = [i for i, it in enumerate(items) if it.selectable]
        if not selectable_indices:
            return
        cur = _clamp_cursor(items)
        pos = selectable_indices.index(cur)
        nxt = selectable_indices[(pos + delta) % len(selectable_indices)]
        _set_cursor(nxt)

    def _selected_item() -> _TuiItem | None:
        items = _current_items()
        idx = _clamp_cursor(items)
        return items[idx] if 0 <= idx < len(items) else None

    # ---- Renderers ----
    def render_header() -> list[tuple[str, str]]:
        cols, _ = _term_size()
        state = state_box[0]
        tokens: list[tuple[str, str]] = [
            ("class:title", "  the kitchen"),
            ("class:urdu", f"  {_bidi('باورچی خانہ')}"),
            ("", "   "),
        ]
        for idx, name in enumerate(TAB_NAMES):
            is_act = (idx == active_tab) and not _is_searching()
            label = f" {idx + 1} {name} "
            tokens.append(("class:tab.active" if is_act else "class:tab", label))
            tokens.append(("", " "))

        if cols >= 108:
            prod = _prod_recipes(state)
            prod_ready = sum(1 for r in prod if r.pngs_ready)
            synced = state.catalog_js_fresh and state.ingredients_md_fresh
            right_str = f"{prod_ready}/{len(prod)} PNG-ready · {'● synced' if synced else '○ stale'}  "
            used = sum(cell_len(t) for _, t in tokens)
            gap = cols - used - cell_len(right_str)
            if gap > 1:
                tokens.append(("", " " * gap))
                tokens.append(("class:muted" if synced else "class:warn", right_str))
        return tokens

    def render_h_rule() -> list[tuple[str, str]]:
        cols, _ = _term_size()
        return [("class:rule", "─" * cols)]

    def render_left_pane() -> list[tuple[str, str]]:
        _, rows = _term_size()
        lw = _left_w()
        body_h = max(4, rows - 4)
        items = _current_items()
        cur = _clamp_cursor(items)

        tokens: list[tuple[str, str]] = []
        if _is_searching():
            cnt = len(items)
            header_txt = f'  / {search_query}  ({_plural(cnt, "match", "matches")})'
            tokens.append(("class:section", _cell_pad(header_txt, lw) + "\n"))
            list_h = max(1, body_h - 1)
        else:
            list_h = body_h

        if not items:
            tokens.append(("class:muted", _cell_pad("  no matches", lw) + "\n"))
            return tokens

        half = list_h // 2
        start = max(0, min(max(0, cur) - half, max(0, len(items) - list_h)))
        end = min(len(items), start + list_h)

        kind_tags = {"recipe": "rec ", "draft": "drf ", "ingredient": "ing ", "tool": "tol ", "unit": "unt "}

        for idx in range(start, end):
            it = items[idx]
            if it.kind == "divider":
                div_line = f"  ── {it.label} "
                fill = max(0, lw - cell_len(div_line) - 1)
                tokens.append(("class:rule", div_line + ("─" * fill) + " \n"))
                continue

            is_cur = idx == cur
            row_bg = "class:row.selected" if is_cur else ""
            ptr = " ❯ " if is_cur else "   "
            tag = kind_tags.get(it.kind, "") if _is_searching() else ""
            badge_str = f" {it.badge} " if it.badge else " "
            badge_w = cell_len(badge_str)
            label_budget = max(8, lw - 3 - cell_len(tag) - badge_w)
            clipped_lbl = _cell_pad(it.label, label_budget)

            if is_cur:
                tokens.append(("class:pointer.selected", ptr))
                if tag:
                    tokens.append(("class:tag.selected", tag))
                tokens.append(("class:label.selected", clipped_lbl))
                tokens.append((it.badge_style + " bg:#2a211b", badge_str))
            else:
                tokens.append((row_bg, ptr))
                if tag:
                    tokens.append(("class:muted", tag))
                tokens.append(("class:label" if it.kind != "draft" else "class:muted", clipped_lbl))
                tokens.append((it.badge_style, badge_str))
            tokens.append(("", "\n"))

        return tokens

    def render_right_pane() -> list[tuple[str, str]]:
        nonlocal preview_scroll
        cols, rows = _term_size()
        rw = max(24, cols - _left_w() - 1)
        body_h = max(4, rows - 4)
        item = _selected_item()
        all_lines = _build_preview_lines(state_box[0], item, rw, selected_forms)

        max_scroll = max(0, len(all_lines) - body_h)
        preview_scroll = max(0, min(preview_scroll, max_scroll))
        visible = all_lines[preview_scroll : preview_scroll + body_h]

        tokens: list[tuple[str, str]] = []
        for line_idx, segs in enumerate(visible):
            if line_idx == body_h - 1 and preview_scroll < max_scroll:
                tokens.append(("class:muted", "  ▼ more (J/K to scroll)\n"))
                break
            tokens.extend(segs)
            tokens.append(("", "\n"))
        return tokens

    def render_footer() -> list[tuple[str, str]]:
        cols, _ = _term_size()
        if search_mode:
            left: list[tuple[str, str]] = [
                ("class:key", "  / "),
                ("class:label", search_query),
                ("class:cursor", " "),
            ]
            cnt = len(_current_items())
            right_txt = f"{_plural(cnt, 'match', 'matches')} · ↑/↓ move · enter lock · esc clear  "
            used = sum(cell_len(t) for _, t in left)
            gap = cols - used - cell_len(right_txt)
            if gap > 1:
                left.append(("", " " * gap))
                left.append(("class:muted", right_txt))
            return left

        item = _selected_item()
        pairs: list[tuple[str, str]] = [("/", "search"), ("j/k", "move"), ("1-4/tab", "tabs")]
        if item and item.kind == "ingredient":
            pairs.append(("c", "copy yaml"))
            ing = state_box[0].catalog["ingredients"].get(item.key)
            if ing and len(ing["forms"]) > 1:
                pairs.append(("f", "form"))
        elif item and item.kind == "missing":
            pairs.append(("c", "copy path"))
        if _is_searching():
            pairs.append(("esc", "clear"))
        pairs.extend([("v", "sync"), ("q", "quit")])

        tokens: list[tuple[str, str]] = [("", "  ")]
        for idx, (k, desc) in enumerate(pairs):
            if idx > 0:
                tokens.append(("class:muted", " · "))
            tokens.append(("class:key", k))
            tokens.append(("class:legend", f" {desc}"))

        if toast_msg:
            toast_txt = f"  {toast_msg}  "
            used = sum(cell_len(t) for _, t in tokens)
            gap = cols - used - cell_len(toast_txt)
            if gap >= 1:
                tokens.append(("", " " * gap))
                tokens.append((toast_style, toast_txt))
        return tokens

    # ---- Key Bindings ----
    kb = KeyBindings()

    @kb.add("c-c")
    @kb.add("c-d")
    def _hard_quit(event) -> None:
        event.app.exit()

    @kb.add("up")
    @kb.add("c-p")
    def _up(event) -> None:
        _move_cursor(-1)

    @kb.add("down")
    @kb.add("c-n")
    def _down(event) -> None:
        _move_cursor(1)

    @kb.add("escape")
    def _escape(event) -> None:
        nonlocal search_mode, search_query, search_idx, toast_msg
        toast_msg = ""
        if search_mode or search_query:
            search_mode = False
            search_query = ""
            search_idx = 0
            search_cache[0] = (None, [])

    @kb.add("enter")
    def _enter(event) -> None:
        nonlocal search_mode
        if search_mode:
            search_mode = False

    @kb.add("backspace")
    def _backspace(event) -> None:
        nonlocal search_query, search_idx
        if search_mode and search_query:
            search_query = search_query[:-1]
            search_idx = 0

    @kb.add("c-u")
    def _clear_or_scroll_up(event) -> None:
        nonlocal search_query, search_idx, preview_scroll
        if search_mode:
            search_query = ""
            search_idx = 0
        else:
            preview_scroll = max(0, preview_scroll - 5)

    @kb.add("c-w")
    def _del_word(event) -> None:
        nonlocal search_query, search_idx
        if search_mode and search_query:
            trimmed = search_query.rstrip()
            cut = trimmed.rfind(" ")
            search_query = "" if cut == -1 else trimmed[: cut + 1]
            search_idx = 0

    @kb.add("tab")
    def _next_tab(event) -> None:
        nonlocal active_tab, search_mode, search_query, preview_scroll, toast_msg
        search_mode = False
        search_query = ""
        active_tab = (active_tab + 1) % len(TAB_NAMES)
        preview_scroll = 0
        toast_msg = ""

    @kb.add("s-tab")
    def _prev_tab(event) -> None:
        nonlocal active_tab, search_mode, search_query, preview_scroll, toast_msg
        search_mode = False
        search_query = ""
        active_tab = (active_tab - 1) % len(TAB_NAMES)
        preview_scroll = 0
        toast_msg = ""

    @kb.add("pagedown")
    def _pgdn(event) -> None:
        nonlocal preview_scroll
        preview_scroll += 5

    @kb.add("pageup")
    def _pgup(event) -> None:
        nonlocal preview_scroll
        preview_scroll = max(0, preview_scroll - 5)

    @kb.add("<any>")
    def _handle_char(event) -> None:
        nonlocal active_tab, search_mode, search_query, search_idx, preview_scroll, toast_msg, toast_style
        ch = event.data
        if not ch or len(ch) != 1:
            return

        if search_mode:
            if ch.isprintable():
                search_query += ch
                search_idx = 0
            return

        if ch == "/":
            search_mode = True
            toast_msg = ""
            return
        if ch == "q":
            event.app.exit()
            return
        if ch == "j":
            _move_cursor(1)
            return
        if ch == "k":
            _move_cursor(-1)
            return
        if ch in ("J", "]"):
            preview_scroll += 3
            return
        if ch in ("K", "["):
            preview_scroll = max(0, preview_scroll - 3)
            return
        if ch in ("1", "2", "3", "4"):
            search_query = ""
            active_tab = int(ch) - 1
            preview_scroll = 0
            toast_msg = ""
            return
        if ch == "f":
            item = _selected_item()
            if item and item.kind == "ingredient" and item.key in state_box[0].catalog["ingredients"]:
                ing = state_box[0].catalog["ingredients"][item.key]
                forms = list(ing["forms"].keys())
                if len(forms) > 1:
                    cur_f = selected_forms.get(item.key, ing["default_form"])
                    nxt_f = forms[(forms.index(cur_f) + 1) % len(forms)] if cur_f in forms else forms[0]
                    selected_forms[item.key] = nxt_f
                    toast_msg = f"form: {nxt_f}"
                    toast_style = "class:muted"
            return
        if ch == "c":
            item = _selected_item()
            if item and item.kind == "ingredient" and item.key in state_box[0].catalog["ingredients"]:
                ing = state_box[0].catalog["ingredients"][item.key]
                form = selected_forms.get(item.key, ing["default_form"])
                snippet = _yaml_snippet_for_ingredient(item.key, ing, form=form)
                tool = _copy_to_clipboard(snippet)
                if tool:
                    toast_msg = f"✓ copied {item.key}/{form} YAML"
                    toast_style = "class:ok"
                else:
                    toast_msg = "no clipboard tool found"
                    toast_style = "class:warn"
            elif item and item.kind == "missing" and item.payload:
                m_kind, m_name, m_form, _ = item.payload
                path_str = (
                    f"kitchen/ingredients/images/tools/{m_name}.png"
                    if m_kind == "tool"
                    else f"kitchen/ingredients/images/{m_name}/{m_form}.png"
                )
                tool = _copy_to_clipboard(path_str)
                if tool:
                    toast_msg = f"✓ copied {path_str}"
                    toast_style = "class:ok"
                else:
                    toast_msg = "no clipboard tool found"
                    toast_style = "class:warn"
            return
        if ch == "r":
            _reload_state("✓ reloaded from disk")
            return
        if ch == "v":
            _reload_state()
            st = state_box[0]
            bad = [r for r in st.recipes.values() if not r.valid]
            if bad:
                toast_msg = f"✗ {_plural(len(bad), 'invalid recipe')} (export skipped)"
                toast_style = "class:err"
            elif st.catalog_js_fresh and st.ingredients_md_fresh:
                toast_msg = f"✓ all {len(st.recipes)} recipes valid · exports synced"
                toast_style = "class:ok"
            else:
                export_catalog(catalog=st.catalog)
                export_markdown(catalog=st.catalog)
                _reload_state(f"✓ all {len(st.recipes)} recipes valid · exported")
            return

    tui_style = PTStyle.from_dict({
        "title": "bold #c55c00",
        "urdu": "#d97706",
        "section": "bold #c55c00",
        "tab": "#8b949e",
        "tab.active": "bg:#c55c00 #ffffff bold",
        "pointer": "bold #c55c00",
        "pointer.selected": "bg:#2a211b bold #ff9f43",
        "row.selected": "bg:#2a211b",
        "label": "",
        "label.selected": "bg:#2a211b bold #ffffff",
        "tag.selected": "bg:#2a211b #d97706",
        "selected": "bold #ff9f43",
        "meta": "#8b949e",
        "code": "#e6edf3",
        "ok": "#3fb950 bold",
        "warn": "#d29922",
        "err": "#f85149 bold",
        "muted": "#6e7681",
        "rule": "#3b424c",
        "key": "bold #d97706",
        "legend": "#9aa4b2",
        "cursor": "bg:#c55c00 #ffffff",
    })

    layout = Layout(
        HSplit([
            Window(FormattedTextControl(render_header), height=1),
            Window(FormattedTextControl(render_h_rule), height=1),
            VSplit([
                Window(FormattedTextControl(render_left_pane), width=lambda: Dimension.exact(_left_w())),
                Window(char="│", width=1, style="class:rule"),
                Window(FormattedTextControl(render_right_pane)),
            ]),
            Window(FormattedTextControl(render_h_rule), height=1),
            Window(FormattedTextControl(render_footer), height=1),
        ])
    )

    app = Application(
        layout=layout,
        key_bindings=kb,
        style=tui_style,
        full_screen=True,
    )
    app.ttimeoutlen = 0.05
    app.run()


# -------------------------------------------------------------------------
# JSON Serialization Helpers
# -------------------------------------------------------------------------
def _recipe_to_json(r: RecipeStatus) -> dict:
    return {
        "slug": r.slug,
        "title": r.title,
        "subtitle": r.subtitle,
        "category": r.category,
        "registered": r.registered,
        "isTest": r.is_test,
        "valid": r.valid,
        "validationErrors": r.validation_errors,
        "ingredientCount": r.ingredient_count,
        "footnoteCount": r.footnote_count,
        "totalSteps": r.total_steps,
        "structuredSteps": r.structured_steps,
        "pngsReady": r.pngs_ready,
        "floatingReady": r.floating_ready,
        "readyIngredientPngs": r.ready_ingredient_pngs,
        "missingIngredientPngs": r.missing_ingredient_pngs,
        "missingToolPngs": r.missing_tool_pngs,
    }


def main() -> None:
    """Open the full-screen Kitchen TUI when run with no args, or run a tyro subcommand."""
    if len(sys.argv) == 1:
        if not (sys.stdin.isatty() and sys.stdout.isatty()):
            render_status(load_kitchen_state())
            return
        run_tui()
        return

    global tyro
    import tyro

    @dataclass
    class StatusCmd:
        """Show the Kitchen status overview (recipe PNG readiness, exports, top missing PNGs)."""

        json_output: tyro.conf.FlagCreatePairsOff[bool] = False
        """Emit machine-readable JSON instead of Rich tables."""

    @dataclass
    class RecipesCmd:
        """List all recipes with ingredient PNG readiness and validation status."""

        query: tyro.conf.Positional[str] = ""
        """Optional substring filter across slug, title, subtitle, and category."""

        json_output: tyro.conf.FlagCreatePairsOff[bool] = False
        """Emit machine-readable JSON."""

    @dataclass
    class IngredientsCmd:
        """List ingredients, tools, or units with PNG status."""

        query: tyro.conf.Positional[str] = ""
        """Optional case-insensitive filter across keys, names, and form names."""

        section: Literal["ingredients", "tools", "units", "all"] = "ingredients"
        """Catalog section(s) to display."""

        ready_only: tyro.conf.FlagCreatePairsOff[bool] = False
        """Only show entries with at least one existing PNG."""

        missing_only: tyro.conf.FlagCreatePairsOff[bool] = False
        """Only show entries missing at least one PNG."""

        json_output: tyro.conf.FlagCreatePairsOff[bool] = False
        """Emit machine-readable JSON."""

    @dataclass
    class MissingCmd:
        """Show missing PNG backlog ranked by how many recipes reference each asset."""

        recipe: str = ""
        """Filter missing PNGs to a single recipe slug."""

        all: tyro.conf.FlagCreatePairsOff[bool] = False
        """Include catalog entries not yet used by any recipe."""

        json_output: tyro.conf.FlagCreatePairsOff[bool] = False
        """Emit machine-readable JSON."""

    @dataclass
    class ShowCmd:
        """Inspect one or more recipes, ingredients, tools, units, or drafts.

        Prefix with recipe:, ingredient:, tool:, unit:, or draft: to disambiguate collisions (e.g. unit:cloves).
        """

        keys: tyro.conf.Positional[tuple[str, ...]]
        """One or more slugs or catalog keys (e.g. yellowdaal garlic unit:cloves)."""

        form: str = ""
        """Specific ingredient form to highlight/copy in the YAML snippet."""

        copy: tyro.conf.FlagCreatePairsOff[bool] = False
        """Copy the ingredient YAML snippet to the system clipboard."""

        json_output: tyro.conf.FlagCreatePairsOff[bool] = False
        """Emit machine-readable JSON."""

    @dataclass
    class ValidateCmd:
        """Run strict schema and step-budget validation on all recipes or a single target."""

        target: tyro.conf.Positional[str] = ""
        """Optional recipe slug or path to a .js/.yaml recipe file."""

        json_output: tyro.conf.FlagCreatePairsOff[bool] = False
        """Emit machine-readable JSON."""

    @dataclass
    class ExportCmd:
        """Regenerate catalog.js and INGREDIENTS.md from ingredients.py."""

    cmd = tyro.extras.subcommand_cli_from_dict(
        {
            "status": StatusCmd,
            "recipes": RecipesCmd,
            "ingredients": IngredientsCmd,
            "missing": MissingCmd,
            "show": ShowCmd,
            "validate": ValidateCmd,
            "export": ExportCmd,
        },
        description="The Kitchen catalog CLI. Run with no args for the inline menu, or pass a subcommand.",
    )

    if isinstance(cmd, ExportCmd):
        run_export()
        return

    state = load_kitchen_state()

    if isinstance(cmd, StatusCmd):
        if cmd.json_output:
            prod = _prod_recipes(state)
            closest = _closest_recipe_to_ready(state)
            payload = {
                "recipes": [_recipe_to_json(r) for r in state.recipes.values()],
                "productionReadyCount": sum(1 for r in prod if r.pngs_ready),
                "productionTotalCount": len(prod),
                "closestToReady": closest.slug if closest else None,
                "draftFolders": sorted(state.draft_folders),
                "exports": {
                    "catalogJsFresh": state.catalog_js_fresh,
                    "ingredientsMdFresh": state.ingredients_md_fresh,
                },
            }
            print(json.dumps(payload, ensure_ascii=False, indent=2))
        else:
            render_status(state)

    elif isinstance(cmd, RecipesCmd):
        if cmd.json_output:
            items = [
                _recipe_to_json(r)
                for r in state.recipes.values()
                if _matches_query(cmd.query, r.slug, r.title, r.subtitle, r.category)
            ]
            print(json.dumps(items, ensure_ascii=False, indent=2))
        else:
            render_recipes_table(state, query=cmd.query)

    elif isinstance(cmd, IngredientsCmd):
        if cmd.json_output:
            out: dict = {}
            if cmd.section in ("ingredients", "all"):
                out["ingredients"] = {
                    k: v
                    for k, v in state.catalog["ingredients"].items()
                    if _matches_query(cmd.query, k, v["en"], v["ur"], *v["forms"].keys())
                    and (not cmd.ready_only or any(p in state.existing_assets for p in v["forms"].values()))
                    and (not cmd.missing_only or any(p not in state.existing_assets for p in v["forms"].values()))
                }
            if cmd.section in ("tools", "all"):
                out["tools"] = {
                    k: v
                    for k, v in state.catalog["tools"].items()
                    if _matches_query(cmd.query, k, v["en"], v["ur"])
                    and (not cmd.ready_only or (bool(v["image"]) and v["image"] in state.existing_assets))
                    and (not cmd.missing_only or (bool(v["image"]) and v["image"] not in state.existing_assets))
                }
            if cmd.section in ("units", "all"):
                out["units"] = {
                    k: v
                    for k, v in state.catalog["units"].items()
                    if _matches_query(cmd.query, k, v["en"], v["ur"])
                }
            print(json.dumps(out, ensure_ascii=False, indent=2))
        else:
            if cmd.section in ("ingredients", "all"):
                render_ingredients_table(state, query=cmd.query, ready_only=cmd.ready_only, missing_only=cmd.missing_only)
            if cmd.section in ("tools", "all"):
                render_tools_table(state, query=cmd.query, ready_only=cmd.ready_only, missing_only=cmd.missing_only)
            if cmd.section in ("units", "all"):
                render_units_table(state, query=cmd.query)

    elif isinstance(cmd, MissingCmd):
        if cmd.json_output:
            if cmd.recipe:
                if cmd.recipe not in state.recipes:
                    err_console.print(f'[yellow]Unknown recipe "{cmd.recipe}".[/yellow]')
                    sys.exit(1)
                r = state.recipes[cmd.recipe]
                rows = [
                    {"path": f"kitchen/ingredients/images/{lbl}.png", "kind": "ingredient", "recipes": [cmd.recipe]}
                    for lbl in r.missing_ingredient_pngs
                ] + [
                    {"path": f"kitchen/ingredients/images/tools/{tk}.png", "kind": "tool", "recipes": [cmd.recipe]}
                    for tk in r.missing_tool_pngs
                ]
            else:
                src = state.missing_art_impact if cmd.all else [r for r in state.missing_art_impact if r[3]]
                rows = [
                    {
                        "path": (
                            f"kitchen/ingredients/images/tools/{name}.png"
                            if kind == "tool"
                            else f"kitchen/ingredients/images/{name}/{form}.png"
                        ),
                        "kind": kind,
                        "recipes": slugs,
                    }
                    for kind, name, form, slugs in src
                ]
            print(json.dumps(rows, ensure_ascii=False, indent=2))
        else:
            render_missing_art(state, include_unused=cmd.all, recipe_slug=cmd.recipe)

    elif isinstance(cmd, ShowCmd):
        all_keys = sorted(
            set(state.recipes)
            | set(state.catalog["ingredients"])
            | set(state.catalog["tools"])
            | set(state.catalog["units"])
            | set(state.draft_folders)
        )
        json_results = []
        any_missing = False
        for raw_key in cmd.keys:
            if cmd.json_output:
                k = raw_key.strip()
                kind_hint = ""
                if ":" in k and k.split(":", 1)[0] in ("recipe", "ingredient", "tool", "unit", "draft"):
                    kind_hint, k = k.split(":", 1)
                if kind_hint in ("", "recipe") and k in state.recipes:
                    json_results.append({"kind": "recipe", **_recipe_to_json(state.recipes[k])})
                elif kind_hint in ("", "ingredient") and k in state.catalog["ingredients"]:
                    json_results.append({"kind": "ingredient", **state.catalog["ingredients"][k]})
                elif kind_hint in ("", "tool") and k in state.catalog["tools"]:
                    json_results.append({"kind": "tool", **state.catalog["tools"][k]})
                elif kind_hint in ("", "unit") and k in state.catalog["units"]:
                    json_results.append({"kind": "unit", **state.catalog["units"][k]})
                elif kind_hint in ("", "draft") and k in state.draft_folders:
                    d = state.draft_folders[k]
                    json_results.append({"kind": "draft", "slug": d.slug, "assetFiles": d.asset_files})
                else:
                    any_missing = True
                    close = get_close_matches(k, all_keys, n=5, cutoff=0.4)
                    hint = f" Did you mean: {', '.join(close)}?" if close else ""
                    err_console.print(f'[yellow]Unknown key "{raw_key}".[/yellow]{hint}')
            else:
                kind, resolved = render_detail(state, raw_key, form=cmd.form or None)
                if not kind:
                    any_missing = True
                    close = get_close_matches(raw_key, all_keys, n=5, cutoff=0.4)
                    hint = f" Did you mean: {', '.join(close)}?" if close else ""
                    err_console.print(f'[yellow]Unknown key "{raw_key}".[/yellow]{hint}')
                elif cmd.copy and kind == "ingredient" and resolved:
                    ing = state.catalog["ingredients"][resolved]
                    chosen_form = cmd.form if (cmd.form and cmd.form in ing["forms"]) else ing["default_form"]
                    snippet = _yaml_snippet_for_ingredient(resolved, ing, form=chosen_form)
                    tool = _copy_to_clipboard(snippet)
                    if tool:
                        console.print(f"  [green]✓[/green] Copied [bold]{resolved}/{chosen_form}[/bold] YAML via {tool}.\n")
                    else:
                        err_console.print("  [yellow]No clipboard tool found (pbcopy/wl-copy/xclip).[/yellow]\n")
        if cmd.json_output and json_results:
            print(json.dumps(json_results[0] if len(cmd.keys) == 1 else json_results, ensure_ascii=False, indent=2))
        if any_missing:
            sys.exit(1)

    elif isinstance(cmd, ValidateCmd):
        if cmd.json_output:
            ok, payload = run_validate(state, target=cmd.target)
            print(json.dumps(payload, ensure_ascii=False, indent=2))
            if not ok:
                sys.exit(1)
        else:
            if not print_validation_results(state, target=cmd.target):
                sys.exit(1)


if __name__ == "__main__":
    main()
