/**
 * Recipe schema & ingredient-budget validator for The Kitchen.
 *
 * Enforces:
 * 1. Top-level `ingredients` sections use the same strict catalog-backed format
 *    as `steps[].ingredients` ({ name, form?, amount, unit?, note? }).
 * 2. All `name`, `form`, `unit`, and `tools` keys exist in INGREDIENT_CATALOG.
 * 3. Total ingredient quantities used across `steps` never exceed what is
 *    declared in the top-level `ingredients` section, matched by
 *    (name, form, unit) with volume conversion across tsp/tbsp/cup.
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ALLOWED_INGREDIENT_KEYS = new Set(['name', 'form', 'amount', 'unit', 'note']);

const VOLUME_TO_TSP = {
    tsp: 1,
    tbsp: 3,
    cup: 48,
    cups: 48,
};

function loadCatalog(catalogPath) {
    const resolved = catalogPath || path.resolve(__dirname, '..', 'ingredients', 'catalog.js');
    const source = fs.readFileSync(resolved, 'utf8');
    const ctx = {};
    vm.createContext(ctx);
    vm.runInContext(source + '\nthis.__CATALOG__ = INGREDIENT_CATALOG;', ctx);
    return ctx.__CATALOG__;
}

function loadYamlParser(yamlLibPath) {
    const resolved = yamlLibPath || path.resolve(__dirname, '..', '..', 'assets', 'js-yaml.min.js');
    const source = fs.readFileSync(resolved, 'utf8');
    const ctx = { window: {} };
    ctx.self = ctx;
    vm.createContext(ctx);
    vm.runInContext(source, ctx);
    return ctx.jsyaml || ctx.window.jsyaml;
}

function loadRecipeFile(filePath, jsyaml) {
    const parser = jsyaml || loadYamlParser();
    const raw = fs.readFileSync(filePath, 'utf8');
    if (/\.js$/i.test(filePath)) {
        const ctx = {};
        vm.createContext(ctx);
        vm.runInContext(raw + '\nthis.__YAML__ = RECIPE_DATA;', ctx);
        return parser.load(ctx.__YAML__);
    }
    return parser.load(raw);
}

function parseSingleNumber(raw) {
    if (typeof raw === 'number') {
        return Number.isFinite(raw) ? raw : NaN;
    }
    if (typeof raw !== 'string') return NaN;
    const trimmed = raw.trim();
    if (!trimmed) return NaN;
    if (/^\d+(?:\.\d+)?$/.test(trimmed)) return Number(trimmed);
    const fracMatch = trimmed.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (fracMatch) {
        const den = Number(fracMatch[2]);
        return den > 0 ? Number(fracMatch[1]) / den : NaN;
    }
    const mixedMatch = trimmed.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
    if (mixedMatch) {
        const den = Number(mixedMatch[3]);
        return den > 0 ? Number(mixedMatch[1]) + Number(mixedMatch[2]) / den : NaN;
    }
    return NaN;
}

function parseAmountRange(val) {
    const single = parseSingleNumber(val);
    if (!Number.isNaN(single)) {
        return { kind: 'numeric', min: single, max: single };
    }
    if (typeof val === 'string') {
        const trimmed = val.trim();
        const rangeMatch = trimmed.match(/^(.+?)\s*[-–]\s*(.+)$/);
        if (rangeMatch) {
            const lo = parseSingleNumber(rangeMatch[1]);
            const hi = parseSingleNumber(rangeMatch[2]);
            if (!Number.isNaN(lo) && !Number.isNaN(hi) && lo <= hi) {
                return { kind: 'numeric', min: lo, max: hi };
            }
        }
        return { kind: 'qualitative', raw: trimmed.toLowerCase() };
    }
    return { kind: 'invalid' };
}

function normalizeUnitBucket(unit) {
    const key = (unit || '').trim();
    if (key in VOLUME_TO_TSP) {
        return { bucket: 'volume:tsp', factor: VOLUME_TO_TSP[key], displayUnit: 'tsp' };
    }
    if (key === '' || key === 'whole') {
        return { bucket: 'count', factor: 1, displayUnit: 'count' };
    }
    return { bucket: `unit:${key}`, factor: 1, displayUnit: key };
}

function levenshtein(a, b) {
    const m = a.length, n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;
    const dp = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
        let prev = dp[0];
        dp[0] = i;
        for (let j = 1; j <= n; j++) {
            const tmp = dp[j];
            dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
            prev = tmp;
        }
    }
    return dp[n];
}

function suggestCloseKeys(needle, candidates) {
    const q = String(needle || '').toLowerCase();
    if (!q || !Array.isArray(candidates) || candidates.length === 0) return '';
    const scored = candidates
        .map(k => ({ key: k, dist: levenshtein(q, k.toLowerCase()) }))
        .filter(x => x.dist <= Math.max(2, Math.floor(q.length * 0.45)) || x.key.toLowerCase().includes(q) || q.includes(x.key.toLowerCase()))
        .sort((a, b) => a.dist - b.dist || a.key.localeCompare(b.key))
        .slice(0, 3)
        .map(x => x.key);
    return scored.length > 0 ? ` Did you mean: ${scored.join(', ')}?` : '';
}

function formatRawEntryQty(amountRaw, unitKey) {
    if (!unitKey) return amountRaw;
    return unitKey === 'g' ? `${amountRaw}g` : `${amountRaw} ${unitKey}`;
}

function validateIngredientEntry(entry, catalog, location, sectionLabel, errors) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        errors.push(`${location}: ingredient must be a structured object ({ name, form?, amount, unit?, note? }), got ${typeof entry}`);
        return null;
    }

    for (const key of Object.keys(entry)) {
        if (!ALLOWED_INGREDIENT_KEYS.has(key)) {
            errors.push(`${location}: unknown ingredient field "${key}" (allowed: name, form, amount, unit, note)`);
        }
    }

    if (typeof entry.name !== 'string' || !entry.name.trim()) {
        errors.push(`${location}: missing required string field "name"`);
        return null;
    }
    const nameKey = entry.name.trim();
    const ingDef = catalog.ingredients && catalog.ingredients[nameKey];
    if (!ingDef) {
        const hint = suggestCloseKeys(nameKey, Object.keys(catalog.ingredients || {}));
        errors.push(`${location}: unknown ingredient "${nameKey}" (not in kitchen/ingredients/ingredients.py).${hint}`);
    }

    let formKey = (ingDef && ingDef.default_form) || 'whole';
    if (entry.form !== undefined && entry.form !== null) {
        if (typeof entry.form !== 'string' || !entry.form.trim()) {
            errors.push(`${location}: "form" for "${nameKey}" must be a non-empty string`);
        } else {
            formKey = entry.form.trim();
            if (ingDef && ingDef.forms && !(formKey in ingDef.forms)) {
                const validForms = Object.keys(ingDef.forms).join(', ');
                errors.push(`${location}: unknown form "${formKey}" for "${nameKey}" (available: ${validForms})`);
            }
        }
    }

    const amountRaw = (entry.amount !== undefined && entry.amount !== null)
        ? String(entry.amount).trim()
        : '';
    const hasAmount = amountRaw !== '';
    if (!hasAmount) {
        errors.push(`${location}: missing required field "amount" for "${nameKey}"`);
    } else if (typeof entry.amount !== 'number' && typeof entry.amount !== 'string') {
        errors.push(`${location}: "amount" for "${nameKey}" must be a number or string`);
    } else if (typeof entry.amount === 'number' && !Number.isFinite(entry.amount)) {
        errors.push(`${location}: numeric "amount" for "${nameKey}" must be finite`);
    }

    let unitKey = '';
    if (entry.unit !== undefined && entry.unit !== null && String(entry.unit).trim() !== '') {
        if (typeof entry.unit !== 'string') {
            errors.push(`${location}: "unit" for "${nameKey}" must be a string`);
        } else {
            unitKey = entry.unit.trim();
            if (!catalog.units || !(unitKey in catalog.units)) {
                const hint = suggestCloseKeys(unitKey, Object.keys(catalog.units || {}));
                errors.push(`${location}: unknown unit "${unitKey}" for "${nameKey}" (not in kitchen/ingredients/ingredients.py).${hint}`);
            }
        }
    }

    if (entry.note !== undefined && entry.note !== null && typeof entry.note !== 'string') {
        errors.push(`${location}: "note" for "${nameKey}" must be a string`);
    }

    const parsed = hasAmount ? parseAmountRange(entry.amount) : { kind: 'invalid' };
    if (parsed.kind === 'numeric' && (parsed.min <= 0 || parsed.max <= 0)) {
        errors.push(`${location}: numeric "amount" for "${nameKey}" must be positive`);
    }

    return {
        name: nameKey,
        form: formKey,
        unit: unitKey,
        amountRaw,
        sectionLabel,
        parsed,
        bucketInfo: normalizeUnitBucket(unitKey),
    };
}

function accumulateBucket(map, item) {
    const key = `${item.name}::${item.form}::${item.bucketInfo.bucket}`;
    if (!map.has(key)) {
        map.set(key, {
            name: item.name,
            form: item.form,
            bucket: item.bucketInfo.bucket,
            displayUnit: item.bucketInfo.displayUnit,
            maxNumeric: 0,
            hasNumeric: false,
            hasQualitative: false,
            entries: [],
        });
    }
    const acc = map.get(key);
    acc.entries.push({
        sectionLabel: item.sectionLabel,
        amountRaw: item.amountRaw,
        unit: item.unit,
        form: item.form,
    });
    if (item.parsed.kind === 'numeric') {
        acc.maxNumeric += item.parsed.max * item.bucketInfo.factor;
        acc.hasNumeric = true;
    } else if (item.parsed.kind === 'qualitative') {
        acc.hasQualitative = true;
    }
}

function formatQty(val, displayUnit) {
    const rounded = Math.round(val * 1000) / 1000;
    return displayUnit === 'count' ? String(rounded) : `${rounded} ${displayUnit}`;
}

function formatEntriesList(entries, includeForm = false) {
    return entries
        .map(e => {
            const qty = formatRawEntryQty(e.amountRaw, e.unit);
            const formTag = includeForm ? ` (${e.form})` : '';
            return `"${e.sectionLabel}": ${qty}${formTag}`;
        })
        .join(', ');
}

function validateRecipe(recipe, catalog, label = 'recipe') {
    const errors = [];
    if (!recipe || typeof recipe !== 'object') {
        return [`${label}: recipe YAML did not parse to an object`];
    }

    if (typeof recipe.title !== 'string' || !recipe.title.trim()) {
        errors.push(`${label}: missing non-empty "title" string`);
    }

    const ingTotals = new Map();
    const declaredByName = new Map();

    if (!Array.isArray(recipe.ingredients) || recipe.ingredients.length === 0) {
        errors.push(`${label}: missing non-empty "ingredients" array`);
    } else {
        recipe.ingredients.forEach((sec, secIdx) => {
            const secLoc = `${label} -> ingredients[${secIdx}]`;
            if (!sec || typeof sec !== 'object') {
                errors.push(`${secLoc}: section must be an object with "section" and "items"`);
                return;
            }
            const secName = (typeof sec.section === 'string' && sec.section.trim())
                ? sec.section.trim()
                : `section ${secIdx + 1}`;
            if (typeof sec.section !== 'string' || !sec.section.trim()) {
                errors.push(`${secLoc}: missing non-empty "section" title`);
            }
            if (!Array.isArray(sec.items) || sec.items.length === 0) {
                errors.push(`${secLoc}: missing non-empty "items" array`);
                return;
            }
            sec.items.forEach((entry, itemIdx) => {
                const loc = `${secLoc} ("${secName}").items[${itemIdx}]`;
                const validated = validateIngredientEntry(entry, catalog, loc, secName, errors);
                if (validated) {
                    if (!declaredByName.has(validated.name)) {
                        declaredByName.set(validated.name, []);
                    }
                    declaredByName.get(validated.name).push({
                        sectionLabel: secName,
                        amountRaw: validated.amountRaw,
                        unit: validated.unit,
                        form: validated.form,
                    });
                    accumulateBucket(ingTotals, validated);
                }
            });
        });
    }

    const stepTotals = new Map();

    if (!Array.isArray(recipe.steps) || recipe.steps.length === 0) {
        errors.push(`${label}: missing non-empty "steps" array`);
    } else {
        recipe.steps.forEach((sec, secIdx) => {
            if (typeof sec === 'string') {
                if (!sec.trim()) {
                    errors.push(`${label} -> steps[${secIdx}]: step text must not be empty`);
                }
                return;
            }
            if (!sec || typeof sec !== 'object') {
                errors.push(`${label} -> steps[${secIdx}]: step must be an object or string`);
                return;
            }
            const secName = sec.section || sec.title || `step ${secIdx + 1}`;
            const secLoc = `${label} -> steps[${secIdx}] ("${secName}")`;

            const hasItems = Array.isArray(sec.items) && sec.items.some(it => {
                const txt = typeof it === 'string' ? it : (it && (it.text || it.step || ''));
                return typeof txt === 'string' && txt.trim().length > 0;
            });
            const hasDirectText = typeof (sec.text || sec.step || sec.description) === 'string' &&
                String(sec.text || sec.step || sec.description).trim().length > 0;
            if (!hasItems && !hasDirectText) {
                errors.push(`${secLoc}: missing non-empty "items" array or step text`);
            }

            if (sec.tools !== undefined) {
                if (!Array.isArray(sec.tools)) {
                    errors.push(`${secLoc}: "tools" must be an array`);
                } else {
                    sec.tools.forEach((toolKey, tIdx) => {
                        if (typeof toolKey !== 'string' || !catalog.tools || !(toolKey in catalog.tools)) {
                            const hint = suggestCloseKeys(toolKey, Object.keys(catalog.tools || {}));
                            errors.push(`${secLoc}.tools[${tIdx}]: unknown tool "${toolKey}" (not in kitchen/ingredients/ingredients.py).${hint}`);
                        }
                    });
                }
            }

            if (sec.ingredients !== undefined) {
                if (!Array.isArray(sec.ingredients)) {
                    errors.push(`${secLoc}: "ingredients" must be an array`);
                } else {
                    sec.ingredients.forEach((entry, itemIdx) => {
                        const loc = `${secLoc}.ingredients[${itemIdx}]`;
                        const validated = validateIngredientEntry(entry, catalog, loc, secName, errors);
                        if (validated) {
                            accumulateBucket(stepTotals, validated);
                        }
                    });
                }
            }
        });
    }

    // Budget check: total quantities in steps must not exceed top-level ingredients
    const EPS = 1e-9;
    for (const [key, used] of stepTotals.entries()) {
        const ingSpec = `"${used.name}" (form: ${used.form})`;
        const stepSummary = `[${formatEntriesList(used.entries)}]`;
        const declaredForName = declaredByName.get(used.name);

        if (!declaredForName) {
            errors.push(
                `${label}: ingredient mismatch for ${ingSpec} — used in steps ${stepSummary}, ` +
                `but "${used.name}" is not listed in the ingredients section`
            );
            continue;
        }

        const avail = ingTotals.get(key);
        if (!avail) {
            const declaredSummary = `[${formatEntriesList(declaredForName, true)}]`;
            errors.push(
                `${label}: ingredient mismatch for ${ingSpec} (unit: ${used.displayUnit}) — ` +
                `used in steps ${stepSummary}, but ingredients only lists: ${declaredSummary}`
            );
            continue;
        }

        const availSummary = `[${formatEntriesList(avail.entries)}]`;
        if (used.hasQualitative && !avail.hasQualitative) {
            errors.push(
                `${label}: ingredient mismatch for ${ingSpec} — steps use qualitative amount ${stepSummary}, ` +
                `but ingredients only declares fixed amount ${availSummary}`
            );
        }
        if (used.hasNumeric && !avail.hasQualitative) {
            if (used.maxNumeric > avail.maxNumeric + EPS) {
                errors.push(
                    `${label}: ingredient mismatch for ${ingSpec} — steps use ` +
                    `${formatQty(used.maxNumeric, used.displayUnit)} total ${stepSummary}, ` +
                    `exceeding the ${formatQty(avail.maxNumeric, avail.displayUnit)} declared in ingredients ${availSummary}`
                );
            }
        }
    }

    return errors;
}

if (require.main === module) {
    const targetArg = process.argv[2];
    if (!targetArg) {
        console.error('Usage: node kitchen/recipes/validate.js <path/to/recipe.js|recipe.yaml>');
        process.exit(1);
    }
    const targetPath = path.resolve(process.cwd(), targetArg);
    const catalog = loadCatalog();
    const parsed = loadRecipeFile(targetPath);
    const errs = validateRecipe(parsed, catalog, targetArg);
    if (errs.length > 0) {
        console.error(`Validation failed for ${targetArg}:`);
        for (const err of errs) console.error(`  - ${err}`);
        process.exit(1);
    }
    console.log(`PASS: ${targetArg} is valid.`);
}

module.exports = {
    loadCatalog,
    loadYamlParser,
    loadRecipeFile,
    parseAmountRange,
    normalizeUnitBucket,
    validateRecipe,
};
