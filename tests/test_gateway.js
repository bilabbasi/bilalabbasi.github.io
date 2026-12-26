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
    'js/gateway-transitions.js',
    'js/gateway.js'
]) {
    assert(indexHtml.includes(marker), `index.html must include ${marker}`);
}

// 2. GATEWAY_CONFIG contract (evaluated directly instead of regex-scraping)
const configCode = fs.readFileSync(path.join(rootDir, 'config.js'), 'utf8');
const configCtx = {};
vm.runInNewContext(configCode + '\n;globalThis.GATEWAY_CONFIG = GATEWAY_CONFIG;', configCtx);
const gatewayCfg = configCtx.GATEWAY_CONFIG;
assert(gatewayCfg && gatewayCfg.reel && Array.isArray(gatewayCfg.reel.items), 'GATEWAY_CONFIG.reel.items must be defined');
assert.strictEqual(typeof gatewayCfg.reel.introRoll, 'boolean', 'GATEWAY_CONFIG.reel.introRoll must be a boolean');
assert.strictEqual(typeof gatewayCfg.reel.introSpinItems, 'number', 'GATEWAY_CONFIG.reel.introSpinItems must be a number');
assert.strictEqual(typeof gatewayCfg.reel.introDuration, 'number', 'GATEWAY_CONFIG.reel.introDuration must be a number');
assert(Array.isArray(gatewayCfg.reel.introExclude), 'GATEWAY_CONFIG.reel.introExclude must be an array');
for (const excludedId of ['husband', 'son', 'brother']) {
    assert(gatewayCfg.reel.introExclude.includes(excludedId), `GATEWAY_CONFIG.reel.introExclude must exclude "${excludedId}"`);
}

const gatewayJs = fs.readFileSync(path.join(rootDir, 'js', 'gateway.js'), 'utf8');
assert(gatewayJs.includes('function startIntroRoll()'), 'js/gateway.js must implement startIntroRoll()');
assert(gatewayJs.includes('function pickRandomLandingIndex()'), 'js/gateway.js must pick a random landing descriptor on arrival');
assert(gatewayJs.includes('introExclude'), 'js/gateway.js must respect GATEWAY_CONFIG.reel.introExclude');
assert(gatewayJs.includes('event && event.persisted'), 'pageshow handler must not cancel initial intro roll on fresh page load');

const hexColorRe = /^#[0-9a-fA-F]{6,8}$/;
const scientist = gatewayCfg.reel.items.find(it => it.id === 'scientist');
const cook = gatewayCfg.reel.items.find(it => it.id === 'cook');
assert(scientist && hexColorRe.test(scientist.color), 'scientist reel item must configure a hex color');
assert(cook && hexColorRe.test(cook.color), 'cook reel item must configure a hex color');

const pt = gatewayCfg.portalTransition;
assert(pt && typeof pt === 'object', 'GATEWAY_CONFIG.portalTransition must exist');
for (const key of [
    'curtainBounce',
    'curtainBounceTilt',
    'potSinkDuration',
    'potWaveAmplitude',
    'potWaveDamping',
    'potSplashIntensity',
    'potSplashDroplets'
]) {
    assert(typeof pt[key] === 'number', `portalTransition.${key} must be a number`);
}

// 3. Gateway & arrival transition CSS hooks
const indexCss = fs.readFileSync(path.join(rootDir, 'index.css'), 'utf8');
const gatewayCss = fs.readFileSync(path.join(rootDir, 'gateway.css'), 'utf8');
assert(gatewayCss.includes('.gateway-divider-line'), 'gateway.css must style .gateway-divider-line');
assert(gatewayCss.includes('.gateway-card.is-exiting'), 'gateway.css must style .gateway-card.is-exiting');
assert(gatewayCss.includes('.gateway-footer.is-exiting'), 'gateway.css must style .gateway-footer.is-exiting');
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

console.log('PASS: test_gateway.js passed all checks.');
