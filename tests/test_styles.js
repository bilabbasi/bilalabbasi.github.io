/**
 * tests/test_styles.js
 *
 * Verifies that kitchen.css and recipe.css adhere to design system invariants:
 * - Dynamic CSS variable usage without static fallbacks in :root
 * - Pop badges and category tag styling
 * - Qalam ink brush stroke underline masks and animations
 */

const assert = require('assert');
const fs = require('fs');

const indexCss = fs.readFileSync(__dirname + '/../index.css', 'utf-8');
const officeCss = fs.readFileSync(__dirname + '/../office/office.css', 'utf-8');
const kitchenCss = fs.readFileSync(__dirname + '/../kitchen/kitchen.css', 'utf-8');

assert.doesNotMatch(indexCss, /@import\s+url\(/, 'index.css should not use CSS @import (link Google Fonts in HTML <head>)');
assert.match(indexCss, /--ink-brush-mask/, 'index.css should define --ink-brush-mask');
assert.match(indexCss, /@keyframes qalam-stroke-draw/, 'index.css should define @keyframes qalam-stroke-draw');
assert.doesNotMatch(indexCss, /\.contact-modal/, 'Office-only .contact-modal styles should live in office/office.css, not index.css');
assert.match(officeCss, /\.contact-modal/, 'office/office.css should define .contact-modal');
assert.match(officeCss, /\.stealth-back-link/, 'office/office.css should define .stealth-back-link');

const manifoldStageCss = fs.readFileSync(__dirname + '/../office/manifold-stage.css', 'utf-8');
const manifoldStageJs = fs.readFileSync(__dirname + '/../office/manifold-stage.js', 'utf-8');
assert.match(manifoldStageCss, /\.manifold-stage\.is-collapsed/, 'office/manifold-stage.css should define collapsed stage state');
assert.match(manifoldStageCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)/, 'office/manifold-stage.css should honor prefers-reduced-motion');
assert.match(manifoldStageJs, /OfficeManifoldStage\s*=\s*\{/, 'office/manifold-stage.js should expose window.OfficeManifoldStage API');

// -----------------------------------------------------------------------------
// 1. kitchen/kitchen.css Invariants
// -----------------------------------------------------------------------------
assert.doesNotMatch(kitchenCss, /:root\s*\{[^}]*--text-subtitle/, 'kitchen.css should not hardcode static --text-subtitle in :root');
assert.match(kitchenCss, /var\(--color-accent/, 'kitchen.css should use var(--color-accent) for editorial landmarks');
assert.match(kitchenCss, /var\(--link-color\)/, 'kitchen.css should use var(--link-color) for interactive elements');
assert.match(kitchenCss, /var\(--link-hover\)/, 'kitchen.css should use var(--link-hover)');
assert.match(kitchenCss, /var\(--color-urdu/, 'kitchen.css should use var(--color-urdu)');
assert.match(kitchenCss, /\.urdu-title\s*\{[^}]*color:\s*var\(--color-urdu\)/, '.urdu-title should use var(--color-urdu) in kitchen.css');
assert.match(kitchenCss, /\.column-title\s*\{[^}]*color:\s*var\(--text-body\)/, '.column-title should use secondary structural var(--text-body) in kitchen.css');
assert.match(kitchenCss, /\.nav-item a\.active\s*\{[^}]*color:\s*var\(--link-color\)/, 'active nav tab should use interactive var(--link-color) in kitchen.css');

// Reusable kitchen/layer-stack.css & kitchen/layer-stack.js invariants
const layerStackCss = fs.readFileSync(__dirname + '/../kitchen/layer-stack.css', 'utf-8');
const layerStackJs = fs.readFileSync(__dirname + '/../kitchen/layer-stack.js', 'utf-8');
assert.match(layerStackCss, /\.layer-stack\.is-collapsed/, 'layer-stack.css should define collapsed stack state for sequential unfurl');
assert.match(layerStackCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.layer-stack\s+\.layer-stack-art/, 'layer-stack.css should disable layer-stack transitions under prefers-reduced-motion');
assert.match(layerStackJs, /KitchenLayerStack\s*=\s*\{/, 'layer-stack.js should expose window.KitchenLayerStack API');
assert.match(layerStackJs, /function\s+render\s*\(/, 'layer-stack.js should expose render() for data-driven recipe diagrams');
assert.match(layerStackJs, /function\s+init\s*\(/, 'layer-stack.js should expose init() for declarative HTML stacks');

assert.ok(kitchenCss.includes('.pop-tag') || kitchenCss.includes('.badge-pop'), 'kitchen.css should define .pop-tag or .badge-pop');
assert.match(kitchenCss, /var\(--color-pop/, 'Pop badge should use var(--color-pop)');

assert.match(kitchenCss, /\.nav-item a:hover/, 'All nav links should have hover rules');
assert.match(kitchenCss, /\.recipe-link::after[\s\S]*?mask-image:\s*var\(--ink-brush-mask\)/, 'Recipe links should use --ink-brush-mask');
assert.match(kitchenCss, /\.customs-link::after[\s\S]*?mask-image:\s*var\(--ink-brush-mask\)/, 'Customs links should use --ink-brush-mask');
assert.ok(!kitchenCss.includes('kitchen_bottom_page_menu_button.png'), 'kitchen/kitchen.css should not use the legacy floating watercolor menu button on mobile');
assert.match(kitchenCss, /@media\s*\(max-width:\s*768px\)[\s\S]*?html\s*\{[^}]*scroll-snap-type:\s*none;/, 'mobile kitchen.css should disable scroll-snap-type so accordion toggles do not snap back to the hero');
assert.match(kitchenCss, /@media\s*\(max-width:\s*768px\)[\s\S]*?\.hero-section\s+\.scroll-indicator\s*\{[^}]*border-top:\s*1px solid/, 'mobile .hero-section .scroll-indicator should use the flat hairline-separated bottom bar');

// -----------------------------------------------------------------------------
// 2. Modular recipe stylesheets (kitchen/recipes/css/) Invariants
// -----------------------------------------------------------------------------
const cssDir = __dirname + '/../kitchen/recipes/css';
const recipeBaseCss = fs.readFileSync(cssDir + '/recipe-base.css', 'utf-8');
const recipeSideBySideCss = fs.readFileSync(cssDir + '/recipe-side-by-side.css', 'utf-8');
const recipeStepByStepCss = fs.readFileSync(cssDir + '/recipe-step-by-step.css', 'utf-8');
const recipeProgressBarCss = fs.readFileSync(cssDir + '/recipe-progress-bar.css', 'utf-8');

assert.doesNotMatch(recipeBaseCss, /:root\s*\{[^}]*--text-subtitle/, 'recipe-base.css should not hardcode static --text-subtitle in :root');
assert.match(recipeBaseCss, /var\(--color-accent/, 'recipe-base.css should use var(--color-accent) for section eyebrows');
assert.match(recipeBaseCss, /var\(--link-color/, 'recipe-base.css should use var(--link-color) for interactive nav & controls');
assert.match(recipeBaseCss, /var\(--link-hover/, 'recipe-base.css should use var(--link-hover)');
assert.match(recipeBaseCss, /var\(--color-pop\)/, 'recipe-base.css should use var(--color-pop)');
assert.match(recipeBaseCss, /\.recipe-section-title\s*\{[^}]*color:\s*var\(--color-accent/, '.recipe-section-title should use var(--color-accent)');
assert.match(recipeBaseCss, /\.nav-item a\.active\s*\{[^}]*color:\s*var\(--link-color\)/, 'active recipe nav link should use interactive var(--link-color)');
assert.match(recipeBaseCss, /\.recipe-indicators/, 'recipe-base.css should define .recipe-indicators');
assert.match(recipeBaseCss, /\.nav-item a\.active::after\s*\{[^}]*mask-image:\s*var\(--ink-brush-mask\)/, 'Active back-link should use --ink-brush-mask');

assert.match(recipeSideBySideCss, /#menu \.recipe-section-toggle/, 'recipe-side-by-side.css should style semantic .recipe-section-toggle buttons');
assert.match(recipeSideBySideCss, /\.steps-scroll-container/, 'recipe-side-by-side.css should define .steps-scroll-container');
assert.match(recipeSideBySideCss, /\.scroll-down-btn/, 'recipe-side-by-side.css should define .scroll-down-btn');
assert.match(recipeSideBySideCss, /\.mobile-menu-tab-indicator[\s\S]*?mask-image:\s*var\(--ink-brush-mask\)/, 'mobile/tablet tab indicator should use --ink-brush-mask');
assert.match(recipeSideBySideCss, /\.ingredient-qalam-strike[\s\S]*?mask-image:\s*var\(--ink-brush-mask\)/, 'mobile/tablet ingredient cross-out should use --ink-brush-mask');

assert.match(recipeStepByStepCss, /\.ingredients-centered-page/, 'recipe-step-by-step.css should define .ingredients-centered-page');
assert.match(recipeStepByStepCss, /\.ingredients-centered-list \.menu-item\.is-checked/, 'recipe-step-by-step.css should style crossed-off mise en place items');
assert.match(recipeStepByStepCss, /\.floating-text-en[\s\S]*?mask-image:\s*linear-gradient/, 'recipe-step-by-step.css should define feathered mask wipe on .floating-text-en');
assert.match(recipeStepByStepCss, /\.floating-text-ur[\s\S]*?mask-image:\s*linear-gradient/, 'recipe-step-by-step.css should define feathered mask wipe on .floating-text-ur');
assert.match(recipeStepByStepCss, /\.visual-sticky-column/, 'recipe-step-by-step.css should define .visual-sticky-column');
assert.match(recipeStepByStepCss, /@media\s*\(max-width:\s*900px\)[\s\S]*?\.floating-item(?:,\s*\.floating-item\.is-active)?\s*\{[^}]*width:\s*\d+px;[^}]*height:\s*\d+px;[^}]*contain:\s*layout\s+size;/, 'mobile .floating-item should lock fixed width, height, and contain: layout size to prevent background reflow on Urdu toggle');

assert.match(recipeProgressBarCss, /\.qalam-progress-container/, 'recipe-progress-bar.css should define .qalam-progress-container');
assert.match(recipeProgressBarCss, /\.qalam-step-marker/, 'recipe-progress-bar.css should define .qalam-step-marker');
assert.match(recipeProgressBarCss, /\.qalam-marker-halo/, 'recipe-progress-bar.css should define .qalam-marker-halo');

assert.match(kitchenCss, /body\s*\{[^}]*overflow:\s*visible\s*!important;/, 'kitchen.css must keep body { overflow: visible !important; } so position: sticky works on header.navbar');
assert.match(recipeBaseCss, /body\s*\{[^}]*overflow:\s*visible\s*!important;/, 'recipe-base.css must keep body { overflow: visible !important; } so position: sticky works on header.navbar and .visual-sticky-column');

console.log('PASS: test_styles.js passed all checks.');
