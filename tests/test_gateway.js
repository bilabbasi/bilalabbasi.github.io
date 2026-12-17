/**
 * tests/test_gateway.js
 *
 * Verifies core gateway markup, config structure, and gateway.css / index.css invariants.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const rootDir = path.resolve(__dirname, '..');

// 1. Check index.html gateway markup & transition controllers
const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
assert(indexHtml.includes('id="gateway-title"'), 'index.html must have #gateway-title');
assert(indexHtml.includes('id="gateway-reel"'), 'index.html must have #gateway-reel');
assert(indexHtml.includes('id="reel-track"'), 'index.html must have #reel-track');
assert(indexHtml.includes('reel-baseline-anchor'), 'index.html must have .reel-baseline-anchor');
assert(indexHtml.includes('class="gateway-divider-line"'), 'index.html must have .gateway-divider-line');
assert(indexHtml.includes('id="gateway-links"'), 'index.html must have #gateway-links');
assert(indexHtml.includes('NAVIGATION_DELAY_MS'), 'index.html must define NAVIGATION_DELAY_MS');
assert(indexHtml.includes('isNavigating'), 'index.html must manage isNavigating state');

// 2. Check config.js defines GATEWAY_CONFIG with cook & scientist targets and hex colors
const configJs = fs.readFileSync(path.join(rootDir, 'config.js'), 'utf8');
assert(configJs.includes('GATEWAY_CONFIG'), 'config.js must export GATEWAY_CONFIG');
assert(/id:\s*"scientist"[^}]*color:\s*"#[0-9a-fA-F]{6,8}"/.test(configJs), 'config.js scientist item must configure a hex color');
assert(/id:\s*"cook"[^}]*color:\s*"#[0-9a-fA-F]{6,8}"/.test(configJs), 'config.js cook item must configure a hex color');
assert(/curtainBounce:\s*\d+/.test(configJs), 'config.js portalTransition must configure curtainBounce');
assert(/curtainBounceTilt:\s*-?\d+(\.\d+)?/.test(configJs), 'config.js portalTransition must configure curtainBounceTilt');
assert(indexHtml.includes('portalCfg.curtainBounce'), 'index.html must read portalCfg.curtainBounce for curtain transition');
assert(indexHtml.includes('portalCfg.curtainBounceTilt'), 'index.html must read portalCfg.curtainBounceTilt for asymmetric curtain bounce');
assert(indexHtml.includes('assets/matter.min.js'), 'index.html must load vendored Matter.js');
assert(fs.existsSync(path.join(rootDir, 'assets', 'matter.min.js')), 'assets/matter.min.js must exist locally for file:/// compatibility');
assert(indexHtml.includes('js/kitchen-pot.js'), 'index.html must load js/kitchen-pot.js');
assert(fs.existsSync(path.join(rootDir, 'js', 'kitchen-pot.js')), 'js/kitchen-pot.js must exist locally for file:/// compatibility');
assert(/potSinkDuration:\s*\d+/.test(configJs), 'config.js portalTransition must configure potSinkDuration');
assert(/potWaveAmplitude:\s*\d+(\.\d+)?/.test(configJs), 'config.js portalTransition must configure potWaveAmplitude');
assert(/potWaveDamping:\s*\d+(\.\d+)?/.test(configJs), 'config.js portalTransition must configure potWaveDamping');
assert(/potSplashIntensity:\s*\d+(\.\d+)?/.test(configJs), 'config.js portalTransition must configure potSplashIntensity');
assert(/potSplashDroplets:\s*\d+(\.\d+)?/.test(configJs), 'config.js portalTransition must configure potSplashDroplets');
assert(indexHtml.includes('portalCfg.potWaveAmplitude'), 'index.html must wire potWaveAmplitude to KitchenPotTransition');
assert(indexHtml.includes('portalCfg.potWaveDamping'), 'index.html must wire potWaveDamping to KitchenPotTransition');
assert(indexHtml.includes('portalCfg.potSplashIntensity'), 'index.html must wire potSplashIntensity to KitchenPotTransition');
assert(indexHtml.includes('portalCfg.potSplashDroplets'), 'index.html must wire potSplashDroplets to KitchenPotTransition');

// 3. Check gateway.css and index.css transition styles
const indexCss = fs.readFileSync(path.join(rootDir, 'index.css'), 'utf8');
const gatewayCss = fs.readFileSync(path.join(rootDir, 'gateway.css'), 'utf8');
assert(gatewayCss.includes('.gateway-divider-line'), 'gateway.css must style .gateway-divider-line');
assert(gatewayCss.includes('.gateway-card.is-exiting'), 'gateway.css must style .gateway-card.is-exiting');
assert(gatewayCss.includes('.gateway-footer.is-exiting'), 'gateway.css must style .gateway-footer.is-exiting');
assert(indexCss.includes('@keyframes page-enter'), 'index.css must define @keyframes page-enter');

// 4. Regression test: KitchenPotTransition must hide phraseEl before removing waveCanvas
const vm = require('vm');
const kitchenPotJs = fs.readFileSync(path.join(rootDir, 'js', 'kitchen-pot.js'), 'utf8');

function testKitchenPotHidesPhraseBeforeUnmasking(callDestroyEarly) {
    let now = 0;
    const rafQueue = [];
    const order = [];
    const phraseEl = { style: {} };
    const noopCtx = {
        save() {}, restore() {}, setTransform() {}, clearRect() {},
        beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
        quadraticCurveTo() {}, fill() {}, stroke() {}, rect() {}, clip() {},
        translate() {}, rotate() {}, scale() {}
    };
    const makeCanvas = () => ({
        className: '',
        style: {},
        getContext: () => noopCtx,
        remove() {
            if (this.className === 'gateway-pot-wave-canvas') {
                order.push(`waveRemove:visibility=${phraseEl.style.visibility || ''}`);
            }
        }
    });
    const portalEl = { appendChild() {} };
    const sandbox = {
        window: {
            innerWidth: 1280,
            innerHeight: 800,
            devicePixelRatio: 1,
            getComputedStyle: () => ({ backgroundColor: '#ffffff' })
        },
        document: {
            body: {},
            createElement: () => makeCanvas()
        },
        performance: { now: () => now },
        requestAnimationFrame: (cb) => { rafQueue.push(cb); return rafQueue.length; },
        cancelAnimationFrame: () => {},
        Float32Array,
        Math
    };
    vm.runInNewContext(kitchenPotJs, sandbox);

    let completed = false;
    let handle = null;
    handle = sandbox.window.KitchenPotTransition.run({
        portalEl,
        phraseEl,
        horizonY: 420,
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
    });

    if (callDestroyEarly) {
        handle.destroy();
        assert.strictEqual(phraseEl.style.visibility, 'hidden', 'destroy() must hide phraseEl');
        assert.deepStrictEqual(order, ['waveRemove:visibility=hidden'], 'phraseEl must be hidden before waveCanvas is removed on early destroy');
    } else {
        // Advance past totalSec (0.2 + 0.7 + 0.05 + 0.2 = 1.15s -> 1500ms)
        now = 1500;
        const cb = rafQueue.shift();
        assert(cb, 'KitchenPotTransition must schedule an animation frame');
        cb(now);
        assert.strictEqual(completed, true, 'KitchenPotTransition must invoke onComplete');
        assert.strictEqual(phraseEl.style.visibility, 'hidden', 'completion must hide phraseEl');
        assert.deepStrictEqual(order, ['waveRemove:visibility=hidden'], 'phraseEl must be hidden before waveCanvas is removed on completion');
    }
}

testKitchenPotHidesPhraseBeforeUnmasking(false);
testKitchenPotHidesPhraseBeforeUnmasking(true);

// 5. Behavioral test: pot wave & splash config knobs actually scale wave displacement and splash output
function samplePotFrame(overrides) {
    let now = 0;
    const rafQueue = [];
    const phraseEl = { style: {} };
    let splashFills = 0;
    let maxWaveDisp = 0;
    const horizonY = 420;

    const makeCtx = (kind) => ({
        save() {}, restore() {}, setTransform() {}, clearRect() {},
        beginPath() {}, moveTo() {}, closePath() {},
        quadraticCurveTo() {}, stroke() {}, rect() {}, clip() {},
        translate() {}, rotate() {}, scale() {},
        lineTo(x, y) {
            if (kind === 'wave' && y < 700) {
                const disp = Math.abs(y - horizonY);
                if (disp > maxWaveDisp) maxWaveDisp = disp;
            }
        },
        fill() {
            if (kind === 'splash') splashFills++;
        }
    });

    const portalEl = { appendChild() {} };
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
                const el = {
                    className: '',
                    style: {},
                    getContext() {
                        return makeCtx(this.className === 'gateway-pot-canvas' ? 'splash' : 'wave');
                    },
                    remove() {}
                };
                return el;
            }
        },
        performance: { now: () => now },
        requestAnimationFrame: (cb) => { rafQueue.push(cb); return rafQueue.length; },
        cancelAnimationFrame: () => {},
        Float32Array,
        Math
    };
    vm.runInNewContext(kitchenPotJs, sandbox);

    const handle = sandbox.window.KitchenPotTransition.run(Object.assign({
        portalEl,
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
        retractDurationMs: 200
    }, overrides));

    // Step across impact (200ms) and into post-impact splash/wave window (320ms)
    for (const tMs of [205, 235, 270, 320]) {
        now = tMs;
        const cb = rafQueue.shift();
        if (cb) cb(now);
    }
    handle.destroy();
    return { splashFills, maxWaveDisp };
}

const flatNoSplash = samplePotFrame({ waveAmplitude: 0, splashIntensity: 0 });
assert(flatNoSplash.maxWaveDisp <= 0.6, `waveAmplitude: 0 should keep wave flat (got ${flatNoSplash.maxWaveDisp})`);
assert.strictEqual(flatNoSplash.splashFills, 0, 'splashIntensity: 0 must skip all splash drawing');

const defaultSplash = samplePotFrame({ waveAmplitude: 1.0, splashIntensity: 1.0, splashDroplets: 1.0 });
const bigWaves = samplePotFrame({ waveAmplitude: 2.0, waveDamping: 1.2, splashIntensity: 1.0, splashDroplets: 1.0 });
const crestsOnly = samplePotFrame({ waveAmplitude: 1.0, splashIntensity: 1.0, splashDroplets: 0 });

assert(defaultSplash.maxWaveDisp > 2, `default waveAmplitude must ripple the hairline (got ${defaultSplash.maxWaveDisp})`);
assert(bigWaves.maxWaveDisp > defaultSplash.maxWaveDisp * 1.4, 'higher waveAmplitude / lower damping must produce larger wave bounce');
assert(defaultSplash.splashFills > crestsOnly.splashFills && crestsOnly.splashFills > 0, 'splashDroplets: 0 should keep crests while removing droplets');

console.log('PASS: test_gateway.js passed all checks.');
