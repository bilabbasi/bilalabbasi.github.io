"""Tests for kitchen/ingredients/ingredients.py and export_catalog.py."""

import json
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

INGREDIENTS_DIR = Path(__file__).resolve().parent.parent / "kitchen" / "ingredients"
REPO_ROOT = INGREDIENTS_DIR.parent.parent
sys.path.insert(0, str(INGREDIENTS_DIR))

from export_catalog import build_catalog, render_ingredients_markdown  # noqa: E402
from ingredients import INGREDIENTS, TOOLS, UNITS  # noqa: E402


class TestIngredientsCatalog(unittest.TestCase):
    def test_resolve_valid_form_and_unit(self):
        resolved = INGREDIENTS["garlic"].resolve(form="paste", amount=2, unit="tsp")
        self.assertEqual(resolved["en"], "Garlic")
        self.assertEqual(resolved["ur"], "لہسن")
        self.assertEqual(resolved["form"], "paste")
        self.assertEqual(resolved["unit_labels"]["ur"], UNITS["tsp"].ur)
        self.assertTrue(resolved["image"].endswith("garlic/paste.png"))

    def test_resolve_unknown_form_raises(self):
        with self.assertRaises(ValueError):
            INGREDIENTS["garlic"].resolve(form="julienned", amount=1, unit="tsp")

    def test_catalog_export_matches_registries(self):
        catalog = build_catalog()
        self.assertEqual(set(catalog["ingredients"].keys()), set(INGREDIENTS.keys()))
        self.assertEqual(set(catalog["tools"].keys()), set(TOOLS.keys()))
        self.assertEqual(set(catalog["units"].keys()), set(UNITS.keys()))

        catalog_js = (INGREDIENTS_DIR / "catalog.js").read_text(encoding="utf-8")
        self.assertIn("const INGREDIENT_CATALOG =", catalog_js)
        json_text = catalog_js.split("const INGREDIENT_CATALOG =", 1)[1].strip().rstrip(";")
        parsed = json.loads(json_text)
        self.assertEqual(parsed["ingredients"]["onion"]["ur"], "پیاز")
        self.assertEqual(parsed["existingAssets"], catalog["existingAssets"])
        self.assertGreater(len(parsed["existingAssets"]), 0)

        sample_recipe_dir = INGREDIENTS_DIR.parent / "recipes" / "_sample"
        for rel_path in parsed["existingAssets"]:
            self.assertTrue((sample_recipe_dir / rel_path).resolve().is_file(), f"Missing asset listed in existingAssets: {rel_path}")

    def test_ingredients_markdown_matches_registry(self):
        md_path = INGREDIENTS_DIR / "INGREDIENTS.md"
        self.assertTrue(md_path.is_file(), "Missing generated kitchen/ingredients/INGREDIENTS.md")
        actual = md_path.read_text(encoding="utf-8")
        expected = render_ingredients_markdown()
        self.assertEqual(
            actual,
            expected,
            "INGREDIENTS.md is out of date — run `python3 kitchen/ingredients/export_catalog.py`",
        )
        self.assertIn("`garlic`", actual)
        self.assertIn("`pressure_cooker`", actual)

    def test_kitchen_cli_smoke(self):
        if not shutil.which("uv"):
            self.skipTest("uv not installed")
        cli = str(REPO_ROOT / "kitchen" / "cli.py")

        # 1. Non-TTY invocation must not crash (prints status cleanly)
        non_tty = subprocess.run([cli], stdin=subprocess.DEVNULL, capture_output=True, text=True, cwd=REPO_ROOT)
        self.assertEqual(non_tty.returncode, 0, non_tty.stderr)
        self.assertIn("yellowdaal", non_tty.stdout)

        # 2. JSON status excludes test_recipe from production counts & includes closestToReady
        st = subprocess.run([cli, "status", "--json-output"], capture_output=True, text=True, cwd=REPO_ROOT)
        self.assertEqual(st.returncode, 0, st.stderr)
        st_data = json.loads(st.stdout)
        prod_recipes = [r for r in st_data["recipes"] if not r["isTest"]]
        self.assertEqual(st_data["productionTotalCount"], len(prod_recipes))
        self.assertEqual(st_data["productionReadyCount"], sum(1 for r in prod_recipes if r["pngsReady"]))
        self.assertGreaterEqual(st_data["productionTotalCount"], 4)

        # 3. Tools --missing-only excludes optional image="" tools (bowl) and ready tools (karahi)
        tools = subprocess.run(
            [cli, "ingredients", "--section", "tools", "--missing-only", "--json-output"],
            capture_output=True,
            text=True,
            cwd=REPO_ROOT,
        )
        self.assertEqual(tools.returncode, 0, tools.stderr)
        tool_keys = set(json.loads(tools.stdout)["tools"].keys())
        self.assertNotIn("bowl", tool_keys)
        self.assertNotIn("karahi", tool_keys)

        # 4. show cloves surfaces unit:cloves collision hint
        cloves = subprocess.run([cli, "show", "cloves"], capture_output=True, text=True, cwd=REPO_ROOT)
        self.assertEqual(cloves.returncode, 0, cloves.stderr)
        self.assertIn("unit:cloves", cloves.stdout)

        # 5. Unknown unit typo writes suggestion to stderr and exits non-zero
        bad = subprocess.run([cli, "show", "tbs"], capture_output=True, text=True, cwd=REPO_ROOT)
        self.assertNotEqual(bad.returncode, 0)
        self.assertIn("tbsp", bad.stderr)

        # 6. Unknown recipe on `missing` exits non-zero in both Rich and JSON modes
        miss_rich = subprocess.run([cli, "missing", "--recipe", "no_such_dish"], capture_output=True, text=True, cwd=REPO_ROOT)
        self.assertNotEqual(miss_rich.returncode, 0)
        miss_json = subprocess.run([cli, "missing", "--recipe", "no_such_dish", "--json-output"], capture_output=True, text=True, cwd=REPO_ROOT)
        self.assertNotEqual(miss_json.returncode, 0)

        # 7. Single-target validate passes on yellowdaal
        val = subprocess.run([cli, "validate", "yellowdaal", "--json-output"], capture_output=True, text=True, cwd=REPO_ROOT)
        self.assertEqual(val.returncode, 0, val.stderr)
        self.assertTrue(json.loads(val.stdout)["valid"])


if __name__ == "__main__":
    unittest.main()
