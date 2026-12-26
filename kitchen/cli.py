#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = [
#   "tyro>=0.9",
#   "rich>=13.0",
#   "prompt-toolkit>=3.0",
# ]
# ///
"""Full-screen Kitchen TUI (Neovim-style `/` fuzzy search) & catalog/status CLI."""

from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass, field
from difflib import get_close_matches
import json
from pathlib import Path
import shutil
import subprocess
import sys
from typing import Literal

from rich.cells import cell_len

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

_ENTITY_KINDS = ("recipe", "ingredient", "tool", "unit", "draft")

# Loads config.js and validates every recipe.js against the live stdin catalog via validate.js.
_NODE_SNAPSHOT_SCRIPT = r"""
const fs = require('fs'), path = require('path'), vm = require('vm');
const repoRoot = process.argv[1];
const recipesDir = path.join(repoRoot, 'kitchen', 'recipes');
const { loadYamlParser, loadRecipeFile, validateRecipe } = require(path.join(recipesDir, 'validate.js'));
const catalog = JSON.parse(fs.readFileSync(0, 'utf8'));
const jsyaml = loadYamlParser();

const cfgCtx = {};
vm.createContext(cfgCtx);
vm.runInContext(fs.readFileSync(path.join(repoRoot, 'config.js'), 'utf8') + '\nthis.__K__ = KITCHEN_CONFIG;', cfgCtx);
const regBySlug = {};
for (const entry of (cfgCtx.__K__ && cfgCtx.__K__.recipes) || []) {
    const m = String(entry.url || '').match(/^recipes\/([^/]+)\/?$/);
    if (m) regBySlug[m[1]] = entry;
}

const recipes = [], draftFolders = [];
for (const d of fs.readdirSync(recipesDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!d.isDirectory() || d.name === 'css' || d.name === 'js') continue;
    const slug = d.name, rPath = path.join(recipesDir, slug, 'recipe.js');
    if (!fs.existsSync(rPath)) {
        const aDir = path.join(recipesDir, slug, 'assets');
        const assetFiles = fs.existsSync(aDir) ? fs.readdirSync(aDir).filter(f => !f.startsWith('.')).sort() : [];
        draftFolders.push({ slug, assetFiles });
        continue;
    }
    let data = null, errors = [];
    try {
        data = loadRecipeFile(rPath, jsyaml);
        errors = validateRecipe(data, catalog, slug);
    } catch (err) {
        errors = [`Parse error: ${err && err.message ? err.message : err}`];
    }
    recipes.push({ slug, registered: regBySlug[slug] || null, validationErrors: errors, data });
}
process.stdout.write(JSON.stringify({ recipes, draftFolders }));
"""

_NODE_SINGLE_VALIDATE = (
    "const fs=require('fs'),path=require('path');"
    "const {loadRecipeFile,validateRecipe}=require(path.join(process.argv[1],'kitchen','recipes','validate.js'));"
    "const cat=JSON.parse(fs.readFileSync(0,'utf8'));"
    "let errs=[];"
    "try{errs=validateRecipe(loadRecipeFile(process.argv[2]),cat,process.argv[3]);}"
    "catch(e){errs=['Parse error: '+(e&&e.message?e.message:String(e))];}"
    "process.stdout.write(JSON.stringify({errors:errs}));"
)


# -------------------------------------------------------------------------
# Utilities & Data Models
# -------------------------------------------------------------------------
def _bidi(text: str) -> str:
    return f"\u2068{text}\u2069" if text else ""


def _plural(count: int, singular: str, plural: str | None = None) -> str:
    return f"{count} {singular if count == 1 else (plural or singular + 's')}"


def _repo_rel_asset(rel_path: str) -> str:
    if not rel_path:
        return "—"
    return "kitchen/" + rel_path.removeprefix("../../") if rel_path.startswith("../../ingredients/") else rel_path


def _asset_target_path(kind: str, name: str, form: str = "") -> str:
    if kind == "tool":
        return f"kitchen/ingredients/images/tools/{name}.png"
    return f"kitchen/ingredients/images/{name}/{form}.png"


def _step_image_exists(slug: str, img_path: str | None) -> bool | None:
    if not img_path:
        return None
    if img_path.startswith(("http://", "https://", "data:")):
        return True
    return (RECIPES_DIR / slug / img_path).resolve().is_file()


def _cell_truncate(text: str, max_cells: int) -> str:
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


def _cell_truncate_path(text: str, max_cells: int) -> str:
    """Left-truncate file paths so the distinguishing filename/form stays readable."""
    if max_cells <= 0:
        return ""
    if cell_len(text) <= max_cells:
        return text
    if max_cells == 1:
        return "…"
    out: list[str] = []
    used = 0
    for ch in reversed(text):
        w = cell_len(ch)
        if used + w > max_cells - 1:
            break
        out.append(ch)
        used += w
    return "…" + "".join(reversed(out))


def _cell_pad(text: str, target_cells: int) -> str:
    clipped = _cell_truncate(text, target_cells)
    return clipped + (" " * max(0, target_cells - cell_len(clipped)))


def _fuzzy_score(query: str, text: str) -> int | None:
    q = query.lower().strip()
    if not q:
        return 0
    t = text.lower()
    if q in t:
        return t.index(q)
    pos = gaps = 0
    for ch in q:
        found = t.find(ch, pos)
        if found == -1:
            return None
        gaps += found - pos
        pos = found + 1
    return 100 + gaps


def _matches_query(query: str, *fields: str) -> bool:
    if not query:
        return True
    needle = query.lower()
    return any(needle in (f or "").lower() for f in fields)


def _copy_to_clipboard(text: str) -> str | None:
    for cmd in (["pbcopy"], ["wl-copy"], ["xclip", "-selection", "clipboard"]):
        exe = shutil.which(cmd[0])
        if exe:
            try:
                subprocess.run([exe, *cmd[1:]], input=text, text=True, check=True, timeout=3)
                return cmd[0]
            except (OSError, subprocess.SubprocessError):
                continue
    return None


def _yaml_snippet(key: str, ing: dict, form: str | None = None) -> str:
    chosen = form or ing["default_form"]
    if key in ("ground_beef", "veal_lamb"):
        amount, unit = 500, "g"
    elif key == "garlic" and chosen != "paste":
        amount, unit = 4, "cloves"
    elif key in ("onion", "tomato", "potato"):
        amount, unit = 1, "medium"
    elif key == "ginger" and chosen != "paste":
        amount, unit = 1, "piece"
    elif key == "coconut_milk":
        amount, unit = '"1/2"', "can"
    elif key == "salt":
        amount, unit = "to taste", None
    elif chosen in ("dry", "cooked", "plain", "frozen"):
        amount, unit = 1, "cup"
    elif chosen in ("powder", "paste", "melted", "granulated"):
        amount, unit = 1, "tsp"
    elif chosen == "liquid":
        amount, unit = 1, "tbsp"
    else:
        amount, unit = 1, None

    lines = [f"# forms: {' | '.join(ing['forms'])}", f"- name: {key}", f"  form: {chosen}", f"  amount: {amount}"]
    if unit:
        lines.append(f"  unit: {unit}")
    return "\n".join(lines)


@dataclass
class StepSummary:
    index: int
    title: str
    structured: bool
    tools: list[str]
    image_exists: bool | None


@dataclass
class RecipeStatus:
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
        return self.total_unique_ingredients > 0 and self.total_missing_pngs == 0

    @property
    def floating_ready(self) -> bool:
        return self.total_steps > 0 and self.structured_steps == self.total_steps and self.pngs_ready


@dataclass
class KitchenState:
    catalog: dict
    existing_assets: set[str]
    recipes: dict[str, RecipeStatus]
    draft_folders: dict[str, list[str]]
    ingredient_usage: dict[str, list[tuple[str, str]]]
    ingredient_test_usage: dict[str, list[tuple[str, str]]]
    tool_usage: dict[str, list[str]]
    unit_usage: Counter
    missing_art_impact: list[tuple[str, str, str, list[str]]]
    catalog_js_fresh: bool
    ingredients_md_fresh: bool

    @property
    def prod_recipes(self) -> list[RecipeStatus]:
        return [r for r in self.recipes.values() if not r.is_test]

    @property
    def closest_to_ready(self) -> RecipeStatus | None:
        incomplete = [r for r in self.prod_recipes if not r.pngs_ready and r.total_unique_ingredients > 0]
        return min(incomplete, key=lambda r: (r.total_missing_pngs, r.slug)) if incomplete else None


def load_kitchen_state() -> KitchenState:
    """Load live Python catalog and Node-validated recipe snapshot (zero split-brain)."""
    catalog = build_catalog()
    existing = set(catalog["existingAssets"])

    proc = subprocess.run(
        ["node", "-e", _NODE_SNAPSHOT_SCRIPT, str(REPO_ROOT)],
        input=json.dumps(catalog),
        capture_output=True,
        text=True,
        check=True,
        timeout=10,
    )
    snap = json.loads(proc.stdout)

    recipes: dict[str, RecipeStatus] = {}
    ing_usage: dict[str, list[tuple[str, str]]] = defaultdict(list)
    ing_test_usage: dict[str, list[tuple[str, str]]] = defaultdict(list)
    tool_usage: dict[str, list[str]] = defaultdict(list)
    unit_usage: Counter = Counter()
    missing_art: dict[tuple[str, str, str], set[str]] = defaultdict(set)

    for raw in snap["recipes"]:
        slug = raw["slug"]
        data = raw.get("data") or {}
        reg = raw.get("registered")
        is_test = bool(reg and reg.get("isTest"))
        steps = data.get("steps") or []

        ing_count = fn_count = structured_steps = 0
        ready_ings: set[str] = set()
        missing_ings: set[str] = set()
        missing_tools: set[str] = set()
        seen_ing_forms: set[tuple[str, str]] = set()
        seen_tools: set[str] = set()
        step_summaries: list[StepSummary] = []

        def _track_ing(item: dict, *, from_top_level: bool) -> None:
            nonlocal ing_count, fn_count
            name = str(item.get("name") or "").strip()
            ing_def = catalog["ingredients"].get(name)
            form = str(item.get("form") or (ing_def["default_form"] if ing_def else "whole")).strip()
            if from_top_level:
                ing_count += 1
                if isinstance(item.get("note"), str) and item["note"].strip():
                    fn_count += 1
                unit = str(item.get("unit") or "").strip()
                if unit and not is_test:
                    unit_usage[unit] += 1
                if name and (name, form) not in seen_ing_forms:
                    seen_ing_forms.add((name, form))
                    (ing_test_usage if is_test else ing_usage)[name].append((slug, form))
            if ing_def:
                rel = ing_def["forms"].get(form, "")
                if rel and rel in existing:
                    ready_ings.add(f"{name}/{form}")
                else:
                    missing_ings.add(f"{name}/{form}")
                    if not is_test:
                        missing_art[("ingredient", name, form)].add(slug)

        for sec in data.get("ingredients") or []:
            if isinstance(sec, dict):
                for item in sec.get("items") or []:
                    if isinstance(item, dict):
                        _track_ing(item, from_top_level=True)

        for idx, sec in enumerate(steps, start=1):
            if not isinstance(sec, dict):
                step_summaries.append(StepSummary(idx, f"Step {idx}", False, [], None))
                continue
            s_ings = [i for i in (sec.get("ingredients") or []) if isinstance(i, dict)]
            s_tools = [t for t in (sec.get("tools") or []) if isinstance(t, str)]
            is_struct = bool(s_ings or s_tools)
            if is_struct:
                structured_steps += 1
            step_summaries.append(
                StepSummary(
                    idx,
                    str(sec.get("section") or sec.get("title") or f"Step {idx}"),
                    is_struct,
                    s_tools,
                    _step_image_exists(slug, str(sec.get("image") or "")),
                )
            )
            for item in s_ings:
                _track_ing(item, from_top_level=False)
            for tk in s_tools:
                if tk not in seen_tools:
                    seen_tools.add(tk)
                    if not is_test:
                        tool_usage[tk].append(slug)
                t_def = catalog["tools"].get(tk)
                # Empty Tool.image marks optional art (e.g. bowl), never a missing PNG.
                if t_def and t_def.get("image") and t_def["image"] not in existing:
                    missing_tools.add(tk)
                    if not is_test:
                        missing_art[("tool", tk, "vessel")].add(slug)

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
        for form, rel in ing["forms"].items():
            if not rel or rel not in existing:
                missing_art.setdefault(("ingredient", key, form), set())
    for key, tool in catalog["tools"].items():
        if tool.get("image") and tool["image"] not in existing:
            missing_art.setdefault(("tool", key, "vessel"), set())

    missing_impact = sorted(
        [(k, n, f, sorted(slugs)) for (k, n, f), slugs in missing_art.items()],
        key=lambda row: (-len(row[3]), row[0], row[1], row[2]),
    )

    js_path = INGREDIENTS_DIR / "catalog.js"
    js_fresh = False
    if js_path.is_file() and "const INGREDIENT_CATALOG =" in (raw_js := js_path.read_text(encoding="utf-8")):
        try:
            js_fresh = json.loads(raw_js.split("const INGREDIENT_CATALOG =", 1)[1].strip().rstrip(";")) == catalog
        except json.JSONDecodeError:
            js_fresh = False

    md_path = INGREDIENTS_DIR / "INGREDIENTS.md"
    md_fresh = md_path.is_file() and md_path.read_text(encoding="utf-8") == render_ingredients_markdown(catalog)

    return KitchenState(
        catalog=catalog,
        existing_assets=existing,
        recipes=recipes,
        draft_folders={d["slug"]: d.get("assetFiles") or [] for d in snap["draftFolders"]},
        ingredient_usage=dict(ing_usage),
        ingredient_test_usage=dict(ing_test_usage),
        tool_usage=dict(tool_usage),
        unit_usage=unit_usage,
        missing_art_impact=missing_impact,
        catalog_js_fresh=js_fresh,
        ingredients_md_fresh=md_fresh,
    )


def _resolve_entity(state: KitchenState, raw_key: str) -> tuple[str | None, str, list[str]]:
    """Resolve optional `kind:key` or unprefixed key. Returns (kind, clean_key, all_unprefixed_hits)."""
    key = raw_key.strip()
    hint = ""
    if ":" in key and key.split(":", 1)[0] in _ENTITY_KINDS:
        hint, key = key.split(":", 1)

    lookup = [
        ("recipe", state.recipes),
        ("ingredient", state.catalog["ingredients"]),
        ("tool", state.catalog["tools"]),
        ("unit", state.catalog["units"]),
        ("draft", state.draft_folders),
    ]
    hits = [f"{k}:{key}" for k, mapping in lookup if key in mapping] if not hint else []
    for kind, mapping in lookup:
        if hint in ("", kind) and key in mapping:
            return kind, key, hits
    return None, key, hits


def _missing_rows(state: KitchenState, *, recipe_slug: str = "", include_unused: bool = False) -> list[dict]:
    """Unified missing-PNG dataset shared by Rich tables and `--json-output`."""
    if recipe_slug:
        r = state.recipes[recipe_slug]
        return [
            {"path": _asset_target_path("ingredient", *lbl.split("/", 1)), "kind": "ingredient", "recipes": [recipe_slug]}
            for lbl in r.missing_ingredient_pngs
        ] + [
            {"path": _asset_target_path("tool", tk), "kind": "tool", "recipes": [recipe_slug]}
            for tk in r.missing_tool_pngs
        ]
    src = state.missing_art_impact if include_unused else [r for r in state.missing_art_impact if r[3]]
    return [{"path": _asset_target_path(k, n, f), "kind": k, "recipes": slugs} for k, n, f, slugs in src]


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


def run_validate(state: KitchenState, target: str = "") -> tuple[bool, dict]:
    if not target:
        res = {slug: {"valid": r.valid, "errors": r.validation_errors} for slug, r in state.recipes.items()}
        return all(r.valid for r in state.recipes.values()), res

    target_path = Path(target)
    if not target_path.exists():
        candidate = RECIPES_DIR / target / "recipe.js"
        if not candidate.is_file():
            return False, {"target": target, "valid": False, "errors": [f"Target not found: {target}"]}
        target_path = candidate

    try:
        proc = subprocess.run(
            ["node", "-e", _NODE_SINGLE_VALIDATE, str(REPO_ROOT), str(target_path.resolve()), target],
            input=json.dumps(state.catalog),
            capture_output=True,
            text=True,
            check=True,
            timeout=10,
        )
        errs = json.loads(proc.stdout)["errors"]
    except (OSError, subprocess.SubprocessError, ValueError, KeyError) as exc:
        errs = [f"Validator subprocess error: {exc}"]
    return len(errs) == 0, {"target": target, "valid": len(errs) == 0, "errors": errs}


# -------------------------------------------------------------------------
# Non-Interactive Rich Renderers (lazy-imported so TUI startup stays fast)
# -------------------------------------------------------------------------
def _rich_kit():
    from rich import box
    from rich.console import Console
    from rich.padding import Padding
    from rich.rule import Rule
    from rich.syntax import Syntax
    from rich.table import Table
    from rich.text import Text

    return box, Console(), Console(stderr=True), Padding, Rule, Syntax, Table, Text


def _section_table(con, title: str, cols: list[tuple[str, dict]]):
    from rich import box
    from rich.rule import Rule
    from rich.table import Table

    con.print()
    con.print(Rule(f"[bold #c55c00]{title}[/bold #c55c00]", align="left", style="dim"))
    table = Table(box=box.SIMPLE_HEAD, pad_edge=False, header_style="dim bold")
    for name, kwargs in cols:
        table.add_column(name, **kwargs)
    return table


def render_recipes_table(state: KitchenState, query: str = "") -> None:
    _, con, _, _, _, _, _, Text = _rich_kit()
    table = _section_table(
        con,
        "recipes",
        [
            ("Slug", {"style": "bold", "no_wrap": True}),
            ("Title", {"no_wrap": True}),
            ("Steps", {"style": "dim", "no_wrap": True}),
            ("PNG Readiness", {"no_wrap": True}),
            ("Valid", {"no_wrap": True}),
        ],
    )
    shown = 0
    for slug, r in state.recipes.items():
        if not _matches_query(query, slug, r.title, r.subtitle, r.category):
            continue
        ready, total = len(r.ready_ingredient_pngs), r.total_unique_ingredients
        png_cell = (
            Text(f"● {ready}/{total} ready", style="green")
            if r.pngs_ready
            else Text(f"○ {ready}/{total} ({r.total_missing_pngs} missing)", style="yellow")
        )
        valid_cell = Text("✓", style="green") if r.valid else Text(f"✗ {len(r.validation_errors)}", style="bold red")
        title_cell = f"{r.title} [dim](test)[/dim]" if r.is_test else r.title
        table.add_row(slug, title_cell, f"{r.structured_steps}/{r.total_steps}", png_cell, valid_cell)
        shown += 1

    con.print(table)
    prod = state.prod_recipes
    prod_ready = sum(1 for r in prod if r.pngs_ready)
    test_n = len(state.recipes) - len(prod)
    con.print(
        f"[dim]{_plural(shown, 'recipe')} shown · {prod_ready}/{len(prod)} PNG-ready"
        f"{f' (+{test_n} test)' if test_n else ''} · {_plural(len(state.draft_folders), 'draft folder')}[/dim]\n"
    )


def render_status(state: KitchenState) -> None:
    _, con, _, Padding, _, _, Table, _ = _rich_kit()
    render_recipes_table(state)
    total_forms = sum(len(i["forms"]) for i in state.catalog["ingredients"].values())
    ready_forms = sum(
        1 for i in state.catalog["ingredients"].values() for p in i["forms"].values() if p in state.existing_assets
    )
    cfg_tools = [t for t in state.catalog["tools"].values() if t["image"]]
    ready_tools = sum(1 for t in cfg_tools if t["image"] in state.existing_assets)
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
        f"{_plural(len(state.catalog['tools']), 'tool')} ({ready_tools}/{len(cfg_tools)} art PNGs) · exports {exports_str}",
    )
    if closest := state.closest_to_ready:
        grid.add_row(
            "Closest",
            f"[bold]{closest.slug}[/bold] needs [yellow]{_plural(closest.total_missing_pngs, 'more PNG')}[/yellow] "
            "to be 100% PNG-ready",
        )
    if state.draft_folders:
        grid.add_row("Drafts", ", ".join(sorted(state.draft_folders)))
    if top := [row for row in state.missing_art_impact if row[3]][:6]:
        grid.add_row(
            "Top missing",
            ", ".join(
                f"[yellow]{n if k == 'tool' else f'{n}/{f}'}[/yellow]\u00a0[dim]({len(s)})[/dim]"
                for k, n, f, s in top
            ),
        )
    con.print(Padding(grid, (0, 0, 1, 2)))


def render_catalog_tables(
    state: KitchenState,
    *,
    section: str = "ingredients",
    query: str = "",
    ready_only: bool = False,
    missing_only: bool = False,
) -> None:
    _, con, _, _, _, _, _, Text = _rich_kit()
    if section in ("ingredients", "all"):
        show_urdu = con.width >= 105
        cols = [
            ("Key", {"style": "bold", "no_wrap": True}),
            ("English", {}),
            ("Use", {"justify": "right", "style": "dim", "no_wrap": True}),
            ("Forms", {"min_width": 24}),
        ]
        if show_urdu:
            cols.append(("Urdu", {"justify": "right", "no_wrap": True}))
        table = _section_table(con, "ingredients", cols)
        shown = total_f = ready_f = 0
        for key in sorted(state.catalog["ingredients"]):
            ing = state.catalog["ingredients"][key]
            forms = ing["forms"]
            if ready_only and not any(p in state.existing_assets for p in forms.values()):
                continue
            if missing_only and not any(p not in state.existing_assets for p in forms.values()):
                continue
            if not _matches_query(query, key, ing["en"], ing["ur"], *forms):
                continue
            f_text = Text()
            for idx, (f_name, rel) in enumerate(forms.items()):
                if idx:
                    f_text.append("  ")
                ok = rel in state.existing_assets
                lbl = f"{f_name}*" if f_name == ing["default_form"] else f_name
                f_text.append(f"{'●' if ok else '○'}\u00a0{lbl}", style="green" if ok else "dim yellow")
            used = len({s for s, _ in state.ingredient_usage.get(key, [])})
            row: list = [key, ing["en"], str(used) if used else "·", f_text]
            if show_urdu:
                row.append(_bidi(ing["ur"]))
            table.add_row(*row)
            shown += 1
            total_f += len(forms)
            ready_f += sum(1 for p in forms.values() if p in state.existing_assets)
        con.print(table)
        con.print(f"[dim]{_plural(shown, 'ingredient')} · {ready_f}/{total_f} forms ready · ● ready  ○ missing  * default[/dim]\n")

    if section in ("tools", "all"):
        table = _section_table(
            con,
            "tools",
            [
                ("Key", {"style": "bold", "no_wrap": True}),
                ("English", {"no_wrap": True}),
                ("PNG", {"no_wrap": True}),
                ("Urdu", {"justify": "right", "no_wrap": True}),
            ],
        )
        shown = 0
        for key in sorted(state.catalog["tools"]):
            tool = state.catalog["tools"][key]
            if not _matches_query(query, key, tool["en"], tool["ur"]):
                continue
            cfg = bool(tool["image"])
            ok = cfg and tool["image"] in state.existing_assets
            if (ready_only and not ok) or (missing_only and not (cfg and not ok)):
                continue
            st = Text("— optional", style="dim") if not cfg else Text("● ready" if ok else "○ missing", style="green" if ok else "dim yellow")
            table.add_row(key, tool["en"], st, _bidi(tool["ur"]))
            shown += 1
        con.print(table)
        con.print(f"[dim]{_plural(shown, 'tool')}[/dim]\n")

    if section in ("units", "all"):
        table = _section_table(
            con,
            "units",
            [
                ("Key", {"style": "bold", "no_wrap": True}),
                ("English", {"no_wrap": True}),
                ("Uses", {"justify": "right", "style": "dim", "no_wrap": True}),
                ("Urdu", {"justify": "right", "no_wrap": True}),
            ],
        )
        shown = 0
        for key, unit in state.catalog["units"].items():
            if not _matches_query(query, key, unit["en"], unit["ur"]):
                continue
            uses = state.unit_usage.get(key, 0)
            table.add_row(key, unit["en"], str(uses) if uses else "·", _bidi(unit["ur"]))
            shown += 1
        con.print(table)
        con.print(f"[dim]{_plural(shown, 'unit')}[/dim]\n")


def render_missing_art(state: KitchenState, *, include_unused: bool = False, recipe_slug: str = "") -> None:
    _, con, err_con, _, _, _, _, _ = _rich_kit()
    if recipe_slug and recipe_slug not in state.recipes:
        err_con.print(f'[yellow]Unknown recipe "{recipe_slug}".[/yellow]')
        return
    rows = _missing_rows(state, recipe_slug=recipe_slug, include_unused=include_unused)
    title = f"missing pngs · {recipe_slug}" if recipe_slug else "missing pngs"
    if recipe_slug and not rows:
        con.print(f"\n  [green]● {recipe_slug} has all required PNGs ready.[/green]\n")
        return

    cols = [("Image (under kitchen/ingredients/images/)", {"style": "yellow", "no_wrap": True})]
    if recipe_slug:
        cols.append(("Kind", {"style": "dim", "no_wrap": True}))
    else:
        cols.extend([("Recipes", {"justify": "right", "no_wrap": True}), ("Used By", {"style": "dim"})])
    table = _section_table(con, title, cols)
    if not recipe_slug and (closest := state.closest_to_ready):
        con.print(
            f"  [dim]Closest to 100%:[/dim] [bold]{closest.slug}[/bold] "
            f"[yellow]({_plural(closest.total_missing_pngs, 'PNG')} away)[/yellow]"
        )
    prefix = "kitchen/ingredients/images/"
    for row in rows:
        short_path = row["path"].removeprefix(prefix)
        if recipe_slug:
            table.add_row(short_path, row["kind"])
        else:
            table.add_row(short_path, str(len(row["recipes"])), ", ".join(row["recipes"]) or "unused")
    con.print(table)
    con.print(f"[dim]{_plural(len(rows), 'missing PNG')}[/dim]\n")


def render_detail(state: KitchenState, raw_key: str, *, form: str | None = None) -> tuple[str | None, str | None]:
    box, con, _, Padding, Rule, Syntax, Table, Text = _rich_kit()
    kind, key, hits = _resolve_entity(state, raw_key)
    if not kind:
        return None, None

    con.print()
    if kind == "recipe":
        r = state.recipes[key]
        con.print(Rule(f"[bold #c55c00]{r.title}[/bold #c55c00]" + (f"  [#b83b14]{_bidi(r.subtitle)}[/#b83b14]" if r.subtitle else ""), align="left", style="dim"))
        ready_n, total_n = len(r.ready_ingredient_pngs), r.total_unique_ingredients
        png_s = f"[green]● ready ({ready_n}/{total_n})[/green]" if r.pngs_ready else f"[yellow]○ {ready_n}/{total_n} ({_plural(r.total_missing_pngs, 'PNG')} missing)[/yellow]"
        stage_s = "[green]● floating stage ready[/green]" if r.floating_ready else f"[dim]classic sketch ({r.structured_steps}/{r.total_steps} structured)[/dim]"
        valid_s = "[green]✓ valid[/green]" if r.valid else f"[bold red]✗ {_plural(len(r.validation_errors), 'error')}[/bold red]"
        cat = f"{r.category} (test)" if r.is_test else (r.category if r.registered else "unregistered")

        meta = Table.grid(padding=(0, 2))
        meta.add_column(style="dim", no_wrap=True)
        meta.add_column()
        meta.add_row("Recipe", f"{r.slug}  ·  {cat}  ·  {valid_s}")
        meta.add_row("PNGs", f"{png_s}  ·  {stage_s}")
        meta.add_row("Content", f"{_plural(r.ingredient_count, 'ingredient')} ({_plural(r.footnote_count, 'footnote')}) · {_plural(r.total_steps, 'step')} · [dim]kitchen/recipes/{r.slug}/recipe.js[/dim]")
        con.print(Padding(meta, (0, 0, 1, 2)))

        if r.step_summaries:
            st_tbl = Table(box=box.SIMPLE_HEAD, pad_edge=False, header_style="dim bold")
            for col, kw in [("#", {"style": "dim", "no_wrap": True}), ("Step", {}), ("Struct", {"no_wrap": True}), ("Tools", {"style": "dim"}), ("Sketch", {"no_wrap": True})]:
                st_tbl.add_column(col, **kw)
            for st in r.step_summaries:
                sk = Text("✓", style="green") if st.image_exists is True else (Text("✗ missing", style="red") if st.image_exists is False else Text("hero", style="dim"))
                st_tbl.add_row(f"{st.index:02d}", st.title, Text("✓", style="green") if st.structured else Text("○", style="dim"), ", ".join(st.tools) or "—", sk)
            con.print(Padding(st_tbl, (0, 0, 1, 2)))
        if r.ready_ingredient_pngs:
            con.print(f"  [green]● Ready PNGs[/green] [dim]({len(r.ready_ingredient_pngs)})[/dim]")
            con.print(Padding(Text(", ".join(r.ready_ingredient_pngs), style="dim"), (0, 0, 1, 4)))
        if r.missing_ingredient_pngs or r.missing_tool_pngs:
            miss = list(r.missing_ingredient_pngs) + [f"tool:{t}" for t in r.missing_tool_pngs]
            con.print(f"  [yellow]○ Missing PNGs[/yellow] [dim]({len(miss)})[/dim]")
            con.print(Padding(Text(", ".join(miss)), (0, 0, 1, 4)))
        for err in r.validation_errors:
            con.print(Padding(Text(f"• {err}", style="red"), (0, 0, 0, 4)))

    elif kind == "ingredient":
        ing = state.catalog["ingredients"][key]
        con.print(Rule(f"[bold #c55c00]{key}[/bold #c55c00]  [dim]{ing['en']}[/dim]  [#b83b14]{_bidi(ing['ur'])}[/#b83b14]", align="left", style="dim"))
        tbl = Table(box=box.SIMPLE_HEAD, pad_edge=False, header_style="dim bold")
        tbl.add_column("Form", style="bold", no_wrap=True)
        tbl.add_column("PNG", no_wrap=True)
        tbl.add_column("Target Path", style="dim")
        for f_name, rel in ing["forms"].items():
            ok = rel in state.existing_assets
            tbl.add_row(f"{f_name} *" if f_name == ing["default_form"] else f_name, Text("● ready" if ok else "○ missing", style="green" if ok else "dim yellow"), _repo_rel_asset(rel))
        con.print(tbl)
        parts = [f"[bold]{s}[/bold]\u00a0[dim]({f})[/dim]" for s, f in state.ingredient_usage.get(key, [])]
        parts += [f"[dim]{s}\u00a0({f}, test)[/dim]" for s, f in state.ingredient_test_usage.get(key, [])]
        con.print(Padding(Text.from_markup("[dim]Used in:[/dim] " + ", ".join(parts)) if parts else Text("Not yet referenced in any recipe.", style="dim"), (0, 0, 1, 2)))
        chosen = form if (form and form in ing["forms"]) else ing["default_form"]
        con.print(Padding(Syntax(_yaml_snippet(key, ing, form=chosen), "yaml", theme="ansi_dark", background_color="default"), (0, 0, 1, 2)))
        con.print("  [dim]* default form[/dim]\n")

    elif kind == "tool":
        tool = state.catalog["tools"][key]
        cfg = bool(tool["image"])
        st = "[dim]— optional (no art configured)[/dim]" if not cfg else ("[green]● ready[/green]" if tool["image"] in state.existing_assets else "[dim yellow]○ missing[/dim yellow]")
        con.print(Rule(f"[bold #c55c00]tool:{key}[/bold #c55c00]  [dim]{tool['en']}[/dim]  [#b83b14]{_bidi(tool['ur'])}[/#b83b14]", align="left", style="dim"))
        con.print(f"  [dim]PNG:[/dim] {st}  [dim]{_repo_rel_asset(tool['image'])}[/dim]")
        con.print(f"  [dim]Used in:[/dim] {', '.join(state.tool_usage.get(key, [])) or 'none'}\n")

    elif kind == "unit":
        unit = state.catalog["units"][key]
        con.print(Rule(f"[bold #c55c00]unit:{key}[/bold #c55c00]  [dim]{unit['en']}[/dim]  [#b83b14]{_bidi(unit['ur'])}[/#b83b14]", align="left", style="dim"))
        con.print(f"  [dim]Uses across recipes:[/dim] {state.unit_usage.get(key, 0)}\n")

    elif kind == "draft":
        assets = state.draft_folders[key]
        con.print(Rule(f"[bold #c55c00]draft:{key}[/bold #c55c00]", align="left", style="dim"))
        con.print(f"  [dim]Folder:[/dim] kitchen/recipes/{key}/  [dim](no recipe.js yet)[/dim]")
        con.print(f"  [dim]Assets ({len(assets)}):[/dim] {', '.join(assets) or 'none'}")
        con.print(f"  [dim]Scaffold:[/dim] node kitchen/recipes/new.js {key} --force\n")

    others = [h for h in hits if h != f"{kind}:{key}"]
    if others:
        con.print(f"  [dim]Also matches: {', '.join(others)} (run `show {others[0]}`)[/dim]\n")
    return kind, key


# -------------------------------------------------------------------------
# Full-Screen Split-Pane Kitchen TUI (Neovim-style `/` fuzzy search)
# -------------------------------------------------------------------------
@dataclass
class _TuiItem:
    kind: Literal["recipe", "draft", "ingredient", "missing", "tool", "unit", "divider"]
    key: str
    label: str
    badge: str = ""
    badge_style: str = "class:muted"
    search_text: str = ""
    tab_origin: int = 0
    payload: tuple | None = None


@dataclass
class _TuiState:
    state: KitchenState
    tabs: list[list[_TuiItem]]
    pool: list[_TuiItem]
    active_tab: int = 0
    selected_idx: list[int] = field(default_factory=lambda: [0, 0, 0, 0])
    search_mode: bool = False
    search_query: str = ""
    search_idx: int = 0
    preview_scroll: int = 0
    selected_forms: dict[str, str] = field(default_factory=dict)
    toast_msg: str = ""
    toast_style: str = "class:ok"
    search_cache: tuple[tuple[str, int] | None, list[_TuiItem]] = (None, [])
    preview_cache: tuple[tuple[str, str, str, int] | None, list[list[tuple[str, str]]]] = (None, [])


def _wrap_comma_list(items: list[str], max_width: int) -> list[str]:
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
    recipes_tab: list[_TuiItem] = []
    for slug, r in state.recipes.items():
        ready, total = len(r.ready_ingredient_pngs), r.total_unique_ingredients
        badge, style = (
            (f"✗ {len(r.validation_errors)} err", "class:err")
            if not r.valid
            else ((f"● {ready}/{total}", "class:ok") if r.pngs_ready else (f"○ {ready}/{total}", "class:warn"))
        )
        recipes_tab.append(_TuiItem("recipe", slug, f"{slug} (test)" if r.is_test else slug, badge, style, f"{slug} {r.title} {r.subtitle} {r.category}", 0))
    if state.draft_folders:
        recipes_tab.append(_TuiItem("divider", "__drafts__", "drafts"))
        recipes_tab.extend(_TuiItem("draft", s, s, "draft", "class:muted", s, 0) for s in state.draft_folders)

    ingredients_tab = [
        _TuiItem(
            "ingredient",
            k,
            k,
            f"{'●' if (rd := sum(p in state.existing_assets for p in ing['forms'].values())) == (tot := len(ing['forms'])) else '○'} {rd}/{tot}",
            "class:ok" if rd == tot else ("class:warn" if rd > 0 else "class:muted"),
            f"{k} {ing['en']} {ing['ur']} {' '.join(ing['forms'])}",
            1,
        )
        for k, ing in sorted(state.catalog["ingredients"].items())
    ]

    missing_tab = [
        _TuiItem("missing", lbl := (f"tools/{n}" if k == "tool" else f"{n}/{f}"), lbl, f"{len(s)} rec", "class:warn", f"{lbl} {n} {f} {' '.join(s)}", 2, (k, n, f, s))
        for k, n, f, s in state.missing_art_impact
        if s
    ]

    tools_tab: list[_TuiItem] = []
    for k, tool in sorted(state.catalog["tools"].items()):
        cfg = bool(tool["image"])
        ok = cfg and tool["image"] in state.existing_assets
        badge, style = ("— opt", "class:muted") if not cfg else (("● ready", "class:ok") if ok else ("○ miss", "class:warn"))
        tools_tab.append(_TuiItem("tool", k, k, badge, style, f"{k} {tool['en']} {tool['ur']}", 3))
    tools_tab.append(_TuiItem("divider", "__units__", "units"))
    for k, unit in state.catalog["units"].items():
        uses = state.unit_usage.get(k, 0)
        tools_tab.append(_TuiItem("unit", k, k, f"{uses}×" if uses else "·", "class:muted", f"{k} {unit['en']} {unit['ur']}", 3))

    tabs = [recipes_tab, ingredients_tab, missing_tab, tools_tab]
    pool = [it for ti, lst in enumerate(tabs) if ti != 2 for it in lst if it.kind != "divider"]
    return tabs, pool


def _build_preview_lines(state: KitchenState, item: _TuiItem | None, right_w: int, active_form: str) -> list[list[tuple[str, str]]]:
    lines: list[list[tuple[str, str]]] = [[("", "")]]
    cw = max(24, right_w - 4)
    add = lambda *segs: lines.append([("", "  "), *segs])
    blank = lambda: lines.append([("", "")])

    if not item:
        add(("class:muted", "No item selected."))
        return lines

    if item.kind == "recipe" and item.key in state.recipes:
        r = state.recipes[item.key]
        add(("class:title", r.title), *([("class:urdu", f"  {_bidi(r.subtitle)}")] if r.subtitle else []))
        add(("class:rule", "─" * min(cw, 68)))
        cat = f"{r.category} (test)" if r.is_test else (r.category if r.registered else "unregistered")
        add(("class:muted", "Slug     "), ("class:label", r.slug), ("class:muted", f"  ·  {cat}  ·  "), ("class:ok", "✓ valid") if r.valid else ("class:err", f"✗ {_plural(len(r.validation_errors), 'error')}"))
        rn, tn = len(r.ready_ingredient_pngs), r.total_unique_ingredients
        add(("class:muted", "PNGs     "), ("class:ok", f"● ready ({rn}/{tn})") if r.pngs_ready else ("class:warn", f"○ {rn}/{tn} ({_plural(r.total_missing_pngs, 'PNG')} missing)"))
        add(("class:muted", "Stage    "), ("class:ok", f"● floating stage ready ({r.structured_steps}/{r.total_steps})") if r.floating_ready else ("class:muted", f"classic sketch ({r.structured_steps}/{r.total_steps} structured)"))
        add(("class:muted", "Content  "), ("class:label", f"{_plural(r.ingredient_count, 'ingredient')} ({_plural(r.footnote_count, 'note')}) · {_plural(r.total_steps, 'step')}"))
        add(("class:muted", "File     "), ("class:meta", f"kitchen/recipes/{r.slug}/recipe.js"))

        if r.step_summaries:
            blank()
            add(("class:section", "Steps"))
            wide = cw >= 58
            tw, sw = (16, 8) if wide else (12, 4)
            title_w = max(10, min(30, cw - 12 - tw - sw))
            for st in r.step_summaries:
                sk = ("class:ok", "sketch ✓" if wide else "img✓") if st.image_exists is True else (("class:err", "sketch ✗" if wide else "img✗") if st.image_exists is False else ("class:muted", "hero"))
                add(("class:muted", f"  {st.index:02d}  "), ("class:ok", "✓") if st.structured else ("class:muted", "○"), ("", "  "), ("class:label", _cell_pad(st.title, title_w)), ("", "  "), ("class:meta", _cell_pad(", ".join(st.tools) or "—", tw)), ("", " "), sk)

        if r.ready_ingredient_pngs:
            blank()
            add(("class:ok", f"● Ready PNGs ({len(r.ready_ingredient_pngs)})"))
            for wline in _wrap_comma_list(r.ready_ingredient_pngs, cw - 2):
                add(("class:meta", "  " + wline))
        if r.missing_ingredient_pngs or r.missing_tool_pngs:
            blank()
            miss = list(r.missing_ingredient_pngs) + [f"tool:{t}" for t in r.missing_tool_pngs]
            add(("class:warn", f"○ Missing PNGs ({len(miss)})"))
            for wline in _wrap_comma_list(miss, cw - 2):
                add(("class:label", "  " + wline))
        if r.validation_errors:
            blank()
            add(("class:err", "Validation errors"))
            for err in r.validation_errors:
                add(("class:err", "  • " + _cell_truncate(err, cw - 4)))

    elif item.kind == "draft" and item.key in state.draft_folders:
        assets = state.draft_folders[item.key]
        add(("class:title", f"draft · {item.key}"))
        add(("class:rule", "─" * min(cw, 68)))
        add(("class:muted", "Folder    "), ("class:label", f"kitchen/recipes/{item.key}/  (no recipe.js yet)"))
        add(("class:muted", "Assets    "), ("class:meta", ", ".join(assets) or "none"))
        blank()
        add(("class:muted", "Scaffold  "), ("class:code", f"node kitchen/recipes/new.js {item.key} --force"))

    elif item.kind == "ingredient" and item.key in state.catalog["ingredients"]:
        ing = state.catalog["ingredients"][item.key]
        af = active_form if active_form in ing["forms"] else ing["default_form"]
        add(("class:title", item.key), ("class:meta", f"  {ing['en']}  "), ("class:urdu", _bidi(ing["ur"])))
        add(("class:rule", "─" * min(cw, 68)))
        add(("class:section", "Forms"), ("class:muted", "  (* default · press f to switch)"))
        blank()
        pb = max(16, cw - 28)
        for f_name, rel in ing["forms"].items():
            act = f_name == af
            ok = rel in state.existing_assets
            lbl = f"{f_name}*" if f_name == ing["default_form"] else f_name
            add(("class:pointer", "▸ ") if act else ("", "  "), ("class:selected" if act else "class:label", _cell_pad(lbl, 13)), ("class:ok", "● ready  ") if ok else ("class:warn", "○ missing"), ("", "  "), ("class:muted", _cell_truncate_path(_repo_rel_asset(rel), pb)))
        blank()
        used = [f"{s} ({f})" for s, f in state.ingredient_usage.get(item.key, [])] + [f"{s} ({f}, test)" for s, f in state.ingredient_test_usage.get(item.key, [])]
        add(("class:section", "Used in recipes"))
        for wline in (_wrap_comma_list(used, cw - 2) or ["Not yet referenced in any recipe."]):
            add(("class:meta" if used else "class:muted", "  " + wline))
        blank()
        add(("class:section", f"YAML snippet ({af})"), ("class:muted", "  · press c to copy"))
        for yline in _yaml_snippet(item.key, ing, form=af).splitlines():
            add(("class:muted" if yline.startswith("#") else "class:code", "  " + yline))

    elif item.kind == "missing" and item.payload:
        mk, mn, mf, slugs = item.payload
        add(("class:warn", item.label), ("class:muted", f"  ({mk})"))
        add(("class:rule", "─" * min(cw, 68)))
        add(("class:muted", "Target Path  "), ("class:code", _cell_truncate_path(_asset_target_path(mk, mn, mf), max(16, cw - 13))))
        add(("class:muted", "Press c      "), ("class:meta", "copy target path to clipboard"))
        blank()
        add(("class:section", f"Needed by {_plural(len(slugs), 'recipe')}"))
        for slug in slugs:
            if r := state.recipes.get(slug):
                add(("class:label", "  " + _cell_pad(slug, 16)), ("class:warn", f"○ {len(r.ready_ingredient_pngs)}/{r.total_unique_ingredients}"), ("class:meta", f"  ({_plural(r.total_missing_pngs, 'PNG')} left)"))
        if incomplete := sorted([r for r in state.prod_recipes if not r.pngs_ready], key=lambda r: (r.total_missing_pngs, r.slug)):
            blank()
            add(("class:section", "Closest dishes to 100% PNG-ready"))
            for r in incomplete:
                away_str = f"{_plural(r.total_missing_pngs, 'PNG')} away"
                title_budget = max(10, cw - 20 - cell_len(away_str) - 4)
                add(("class:label", "  " + _cell_pad(r.slug, 16)), ("class:warn", away_str), ("class:meta", f"  ({_cell_truncate(r.title, title_budget)})"))

    elif item.kind == "tool" and item.key in state.catalog["tools"]:
        tool = state.catalog["tools"][item.key]
        cfg = bool(tool["image"])
        add(("class:title", item.key), ("class:meta", f"  {tool['en']}  "), ("class:urdu", _bidi(tool["ur"])))
        add(("class:rule", "─" * min(cw, 68)))
        st_tok = ("class:muted", "— optional (no art configured)") if not cfg else (("class:ok", "● ready") if tool["image"] in state.existing_assets else ("class:warn", "○ missing"))
        add(("class:muted", "PNG      "), st_tok, *([("class:meta", f"  {_cell_truncate_path(_repo_rel_asset(tool['image']), max(16, cw - 20))}")] if cfg else []))
        add(("class:muted", "Used in  "), ("class:label", ", ".join(state.tool_usage.get(item.key, [])) or "none"))

    elif item.kind == "unit" and item.key in state.catalog["units"]:
        unit = state.catalog["units"][item.key]
        add(("class:title", item.key), ("class:meta", f"  {unit['en']}  "), ("class:urdu", _bidi(unit["ur"])))
        add(("class:rule", "─" * min(cw, 68)))
        add(("class:muted", "Uses across published recipes  "), ("class:label", str(state.unit_usage.get(item.key, 0))))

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
    init_state = load_kitchen_state()
    tabs, pool = _build_tui_tabs(init_state)
    ui = _TuiState(state=init_state, tabs=tabs, pool=pool)

    def _size() -> tuple[int, int]:
        try:
            sz = get_app().output.get_size()
            return sz.columns, sz.rows
        except Exception:
            sz = shutil.get_terminal_size((100, 24))
            return sz.columns, sz.lines

    def _left_w() -> int:
        return max(26, min(38, int(_size()[0] * 0.34)))

    def _reload(msg: str = "") -> bool:
        try:
            ui.state = load_kitchen_state()
            ui.tabs, ui.pool = _build_tui_tabs(ui.state)
            ui.search_cache = (None, [])
            ui.preview_cache = (None, [])
            if msg:
                ui.toast_msg, ui.toast_style = msg, "class:ok"
            return True
        except Exception as exc:
            ui.toast_msg, ui.toast_style = f"✗ reload failed: {exc}", "class:err"
            return False

    def _searching() -> bool:
        return ui.search_mode or bool(ui.search_query.strip())

    def _items() -> list[_TuiItem]:
        if not _searching():
            return ui.tabs[ui.active_tab]
        ck = (ui.search_query, ui.active_tab)
        if ui.search_cache[0] == ck:
            return ui.search_cache[1]
        scored = [
            ((sc - 5 if it.tab_origin == ui.active_tab else sc), it)
            for it in ui.pool
            if (sc := _fuzzy_score(ui.search_query, it.search_text or it.label)) is not None
        ]
        scored.sort(key=lambda pair: (pair[0], pair[1].label))
        res = [it for _, it in scored]
        ui.search_cache = (ck, res)
        return res

    def _clamp(items: list[_TuiItem]) -> int:
        sel = [i for i, it in enumerate(items) if it.kind != "divider"]
        if not sel:
            return -1
        cur = ui.search_idx if _searching() else ui.selected_idx[ui.active_tab]
        if cur not in sel:
            cur = min(sel, key=lambda i: abs(i - cur))
            if _searching():
                ui.search_idx = cur
            else:
                ui.selected_idx[ui.active_tab] = cur
            ui.preview_scroll = 0
        return cur

    def _move(delta: int) -> None:
        ui.toast_msg = ""
        items = _items()
        sel = [i for i, it in enumerate(items) if it.kind != "divider"]
        if not sel:
            return
        nxt = sel[(sel.index(_clamp(items)) + delta) % len(sel)]
        if _searching():
            ui.search_idx = nxt
        else:
            ui.selected_idx[ui.active_tab] = nxt
        ui.preview_scroll = 0

    def _selected() -> _TuiItem | None:
        items = _items()
        idx = _clamp(items)
        return items[idx] if 0 <= idx < len(items) else None

    def _switch_tab(idx: int) -> None:
        ui.search_mode = False
        ui.search_query = ""
        ui.active_tab = idx % len(TAB_NAMES)
        ui.preview_scroll = 0
        ui.toast_msg = ""

    def render_header() -> list[tuple[str, str]]:
        # Keep RTL Urdu out of the left prefix before mutable tabs so prompt_toolkit
        # differential cell-width calculations stay 100% deterministic across tab switches.
        cols, _ = _size()
        toks: list[tuple[str, str]] = [("class:title", "  the kitchen"), ("", "   ")]
        for i, name in enumerate(TAB_NAMES):
            toks.append(("class:tab.active" if (i == ui.active_tab and not _searching()) else "class:tab", f" {i + 1} {name} "))
            toks.append(("", " "))
        prod = ui.state.prod_recipes
        synced = ui.state.catalog_js_fresh and ui.state.ingredients_md_fresh
        if cols >= 96:
            right = f"{sum(r.pngs_ready for r in prod)}/{len(prod)} PNG-ready · {'● synced' if synced else '○ stale'}  "
        else:
            right = f"{'●' if synced else '○'}  "
        gap = cols - sum(cell_len(t) for _, t in toks) - cell_len(right)
        if gap > 1:
            toks.extend([("", " " * gap), ("class:muted" if synced else "class:warn", right)])
        return toks

    def render_rule() -> list[tuple[str, str]]:
        return [("class:rule", "─" * _size()[0])]

    def render_left() -> list[tuple[str, str]]:
        _, rows = _size()
        lw, body_h = _left_w(), max(4, rows - 4)
        items = _items()
        cur = _clamp(items)
        toks: list[tuple[str, str]] = []
        if _searching():
            toks.append(("class:section", _cell_pad(f'  / {ui.search_query}  ({_plural(len(items), "match", "matches")})', lw) + "\n"))
            list_h = max(1, body_h - 1)
        else:
            list_h = body_h
        if not items:
            return toks + [("class:muted", _cell_pad("  no matches", lw) + "\n")]

        start = max(0, min(max(0, cur) - list_h // 2, max(0, len(items) - list_h)))
        tags = {"recipe": "rec ", "draft": "drf ", "ingredient": "ing ", "tool": "tol ", "unit": "unt "}
        for i in range(start, min(len(items), start + list_h)):
            it = items[i]
            if it.kind == "divider":
                div = f"  ── {it.label} "
                toks.append(("class:rule", div + "─" * max(0, lw - cell_len(div) - 1) + " \n"))
                continue
            is_cur = i == cur
            tag = tags.get(it.kind, "") if _searching() else ""
            b_str = f" {it.badge} " if it.badge else " "
            lbl = _cell_pad(it.label, max(8, lw - 3 - cell_len(tag) - cell_len(b_str)))
            if is_cur:
                toks.append(("class:pointer.selected", " ❯ "))
                if tag:
                    toks.append(("class:tag.selected", tag))
                toks.extend([("class:label.selected", lbl), (it.badge_style + " bg:#2a211b", b_str), ("", "\n")])
            else:
                toks.append(("", "   "))
                if tag:
                    toks.append(("class:muted", tag))
                toks.extend([("class:muted" if it.kind == "draft" else "class:label", lbl), (it.badge_style, b_str), ("", "\n")])
        return toks

    def render_right() -> list[tuple[str, str]]:
        cols, rows = _size()
        rw, body_h = max(24, cols - _left_w() - 1), max(4, rows - 4)
        item = _selected()
        af = ui.selected_forms.get(item.key, "") if (item and item.kind == "ingredient") else ""
        pk = (item.kind, item.key, af, rw) if item else ("", "", "", rw)
        if ui.preview_cache[0] == pk:
            all_lines = ui.preview_cache[1]
        else:
            all_lines = _build_preview_lines(ui.state, item, rw, af)
            ui.preview_cache = (pk, all_lines)

        max_scroll = max(0, len(all_lines) - body_h)
        ui.preview_scroll = max(0, min(ui.preview_scroll, max_scroll))
        toks: list[tuple[str, str]] = []
        for idx, segs in enumerate(all_lines[ui.preview_scroll : ui.preview_scroll + body_h]):
            if idx == body_h - 1 and ui.preview_scroll < max_scroll:
                toks.append(("class:muted", "  ▼ more (J/K to scroll)\n"))
                break
            toks.extend(segs)
            toks.append(("", "\n"))
        return toks

    def render_footer() -> list[tuple[str, str]]:
        cols, _ = _size()
        if ui.search_mode:
            left = [("class:key", "  / "), ("class:label", ui.search_query), ("class:cursor", " ")]
            right = f"{_plural(len(_items()), 'match', 'matches')} · ↑/↓ move · enter lock · esc clear  "
            gap = cols - sum(cell_len(t) for _, t in left) - cell_len(right)
            return left + ([("", " " * gap), ("class:muted", right)] if gap > 1 else [])

        item = _selected()
        pairs = [("/", "search"), ("j/k", "move"), ("1-4/tab", "tabs")]
        if item and item.kind == "ingredient":
            pairs.append(("c", "copy yaml"))
            if len(ui.state.catalog["ingredients"].get(item.key, {}).get("forms", {})) > 1:
                pairs.append(("f", "form"))
        elif item and item.kind == "missing":
            pairs.append(("c", "copy path"))
        if _searching():
            pairs.append(("esc", "clear"))
        pairs.extend([("v", "sync"), ("q", "quit")])

        toks: list[tuple[str, str]] = [("", "  ")]
        for i, (k, d) in enumerate(pairs):
            if i:
                toks.append(("class:muted", " · "))
            toks.extend([("class:key", k), ("class:legend", f" {d}")])
        if ui.toast_msg:
            toast = f"  {ui.toast_msg}  "
            gap = cols - sum(cell_len(t) for _, t in toks) - cell_len(toast)
            if gap >= 1:
                toks.extend([("", " " * gap), (ui.toast_style, toast)])
        return toks

    kb = KeyBindings()
    kb.add("c-c")(lambda e: e.app.exit())
    kb.add("c-d")(lambda e: e.app.exit())
    kb.add("up")(lambda e: _move(-1))
    kb.add("c-p")(lambda e: _move(-1))
    kb.add("down")(lambda e: _move(1))
    kb.add("c-n")(lambda e: _move(1))
    kb.add("tab")(lambda e: _switch_tab(ui.active_tab + 1))
    kb.add("s-tab")(lambda e: _switch_tab(ui.active_tab - 1))
    kb.add("pagedown")(lambda e: setattr(ui, "preview_scroll", ui.preview_scroll + 5))
    kb.add("pageup")(lambda e: setattr(ui, "preview_scroll", max(0, ui.preview_scroll - 5)))

    @kb.add("escape")
    def _esc(e) -> None:
        ui.toast_msg = ""
        if ui.search_mode or ui.search_query:
            ui.search_mode = False
            ui.search_query = ""
            ui.search_idx = 0
            ui.search_cache = (None, [])

    @kb.add("enter")
    def _enter(e) -> None:
        ui.search_mode = False

    @kb.add("backspace")
    def _bs(e) -> None:
        if ui.search_mode and ui.search_query:
            ui.search_query = ui.search_query[:-1]
            ui.search_idx = 0

    @kb.add("c-u")
    def _cu(e) -> None:
        if ui.search_mode:
            ui.search_query, ui.search_idx = "", 0
        else:
            ui.preview_scroll = max(0, ui.preview_scroll - 5)

    @kb.add("c-w")
    def _cw(e) -> None:
        if ui.search_mode and ui.search_query:
            trimmed = ui.search_query.rstrip()
            cut = trimmed.rfind(" ")
            ui.search_query, ui.search_idx = ("" if cut == -1 else trimmed[: cut + 1]), 0

    @kb.add("<any>")
    def _char(e) -> None:
        ch = e.data
        if not ch or len(ch) != 1:
            return
        if ui.search_mode:
            if ch.isprintable():
                ui.search_query += ch
                ui.search_idx = 0
            return
        if ch == "/":
            ui.search_mode, ui.toast_msg = True, ""
        elif ch == "q":
            e.app.exit()
        elif ch == "j":
            _move(1)
        elif ch == "k":
            _move(-1)
        elif ch in ("J", "]"):
            ui.preview_scroll += 3
        elif ch in ("K", "["):
            ui.preview_scroll = max(0, ui.preview_scroll - 3)
        elif ch in ("1", "2", "3", "4"):
            _switch_tab(int(ch) - 1)
        elif ch == "r":
            _reload("✓ reloaded from disk")
        elif ch == "f":
            item = _selected()
            if item and item.kind == "ingredient" and (ing := ui.state.catalog["ingredients"].get(item.key)):
                forms = list(ing["forms"])
                if len(forms) > 1:
                    cur = ui.selected_forms.get(item.key, ing["default_form"])
                    nxt = forms[(forms.index(cur) + 1) % len(forms)] if cur in forms else forms[0]
                    ui.selected_forms[item.key] = nxt
                    ui.toast_msg, ui.toast_style = f"form: {nxt}", "class:muted"
        elif ch == "c":
            item = _selected()
            if item and item.kind == "ingredient" and (ing := ui.state.catalog["ingredients"].get(item.key)):
                fm = ui.selected_forms.get(item.key, ing["default_form"])
                ok = _copy_to_clipboard(_yaml_snippet(item.key, ing, form=fm))
                ui.toast_msg, ui.toast_style = (f"✓ copied {item.key}/{fm} YAML", "class:ok") if ok else ("no clipboard tool found", "class:warn")
            elif item and item.kind == "missing" and item.payload:
                p = _asset_target_path(*item.payload[:3])
                ok = _copy_to_clipboard(p)
                ui.toast_msg, ui.toast_style = (f"✓ copied {p}", "class:ok") if ok else ("no clipboard tool found", "class:warn")
        elif ch == "v":
            if not _reload():
                return
            bad = [r for r in ui.state.recipes.values() if not r.valid]
            if bad:
                ui.toast_msg, ui.toast_style = f"✗ {_plural(len(bad), 'invalid recipe')} (export skipped)", "class:err"
            elif ui.state.catalog_js_fresh and ui.state.ingredients_md_fresh:
                ui.toast_msg, ui.toast_style = f"✓ all {len(ui.state.recipes)} recipes valid · exports synced", "class:ok"
            else:
                export_catalog(catalog=ui.state.catalog)
                export_markdown(catalog=ui.state.catalog)
                _reload(f"✓ all {len(ui.state.recipes)} recipes valid · exported")

    style = PTStyle.from_dict({
        "title": "bold #c55c00",
        "urdu": "#d97706",
        "section": "bold #c55c00",
        "tab": "#8b949e",
        "tab.active": "bg:#c55c00 #ffffff bold",
        "pointer": "bold #c55c00",
        "pointer.selected": "bg:#2a211b bold #ff9f43",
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

    app = Application(
        layout=Layout(
            HSplit([
                Window(FormattedTextControl(render_header), height=1),
                Window(FormattedTextControl(render_rule), height=1),
                VSplit([
                    Window(FormattedTextControl(render_left), width=lambda: Dimension.exact(_left_w())),
                    Window(char="│", width=1, style="class:rule"),
                    Window(FormattedTextControl(render_right)),
                ]),
                Window(FormattedTextControl(render_rule), height=1),
                Window(FormattedTextControl(render_footer), height=1),
            ])
        ),
        key_bindings=kb,
        style=style,
        full_screen=True,
    )
    app.ttimeoutlen = 0.05
    app.run()


# -------------------------------------------------------------------------
# CLI Entrypoint (full-screen TUI with no args; Tyro subcommands otherwise)
# -------------------------------------------------------------------------
def main() -> None:
    if len(sys.argv) == 1:
        if not (sys.stdin.isatty() and sys.stdout.isatty()):
            render_status(load_kitchen_state())
            return
        run_tui()
        return

    global tyro, Flag
    import tyro

    Flag = tyro.conf.FlagCreatePairsOff[bool]

    @dataclass
    class StatusCmd:
        """Show Kitchen status overview (recipe PNG readiness, exports, top missing PNGs)."""
        json_output: Flag = False

    @dataclass
    class RecipesCmd:
        """List recipes with ingredient PNG readiness and validation status."""
        query: tyro.conf.Positional[str] = ""
        json_output: Flag = False

    @dataclass
    class IngredientsCmd:
        """List ingredients, tools, or units with PNG status."""
        query: tyro.conf.Positional[str] = ""
        section: Literal["ingredients", "tools", "units", "all"] = "ingredients"
        ready_only: Flag = False
        missing_only: Flag = False
        json_output: Flag = False

    @dataclass
    class MissingCmd:
        """Show missing PNG backlog ranked by recipe impact."""
        recipe: str = ""
        all: Flag = False
        json_output: Flag = False

    @dataclass
    class ShowCmd:
        """Inspect one or more recipes, ingredients, tools, units, or drafts (supports kind:key)."""
        keys: tyro.conf.Positional[tuple[str, ...]]
        form: str = ""
        copy: Flag = False
        json_output: Flag = False

    @dataclass
    class ValidateCmd:
        """Validate all recipes or a single slug / .js / .yaml path."""
        target: tyro.conf.Positional[str] = ""
        json_output: Flag = False

    @dataclass
    class ExportCmd:
        """Regenerate catalog.js and INGREDIENTS.md from ingredients.py."""

    cmd = tyro.extras.subcommand_cli_from_dict(
        {"status": StatusCmd, "recipes": RecipesCmd, "ingredients": IngredientsCmd, "missing": MissingCmd, "show": ShowCmd, "validate": ValidateCmd, "export": ExportCmd},
        description="The Kitchen catalog & TUI. Run with no args for the full-screen TUI, or pass a subcommand.",
    )

    if isinstance(cmd, ExportCmd):
        data = build_catalog()
        js_p, md_p = export_catalog(catalog=data), export_markdown(catalog=data)
        _, con, *_ = _rich_kit()
        con.print(f"\n  [green]✓[/green] Exported [bold]{js_p.name}[/bold] and [bold]{md_p.name}[/bold]\n")
        return

    state = load_kitchen_state()
    _, con, err_con, Padding, Rule, _, _, Text = _rich_kit()

    if isinstance(cmd, StatusCmd):
        if cmd.json_output:
            prod = state.prod_recipes
            print(json.dumps({
                "recipes": [_recipe_to_json(r) for r in state.recipes.values()],
                "productionReadyCount": sum(r.pngs_ready for r in prod),
                "productionTotalCount": len(prod),
                "closestToReady": state.closest_to_ready.slug if state.closest_to_ready else None,
                "draftFolders": sorted(state.draft_folders),
                "exports": {"catalogJsFresh": state.catalog_js_fresh, "ingredientsMdFresh": state.ingredients_md_fresh},
            }, ensure_ascii=False, indent=2))
        else:
            render_status(state)

    elif isinstance(cmd, RecipesCmd):
        if cmd.json_output:
            print(json.dumps([_recipe_to_json(r) for r in state.recipes.values() if _matches_query(cmd.query, r.slug, r.title, r.subtitle, r.category)], ensure_ascii=False, indent=2))
        else:
            render_recipes_table(state, query=cmd.query)

    elif isinstance(cmd, IngredientsCmd):
        if cmd.json_output:
            out: dict = {}
            if cmd.section in ("ingredients", "all"):
                out["ingredients"] = {k: v for k, v in state.catalog["ingredients"].items() if _matches_query(cmd.query, k, v["en"], v["ur"], *v["forms"]) and (not cmd.ready_only or any(p in state.existing_assets for p in v["forms"].values())) and (not cmd.missing_only or any(p not in state.existing_assets for p in v["forms"].values()))}
            if cmd.section in ("tools", "all"):
                out["tools"] = {k: v for k, v in state.catalog["tools"].items() if _matches_query(cmd.query, k, v["en"], v["ur"]) and (not cmd.ready_only or (bool(v["image"]) and v["image"] in state.existing_assets)) and (not cmd.missing_only or (bool(v["image"]) and v["image"] not in state.existing_assets))}
            if cmd.section in ("units", "all"):
                out["units"] = {k: v for k, v in state.catalog["units"].items() if _matches_query(cmd.query, k, v["en"], v["ur"])}
            print(json.dumps(out, ensure_ascii=False, indent=2))
        else:
            render_catalog_tables(state, section=cmd.section, query=cmd.query, ready_only=cmd.ready_only, missing_only=cmd.missing_only)

    elif isinstance(cmd, MissingCmd):
        if cmd.recipe and cmd.recipe not in state.recipes:
            err_con.print(f'[yellow]Unknown recipe "{cmd.recipe}".[/yellow]')
            sys.exit(1)
        if cmd.json_output:
            print(json.dumps(_missing_rows(state, recipe_slug=cmd.recipe, include_unused=cmd.all), ensure_ascii=False, indent=2))
        else:
            render_missing_art(state, include_unused=cmd.all, recipe_slug=cmd.recipe)

    elif isinstance(cmd, ShowCmd):
        all_keys = sorted(set(state.recipes) | set(state.catalog["ingredients"]) | set(state.catalog["tools"]) | set(state.catalog["units"]) | set(state.draft_folders))
        json_out, missing = [], False
        for raw_key in cmd.keys:
            kind, key, _ = _resolve_entity(state, raw_key)
            if not kind:
                missing = True
                close = get_close_matches(key, all_keys, n=5, cutoff=0.4)
                err_con.print(f'[yellow]Unknown key "{raw_key}".[/yellow]' + (f" Did you mean: {', '.join(close)}?" if close else ""))
                continue
            if cmd.json_output:
                if kind == "recipe":
                    json_out.append({"kind": "recipe", **_recipe_to_json(state.recipes[key])})
                elif kind == "draft":
                    json_out.append({"kind": "draft", "slug": key, "assetFiles": state.draft_folders[key]})
                else:
                    src_map = {"ingredient": "ingredients", "tool": "tools", "unit": "units"}[kind]
                    json_out.append({"kind": kind, **state.catalog[src_map][key]})
            else:
                render_detail(state, raw_key, form=cmd.form or None)
                if cmd.copy and kind == "ingredient":
                    ing = state.catalog["ingredients"][key]
                    fm = cmd.form if (cmd.form and cmd.form in ing["forms"]) else ing["default_form"]
                    tool = _copy_to_clipboard(_yaml_snippet(key, ing, form=fm))
                    con.print(f"  [green]✓[/green] Copied [bold]{key}/{fm}[/bold] YAML via {tool}.\n") if tool else err_con.print("  [yellow]No clipboard tool found.[/yellow]\n")
        if cmd.json_output and json_out:
            print(json.dumps(json_out[0] if len(cmd.keys) == 1 else json_out, ensure_ascii=False, indent=2))
        if missing:
            sys.exit(1)

    elif isinstance(cmd, ValidateCmd):
        ok, payload = run_validate(state, target=cmd.target)
        if cmd.json_output:
            print(json.dumps(payload, ensure_ascii=False, indent=2))
        else:
            con.print()
            con.print(Rule("[bold #c55c00]validation[/bold #c55c00]", align="left", style="dim"))
            items = [(cmd.target, payload)] if cmd.target else list(payload.items())
            for name, info in items:
                if info["valid"]:
                    con.print(f"  [green]✓[/green] [bold]{name}[/bold]")
                else:
                    con.print(f"  [red]✗[/red] [bold red]{name}[/bold red]")
                    for err in info["errors"]:
                        con.print(Padding(Text(f"• {err}", style="red"), (0, 0, 0, 4)))
            con.print()
        if not ok:
            sys.exit(1)


if __name__ == "__main__":
    main()
