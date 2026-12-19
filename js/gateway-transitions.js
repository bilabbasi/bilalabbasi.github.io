// =========================================================================
// GATEWAY PORTAL TRANSITION ENGINE
// =========================================================================
// Orchestrates the active gateway -> destination exit transitions:
//   - "pot"     : Pot-Rim Wave Sink & Splash for Kitchen (delegates canvas sim to KitchenPotTransition)
//   - "london"  : London Skyline Pop-Up & Runner Stride for Runner (delegates to LondonRunnerTransition)
//   - "curtain" : Hairline Curtain with Newtonian Matter.js fall, bounce & tuck for Office

(function () {
    "use strict";

    // Fallback defaults when config.js omits individual GATEWAY_CONFIG.portalTransition keys
    const DEFAULT_PORTAL_CFG = {
        enabled: true,
        mode: "curtain",
        kitchenMode: "pot",
        runnerMode: "london",
        targets: ["office", "kitchen"],
        lockRollDuration: 380,
        lockHold: 80,
        isolateDuration: 280,
        centerGlideDuration: 960,
        isolateHold: 100,
        curtainBounce: 20,
        curtainBounceTilt: 2.2,
        curtainBounceVariance: 0.25,
        curtainTiltVariance: 0.35,
        curtainRandomTiltDirection: true,
        curtainInertiaVariance: 0.30,
        curtainDropDuration: 420,
        curtainRetractDuration: 280,
        potFallDuration: 300,
        potSinkDuration: 1150,
        potHoldAfterSink: 80,
        potWaveAmplitude: 1.0,
        potWaveDamping: 2.75,
        potSplashIntensity: 1.0,
        potSplashDroplets: 1.0,
        londonFallDuration: 300,
        londonCatchDuration: 130,
        londonPauseDuration: 190,
        londonRunDuration: 1250,
        londonStrideHeight: 32,
        londonStrideCount: 4.5,
        londonSkylineHeight: 185,
        londonSkylineStagger: 55,
        enterDuration: 520,
        mobileDurationScale: 1.2
    };

    const VALID_MODES = new Set(["curtain", "pot", "london"]);

    // -------------------------------------------------------------------------
    // DOM & Typography Helpers
    // -------------------------------------------------------------------------

    // The circular reel renders 3 copies of every item; pick the copy currently closest
    // to the visible reel aperture so the cloned portal phrase spawns at the exact on-screen box.
    function findCenteredReelItem(trackEl, reelEl, itemId) {
        if (!trackEl || !reelEl) return null;
        const reelRect = reelEl.getBoundingClientRect();
        const reelCenterY = reelRect.top + reelRect.height / 2;
        const candidates = trackEl.querySelectorAll(`.reel-item[data-item-id="${itemId}"]`);
        let best = null;
        let bestDist = Infinity;
        candidates.forEach(el => {
            const r = el.getBoundingClientRect();
            const dist = Math.abs((r.top + r.height / 2) - reelCenterY);
            if (dist < bestDist) {
                bestDist = dist;
                best = el;
            }
        });
        return best;
    }

    // Measure the true inked glyph height and distance from the CSS line-box top to the
    // visible bottom edge. Without this, CSS line-height leading makes the phrase hover
    // noticeably above the hairline instead of landing cleanly on its baseline.
    function measureGlyphMetrics(text, styles, phraseH) {
        let visualBottomOffset = phraseH * 0.76;
        let visibleGlyphH = phraseH * 0.66;
        try {
            const probeCanvas = document.createElement("canvas");
            const probeCtx = probeCanvas.getContext("2d");
            if (probeCtx) {
                probeCtx.font = `${styles.fontWeight} ${styles.fontSize} ${styles.fontFamily}`;
                const metrics = probeCtx.measureText(text || "Ag");
                if (typeof metrics.fontBoundingBoxAscent === "number" && typeof metrics.fontBoundingBoxDescent === "number") {
                    const fontH = metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent;
                    const halfLeading = (phraseH - fontH) / 2;
                    const actualDescent = typeof metrics.actualBoundingBoxDescent === "number"
                        ? metrics.actualBoundingBoxDescent
                        : 0;
                    const actualAscent = typeof metrics.actualBoundingBoxAscent === "number"
                        ? metrics.actualBoundingBoxAscent
                        : metrics.fontBoundingBoxAscent * 0.72;
                    visualBottomOffset = halfLeading + metrics.fontBoundingBoxAscent + actualDescent;
                    visibleGlyphH = actualAscent + actualDescent;
                }
            }
        } catch (_) {}
        return { visualBottomOffset, visibleGlyphH };
    }

    // Build a fixed-position clone of the active reel phrase matching its computed typography.
    function createPortalPhrase(text, styles, className, color, lineHeight) {
        const phrase = document.createElement("span");
        phrase.className = className;
        phrase.textContent = text;
        phrase.style.fontFamily = styles.fontFamily;
        phrase.style.fontSize = styles.fontSize;
        phrase.style.fontWeight = styles.fontWeight;
        phrase.style.letterSpacing = styles.letterSpacing;
        phrase.style.lineHeight = lineHeight || "1.2";
        phrase.style.color = color;
        return phrase;
    }

    // Swap out the in-flow reel (and divider when promoted) on the same frame the portal mounts
    // so there is never a duplicate phrase or divider hairline visible simultaneously.
    function beginIsolation({ portal, reelEl, dividerEl, card, footer, targetKey, onIsolate }) {
        if (reelEl) reelEl.style.visibility = "hidden";
        if (dividerEl) dividerEl.style.visibility = "hidden";
        if (typeof onIsolate === "function" && onIsolate({ portal, reelEl, dividerEl, card, footer, targetKey })) {
            return;
        }
        if (card) card.classList.add("is-isolating");
        if (footer) footer.classList.add("is-exiting");
    }

    // -------------------------------------------------------------------------
    // Transition Controller Factory
    // -------------------------------------------------------------------------

    function create(options) {
        const portalCfg = Object.assign({}, DEFAULT_PORTAL_CFG, (options && options.portalConfig) || {});
        const prefersReducedMotion = Boolean(options && options.prefersReducedMotion);
        const previewMode = (options && options.previewMode) || null;
        const activePortalMode = VALID_MODES.has(previewMode) ? previewMode : (portalCfg.mode || "curtain");

        let timers = [];
        let curtainPhysicsRafId = null;
        let activeMatterEngine = null;
        let activePotTransition = null;
        let activeLondonTransition = null;

        function scheduleTimer(fn, ms) {
            const id = setTimeout(fn, ms);
            timers.push(id);
            return id;
        }

        function clearTimers() {
            timers.forEach(clearTimeout);
            timers = [];
        }

        // Tear down any running Matter.js world or 2D canvas pot-rim simulation cleanly
        // (called on BFCache return, rapid re-trigger, or when curtain drop begins).
        function cancelPhysics() {
            if (activePotTransition) {
                activePotTransition.destroy();
                activePotTransition = null;
            }
            if (activeLondonTransition) {
                activeLondonTransition.destroy();
                activeLondonTransition = null;
            }
            if (curtainPhysicsRafId) {
                cancelAnimationFrame(curtainPhysicsRafId);
                curtainPhysicsRafId = null;
            }
            if (activeMatterEngine && typeof Matter !== "undefined") {
                Matter.Events.off(activeMatterEngine);
                Matter.World.clear(activeMatterEngine.world, false);
                Matter.Engine.clear(activeMatterEngine);
                activeMatterEngine = null;
            }
        }

        // Scale transition durations on mobile/tablet viewports (<= 900px) so fast physics
        // beats remain readable on smaller screens.
        function getScaledTimings() {
            const isMobile = window.matchMedia && window.matchMedia("(max-width: 900px)").matches;
            const scale = (isMobile && typeof portalCfg.mobileDurationScale === "number" && portalCfg.mobileDurationScale > 0)
                ? portalCfg.mobileDurationScale
                : 1;
            const s = (ms) => Math.round(ms * scale);
            return {
                lockRollDuration: s(portalCfg.lockRollDuration),
                lockHold: s(portalCfg.lockHold),
                isolateDuration: s(portalCfg.isolateDuration),
                centerGlideDuration: s(portalCfg.centerGlideDuration),
                isolateHold: s(portalCfg.isolateHold),
                curtainDropDuration: s(portalCfg.curtainDropDuration),
                curtainRetractDuration: s(portalCfg.curtainRetractDuration),
                potFallDuration: s(portalCfg.potFallDuration),
                potSinkDuration: s(portalCfg.potSinkDuration),
                potHoldAfterSink: s(portalCfg.potHoldAfterSink),
                londonFallDuration: s(portalCfg.londonFallDuration),
                londonCatchDuration: s(portalCfg.londonCatchDuration),
                londonPauseDuration: s(portalCfg.londonPauseDuration),
                londonRunDuration: s(portalCfg.londonRunDuration),
                enterDuration: s(portalCfg.enterDuration)
            };
        }

        // Push JS-configured durations into CSS custom properties consumed by index.css.
        function syncCssVars(timings) {
            const root = document.documentElement.style;
            root.setProperty("--portal-isolate-duration", `${timings.isolateDuration}ms`);
            root.setProperty("--portal-glide-duration", `${timings.centerGlideDuration}ms`);
            root.setProperty("--portal-line-duration", `${Math.round(timings.centerGlideDuration * 0.36)}ms`);
            root.setProperty("--portal-curtain-drop-duration", `${timings.curtainDropDuration}ms`);
            root.setProperty("--portal-curtain-retract-duration", `${timings.curtainRetractDuration}ms`);
        }

        // Hand off transition metadata via sessionStorage so js/portal-enter.js (and the
        // untouched kitchen/index.html arrival script) apply portal-enter-curtain before first paint.
        function navigateWithHandoff(targetKey, targetHref, enterDuration) {
            try {
                sessionStorage.setItem("gateway-portal-enter", JSON.stringify({
                    target: targetKey,
                    mode: "curtain",
                    ts: Date.now(),
                    enterDuration: typeof enterDuration === "number" ? enterDuration : portalCfg.enterDuration
                }));
            } catch (_) {}
            window.location.href = targetHref;
        }

        // ---------------------------------------------------------------------
        // Mode: "pot" (Kitchen Pot-Rim Wave Sink & Splash)
        // ---------------------------------------------------------------------
        // Promotes the divider into a live 1D damped wave hairline via KitchenPotTransition,
        // sinks the phrase behind the moving wave curve with buoyant tilt & splash droplets,
        // and retracts the hairline before navigating.
        function runPotMode(ctx) {
            const { portal, activeItem, rect, styles, phraseColor, reelEl, card, footer, targetKey, targetHref, t } = ctx;
            const dividerEl = document.querySelector(".gateway-divider-line");
            const dividerRect = dividerEl ? dividerEl.getBoundingClientRect() : null;

            const phrase = createPortalPhrase(activeItem.textContent, styles, "gateway-curtain-phrase", phraseColor, "1.2");
            portal.appendChild(phrase);
            document.body.appendChild(portal);

            const phraseH = phrase.offsetHeight || rect.height;
            const phraseW = phrase.offsetWidth || rect.width || 0;
            const startPhraseTop = (rect.top + rect.height / 2) - (phraseH / 2);
            const startLineWidth = dividerRect ? dividerRect.width : 44;
            const { visualBottomOffset, visibleGlyphH } = measureGlyphMetrics(phrase.textContent, styles, phraseH);

            const horizonY = dividerRect
                ? Math.round(dividerRect.top)
                : Math.round((window.innerHeight / 2) + (phraseH * 0.38));
            const impactPhraseTop = horizonY - visualBottomOffset;

            phrase.style.transition = "none";
            phrase.style.transform = `translate3d(-50%, ${startPhraseTop.toFixed(2)}px, 0)`;

            beginIsolation({ portal, reelEl, dividerEl, card, footer, targetKey, onIsolate: ctx.onIsolate });

            const completePotHandoff = () => {
                // Hide phrase before destroy() removes the opaque waveCanvas mask, preventing
                // the submerged phrase from flashing uncovered while the next page loads.
                phrase.style.visibility = "hidden";
                if (activePotTransition) {
                    activePotTransition.destroy();
                    activePotTransition = null;
                }
                navigateWithHandoff(targetKey, targetHref, t.enterDuration);
            };

            cancelPhysics();
            if (typeof window.KitchenPotTransition !== "undefined") {
                activePotTransition = window.KitchenPotTransition.run({
                    portalEl: portal,
                    phraseEl: phrase,
                    horizonY,
                    startPhraseTop,
                    impactPhraseTop,
                    startLineWidth,
                    phraseW,
                    phraseH,
                    visibleGlyphH,
                    lineExpandMs: Math.round(t.centerGlideDuration * 0.36),
                    fallDurationMs: t.potFallDuration,
                    sinkDurationMs: t.potSinkDuration,
                    holdAfterSinkMs: t.potHoldAfterSink,
                    retractDurationMs: t.curtainRetractDuration,
                    waveAmplitude: portalCfg.potWaveAmplitude,
                    waveDamping: portalCfg.potWaveDamping,
                    splashIntensity: portalCfg.potSplashIntensity,
                    splashDroplets: portalCfg.potSplashDroplets,
                    onComplete: completePotHandoff
                });
            } else {
                // Graceful fallback if js/kitchen-pot.js fails to load
                phrase.style.transition = `transform ${t.potFallDuration + t.potSinkDuration}ms ease-in`;
                phrase.style.transform = `translate3d(-50%, ${(horizonY + 14).toFixed(2)}px, 0)`;
                scheduleTimer(completePotHandoff, t.potFallDuration + t.potSinkDuration);
            }
        }

        // ---------------------------------------------------------------------
        // Mode: "london" (London Skyline Pop-Up & Runner Stride)
        // ---------------------------------------------------------------------
        // Drops "the runner" onto the hairline, springs an architectural London
        // skyline up out of the hairline curtain, and bounds "the runner" away
        // to the right in the foreground with natural parabolic strides.
        function runLondonMode(ctx) {
            const { portal, activeItem, rect, styles, phraseColor, reelEl, card, footer, targetKey, targetHref, t } = ctx;
            const dividerEl = document.querySelector(".gateway-divider-line");
            const dividerRect = dividerEl ? dividerEl.getBoundingClientRect() : null;

            const phrase = createPortalPhrase(activeItem.textContent, styles, "gateway-curtain-phrase", phraseColor, "1.2");
            portal.appendChild(phrase);
            document.body.appendChild(portal);

            const phraseH = phrase.offsetHeight || rect.height;
            const phraseW = phrase.offsetWidth || rect.width || 0;
            const startPhraseTop = (rect.top + rect.height / 2) - (phraseH / 2);
            const startLineWidth = dividerRect ? dividerRect.width : 44;
            const { visualBottomOffset } = measureGlyphMetrics(phrase.textContent, styles, phraseH);

            const horizonY = dividerRect
                ? Math.round(dividerRect.top)
                : Math.round((window.innerHeight / 2) + (phraseH * 0.38));
            const impactPhraseTop = horizonY - visualBottomOffset;

            phrase.style.transition = "none";
            phrase.style.transform = `translate3d(-50%, ${startPhraseTop.toFixed(2)}px, 0)`;

            beginIsolation({ portal, reelEl, dividerEl, card, footer, targetKey, onIsolate: ctx.onIsolate });

            const completeLondonHandoff = () => {
                phrase.style.visibility = "hidden";
                if (activeLondonTransition) {
                    activeLondonTransition.destroy();
                    activeLondonTransition = null;
                }
                navigateWithHandoff(targetKey, targetHref, t.enterDuration);
            };

            cancelPhysics();
            if (typeof window.LondonRunnerTransition !== "undefined") {
                activeLondonTransition = window.LondonRunnerTransition.run({
                    portalEl: portal,
                    phraseEl: phrase,
                    horizonY,
                    startPhraseTop,
                    impactPhraseTop,
                    visualBottomOffset,
                    startLineWidth,
                    phraseW,
                    phraseH,
                    lineExpandMs: Math.round(t.londonFallDuration + t.londonCatchDuration + t.londonPauseDuration * 0.6),
                    fallDurationMs: t.londonFallDuration,
                    catchDurationMs: t.londonCatchDuration,
                    pauseDurationMs: t.londonPauseDuration,
                    runDurationMs: t.londonRunDuration,
                    retractDurationMs: t.curtainRetractDuration,
                    strideHeight: portalCfg.londonStrideHeight,
                    strideCount: portalCfg.londonStrideCount,
                    skylineHeight: portalCfg.londonSkylineHeight,
                    skylineStaggerMs: portalCfg.londonSkylineStagger,
                    runnerColor: phraseColor,
                    onComplete: completeLondonHandoff
                });
            } else {
                // Graceful fallback if js/london-runner.js fails to load
                runCurtainMode(ctx);
            }
        }

        // ---------------------------------------------------------------------
        // Mode: "curtain" (Hairline Curtain with Newtonian Matter.js Bounce)
        // ---------------------------------------------------------------------
        // Beat 1: Divider expands into a full-width hairline while the phrase falls onto it
        //         under calibrated gravity with randomized bounce & subtle rotational tilt.
        // Beat 2: After settling, the phrase tucks downward behind the overflow-clipped mask.
        // Beat 3: The hairline retracts to center and hands off to the destination page.
        function runCurtainMode(ctx) {
            const { portal, activeItem, rect, styles, phraseColor, reelEl, card, footer, targetKey, targetHref, t, settleDelayMs } = ctx;
            const dividerEl = document.querySelector(".gateway-divider-line");
            const dividerRect = dividerEl ? dividerEl.getBoundingClientRect() : null;

            const mask = document.createElement("div");
            mask.className = "gateway-curtain-mask";

            const phrase = createPortalPhrase(activeItem.textContent, styles, "gateway-curtain-phrase", phraseColor, "1.2");

            const line = document.createElement("div");
            line.className = "gateway-curtain-line";

            mask.appendChild(phrase);
            portal.appendChild(mask);
            portal.appendChild(line);
            document.body.appendChild(portal);

            const phraseH = phrase.offsetHeight || rect.height;
            const phraseW = phrase.offsetWidth || rect.width || 0;
            const bouncePx = (typeof portalCfg.curtainBounce === "number" && portalCfg.curtainBounce > 0)
                ? portalCfg.curtainBounce
                : 0;
            const tiltDeg = (typeof portalCfg.curtainBounceTilt === "number")
                ? portalCfg.curtainBounceTilt
                : 0;
            const useBounceAnim = (bouncePx > 0 || Math.abs(tiltDeg) > 0);
            const startPhraseTop = (rect.top + rect.height / 2) - (phraseH / 2);
            const startLineWidth = dividerRect ? dividerRect.width : 44;
            const initialScaleX = Math.min(1, startLineWidth / Math.max(1, window.innerWidth));
            const { visualBottomOffset } = measureGlyphMetrics(phrase.textContent, styles, phraseH);

            let settledPhraseTop;
            let horizonY;
            let startLineY;
            if (useBounceAnim) {
                // Anchor the hairline where the divider already sits so the phrase drops straight onto it
                horizonY = dividerRect
                    ? Math.round(dividerRect.top)
                    : Math.round((window.innerHeight / 2) + (phraseH * 0.38));
                settledPhraseTop = horizonY - visualBottomOffset;
                startLineY = horizonY;
            } else {
                // Flat glide fallback when bounce & tilt are both configured to 0
                settledPhraseTop = (window.innerHeight / 2) - (phraseH / 2);
                horizonY = Math.round(settledPhraseTop + phraseH + 12);
                startLineY = dividerRect ? dividerRect.top : horizonY;
            }

            mask.style.height = `${horizonY}px`;

            // Place phrase & hairline at their exact initial in-flow positions before animating
            phrase.style.transition = "none";
            phrase.style.transform = `translate3d(-50%, ${startPhraseTop.toFixed(2)}px, 0)`;

            line.style.transition = "none";
            line.style.transform = `translate3d(0, ${startLineY.toFixed(2)}px, 0) scaleX(${initialScaleX.toFixed(4)})`;

            void line.offsetWidth;
            if (!useBounceAnim) {
                phrase.style.transition = "";
            }
            line.style.transition = "";

            beginIsolation({ portal, reelEl, dividerEl, card, footer, targetKey, onIsolate: ctx.onIsolate });

            requestAnimationFrame(() => {
                if (useBounceAnim && typeof Matter !== "undefined") {
                    // Newtonian rigid-body drop & multi-bounce powered by vendored Matter.js
                    cancelPhysics();
                    const { Engine, World, Bodies, Body, Events, Resolver } = Matter;
                    Resolver._restingThresh = 0.05;

                    const H0 = Math.max(1, settledPhraseTop - startPhraseTop);
                    const totalMs = Math.max(120, t.centerGlideDuration);

                    // Per-click organic randomization driven by variance knobs in config.js
                    const bounceVar = (typeof portalCfg.curtainBounceVariance === "number" && portalCfg.curtainBounceVariance > 0)
                        ? Math.min(0.8, portalCfg.curtainBounceVariance)
                        : 0;
                    const tiltVar = (typeof portalCfg.curtainTiltVariance === "number" && portalCfg.curtainTiltVariance > 0)
                        ? Math.min(0.8, portalCfg.curtainTiltVariance)
                        : 0;
                    const inertiaVar = (typeof portalCfg.curtainInertiaVariance === "number" && portalCfg.curtainInertiaVariance > 0)
                        ? Math.min(0.7, portalCfg.curtainInertiaVariance)
                        : 0;
                    const randFactor = (v) => v > 0 ? (1 + ((Math.random() * 2 - 1) * v)) : 1;

                    const randBouncePx = bouncePx > 0 ? bouncePx * randFactor(bounceVar) : 0;
                    const tiltSign = portalCfg.curtainRandomTiltDirection
                        ? (Math.random() < 0.5 ? -1 : 1)
                        : (tiltDeg < 0 ? -1 : 1);
                    const randTiltDeg = Math.abs(tiltDeg) > 0
                        ? tiltSign * Math.abs(tiltDeg) * randFactor(tiltVar)
                        : 0;

                    // Derive restitution e = sqrt(h1 / H0) and allocate fall vs. bounce time so the
                    // full bounce cascade finishes cleanly inside centerGlideDuration
                    const h1 = randBouncePx > 0 ? Math.min(randBouncePx, H0 * 0.58) : 0;
                    const e = h1 > 0 ? Math.min(0.68, Math.sqrt(h1 / H0)) : 0;
                    const fallFraction = Math.max(0.32, Math.min(0.58, 1 / (1 + (2.2 * e) + (2.0 * e * e))));
                    const tFallMs = totalMs * fallFraction;

                    // Size the rigid body around the glyph baseline so its bottom edge contacts horizonY
                    const bottomFromCenter = Math.max(8, visualBottomOffset - (phraseH * 0.5));
                    const bodyH = bottomFromCenter * 2;
                    const bodyW = Math.max(60, phraseW);
                    const centerX = window.innerWidth * 0.5;
                    const settledCenterY = horizonY - bottomFromCenter;
                    const startCenterY = settledCenterY - H0;

                    const engine = Engine.create({
                        positionIterations: 10,
                        velocityIterations: 8
                    });
                    engine.gravity.scale = 0.001;
                    // Calibrate gravity (H0 = 0.5 * g * tFall^2) to hit the hairline at tFallMs
                    engine.gravity.y = (2 * H0) / (tFallMs * tFallMs * engine.gravity.scale);
                    activeMatterEngine = engine;

                    const floorThickness = 100;
                    const floor = Bodies.rectangle(
                        centerX,
                        horizonY + (floorThickness * 0.5),
                        Math.max(window.innerWidth * 2, bodyW * 4),
                        floorThickness,
                        { isStatic: true, restitution: 0.25, friction: 0.7 }
                    );

                    const wordBody = Bodies.rectangle(
                        centerX,
                        startCenterY,
                        bodyW,
                        bodyH,
                        { restitution: 0.25, friction: 0.6, frictionAir: 0.0025, density: 0.005, slop: 0.02 }
                    );
                    if (inertiaVar > 0) {
                        Body.setInertia(wordBody, wordBody.inertia * randFactor(inertiaVar));
                    }

                    World.add(engine.world, [floor, wordBody]);

                    const fixedDt = 1000 / 120;
                    const timeScale = 960 / totalMs;
                    const maxCompressPx = Math.min(1.6, Math.max(0.9, H0 * 0.032));
                    const compressDurationMs = 26;
                    const secondBounceDecay = 0.72 * randFactor(bounceVar * 0.35);
                    const angularDamp = Math.min(0.93, Math.max(0.86, 0.90 + ((Math.random() * 2 - 1) * (inertiaVar * 0.08))));

                    let preVy = 0;
                    let hitCount = 0;
                    let lastHitStep = -999;
                    let stepCount = 0;
                    let pendingImpactVy = 0;
                    let compressStartMs = -1;
                    let compressDepthPx = 0;

                    Events.on(engine, "beforeUpdate", () => {
                        preVy = wordBody.velocity.y;
                        if (hitCount > 0 && Math.abs(wordBody.angularVelocity) > 1e-6) {
                            Body.setAngularVelocity(wordBody, wordBody.angularVelocity * angularDamp);
                        }
                    });

                    Events.on(engine, "collisionStart", () => {
                        // Debounce solver micro-contacts across consecutive 120Hz substeps
                        if (stepCount - lastHitStep < 5) return;
                        if (preVy > 0.25) {
                            pendingImpactVy = preVy;
                        }
                    });

                    Events.on(engine, "afterUpdate", () => {
                        if (pendingImpactVy > 0) {
                            const impVy = pendingImpactVy;
                            pendingImpactVy = 0;
                            hitCount++;
                            lastHitStep = stepCount;
                            // Reflect velocity explicitly for deterministic rebound heights & progressive decay
                            if (e > 0) {
                                const bounceE = hitCount === 1 ? e : hitCount === 2 ? e * secondBounceDecay : e * 0.45;
                                Body.setVelocity(wordBody, { x: 0, y: -impVy * bounceE });
                            }
                            if (hitCount <= 2) {
                                compressStartMs = stepCount * fixedDt;
                                compressDepthPx = hitCount === 1 ? maxCompressPx : maxCompressPx * e;
                            }
                            // Kick a subtle rotational rock on the primary impact only
                            if (hitCount === 1 && Math.abs(randTiltDeg) > 0) {
                                Body.setAngularVelocity(wordBody, randTiltDeg * 0.0036 * timeScale);
                            }
                        }
                    });

                    // Allow 1px hairline clearance for subtle impact compression without clipping glyph bottoms
                    mask.style.height = `${horizonY + 1}px`;
                    const startTime = performance.now();
                    let lastTime = startTime;
                    let accumulator = 0;

                    // Fixed-timestep 120Hz simulation loop decoupled from display refresh rate
                    const stepMatter = (now) => {
                        const elapsedMs = Math.min(totalMs, Math.max(0, now - startTime));
                        const frameDt = Math.min(50, Math.max(0, now - lastTime));
                        lastTime = now;
                        accumulator += frameDt;

                        while (accumulator >= fixedDt) {
                            Engine.update(engine, fixedDt);
                            stepCount++;
                            accumulator -= fixedDt;
                        }

                        const simMs = stepCount * fixedDt;
                        let compressOffset = 0;
                        if (compressStartMs >= 0) {
                            const cElapsed = simMs - compressStartMs;
                            if (cElapsed >= 0 && cElapsed < compressDurationMs) {
                                compressOffset = compressDepthPx * Math.sin(Math.PI * (cElapsed / compressDurationMs));
                            }
                        }

                        const phraseTop = (wordBody.position.y - (phraseH * 0.5)) + compressOffset;
                        const angleDeg = wordBody.angle * (180 / Math.PI);

                        phrase.style.transform = Math.abs(angleDeg) < 0.002
                            ? `translate3d(-50%, ${phraseTop.toFixed(2)}px, 0)`
                            : `translate3d(-50%, ${phraseTop.toFixed(2)}px, 0) rotate(${angleDeg.toFixed(3)}deg)`;

                        if (elapsedMs < totalMs) {
                            curtainPhysicsRafId = requestAnimationFrame(stepMatter);
                        } else {
                            cancelPhysics();
                            phrase.style.transform = `translate3d(-50%, ${settledPhraseTop.toFixed(2)}px, 0)`;
                        }
                    };

                    curtainPhysicsRafId = requestAnimationFrame(stepMatter);
                } else {
                    phrase.style.transform = `translate3d(-50%, ${settledPhraseTop.toFixed(2)}px, 0)`;
                }
                line.style.transform = `translate3d(0, ${horizonY.toFixed(2)}px, 0) scaleX(1)`;
                line.style.backgroundColor = "rgba(30, 41, 59, 0.22)";
            });

            // Beat 2: Tuck settled phrase smoothly behind the hairline mask
            scheduleTimer(() => {
                cancelPhysics();
                if (useBounceAnim) {
                    mask.style.height = `${horizonY}px`;
                    phrase.style.transition = "";
                    void phrase.offsetWidth;
                }
                portal.classList.add("is-curtain-dropping");
                phrase.style.transform = `translate3d(-50%, ${(horizonY + 12).toFixed(2)}px, 0)`;
            }, settleDelayMs);

            // Beat 3: Begin retracting the hairline slightly before the tuck finishes for continuous flow
            const retractStartMs = settleDelayMs + Math.round(t.curtainDropDuration * 0.72);
            scheduleTimer(() => {
                portal.classList.add("is-curtain-retracting");
                line.style.transform = `translate3d(0, ${horizonY.toFixed(2)}px, 0) scaleX(0)`;
            }, retractStartMs);

            scheduleTimer(() => {
                navigateWithHandoff(targetKey, targetHref, t.enterDuration);
            }, retractStartMs + t.curtainRetractDuration);
        }

        syncCssVars(getScaledTimings());

        // ---------------------------------------------------------------------
        // Public API
        // ---------------------------------------------------------------------

        return {
            isEnabledFor(targetKey) {
                return Boolean(portalCfg.enabled && Array.isArray(portalCfg.targets) && portalCfg.targets.includes(targetKey));
            },

            run({ targetKey, targetHref, items, kitchenColor, officeColor, runnerColor, reelEl, trackEl, setReelState, getActiveItem, onIsolate }) {
                if (prefersReducedMotion) {
                    window.location.href = targetHref;
                    return;
                }

                const t = getScaledTimings();
                syncCssVars(t);

                const matchedItem = items.find(it => it.target === targetKey);
                const itemId = matchedItem
                    ? matchedItem.id
                    : (targetKey === "kitchen" ? "cook" : targetKey === "runner" ? "runner" : "scientist");
                const phraseColor = (matchedItem && matchedItem.color)
                    || (targetKey === "kitchen" ? kitchenColor : targetKey === "runner" ? (runnerColor || officeColor) : officeColor);

                const startTransition = () => {
                    const activeItem = (typeof getActiveItem === "function" && getActiveItem(itemId))
                        || findCenteredReelItem(trackEl, reelEl, itemId);
                    if (!activeItem || !reelEl) {
                        window.location.href = targetHref;
                        return;
                    }

                    const portal = document.createElement("div");
                    portal.className = "gateway-portal";
                    portal.setAttribute("aria-hidden", "true");

                    const effectiveMode = VALID_MODES.has(previewMode)
                        ? previewMode
                        : (targetKey === "kitchen" && portalCfg.kitchenMode
                            ? portalCfg.kitchenMode
                            : (targetKey === "runner" && portalCfg.runnerMode
                                ? portalCfg.runnerMode
                                : activePortalMode));

                    const ctx = {
                        portal,
                        activeItem,
                        rect: activeItem.getBoundingClientRect(),
                        styles: window.getComputedStyle(activeItem),
                        phraseColor,
                        reelEl,
                        card: document.querySelector(".gateway-card"),
                        footer: document.querySelector(".gateway-footer"),
                        targetKey,
                        targetHref,
                        t,
                        onIsolate,
                        settleDelayMs: Math.max(t.isolateDuration, t.centerGlideDuration) + t.isolateHold
                    };

                    if (effectiveMode === "pot") {
                        runPotMode(ctx);
                    } else if (effectiveMode === "london") {
                        runLondonMode(ctx);
                    } else {
                        runCurtainMode(ctx);
                    }
                };

                // Lock target phrase cleanly before isolating without pre-bouncing before the fall
                setReelState(targetKey, () => {
                    scheduleTimer(startTransition, t.lockHold);
                }, t.lockRollDuration, false);
            },

            cancel() {
                clearTimers();
                cancelPhysics();
                document.querySelectorAll(".gateway-portal").forEach(el => el.remove());
            }
        };
    }

    window.GatewayTransitions = {
        create
    };
})();
