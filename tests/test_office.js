/**
 * tests/test_office.js
 *
 * Verifies the Office sequential manifold choreography (office/manifold-stage.js,
 * office/manifold-stage.css, config.js OFFICE_CONFIG.manifoldAnimation):
 * - Strict isolation from Kitchen theme/layer-stack styles
 * - Analytical damped spring convergence and zero wild overshoot
 * - Pre-paint reduced-motion & disabled fast paths
 * - Unified single-plane 3D fold from flat upright square into isometric diamond x
 * - Sequential propagation (Arrow 1 -> f1 -> Arrow 2 -> f2 -> Dashed Arrow 3 -> fn)
 * - Clean resting settlement & click-to-toggle accessibility state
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
    const customProps = {};
    return {
        style: {
            setProperty: (k, v) => { customProps[k] = v; },
            getPropertyValue: (k) => customProps[k] || ''
        },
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
        '.manifold-label-0': makeEl(['manifold-layer', 'manifold-label-0']),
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

// 5. Unified single-plane 3D drop -> sequential arrows & manifolds -> clean settlement
{
    const { ctx, stage, parts } = createStageHarness();
    const ctrl = ctx.OfficeManifoldStage.init(stage, { directDelayMs: 99999 });

    // Before launch: collapsed into centered flat raccoon plate
    assert.strictEqual(stage.classList.contains('is-collapsed'), true);
    assert.strictEqual(parts['.manifold-base'].getAttribute('role'), 'button');
    assert.strictEqual(parts['.manifold-base'].getAttribute('tabindex'), '0');
    assert.strictEqual(parts['.manifold-base'].getAttribute('aria-pressed'), 'false');

    // Beat 0 start (t = 0ms): unified plate stands upright flat (no rotateX/rotateZ)
    ctrl.seekTo(0);
    assert.ok(parts['.manifold-base'].style.transform.includes('translate3d(0, -184.67%, 0)'), 'Plate starts centered flat at t=0');
    assert.ok(!parts['.manifold-base'].style.transform.includes('rotateX('), 'Plate has zero tilt at t=0');
    assert.strictEqual(parts['.manifold-label-0'].style.opacity, '0', 'x formula waits until plane lands');
    assert.strictEqual(parts['.manifold-body-1'].style.opacity, '0', 'Manifold 1 hidden at t=0');

    // Beat 0 mid-drop (t = 350ms): single rigid plate actively folding in 3D perspective
    ctrl.seekTo(350);
    assert.ok(parts['.manifold-base'].style.transform.includes('perspective('), 'Plate uses 3D perspective mid-drop');
    assert.ok(parts['.manifold-base'].style.transform.includes('rotateX('), 'Plate pitches in rotateX mid-drop');
    assert.ok(parts['.manifold-base'].style.transform.includes('rotateZ(-'), 'Plate rotates -45deg into diamond mid-drop');

    // Beat 1 early (t = 740ms): plate landed in isometric diamond, Arrow 1 climbing while Stage 2 & 3 stay hidden
    ctrl.seekTo(740);
    assert.ok(parts['.manifold-base'].style.transform.includes('rotateX(61deg) rotateZ(-45deg)'), 'Plate lands cleanly at exact diamond angles');
    assert.ok(parts['.manifold-arrow-1-shaft'].style.clipPath.startsWith('inset('), 'Arrow 1 shaft clips progressively at 740ms');
    assert.notStrictEqual(parts['.manifold-arrow-1-shaft'].style.clipPath, 'inset(100% 0 0 0)');
    assert.strictEqual(parts['.manifold-body-2'].style.opacity, '0', 'Manifold 2 still hidden at 740ms');
    assert.strictEqual(parts['.manifold-body-3'].style.opacity, '0', 'Manifold 3 still hidden at 740ms');

    // Beat 1 mid (t = 930ms): Manifold 1 blooming with feathered watercolor wash mask
    ctrl.seekTo(930);
    assert.ok(Number(parts['.manifold-body-1'].style.opacity) > 0, 'Manifold 1 blooming at 930ms');
    assert.ok((parts['.manifold-body-1'].style.maskImage || '').includes('linear-gradient(to top'), 'Manifold 1 applies upward feathered wash mask');
    assert.strictEqual(parts['.manifold-arrow-2-shaft'].style.opacity, '0', 'Arrow 2 waits until stage 2 beat');

    // Beat 3 dashed arrow active (t = 1660ms): Stage 1 settled, Arrow 3 climbing
    ctrl.seekTo(1660);
    assert.strictEqual(parts['.manifold-arrow-1-shaft'].style.clipPath, '', 'Arrow 1 settled at 1660ms');
    assert.ok(parts['.manifold-arrow-3-shaft'].style.clipPath.startsWith('inset('), 'Dashed Arrow 3 drawing at 1660ms');
    assert.ok(Number(parts['.manifold-arrow-3-head'].style.opacity) > 0, 'Arrow 3 head visible at 1660ms');

    // Settled state: all inline overrides cleared so CSS owns exact resting poses
    const endMs = ctrl.getTotalDurationMs() + 50;
    ctrl.seekTo(endMs);
    assert.strictEqual(stage.classList.contains('is-expanded'), true);
    assert.strictEqual(stage.classList.contains('is-animating'), false);
    Object.values(parts).forEach(el => {
        assert.strictEqual(el.style.transform || '', '', 'Settled layer clears inline transform');
        assert.strictEqual(el.style.clipPath || '', '', 'Settled layer clears inline clipPath');
        assert.strictEqual(el.style.maskImage || '', '', 'Settled layer clears inline maskImage');
        assert.strictEqual(el.style.opacity || '', '', 'Settled layer clears inline opacity');
    });

    // Click toggle between expanded diamond and collapsed flat square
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
