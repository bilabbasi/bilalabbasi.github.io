#!/usr/bin/env python3
"""Export kitchen/ingredients/ingredients.py into catalog.js and INGREDIENTS.md."""

from dataclasses import asdict
import json
from pathlib import Path

from ingredients import INGREDIENTS, TOOLS, UNITS


def build_catalog() -> dict:
    """Convert Python dataclasses into a JSON-serializable catalog."""
    ingredients_dir = Path(__file__).resolve().parent
    # Paths in ingredients.py are relative to kitchen/recipes/<slug>/
    sample_recipe_dir = ingredients_dir.parent / "recipes" / "_sample"
    existing_assets = []
    for ing in INGREDIENTS.values():
        for rel_path in ing.forms.values():
            if rel_path and (sample_recipe_dir / rel_path).resolve().is_file():
                existing_assets.append(rel_path)
    for tool in TOOLS.values():
        if tool.image and (sample_recipe_dir / tool.image).resolve().is_file():
            existing_assets.append(tool.image)

    return {
        "units": {k: asdict(v) for k, v in UNITS.items()},
        "ingredients": {k: asdict(v) for k, v in INGREDIENTS.items()},
        "tools": {k: asdict(v) for k, v in TOOLS.items()},
        "existingAssets": sorted(set(existing_assets)),
    }


def render_ingredients_markdown(catalog: dict | None = None) -> str:
    """Render a human-readable Markdown reference of all catalog entries and PNG status."""
    data = catalog if catalog is not None else build_catalog()
    existing = set(data["existingAssets"])

    total_forms = sum(len(ing["forms"]) for ing in data["ingredients"].values())
    ready_forms = sum(
        1
        for ing in data["ingredients"].values()
        for rel_path in ing["forms"].values()
        if rel_path in existing
    )
    configured_tools = [t for t in data["tools"].values() if t["image"]]
    ready_tools = sum(1 for t in configured_tools if t["image"] in existing)

    lines = [
        "<!-- Auto-generated from kitchen/ingredients/ingredients.py — do not edit manually. -->",
        "<!-- Regenerate: python3 kitchen/ingredients/export_catalog.py -->",
        "",
        "# Kitchen Ingredients, Tools & Units",
        "",
        (
            f"**{len(data['ingredients'])} ingredients** ({ready_forms}/{total_forms} forms with PNGs) · "
            f"**{len(data['tools'])} tools** ({ready_tools}/{len(configured_tools)} configured with PNGs) · "
            f"**{len(data['units'])} units**"
        ),
        "",
        "Quick terminal lookup: `./kitchen/cli.py` (interactive fuzzy menu) · "
        "`./kitchen/cli.py status` · "
        "`./kitchen/cli.py show garlic` · "
        "`./kitchen/cli.py export`",
        "",
        "> Legend: ✅ PNG asset exists on disk · ⬜ PNG asset not yet drawn · — no art configured",
        "",
        "## Ingredients",
        "",
        "| Key | English | Urdu | Default Form | Forms |",
        "| --- | --- | --- | --- | --- |",
    ]

    for key in sorted(data["ingredients"]):
        ing = data["ingredients"][key]
        forms_rendered = ", ".join(
            f"{'✅' if rel_path in existing else '⬜'} `{form}`"
            for form, rel_path in ing["forms"].items()
        )
        lines.append(
            f"| `{key}` | {ing['en']} | {ing['ur']} | `{ing['default_form']}` | {forms_rendered} |"
        )

    lines.extend([
        "",
        "## Tools",
        "",
        "| Key | English | Urdu | PNG |",
        "| --- | --- | --- | --- |",
    ])

    for key in sorted(data["tools"]):
        tool = data["tools"][key]
        if not tool["image"]:
            status = "—"
        elif tool["image"] in existing:
            status = "✅"
        else:
            status = "⬜"
        lines.append(f"| `{key}` | {tool['en']} | {tool['ur']} | {status} |")

    lines.extend([
        "",
        "## Units",
        "",
        "| Key | English | Urdu |",
        "| --- | --- | --- |",
    ])

    for key, unit in data["units"].items():
        lines.append(f"| `{key}` | {unit['en']} | {unit['ur']} |")

    lines.append("")
    return "\n".join(lines)


def export_catalog(output_path: Path | None = None, catalog: dict | None = None) -> Path:
    """Write catalog.js for static file:// and GitHub Pages consumption."""
    dest = output_path or (Path(__file__).resolve().parent / "catalog.js")
    data = catalog if catalog is not None else build_catalog()
    payload = json.dumps(data, ensure_ascii=False, indent=2)
    dest.write_text(
        "// Auto-generated from kitchen/ingredients/ingredients.py\n"
        "// Run: python3 kitchen/ingredients/export_catalog.py\n"
        f"const INGREDIENT_CATALOG = {payload};\n",
        encoding="utf-8",
    )
    return dest


def export_markdown(output_path: Path | None = None, catalog: dict | None = None) -> Path:
    """Write INGREDIENTS.md reference table from ingredients.py."""
    dest = output_path or (Path(__file__).resolve().parent / "INGREDIENTS.md")
    dest.write_text(render_ingredients_markdown(catalog), encoding="utf-8")
    return dest


if __name__ == "__main__":
    shared_catalog = build_catalog()
    written_js = export_catalog(catalog=shared_catalog)
    written_md = export_markdown(catalog=shared_catalog)
    print(f"Exported {written_js}")
    print(f"Exported {written_md}")
