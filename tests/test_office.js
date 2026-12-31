/**
 * tests/test_office.js
 *
 * Verifies the Office sequential manifold choreography (office/manifold-stage.js,
 * office/manifold-stage.css, config.js OFFICE_CONFIG.manifoldAnimation):
 * - Strict isolation from Kitchen theme/layer-stack styles
 * - Analytical damped spring convergence and zero wild overshoot
 * - Pre-paint reduced-motion & disabled fast paths
 * - Deterministic sequential progression (Arrow 1 -> f1 -> Arrow 2 -> f2 -> Dashed Arrow 3 -> fn)
 * - Clean resting settlement (all inline masks/clips/transforms cleared) & click-to-toggle state
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');
const configCode = fs.readFileSync(path.join(rootDir, 'config.js'), 'utf-8');
const stageCode = fs.readFileSync(path.join(rootDir, 'office', 'manifold-stage.js'), 'utf-8');
const stageCss = fs.readFileSync(path.join(rootDir, 'office', 'manifold-stage.css'), 'utf-8');
const officeHtml = fs.readFileSync(path.join(rootDir, 'office', 'index.html'), 'utf-8');

// 1. Strict isolation: /office/ must never reference Kitchen theme or layer-stack assets
assert.doesNotMatch(officeHtml, /js\/theme\.js|layer-stack/, 'office/index.html must never load Kitchen theme.js or layer-stack');
assert.doesNotMatch(stageCss, /var\(--color-accent|var\(--color-urdu|var\(--color-pop|layer-stack/, 'office/manifold-stage.css must remain strictly isolated from Kitchen theme variables');
assert.match(stageCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)/, 'office/manifold-stage.css must honor prefers-reduced-motion');
assert.match(stageCss, /html\.office-manifold-pending/, 'office/manifold-stage.css must guard against first-frame flash');

// Minimal DOM mock for behavioral testing
function makeEl(classes = []) {
    const cls = new Set(classes);
    const attrs = {};
    const listeners = {};
    return {
        style: {},
        dataset: {},
        classList: {
            add: (...c) => c.forEach(x => cls.add(x)),
            remove: (...c) => c.forEach(x => cls.delete(x)),
            contains: (c) => cls.has(c)
        },
        setAttribute: (k, v) => { attrs[k] = String(v); },
        getAttribute: (k) => (k in attrs ? attrs[k] : null),
        removeAttribute: (k) => { delete attrs[k]; },
        addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
        removeEventListener: (ev, fn) => {
            if (listeners[ev]) listeners[ev] = listeners[ev].filter(f => f !== fn);
        },
        dispatch: (ev, payload = {}) => (listeners[ev] || []).forEach(fn => fn(payload)),
        getBoundingClientRect: () => ({ top: 100, bottom: 700, height: 600, width: 400 }),
        querySelectorAll: () => []
    };
}

function createStageHarness({ reducedMotion = false } = {}) {
    const root = makeEl(['office-manifold-pending']);
    const stage = makeEl(['manifold-stage']);
    const parts = {
        '.manifold-base': makeEl(['manifold-layer', 'manifold-base']),
        '.manifold-arrow-1-shaft': makeEl(['manifold-layer', 'manifold-arrow-1-shaft']),
        '.manifold-arrow-1-head': makeEl(['manifold-layer', 'manifold-arrow-1-head']),
        '.manifold-body-1': makeEl(['manifold-layer', 'manifold-body', 'manifold-body-1']),
        '.manifold-label-1': makeEl(['manifold-layer', 'manifold-formula', 'manifold-label-1']),
        '.manifold-arrow-2-shaft': makeEl(['manifold-layer', 'manifold-arrow-2-shaft']),
        '.manifold-arrow-2-head': makeEl(['manifold-layer', 'manifold-arrow-2-head']),
        '.manifold-body-2': makeEl(['manifold-layer', 'manifold-body', 'manifold-body-2']),
        '.manifold-label-2': makeEl(['manifold-layer', 'manifold-formula', 'manifold-label-2']),
        '.manifold-arrow-3-shaft': makeEl(['manifold-layer', 'manifold-arrow-3-shaft']),
        '.manifold-arrow-3-head': makeEl(['manifold-layer', 'manifold-arrow-3-head']),
        '.manifold-body-3': makeEl(['manifold-layer', 'manifold-body', 'manifold-body-3']),
        '.manifold-label-3': makeEl(['manifold-layer', 'manifold-formula', 'manifold-label-3'])
    };
    stage.querySelector = (sel) => parts[sel] || null;
    stage.querySelectorAll = () => [];

    const ctx = {
        window: {
            innerHeight: 900,
            matchMedia: (q) => ({
                matches: q.includes('prefers-reduced-motion') ? reducedMotion : true
            })
        },
        document: {
            documentElement: root,
            querySelector: (sel) => (sel === '.manifold-stage' ? stage : null)
        },
        performance: { now: () => 0 },
        setTimeout,
        clearTimeout,
        console
    };
    vm.createContext(ctx);
    vm.runInContext(configCode + '\n' + stageCode + '\n;globalThis.OFFICE_CONFIG = OFFICE_CONFIG; globalThis.OfficeManifoldStage = window.OfficeManifoldStage;', ctx);
    return { ctx, root, stage, parts };
}

// 2. Config presence & analytical damped spring check
{
    const { ctx } = createStageHarness();
    assert.ok(ctx.OFFICE_CONFIG.manifoldAnimation, 'OFFICE_CONFIG.manifoldAnimation must be defined in config.js');
    assert.strictEqual(ctx.OFFICE_CONFIG.manifoldAnimation.enabled, true, 'manifoldAnimation should be enabled by default');

    const { evalDampedSpring } = ctx.OfficeManifoldStage;
    assert.strictEqual(evalDampedSpring(0, 11.4, 0.90), 1, 'Spring displacement starts at 1 at t=0');
    let minVal = 1;
    for (let t = 0; t <= 1.0; t += 0.01) {
        const v = evalDampedSpring(t, 11.4, 0.90);
        if (v < minVal) minVal = v;
    }
    assert.ok(minVal > -0.02, `Near-critically damped spring should have negligible overshoot (got ${minVal})`);
    assert.ok(Math.abs(evalDampedSpring(0.8, 11.4, 0.90)) < 0.002, 'Spring should settle cleanly by 800ms');
}

// 3. Reduced motion renders immediately expanded with no pending flash class
{
    const { ctx, root, stage } = createStageHarness({ reducedMotion: true });
    const ctrl = ctx.OfficeManifoldStage.init(stage);
    assert.strictEqual(root.classList.contains('office-manifold-pending'), false, 'Reduced motion must clear office-manifold-pending immediately');
    assert.strictEqual(stage.classList.contains('is-expanded'), true, 'Reduced motion must mark stage expanded');
    assert.strictEqual(ctrl.isCollapsed(), false);
    ctrl.destroy();
}

// 4. Disabled option renders statically expanded
{
    const { ctx, root, stage } = createStageHarness();
    const ctrl = ctx.OfficeManifoldStage.init(stage, { enabled: false });
    assert.strictEqual(root.classList.contains('office-manifold-pending'), false);
    assert.strictEqual(stage.classList.contains('is-expanded'), true);
    ctrl.destroy();
}

// 5. Sequential progression via seekTo(ms) and clean settled restoration
{
    const { ctx, stage, parts } = createStageHarness();
    const ctrl = ctx.OfficeManifoldStage.init(stage, { directDelayMs: 99999 });

    // Before launch: upper layers hidden
    assert.strictEqual(stage.classList.contains('is-collapsed'), true);
    assert.strictEqual(parts['.manifold-body-1'].style.opacity, '0');

    // Early Beat 1 (t = 120ms): Arrow 1 is actively climbing while Stage 2 & 3 remain hidden
    ctrl.seekTo(120);
    assert.ok(parts['.manifold-arrow-1-shaft'].style.clipPath.startsWith('inset('), 'Arrow 1 shaft should clip progressively at 120ms');
    assert.notStrictEqual(parts['.manifold-arrow-1-shaft'].style.clipPath, 'inset(100% 0 0 0)');
    assert.strictEqual(parts['.manifold-body-2'].style.opacity, '0', 'Manifold 2 must still be hidden at 120ms');
    assert.strictEqual(parts['.manifold-body-3'].style.opacity, '0', 'Manifold 3 must still be hidden at 120ms');

    // Mid Beat 1 (t = 310ms): Manifold 1 is blooming with feathered watercolor wash mask
    ctrl.seekTo(310);
    assert.ok(Number(parts['.manifold-body-1'].style.opacity) > 0, 'Manifold 1 should be blooming at 310ms');
    assert.ok((parts['.manifold-body-1'].style.maskImage || '').includes('linear-gradient(to top'), 'Manifold 1 should apply upward feathered wash mask');
    assert.strictEqual(parts['.manifold-arrow-2-shaft'].style.opacity, '0', 'Arrow 2 must wait until stage 2 beat');

    // Beat 3 dashed arrow active (t = 1040ms): Stage 1 settled, Arrow 3 climbing
    ctrl.seekTo(1040);
    assert.strictEqual(parts['.manifold-arrow-1-shaft'].style.clipPath, '', 'Arrow 1 should be fully settled at 1040ms');
    assert.ok(parts['.manifold-arrow-3-shaft'].style.clipPath.startsWith('inset('), 'Dashed Arrow 3 should be drawing at 1040ms');
    assert.ok(Number(parts['.manifold-arrow-3-head'].style.opacity) > 0, 'Arrow 3 head should be visible at 1040ms');

    // After total duration: fully settled, zero inline masks/transforms remaining
    const endMs = ctrl.getTotalDurationMs() + 50;
    ctrl.seekTo(endMs);
    assert.strictEqual(stage.classList.contains('is-expanded'), true, 'Stage should be marked is-expanded when settled');
    assert.strictEqual(stage.classList.contains('is-animating'), false, 'is-animating should clear when settled');
    Object.values(parts).forEach(el => {
        assert.strictEqual(el.style.transform || '', '', 'Settled layer should have cleared inline transform');
        assert.strictEqual(el.style.clipPath || '', '', 'Settled layer should have cleared inline clipPath');
        assert.strictEqual(el.style.maskImage || '', '', 'Settled layer should have cleared inline maskImage');
        assert.strictEqual(el.style.opacity || '', '', 'Settled layer should have cleared inline opacity');
    });

    // Click toggle on base (x)
    assert.strictEqual(parts['.manifold-base'].getAttribute('role'), 'button');
    assert.strictEqual(parts['.manifold-base'].getAttribute('aria-pressed'), 'true');
    ctrl.collapse(false);
    assert.strictEqual(ctrl.isCollapsed(), true);
    assert.strictEqual(parts['.manifold-base'].getAttribute('aria-pressed'), 'false');
    ctrl.expand(false);
    assert.strictEqual(ctrl.isCollapsed(), false);
    assert.strictEqual(parts['.manifold-base'].getAttribute('aria-pressed'), 'true');

    ctrl.destroy();
}

console.log('PASS: test_office.js passed all checks.');
