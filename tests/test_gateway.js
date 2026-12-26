/**
 * tests/test_gateway.js
 *
 * Verifies gateway shell markup, GATEWAY_CONFIG contract, transition styles,
 * and KitchenPotTransition runtime behavior (unmasking safety + wave/splash knobs).
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');

// 1. Gateway HTML shell & modular script wiring
const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
for (const marker of [
    'id="gateway-title"',
    'id="gateway-reel"',
    'id="reel-track"',
    'reel-baseline-anchor',
    'class="gateway-divider-line"',
    'id="gateway-links"',
    'assets/matter.min.js',
    'js/kitchen-pot.js',
    'js/london-runner.js',
    'js/gateway-transitions.js',
    'js/gateway.js'
]) {
    assert(indexHtml.includes(marker), `index.html must include ${marker}`);
}
for (const relScript of ['assets/matter.min.js', 'js/kitchen-pot.js', 'js/london-runner.js', 'js/gateway-transitions.js', 'js/gateway.js']) {
    assert(fs.existsSync(path.join(rootDir, relScript)), `${relScript} must exist locally for file:/// compatibility`);
}

// 2. GATEWAY_CONFIG contract (evaluated directly)
const configCode = fs.readFileSync(path.join(rootDir, 'config.js'), 'utf8');
const configCtx = {};
vm.runInNewContext(configCode + '\n;globalThis.GATEWAY_CONFIG = GATEWAY_CONFIG;', configCtx);
const gatewayCfg = configCtx.GATEWAY_CONFIG;
assert(gatewayCfg && gatewayCfg.reel && Array.isArray(gatewayCfg.reel.items), 'GATEWAY_CONFIG.reel.items must be defined');
assert.strictEqual(typeof gatewayCfg.reel.introRoll, 'boolean', 'GATEWAY_CONFIG.reel.introRoll must be a boolean');
assert.strictEqual(typeof gatewayCfg.reel.introSpinItems, 'number', 'GATEWAY_CONFIG.reel.introSpinItems must be a number');
assert.strictEqual(typeof gatewayCfg.reel.introDuration, 'number', 'GATEWAY_CONFIG.reel.introDuration must be a number');

const gatewayJs = fs.readFileSync(path.join(rootDir, 'js', 'gateway.js'), 'utf8');
assert(gatewayJs.includes('function startIntroRoll()'), 'js/gateway.js must implement startIntroRoll()');
assert(gatewayJs.includes('function pickRandomLandingIndex()'), 'js/gateway.js must pick a random landing descriptor on arrival');
assert(gatewayJs.includes('event && event.persisted'), 'pageshow handler must not cancel initial intro roll on fresh page load');

const hexColorRe = /^#[0-9a-fA-F]{6,8}$/;
const scientist = gatewayCfg.reel.items.find(it => it.id === 'scientist');
const cook = gatewayCfg.reel.items.find(it => it.id === 'cook');
const runner = gatewayCfg.reel.items.find(it => it.id === 'runner');
assert(scientist && hexColorRe.test(scientist.color), 'scientist reel item must configure a hex color');
assert(cook && hexColorRe.test(cook.color), 'cook reel item must configure a hex color');
assert(runner && hexColorRe.test(runner.color), 'runner reel item must configure a hex color');
assert(
    Array.isArray(gatewayCfg.secondaryLinks) && gatewayCfg.secondaryLinks.some(l => l.label === 'London Marathon 2027' && l.target === 'runner'),
    'GATEWAY_CONFIG.secondaryLinks must configure London Marathon 2027 runner link'
);

const pt = gatewayCfg.portalTransition;
assert(pt && typeof pt === 'object', 'GATEWAY_CONFIG.portalTransition must exist');
for (const key of [
    'curtainBounce',
    'curtainBounceTilt',
    'potSinkDuration',
    'potWaveAmplitude',
    'potWaveDamping',
    'potSplashIntensity',
    'potSplashDroplets',
    'londonFallDuration',
    'londonCatchDuration',
    'londonPauseDuration',
    'londonRunDuration',
    'londonStrideHeight',
    'londonStrideCount',
    'londonSkylineHeight',
    'londonSkylineStagger'
]) {
    assert(typeof pt[key] === 'number', `portalTransition.${key} must be a number`);
}
assert.strictEqual(pt.runnerMode, 'london', 'portalTransition.runnerMode must default to "london"');

// 3. Gateway & arrival transition CSS hooks (in index.css on wip/*)
const indexCss = fs.readFileSync(path.join(rootDir, 'index.css'), 'utf8');
assert(indexCss.includes('.gateway-divider-line'), 'index.css must style .gateway-divider-line');
assert(indexCss.includes('.gateway-card.is-exiting'), 'index.css must style .gateway-card.is-exiting');
assert(indexCss.includes('.gateway-footer.is-exiting'), 'index.css must style .gateway-footer.is-exiting');
assert(indexCss.includes('.gateway-pot-wave-canvas'), 'index.css must style .gateway-pot-wave-canvas');
assert(indexCss.includes('.gateway-london-skyline-mask'), 'index.css must style .gateway-london-skyline-mask');
assert(indexCss.includes('.gateway-london-phrase'), 'index.css must style .gateway-london-phrase');
assert(indexCss.includes('@keyframes page-enter'), 'index.css must define @keyframes page-enter');

// 4. KitchenPotTransition behavioral tests (shared harness)
const kitchenPotJs = fs.readFileSync(path.join(rootDir, 'js', 'kitchen-pot.js'), 'utf8');

function runPotHarness(overrides = {}, timestamps = []) {
    let now = 0;
    const rafQueue = [];
    const phraseEl = { style: {} };
    const waveRemoveVisibility = [];
    let splashFills = 0;
    let maxWaveDisp = 0;
    let completed = false;
    const horizonY = 420;

    const makeCtx = (kind) => ({
        save() {}, restore() {}, setTransform() {}, clearRect() {},
        beginPath() {}, moveTo() {}, closePath() {},
        quadraticCurveTo() {}, stroke() {}, rect() {}, clip() {},
        translate() {}, rotate() {}, scale() {},
        lineTo(x, y) {
            if (kind === 'wave' && y < 700) {
                maxWaveDisp = Math.max(maxWaveDisp, Math.abs(y - horizonY));
            }
        },
        fill() {
            if (kind === 'splash') splashFills++;
        }
    });

    const sandbox = {
        window: {
            innerWidth: 1280,
            innerHeight: 800,
            devicePixelRatio: 1,
            getComputedStyle: () => ({ backgroundColor: '#ffffff' })
        },
        document: {
            body: {},
            createElement() {
                return {
                    className: '',
                    style: {},
                    getContext() {
                        return makeCtx(this.className === 'gateway-pot-canvas' ? 'splash' : 'wave');
                    },
                    remove() {
                        if (this.className === 'gateway-pot-wave-canvas') {
                            waveRemoveVisibility.push(phraseEl.style.visibility || '');
                        }
                    }
                };
            }
        },
        performance: { now: () => now },
        requestAnimationFrame: (cb) => { rafQueue.push(cb); return rafQueue.length; },
        cancelAnimationFrame: () => {},
        Float32Array,
        Math
    };
    vm.runInNewContext(kitchenPotJs, sandbox);

    let handle = null;
    handle = sandbox.window.KitchenPotTransition.run(Object.assign({
        portalEl: { appendChild() {} },
        phraseEl,
        horizonY,
        startPhraseTop: 320,
        impactPhraseTop: 370,
        phraseW: 180,
        phraseH: 60,
        visibleGlyphH: 42,
        fallDurationMs: 200,
        sinkDurationMs: 700,
        holdAfterSinkMs: 50,
        retractDurationMs: 200,
        onComplete() {
            completed = true;
            handle.destroy();
        }
    }, overrides));

    for (const tMs of timestamps) {
        now = tMs;
        const cb = rafQueue.shift();
        if (cb) cb(now);
    }

    return { handle, phraseEl, waveRemoveVisibility, splashFills, maxWaveDisp, isCompleted: () => completed };
}

// 4a. Regression: phraseEl must be hidden before waveCanvas is removed (completion & early destroy)
{
    const doneRun = runPotHarness({}, [1500]);
    assert.strictEqual(doneRun.isCompleted(), true, 'KitchenPotTransition must invoke onComplete');
    assert.deepStrictEqual(doneRun.waveRemoveVisibility, ['hidden'], 'phraseEl must be hidden before waveCanvas removal on completion');

    const earlyRun = runPotHarness({}, []);
    earlyRun.handle.destroy();
    assert.deepStrictEqual(earlyRun.waveRemoveVisibility, ['hidden'], 'phraseEl must be hidden before waveCanvas removal on early destroy');
}

// 4b. Wave & splash config knobs scale wave displacement and splash output
{
    const sampleTimes = [205, 235, 270, 320];
    const flatNoSplash = runPotHarness({ waveAmplitude: 0, splashIntensity: 0 }, sampleTimes);
    flatNoSplash.handle.destroy();
    assert(flatNoSplash.maxWaveDisp <= 0.6, `waveAmplitude: 0 should keep wave flat (got ${flatNoSplash.maxWaveDisp})`);
    assert.strictEqual(flatNoSplash.splashFills, 0, 'splashIntensity: 0 must skip all splash drawing');

    const baseline = runPotHarness({ waveAmplitude: 1.0, splashIntensity: 1.0, splashDroplets: 1.0 }, sampleTimes);
    baseline.handle.destroy();
    const bigWaves = runPotHarness({ waveAmplitude: 2.0, waveDamping: 1.2, splashIntensity: 1.0, splashDroplets: 1.0 }, sampleTimes);
    bigWaves.handle.destroy();
    const crestsOnly = runPotHarness({ waveAmplitude: 1.0, splashIntensity: 1.0, splashDroplets: 0 }, sampleTimes);
    crestsOnly.handle.destroy();

    assert(baseline.maxWaveDisp > 2, `default waveAmplitude must ripple the hairline (got ${baseline.maxWaveDisp})`);
    assert(bigWaves.maxWaveDisp > baseline.maxWaveDisp * 1.4, 'higher waveAmplitude / lower damping must produce larger wave bounce');
    assert(baseline.splashFills > crestsOnly.splashFills && crestsOnly.splashFills > 0, 'splashDroplets: 0 should keep crests while removing droplets');
}

// 5. LondonRunnerTransition behavioral & 3D pop-up skyline landmark tests
{
    const londonJs = fs.readFileSync(path.join(rootDir, 'js', 'london-runner.js'), 'utf8');
    let now = 0;
    const rafQueue = [];
    const insertedNodes = [];
    const createdSvgs = [];
    let completed = false;
    let impacted = false;
    const phraseTransforms = [];

    const makeEl = (tag) => {
        const el = {
            tagName: tag,
            className: '',
            style: {},
            attrs: {},
            children: [],
            innerHTML: '',
            classList: {
                added: [],
                add(c) { this.added.push(c); }
            },
            setAttribute(k, v) { this.attrs[k] = String(v); },
            getAttribute(k) { return this.attrs[k] || null; },
            appendChild(child) { this.children.push(child); return child; },
            insertBefore(child) { insertedNodes.push(child); return child; },
            getContext() {
                return {
                    save() {}, restore() {}, setTransform() {}, clearRect() {},
                    beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, stroke() {}, fill() {}
                };
            },
            remove() {}
        };
        if (tag === 'svg') {
            createdSvgs.push(el);
        }
        return el;
    };

    const phraseEl = makeEl('span');
    Object.defineProperty(phraseEl.style, 'transform', {
        get() { return phraseTransforms[phraseTransforms.length - 1] || ''; },
        set(v) { phraseTransforms.push(String(v)); }
    });
    const portalEl = makeEl('div');

    const sandbox = {
        window: { innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1 },
        document: {
            createElement: (tag) => makeEl(tag),
            createElementNS: (_ns, tag) => makeEl(tag)
        },
        performance: { now: () => now },
        requestAnimationFrame: (cb) => { rafQueue.push(cb); return rafQueue.length; },
        cancelAnimationFrame: () => {},
        Math
    };
    vm.runInNewContext(londonJs, sandbox);

    // 5a. Damped spring must overshoot > 1.0 before settling near 1.0
    const peakSpring = Math.max(
        sandbox.window.LondonRunnerTransition.dampedSpring(0.22, 12.2, 0.49),
        sandbox.window.LondonRunnerTransition.dampedSpring(0.28, 12.2, 0.49),
        sandbox.window.LondonRunnerTransition.dampedSpring(0.34, 12.2, 0.49)
    );
    const settledSpring = sandbox.window.LondonRunnerTransition.dampedSpring(1.4, 12.2, 0.49);
    assert(peakSpring > 1.08, `dampedSpring should overshoot > 1.08 for pop-up bounce (got ${peakSpring})`);
    assert(Math.abs(settledSpring - 1) < 0.02, `dampedSpring should settle near 1.0 (got ${settledSpring})`);

    // 5b. Full timeline run: curtain unfold + 3D pop-up -> fall -> slight pause -> rightward bounce -> close -> complete
    const handle = sandbox.window.LondonRunnerTransition.run({
        portalEl,
        phraseEl,
        horizonY: 420,
        startPhraseTop: 320,
        impactPhraseTop: 370,
        visualBottomOffset: 44,
        phraseW: 240,
        phraseH: 60,
        lineExpandMs: 520,
        fallDurationMs: 300,
        catchDurationMs: 130,
        pauseDurationMs: 190,
        runDurationMs: 1000,
        retractDurationMs: 280,
        onImpact() { impacted = true; },
        onComplete() {
            completed = true;
            handle.destroy();
        }
    });

    // Skyline & fx layers must be inserted before phraseEl, with phraseEl in foreground (z-index 3)
    assert.strictEqual(insertedNodes.length, 2, 'Skyline mask and FX canvas must mount behind phraseEl');
    assert.strictEqual(phraseEl.style.zIndex, '3', 'Runner phrase must stay in foreground above skyline');
    assert(phraseEl.classList.added.includes('gateway-london-phrase'), 'Runner phrase must get foreground class');

    // Verify all 10 London landmarks are rendered as individual 3D pop-up SVG layers
    const landmarkIds = new Set(createdSvgs.map(s => s.getAttribute('data-landmark')).filter(Boolean));
    for (const landmark of [
        'london-eye', 'parliament', 'big-ben', 'tower-bridge',
        'shard', 'gherkin', 'cheesegrater', 'st-pauls', 'walkie-talkie', 'city-hall'
    ]) {
        assert(landmarkIds.has(landmark), `London skyline must render 3D pop-up layer for ${landmark}`);
    }

    const towerBridgeSvg = createdSvgs.find(s => s.getAttribute('data-landmark') === 'tower-bridge');
    const stepTo = (tMs) => {
        now = tMs;
        const cb = rafQueue.shift();
        if (cb) cb(now);
    };

    // During curtain expansion (t=180ms, BEFORE touchdown at 300ms), center Tower Bridge must already be
    // springing upward out of the ground (translateY decreasing) AND unfolding in 3D (rotateX decreasing)
    stepTo(0);
    const initialTbTf = towerBridgeSvg.style.transform || '';
    const initYMatch = initialTbTf.match(/translateY\(([\d.-]+)px\)/);
    assert(initYMatch && parseFloat(initYMatch[1]) > 100, `Tower Bridge must start tucked below ground (got ${initialTbTf})`);
    stepTo(180);
    const earlyTbTf = towerBridgeSvg.style.transform || '';
    const earlyYMatch = earlyTbTf.match(/translateY\(([\d.-]+)px\)/);
    const earlyAngleMatch = earlyTbTf.match(/rotateX\(([\d.-]+)deg\)/);
    assert(earlyYMatch && parseFloat(earlyYMatch[1]) < parseFloat(initYMatch[1]),
        `Tower Bridge must spring upward out of the ground as curtain extends (got ${earlyTbTf})`);
    assert(earlyAngleMatch && parseFloat(earlyAngleMatch[1]) < 55,
        `Tower Bridge must unfold in 3D as curtain extends (got ${earlyTbTf})`);

    // During the slight pause on the ground (t=480ms, inside catchEnd=430..pauseEnd=620), runner stays planted at x=0, y=370
    stepTo(340);
    stepTo(480);
    const pauseTf = phraseTransforms[phraseTransforms.length - 1];
    const pauseMatch = pauseTf.match(/calc\(-50% \+ ([\d.-]+)px\), ([\d.-]+)px/);
    assert(pauseMatch && Math.abs(parseFloat(pauseMatch[1])) < 1 && Math.abs(parseFloat(pauseMatch[2]) - 370) < 0.5,
        `Runner should hold steady on the hairline during slight landing pause (got ${pauseTf})`);

    // Advance through rightward running strides and pop-up book closing retract
    for (const tMs of [740, 920, 1180, 1450, 1750, 2000]) {
        stepTo(tMs);
    }

    assert.strictEqual(impacted, true, 'LondonRunnerTransition must trigger touchdown impact');
    assert.strictEqual(completed, true, 'LondonRunnerTransition must invoke onComplete after retract');
    assert.strictEqual(phraseEl.style.visibility, 'hidden', 'Runner phrase must hide once off-screen');

    // Verify runner actually moves right (positive x > 250px) and bounces above impactPhraseTop (y < 355px)
    let maxRightX = 0;
    let minRunY = Infinity;
    for (const tf of phraseTransforms) {
        const m = tf.match(/calc\(-50% \+ ([\d.-]+)px\), ([\d.-]+)px/);
        if (m) {
            const x = parseFloat(m[1]);
            const y = parseFloat(m[2]);
            if (x > maxRightX) maxRightX = x;
            if (x > 20 && y < minRunY) minRunY = y;
        }
    }
    assert(maxRightX > 250, `Runner must bound far to the right (maxRightX=${maxRightX})`);
    assert(minRunY < 355, `Runner must bounce upward above impactPhraseTop=370 during strides (minRunY=${minRunY})`);
}

console.log('PASS: test_gateway.js passed all checks.');
