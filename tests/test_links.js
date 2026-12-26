/**
 * tests/test_links.js
 *
 * Verifies that all local HTML asset/script/stylesheet references,
 * navigation targets, and recipe URLs in config.js exist on disk.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');

// 1. Verify all recipes, nav paths, and office bioFile in config.js resolve to existing directories/files
const configCode = fs.readFileSync(path.join(rootDir, 'config.js'), 'utf-8');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(configCode + '\n;globalThis.KITCHEN_CONFIG = KITCHEN_CONFIG; globalThis.OFFICE_CONFIG = OFFICE_CONFIG;', ctx);

if (ctx.OFFICE_CONFIG && ctx.OFFICE_CONFIG.bioFile) {
    const bioFilePath = path.resolve(rootDir, 'office', ctx.OFFICE_CONFIG.bioFile);
    assert.ok(fs.existsSync(bioFilePath), `Missing office bioFile: ${ctx.OFFICE_CONFIG.bioFile}`);
    const bioMd = fs.readFileSync(bioFilePath, 'utf-8').trim();
    assert.ok(bioMd.length > 0, `Office bioFile is empty: ${ctx.OFFICE_CONFIG.bioFile}`);
    const marked = require(path.join(rootDir, 'assets', 'marked.min.js'));
    const parsedHtml = marked.parse(bioMd);
    assert.ok(parsedHtml.includes('<p>'), 'Parsed office bio.md should render paragraph HTML');
}

(ctx.KITCHEN_CONFIG.recipes || []).forEach(recipe => {
    const recipeDir = path.join(rootDir, 'kitchen', recipe.url);
    assert.ok(fs.existsSync(path.join(recipeDir, 'index.html')), `Missing index.html for recipe: ${recipe.url}`);
    assert.ok(fs.existsSync(path.join(recipeDir, 'recipe.js')), `Missing recipe.js for recipe: ${recipe.url}`);
});

(ctx.KITCHEN_CONFIG.nav || []).forEach(item => {
    if (item.isText || item.path === undefined) return;
    const target = path.join(rootDir, item.path, 'index.html');
    assert.ok(fs.existsSync(target), `Missing index.html for nav item "${item.id}": ${item.path}`);
});

// 2. Verify local href/src attributes in every HTML page resolve to real files
function findHtmlFiles(dir) {
    let results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            results = results.concat(findHtmlFiles(full));
        } else if (entry.name.endsWith('.html')) {
            results.push(full);
        }
    }
    return results;
}

const htmlFiles = findHtmlFiles(rootDir);
for (const htmlFile of htmlFiles) {
    // Strip only inline script bodies so <script src="..."> attributes stay validated
    const html = fs.readFileSync(htmlFile, 'utf-8').replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi, '$1$2');
    const dir = path.dirname(htmlFile);
    const matches = [...html.matchAll(/(?:href|src)="([^"]+)"/g)];
    for (const [, ref] of matches) {
        if (/^(https?:|mailto:|#|data:)/.test(ref)) continue;
        assert.ok(!/\?v=/.test(ref), `Cache-busting query string "${ref}" breaks file:/// in ${path.relative(rootDir, htmlFile)}`);
        const resolved = path.resolve(dir, ref);
        assert.ok(fs.existsSync(resolved), `Broken reference "${ref}" in ${path.relative(rootDir, htmlFile)}`);
    }
}

// 3. Verify zero CSS @import statements across all local stylesheets
function findCssFiles(dir) {
    let results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            results = results.concat(findCssFiles(full));
        } else if (entry.name.endsWith('.css')) {
            results.push(full);
        }
    }
    return results;
}

for (const cssFile of findCssFiles(rootDir)) {
    const css = fs.readFileSync(cssFile, 'utf-8');
    assert.doesNotMatch(css, /@import\b/i, `CSS @import is forbidden (breaks parallel loading / file:///) in ${path.relative(rootDir, cssFile)}`);
}

// 4. Verify file:/// companion essay JS wrappers stay in sync with Markdown sources
for (const [mdRel, jsRel, globalVar] of [
    ['kitchen/customs/this_space.md', 'kitchen/customs/this_space.js', 'KITCHEN_CUSTOMS_MD'],
    ['kitchen/ammi/us.md', 'kitchen/ammi/us.js', 'KITCHEN_AMMI_MD'],
]) {
    const mdText = fs.readFileSync(path.join(rootDir, mdRel), 'utf-8').trim();
    const jsText = fs.readFileSync(path.join(rootDir, jsRel), 'utf-8');
    const essayCtx = { window: {} };
    vm.createContext(essayCtx);
    vm.runInContext(jsText, essayCtx);
    assert.strictEqual(
        (essayCtx.window[globalVar] || '').trim(),
        mdText,
        `${jsRel} (${globalVar}) must stay in sync with ${mdRel}`
    );
}

console.log('PASS: test_links.js passed all checks.');
