/**
 * tests/test_theme.js
 *
 * Verifies that theme colors defined in config.js (theme.anchor, theme.distinct,
 * theme.pop, theme.urdu) propagate dynamically into CSS variables on kitchen and recipe
 * pages, while remaining strictly isolated from the office page.
 */

const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const configCode = fs.readFileSync(__dirname + '/../config.js', 'utf-8');
const themeCode = fs.readFileSync(__dirname + '/../js/theme.js', 'utf-8');
const combinedThemeCode = configCode + '\n' + themeCode;

function createEnvironment(pathname, hasKitchenStylesheet = false, hasAnimLayerStack = false) {
    const styles = {};
    const classSet = new Set();
    const context = {
        window: {
            location: { pathname }
        },
        document: {
            documentElement: {
                classList: {
                    add: (c) => classSet.add(c),
                    remove: (c) => classSet.delete(c),
                    contains: (c) => classSet.has(c)
                },
                style: {
                    setProperty: (prop, val) => { styles[prop] = val; },
                    getPropertyValue: (prop) => styles[prop]
                }
            },
            querySelector: (sel) => {
                if (sel.includes('layer-stack.css')) {
                    return hasAnimLayerStack ? {} : null;
                }
                if (hasKitchenStylesheet && (sel.includes('kitchen.css') || sel.includes('recipe.css'))) {
                    return {};
                }
                return null;
            },
            addEventListener: () => {}
        },
        console: console
    };
    vm.createContext(context);
    return { context, styles, classSet };
}

// -----------------------------------------------------------------------------
// 1. Theme Configuration & Dynamic Injection on Kitchen Pages
// -----------------------------------------------------------------------------
{
    const { context, styles, classSet } = createEnvironment('/kitchen/index.html', true, true);
    vm.runInContext(combinedThemeCode + '\n;globalThis.KITCHEN_CONFIG = KITCHEN_CONFIG;', context);

    assert.ok(context.KITCHEN_CONFIG.layerStack, 'KITCHEN_CONFIG.layerStack must exist');
    assert.strictEqual(classSet.has('layer-stack-pending'), true, 'Page with layer-stack.css[data-animate-on-load] should arm layer-stack-pending before first paint');

    const theme = context.KITCHEN_CONFIG.theme;
    assert.ok(theme, 'KITCHEN_CONFIG.theme must exist');
    assert.ok(theme.canvas, 'theme.canvas must be defined');
    assert.ok(theme.ink, 'theme.ink must be defined');
    assert.ok(theme.body, 'theme.body must be defined');
    assert.ok(theme.anchor, 'theme.anchor must be defined');
    assert.ok(theme.distinct, 'theme.distinct must be defined');
    assert.ok(theme.accent, 'theme.accent must be defined');
    assert.ok(theme.pop, 'theme.pop must be defined');
    assert.ok(theme.urdu, 'theme.urdu must be defined');

    assert.strictEqual(styles['--bg-main'], theme.canvas, '--bg-main should match theme.canvas');
    assert.strictEqual(styles['--text-title'], theme.ink, '--text-title should match theme.ink');
    assert.strictEqual(styles['--text-body'], theme.body, '--text-body should match theme.body');
    assert.strictEqual(styles['--link-color'], theme.anchor, '--link-color should match theme.anchor (interactive)');
    assert.strictEqual(styles['--link-hover'], theme.distinct, '--link-hover should match theme.distinct (interactive hover)');
    assert.strictEqual(styles['--color-accent'], theme.accent, '--color-accent should match theme.accent (heritage/editorial)');
    assert.strictEqual(styles['--text-subtitle'], theme.accent, '--text-subtitle should match theme.accent (heritage/editorial)');
    assert.strictEqual(styles['--color-pop'], theme.pop, '--color-pop should match theme.pop');
    assert.strictEqual(styles['--color-urdu'], theme.urdu, '--color-urdu should match theme.urdu');
    assert.ok(styles['--font-urdu'] && styles['--font-urdu'].includes(theme.urduFont.family), '--font-urdu should include theme.urduFont.family');

    // Test dynamic runtime color updates & accent fallback inheritance via KITCHEN_CONFIG.applyTheme()
    assert.strictEqual(typeof context.KITCHEN_CONFIG.applyTheme, 'function');
    theme.canvas = '#fbf9f5';
    theme.anchor = '#123456';
    theme.accent = '#1f4e5f';
    theme.urdu = null;
    theme.pop = null;
    context.KITCHEN_CONFIG.applyTheme();
    assert.strictEqual(styles['--bg-main'], '#fbf9f5', 'Dynamic update propagates to --bg-main');
    assert.strictEqual(styles['--link-color'], '#123456', 'Dynamic update propagates to --link-color');
    assert.strictEqual(styles['--color-accent'], '#1f4e5f', 'Dynamic update propagates to --color-accent');
    assert.strictEqual(styles['--text-subtitle'], '#1f4e5f', 'Dynamic update propagates to --text-subtitle');
    assert.strictEqual(styles['--color-urdu'], '#1f4e5f', 'Omitted/null theme.urdu inherits theme.accent');
    assert.strictEqual(styles['--color-pop'], '#1f4e5f', 'Omitted/null theme.pop inherits theme.accent');

    // Test explicit Urdu decoupling from accent
    theme.urdu = '#b83b14';
    context.KITCHEN_CONFIG.applyTheme();
    assert.strictEqual(styles['--color-urdu'], '#b83b14', 'Explicit theme.urdu decouples Urdu from theme.accent');
}

// -----------------------------------------------------------------------------
// 2. Recipe Pages Theme Propagation
// -----------------------------------------------------------------------------
{
    const { context, styles } = createEnvironment('/kitchen/recipes/yellowdaal/index.html', true);
    vm.runInContext(combinedThemeCode + '\n;globalThis.KITCHEN_CONFIG = KITCHEN_CONFIG;', context);

    const theme = context.KITCHEN_CONFIG.theme;
    assert.strictEqual(styles['--bg-main'], theme.canvas, 'Recipe page bg-main matches theme.canvas');
    assert.strictEqual(styles['--color-accent'], theme.accent, 'Recipe page color-accent matches theme.accent');
    assert.strictEqual(styles['--text-subtitle'], theme.accent, 'Recipe page text-subtitle matches theme.accent');
    assert.strictEqual(styles['--link-color'], theme.anchor, 'Recipe page link-color matches theme.anchor');
    assert.strictEqual(styles['--color-pop'], theme.pop, 'Recipe page color-pop matches theme.pop');
    assert.strictEqual(styles['--color-urdu'], theme.urdu, 'Recipe page color-urdu matches theme.urdu');
}

// -----------------------------------------------------------------------------
// 3. Strict Office Page Isolation (Zero Style Bleed)
// -----------------------------------------------------------------------------
{
    const { context, styles, classSet } = createEnvironment('/office/index.html', false, false);
    vm.runInContext(combinedThemeCode, context);

    assert.strictEqual(classSet.has('layer-stack-pending'), false, 'Office page must not receive layer-stack-pending');

    assert.strictEqual(styles['--bg-main'], undefined, 'Office page must not have --bg-main overridden');
    assert.strictEqual(styles['--text-title'], undefined, 'Office page must not have --text-title overridden');
    assert.strictEqual(styles['--text-body'], undefined, 'Office page must not have --text-body overridden');
    assert.strictEqual(styles['--link-color'], undefined, 'Office page must not have --link-color applied');
    assert.strictEqual(styles['--color-accent'], undefined, 'Office page must not have --color-accent applied');
    assert.strictEqual(styles['--text-subtitle'], undefined, 'Office page must not have --text-subtitle applied');
    assert.strictEqual(styles['--color-pop'], undefined, 'Office page must not have --color-pop applied');
    assert.strictEqual(styles['--color-urdu'], undefined, 'Office page must not have --color-urdu applied');
    assert.strictEqual(styles['--font-urdu'], undefined, 'Office page must not have --font-urdu applied');
}

// -----------------------------------------------------------------------------
// 4. Isolation on Local file:/// URLs with "kitchen" in parent directory
// -----------------------------------------------------------------------------
{
    const { context, styles } = createEnvironment('/Users/bilalabbasi/kitchen-workspace/site/office/index.html', false);
    vm.runInContext(combinedThemeCode, context);

    assert.strictEqual(styles['--link-color'], undefined, 'Ancestor folder containing "kitchen" must not bleed into office page');
    assert.strictEqual(styles['--text-subtitle'], undefined, 'Ancestor folder containing "kitchen" must not bleed into office page');
}

console.log('PASS: test_theme.js passed all checks.');
