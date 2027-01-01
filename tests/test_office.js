/**
 * tests/test_office.js
 *
 * Verifies the Office sequential manifold choreography (office/manifold-stage.js,
 * office/manifold-stage.css, config.js OFFICE_CONFIG.manifoldAnimation):
 * - Strict isolation from Kitchen theme/layer-stack styles
 * - Analytical damped spring convergence and zero wild overshoot
 * - Pre-paint reduced-motion & disabled fast paths
 * - Beat 0 (large borderless raccoon -> continuous 3D fold + radial 7x7 grid emergence into x)
 * - Beats 1-3 (Arrow 1 -> f1 -> Arrow 2 -> f2 -> Dashed Arrow 3 -> fn)
 * - Clean resting settlement, Office HTML/CSS hygiene & click-to-toggle accessibility state
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');
const configCode = fs.readFileSync(path.join(rootDir, 'config.js'), 'utf-8');
const stageCode = fs.readFileSync(path.join(rootDir, 'office', 'manifold-stage.js'), 'utf-8');
const stageCss = fs.readFileSync(path.join(rootDir, 'office', 'manifold-stage.css'), 'utf-8');
const officeCss = fs.readFileSync(path.join(rootDir, 'office', 'office.css'), 'utf-8');
const officeJs = fs.readFileSync(path.join(rootDir, 'office', 'office.js'), 'utf-8');
const officeHtml = fs.readFileSync(path.join(rootDir, 'office', 'index.html'), 'utf-8');

// 1. Strict isolation & Office markup/CSS hygiene
assert.doesNotMatch(officeHtml, /js\/theme\.js|layer-stack/, 'office/index.html must never load Kitchen theme.js or layer-stack');
assert.doesNotMatch(officeHtml, /loading="eager"/, 'office/index.html should not repeat default loading="eager" attributes');
assert.match(officeHtml, /<h1[^>]*id="main-title"[^>]*>[^<\s][^<]*<\/h1>/, 'office/index.html should pre-populate #main-title for first paint');
assert.match(officeHtml, /<h2[^>]*id="main-subtitle"[^>]*>[^<\s][^<]*<\/h2>/, 'office/index.html should pre-populate #main-subtitle for first paint');
assert.match(officeHtml, /id="contact-cancel"/, 'office/index.html contact modal should include a Cancel button');
assert.match(officeHtml, /id="contact-form-copy-btn"/, 'office/index.html contact modal should offer upfront Copy email');
assert.match(officeHtml, /id="contact-edit-btn"/, 'office/index.html contact fallback should allow returning to edit draft');
assert.doesNotMatch(officeCss, /\.sketch-img\b/, 'office/office.css should not retain dead .sketch-img rules');
assert.match(officeCss, /\.bio-contact-trigger\s*\{[^}]*font-weight:\s*500;[^}]*color:\s*var\(--text-title/, 'office/office.css should distinguish .bio-contact-trigger with Charcoal Ink medium typography');
assert.match(officeCss, /\.bio-contact-trigger:focus-visible\s*\{[^}]*box-shadow:/, 'office/office.css should provide a visible focus ring on .bio-contact-trigger');
assert.doesNotMatch(officeJs, /form\.reset\s*\(/, 'office/office.js should preserve the user draft rather than wiping it with form.reset() on submit');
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
        '.manifold-plate-grid': makeEl(['manifold-plate-img', 'manifold-plate-grid']),
        '.manifold-plate-frame': makeEl(['manifold-plate-img', 'manifold-plate-frame']),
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
    assert.ok(ctx.OFFICE_CONFIG.manifoldAnimation.introDropMs > 0, 'introDropMs must be positive');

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

// 5. Borderless capture -> rigid 3D drop -> sequential arrows & manifolds -> clean settlement
{
    const { ctx, stage, parts } = createStageHarness();
    const ctrl = ctx.OfficeManifoldStage.init(stage, { directDelayMs: 99999 });

    // Before launch: collapsed into big borderless raccoon
    assert.strictEqual(stage.classList.contains('is-collapsed'), true);
    assert.strictEqual(parts['.manifold-base'].getAttribute('role'), 'button');
    assert.strictEqual(parts['.manifold-base'].getAttribute('tabindex'), '0');
    assert.strictEqual(parts['.manifold-base'].getAttribute('aria-pressed'), 'false');

    // Beat 0 start (t = 0ms): large borderless raccoon (scale 1.76), grid & frame completely hidden
    ctrl.seekTo(0);
    assert.ok(parts['.manifold-base'].style.transform.includes('scale(1.7600)'), 'Raccoon opens at larger scale(1.76)');
    assert.ok(!parts['.manifold-base'].style.transform.includes('rotateX('), 'Zero 3D tilt at t=0');
    assert.strictEqual(parts['.manifold-plate-frame'].style.opacity, '0', 'Outer frame hidden at t=0');
    assert.strictEqual(parts['.manifold-plate-grid'].style.opacity, '0', '7x7 grid hidden at t=0');
    assert.strictEqual(parts['.manifold-label-0'].style.opacity, '0', 'x formula waits until plane lands');
    assert.strictEqual(parts['.manifold-body-1'].style.opacity, '0', 'Manifold 1 hidden at t=0');

    // Beat 0 mid-transition (t = 320ms): 3D fold AND frame/7x7 grid emergence happen simultaneously in one motion
    ctrl.seekTo(320);
    assert.ok(parts['.manifold-base'].style.transform.includes('perspective('), 'Plate tilts in 3D during mid-transition');
    assert.ok(parts['.manifold-base'].style.transform.includes('rotateX('), 'Plate pitches in rotateX during mid-transition');
    assert.ok(parts['.manifold-base'].style.transform.includes('rotateZ(-'), 'Plate rotates -45deg during mid-transition');
    assert.ok(Number(parts['.manifold-plate-frame'].style.opacity) > 0.5, 'Outer frame emerges naturally mid-transition');
    assert.ok(Number(parts['.manifold-plate-grid'].style.opacity) > 0.5, '7x7 grid blooms naturally mid-transition');
    assert.ok((parts['.manifold-plate-grid'].style.maskImage || '').includes('radial-gradient('), 'Grid blooms radially mid-transition');

    // Beat 1 early (t = 860ms): plate landed in isometric diamond with full grid, Arrow 1 climbing while Stage 2 & 3 stay hidden
    ctrl.seekTo(860);
    assert.strictEqual(parts['.manifold-plate-frame'].style.opacity, '', 'Outer frame fully settled');
    assert.strictEqual(parts['.manifold-plate-grid'].style.maskImage, '', 'Grid radial mask cleared');
    assert.ok(parts['.manifold-base'].style.transform.includes('rotateX(61deg) rotateZ(-45deg)'), 'Plate lands cleanly at exact diamond angles');
    assert.ok(parts['.manifold-arrow-1-shaft'].style.clipPath.startsWith('inset('), 'Arrow 1 shaft clips progressively at 860ms');
    assert.notStrictEqual(parts['.manifold-arrow-1-shaft'].style.clipPath, 'inset(100% 0 0 0)');
    assert.strictEqual(parts['.manifold-body-2'].style.opacity, '0', 'Manifold 2 still hidden at 860ms');
    assert.strictEqual(parts['.manifold-body-3'].style.opacity, '0', 'Manifold 3 still hidden at 860ms');

    // Beat 1 mid (t = 1050ms): Manifold 1 blooming with feathered watercolor wash mask
    ctrl.seekTo(1050);
    assert.ok(Number(parts['.manifold-body-1'].style.opacity) > 0, 'Manifold 1 blooming at 1050ms');
    assert.ok((parts['.manifold-body-1'].style.maskImage || '').includes('linear-gradient(to top'), 'Manifold 1 applies upward feathered wash mask');
    assert.strictEqual(parts['.manifold-arrow-2-shaft'].style.opacity, '0', 'Arrow 2 waits until stage 2 beat');

    // Beat 3 dashed arrow active (t = 1780ms): Stage 1 settled, Arrow 3 climbing
    ctrl.seekTo(1780);
    assert.strictEqual(parts['.manifold-arrow-1-shaft'].style.clipPath, '', 'Arrow 1 settled at 1780ms');
    assert.ok(parts['.manifold-arrow-3-shaft'].style.clipPath.startsWith('inset('), 'Dashed Arrow 3 drawing at 1780ms');
    assert.ok(Number(parts['.manifold-arrow-3-head'].style.opacity) > 0, 'Arrow 3 head visible at 1780ms');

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

    // Click toggle between expanded diamond and collapsed big borderless raccoon
    assert.strictEqual(parts['.manifold-base'].getAttribute('aria-pressed'), 'true');
    ctrl.collapse(false);
    assert.strictEqual(ctrl.isCollapsed(), true);
    assert.strictEqual(parts['.manifold-base'].getAttribute('aria-pressed'), 'false');
    ctrl.expand(false);
    assert.strictEqual(ctrl.isCollapsed(), false);
    assert.strictEqual(parts['.manifold-base'].getAttribute('aria-pressed'), 'true');

    ctrl.destroy();
}

// 6. Manual expand() cancels any pending IntersectionObserver auto-launch
{
    const { ctx, stage } = createStageHarness();
    let disconnected = false;
    let observed = false;
    stage.getBoundingClientRect = () => ({ top: 1200, bottom: 1800, height: 600, width: 300 });
    ctx.IntersectionObserver = class {
        constructor(cb) { this.cb = cb; }
        observe() { observed = true; }
        disconnect() { disconnected = true; }
    };
    const ctrl = ctx.OfficeManifoldStage.init(stage, { directDelayMs: 0 });
    assert.strictEqual(observed, true, 'Below-fold stage should wait on IntersectionObserver');
    ctrl.expand(false);
    assert.strictEqual(disconnected, true, 'Manual expand() must disconnect pending IntersectionObserver');
    ctrl.destroy();
}

console.log('PASS: test_office.js passed all checks.');
