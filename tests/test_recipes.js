/**
 * tests/test_recipes.js
 *
 * Verifies recipe engine accessibility/performance invariants, recipe shell
 * consistency across all recipe directories, and single-definition hygiene.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const recipesDir = path.join(rootDir, 'kitchen', 'recipes');

// 1. Verify recipe-engine.js uses semantic buttons for mode toggles & collapsible sections
const engineJs = fs.readFileSync(path.join(recipesDir, 'recipe-engine.js'), 'utf8');
assert.match(engineJs, /<button type="button" class="scroll-indicator/, 'Recipe mode toggles must be semantic <button> elements');
assert.doesNotMatch(engineJs, /indShort\.classList\.add\(['"]active['"]\)|indLong\.classList\.add\(['"]active['"]\)/, 'Cover mode triggers must remain neutral rather than persisting an active highlight');
assert.match(engineJs, /id="recipe-mode-caption"/, 'Cover mode indicators must include hover caption slot');
assert.match(engineJs, /<button type="button" class="recipe-section-toggle" aria-expanded="true">/, 'Collapsible recipe headings must use semantic <button> with aria-expanded');
assert.match(engineJs, /<button type="button" class="ingredient-footnote-ref"/, 'Ingredient footnote superscripts must be semantic <button> triggers');
assert.match(engineJs, /footnotePopover\.id = "footnote-popover"/, 'Recipe engine must mount the interactive footnote popover card');
assert.doesNotMatch(engineJs, /updateRecipeNavbarState/, 'Scroll handler must not rebuild recipe navbar on scroll');
assert.doesNotMatch(engineJs, /(sideBySideSection|stepByStepSection)\.style\.display\s*=\s*['"]block['"]/, 'selectRecipeMode must clear inline display (not set display: block) so CSS flex layout stays intact');

const configJs = fs.readFileSync(path.join(rootDir, 'config.js'), 'utf8');
assert.match(configJs, /recipeModes:\s*\{[\s\S]*short:\s*\{[\s\S]*label:[\s\S]*caption:[\s\S]*long:\s*\{[\s\S]*label:[\s\S]*caption:/, 'config.js must define KITCHEN_CONFIG.recipeModes with short and long labels/captions');

// 2. Verify nav.js has no duplicate renderRecipeNavbar definitions
const navJs = fs.readFileSync(path.join(rootDir, 'nav.js'), 'utf8');
assert.strictEqual((navJs.match(/function renderRecipeNavbar\(/g) || []).length, 1, 'nav.js must define renderRecipeNavbar exactly once');

// 3. Verify all recipe shells load the full modular stack and have unique titles
const seenTitles = new Map();
for (const entry of fs.readdirSync(recipesDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === 'css' || entry.name === 'js') continue;
    const htmlPath = path.join(recipesDir, entry.name, 'index.html');
    if (!fs.existsSync(htmlPath)) continue;

    const html = fs.readFileSync(htmlPath, 'utf8');
    const rel = path.relative(rootDir, htmlPath);
    assert.ok(html.includes('fonts.googleapis.com/css2'), `${rel} must link Google Fonts in <head>`);
    assert.ok(html.includes('../../../assets/js-yaml.min.js'), `${rel} must load vendored assets/js-yaml.min.js`);
    assert.ok(html.includes('../../ingredients/catalog.js'), `${rel} must load catalog.js`);
    assert.ok(html.includes('../js/floating-stage.js'), `${rel} must load floating-stage.js`);
    assert.ok(html.includes('../js/qalam-progress.js'), `${rel} must load qalam-progress.js`);
    assert.ok(html.includes('../recipe-engine.js'), `${rel} must load recipe-engine.js`);

    const titleMatch = html.match(/<title>([^<]+)<\/title>/);
    assert.ok(titleMatch, `${rel} must have a <title>`);
    const title = titleMatch[1].trim();
    assert.ok(!seenTitles.has(title), `Duplicate recipe <title> "${title}" in ${rel} (also in ${seenTitles.get(title)})`);
    seenTitles.set(title, rel);
}

// 4. Verify kitchen/kitchen.css has no duplicate @keyframes bounce-indicator
const kitchenCss = fs.readFileSync(path.join(rootDir, 'kitchen', 'kitchen.css'), 'utf8');
assert.strictEqual((kitchenCss.match(/@keyframes bounce-indicator/g) || []).length, 1, 'kitchen/kitchen.css must define @keyframes bounce-indicator once');

// 5. Verify floating-stage.js fraction parsing, quantity aggregation, and asset gating
const vm = require('vm');
const catalogJs = fs.readFileSync(path.join(rootDir, 'kitchen', 'ingredients', 'catalog.js'), 'utf8');
const floatingJs = fs.readFileSync(path.join(recipesDir, 'js', 'floating-stage.js'), 'utf8');
const ctx = {
    window: {},
    document: {
        documentElement: { dataset: {} },
        addEventListener: () => {}
    }
};
vm.createContext(ctx);
vm.runInContext(catalogJs + '\n' + floatingJs, ctx);
const Floating = ctx.window.RecipeFloatingStage;

assert.strictEqual(Floating.parseAmount('1/2'), 0.5, 'parseAmount("1/2") should be 0.5');
assert.strictEqual(Floating.parseAmount('1/4'), 0.25, 'parseAmount("1/4") should be 0.25');
assert.strictEqual(Floating.parseAmount('1 1/2'), 1.5, 'parseAmount("1 1/2") should be 1.5');
assert.ok(Number.isNaN(Floating.parseAmount('5-6')), 'parseAmount("5-6") should stay non-numeric range');
assert.ok(Number.isNaN(Floating.parseAmount('to taste')), 'parseAmount("to taste") should stay non-numeric');

const sampleRecipe = {
    steps: [
        {
            tools: ['pressure_cooker'],
            ingredients: [
                { name: 'toor_daal', form: 'dry', amount: '1/2', unit: 'cup' },
                { name: 'onion', form: 'chopped', amount: '1/4', unit: 'medium' },
                { name: 'green_chilli', form: 'whole', amount: '5-6' },
                { name: 'salt', form: 'powder', amount: 'to taste' }
            ]
        },
        {
            tools: ['saucepan'],
            ingredients: [
                { name: 'onion', form: 'chopped', amount: '1/4', unit: 'medium' },
                { name: 'salt', form: 'powder', amount: 'to taste' }
            ]
        }
    ]
};

const collected = Floating.collectRecipeItems(sampleRecipe, p => p);
const byId = Object.fromEntries(collected.map(it => [it.id, it]));
assert.strictEqual(byId['ing:toor_daal:dry'].totalQtyEn, '1/2 cup', 'Single fraction must stay 1/2 cup (not 1 cup)');
assert.strictEqual(byId['ing:onion:chopped'].totalQtyEn, '1/2 medium', '1/4 + 1/4 must sum to 1/2 medium (not 2 medium)');
assert.strictEqual(byId['ing:green_chilli:whole'].totalQtyEn, '5-6', 'Range "5-6" must not truncate to 5');
assert.strictEqual(byId['ing:salt:powder'].totalQtyEn, 'to taste', 'Duplicate qualitative amounts must deduplicate');
assert.strictEqual(Floating.hasCompleteAssets(collected, sampleRecipe), false, 'Recipe with missing catalog PNGs must fall back to classic sketches');

const completeRecipe = {
    steps: [
        {
            tools: ['karahi', 'bowl'],
            ingredients: [
                { name: 'potato', form: 'diced', amount: 2, unit: 'medium' },
                { name: 'green_chilli', form: 'paste', amount: 1.5, unit: 'tsp' }
            ]
        },
        {
            tools: ['tadka_pan'],
            ingredients: [
                { name: 'green_chilli', form: 'paste', amount: 0.5, unit: 'tsp' },
                { name: 'green_chilli', form: 'sliced', amount: 2, unit: 'whole' }
            ]
        }
    ]
};
const completeCollected = Floating.collectRecipeItems(completeRecipe, p => p);
const completeById = Object.fromEntries(completeCollected.map(it => [it.id, it]));
assert.strictEqual(completeById['ing:green_chilli:paste'].totalQtyEn, '2 tsp', 'Decimal amounts 1.5 + 0.5 must sum to 2 tsp');
assert.strictEqual(completeById['ing:green_chilli:sliced'].totalQtyEn, '2', 'unit: whole must be suppressed on non-whole forms like sliced');
assert.strictEqual(Floating.hasCompleteAssets(completeCollected, completeRecipe), true, 'Recipe with all existing PNGs plus optional-art tool (bowl) must enable floating stage');

// Verify mixed volume unit normalization (1.5 tsp + 1.5 tsp -> 1 tbsp)
const mixedVolCollected = Floating.collectRecipeItems({
    steps: [
        { ingredients: [{ name: 'garlic', form: 'paste', amount: 1.5, unit: 'tsp' }] },
        { ingredients: [{ name: 'garlic', form: 'paste', amount: 1, unit: 'tbsp' }] }
    ]
}, p => p);
const mixedById = Object.fromEntries(mixedVolCollected.map(it => [it.id, it]));
assert.strictEqual(mixedById['ing:garlic:paste'].totalQtyEn, '1 1/2 tbsp', '1.5 tsp + 1 tbsp must normalize to 1 1/2 tbsp');

const heroStageHtml = Floating.renderFloatingStageHtml(completeCollected, { isStepStage: false, seedKey: 'test' });
assert.ok(!heroStageHtml.includes('floating-stage-hint'), 'Hero floating stage should not render the removed Urdu hint line');
assert.ok(heroStageHtml.includes('floating-text-en') && heroStageHtml.includes('floating-text-ur'), 'Floating stage items should render stacked EN/UR bilingual spans');
assert.doesNotMatch(floatingJs, /if\s*\(\s*anyMoving\s*\|\|\s*pointerX\s*!==\s*null\s*\)/, 'Floating stage lens must stop its rAF loop once springs settle');

// 6. Verify strict structured ingredients schema, note footnotes, and steps <= ingredients budget across all recipes
const { loadCatalog, loadYamlParser, loadRecipeFile, validateRecipe } = require(path.join(recipesDir, 'validate.js'));
const catalog = loadCatalog();
const jsyaml = loadYamlParser();

let validatedRecipeCount = 0;
for (const entry of fs.readdirSync(recipesDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === 'css' || entry.name === 'js') continue;
    const recipeJsPath = path.join(recipesDir, entry.name, 'recipe.js');
    if (!fs.existsSync(recipeJsPath)) continue;

    const rel = path.relative(rootDir, recipeJsPath);
    const parsed = loadRecipeFile(recipeJsPath, jsyaml);
    const errs = validateRecipe(parsed, catalog, rel);
    assert.deepStrictEqual(errs, [], `Recipe validation failed for ${rel}:\n  - ${errs.join('\n  - ')}`);
    validatedRecipeCount++;
}
assert.ok(validatedRecipeCount >= 5, `Expected at least 5 validated recipes, found ${validatedRecipeCount}`);

// Also validate YAML templates under kitchen/ingredients/
for (const tplName of ['recipe_template.yaml', 'test_recipe.yaml']) {
    const tplPath = path.join(rootDir, 'kitchen', 'ingredients', tplName);
    if (!fs.existsSync(tplPath)) continue;
    const parsed = loadRecipeFile(tplPath, jsyaml);
    const errs = validateRecipe(parsed, catalog, tplName);
    assert.deepStrictEqual(errs, [], `Template validation failed for ${tplName}:\n  - ${errs.join('\n  - ')}`);
}

// 7. Unit tests for validateRecipe edge cases
assert.ok(
    validateRecipe({
        title: 'Test',
        ingredients: [{ section: 'Main', items: ['1 cup Toor Daal'] }],
        steps: [{ section: 'S1', items: ['Cook'] }]
    }, catalog, 'string-item').length > 0,
    'Plain string ingredient must be rejected'
);

assert.ok(
    validateRecipe({
        ingredients: [{ section: 'Main', items: [{ name: 'onion', form: 'whole', amount: 1, unit: 'medium' }] }],
        steps: [{ section: 'S1', items: ['Cook'] }]
    }, catalog, 'missing-title').some(e => e.includes('"title"')),
    'Missing recipe title must be rejected'
);

assert.ok(
    validateRecipe({
        title: 'Test',
        ingredients: [{ section: 'Main', items: [{ name: 'onion', form: 'whole', amount: 1, unit: 'medium' }] }],
        steps: []
    }, catalog, 'empty-steps').some(e => e.includes('"steps"')),
    'Empty recipe steps must be rejected'
);

assert.ok(
    validateRecipe({
        title: 'Test',
        ingredients: [{ section: 'Main', items: [{ name: 'garlick', form: 'paste', amount: 1, unit: 'tsp' }] }],
        steps: [{ section: 'S1', items: ['Cook'] }]
    }, catalog, 'typo-suggestion').some(e => e.includes('Did you mean:') && e.includes('garlic')),
    'Unknown ingredient typo should include a fuzzy suggestion'
);

assert.ok(
    validateRecipe({
        title: 'Test',
        ingredients: [{ section: 'Main', items: [{ name: 'onion', form: 'whole', amount: 1, unit: 'medium', unknownField: true }] }],
        steps: [{ section: 'S1', items: ['Cook'] }]
    }, catalog, 'unknown-field').length > 0,
    'Unknown ingredient field must be rejected'
);

assert.deepStrictEqual(
    validateRecipe({
        title: 'Test',
        ingredients: [{
            section: 'Aromatics',
            items: [
                { name: 'garlic', form: 'diced', amount: 4, unit: 'cloves' },
                { name: 'garlic', form: 'sliced', amount: 2, unit: 'cloves' }
            ]
        }],
        steps: [
            { section: 'Temper', items: ['Temper diced garlic'], ingredients: [{ name: 'garlic', form: 'diced', amount: 4, unit: 'cloves' }] },
            { section: 'Finish', items: ['Top with sliced garlic'], ingredients: [{ name: 'garlic', form: 'sliced', amount: 2, unit: 'cloves' }] }
        ]
    }, catalog, 'separate-forms'),
    [],
    'Separate entries per preparation form must pass'
);

const formMismatchErrors = validateRecipe({
    title: 'Test',
    ingredients: [{ section: 'Aromatics', items: [{ name: 'garlic', form: 'whole', amount: 6, unit: 'cloves' }] }],
    steps: [
        { section: 'Temper', items: ['Temper'], ingredients: [{ name: 'garlic', form: 'diced', amount: 4, unit: 'cloves' }] },
        { section: 'Finish', items: ['Finish'], ingredients: [{ name: 'garlic', form: 'sliced', amount: 2, unit: 'cloves' }] }
    ]
}, catalog, 'form-mismatch');
assert.strictEqual(formMismatchErrors.length, 2, 'Mismatched forms in steps must each report an error');
assert.ok(
    formMismatchErrors[0].includes('"garlic" (form: diced)') &&
    formMismatchErrors[0].includes('"Temper": 4 cloves') &&
    formMismatchErrors[0].includes('"Aromatics": 6 cloves (whole)'),
    `Form mismatch error must name exact ingredient, form, step usage, and declared ingredients; got: ${formMismatchErrors[0]}`
);

const overBudgetErrors = validateRecipe({
    title: 'Test',
    ingredients: [{ section: 'Main', items: [{ name: 'onion', form: 'diced', amount: 1, unit: 'medium' }] }],
    steps: [
        { section: 'S1', items: ['Step 1'], ingredients: [{ name: 'onion', form: 'diced', amount: 0.5, unit: 'medium' }] },
        { section: 'S2', items: ['Step 2'], ingredients: [{ name: 'onion', form: 'diced', amount: 0.75, unit: 'medium' }] }
    ]
}, catalog, 'over-budget');
assert.ok(
    overBudgetErrors.some(e =>
        e.includes('"onion" (form: diced)') &&
        e.includes('"S1": 0.5 medium') &&
        e.includes('"S2": 0.75 medium') &&
        e.includes('"Main": 1 medium') &&
        e.includes('exceeding')
    ),
    `Over-budget error must name exact ingredient, form, step breakdown, and declared total; got: ${overBudgetErrors[0]}`
);

assert.deepStrictEqual(
    validateRecipe({
        title: 'Test',
        ingredients: [{ section: 'Main', items: [{ name: 'garlic', form: 'paste', amount: 1, unit: 'tbsp' }] }],
        steps: [
            { section: 'S1', items: ['Step 1'], ingredients: [{ name: 'garlic', form: 'paste', amount: 1.5, unit: 'tsp' }] },
            { section: 'S2', items: ['Step 2'], ingredients: [{ name: 'garlic', form: 'paste', amount: 1.5, unit: 'tsp' }] }
        ]
    }, catalog, 'volume-conversion'),
    [],
    'Volume conversion (1.5 tsp + 1.5 tsp <= 1 tbsp) must pass'
);

assert.ok(
    validateRecipe({
        title: 'Test',
        ingredients: [{ section: 'Main', items: [{ name: 'garlic', form: 'paste', amount: 1, unit: 'tbsp' }] }],
        steps: [
            { section: 'S1', items: ['Step 1'], ingredients: [{ name: 'garlic', form: 'paste', amount: 4, unit: 'tsp' }] }
        ]
    }, catalog, 'volume-over-budget').some(e => e.includes('exceeding')),
    'Volume over budget (4 tsp > 1 tbsp) must fail'
);

const undeclaredErrors = validateRecipe({
    title: 'Test',
    ingredients: [{ section: 'Main', items: [{ name: 'onion', form: 'whole', amount: 1, unit: 'medium' }] }],
    steps: [
        { section: 'S1', items: ['Step 1'], ingredients: [{ name: 'garlic', form: 'paste', amount: 1, unit: 'tsp' }] }
    ]
}, catalog, 'undeclared-step-ingredient');
assert.ok(
    undeclaredErrors.some(e => e.includes('"garlic" (form: paste)') && e.includes('"S1": 1 tsp') && e.includes('not listed')),
    `Undeclared ingredient error must name exact ingredient, form, and step; got: ${undeclaredErrors[0]}`
);

assert.ok(
    validateRecipe({
        title: 'Test',
        ingredients: [{ section: 'Main', items: [{ name: 'green_chilli', form: 'whole', amount: 5 }] }],
        steps: [
            { section: 'S1', items: ['Step 1'], ingredients: [{ name: 'green_chilli', form: 'whole', amount: '5-6' }] }
        ]
    }, catalog, 'range-over-budget').some(e => e.includes('exceeding')),
    'Step range upper bound (6) exceeding ingredients amount (5) must fail'
);

// 8. Verify formatIngredientItem formatting, BiDi HTML isolation & verbatim note extraction
const engineCtx = {
    window: { addEventListener: () => {} },
    document: { addEventListener: () => {}, documentElement: { dataset: {} } }
};
vm.createContext(engineCtx);
vm.runInContext(catalogJs + '\n' + engineJs, engineCtx);
const { formatIngredientItem } = engineCtx.window.RecipeEngineFormatters;

const checkFormatted = (entry, expectedText, expectedNote) => {
    const res = formatIngredientItem(entry);
    assert.strictEqual(res.text, expectedText);
    assert.strictEqual(res.note, expectedNote);
    assert.ok(res.html.includes('<bdi lang="ur" dir="rtl" class="urdu-inline">'), `Expected BiDi <bdi> wrapper in HTML: ${res.html}`);
};

checkFormatted({ name: 'toor_daal', form: 'dry', amount: '1/2', unit: 'cup' }, '1/2 cup Toor Daal (تور دال)', '');
checkFormatted({ name: 'garlic', form: 'paste', amount: 2, unit: 'tsp', note: 'or 4-6 cloves, minced' }, '2 tsp Garlic paste (لہسن)', 'or 4-6 cloves, minced');
checkFormatted({ name: 'onion', form: 'sliced', amount: '1/2', unit: 'medium', note: 'thinly sliced' }, '1/2 medium Yellow Onion, sliced (پیاز)', 'thinly sliced');
checkFormatted({ name: 'salt', form: 'powder', amount: 'to taste' }, 'Salt, to taste (نمک)', '');
checkFormatted({ name: 'ground_beef', form: 'ground', amount: 500, unit: 'g' }, '500g Ground Beef (گائے کا قیمہ)', '');

console.log('PASS: test_recipes.js passed all checks.');
