/**
 * kitchen/layer-stack.js — Reusable Newtonian Layered Watercolor Stack Engine
 *
 * Uses vendored Matter.js (with a pure 120Hz Newtonian fallback if Matter is
 * not loaded) to launch ingredients upward out of an anchor vessel under
 * calibrated inverted gravity so each rigid body strikes an invisible ceiling
 * at its resting line, rebounds downward with realistic restitution and subtle
 * rotational inertia, and settles naturally through progressive multi-bounce
 * decay. Clicking the anchor vessel drops layers back into the pot under
 * downward gravity.
 *
 * Public API (window.KitchenLayerStack):
 *   - KitchenLayerStack.init(stackEl, options?)
 *   - KitchenLayerStack.render(containerEl, spec, options?)
 *   Controller: { expand(animate?), collapse(), toggle(), isCollapsed(), remeasure(), destroy() }
 */
(function (global) {
    "use strict";

    const DEFAULT_OPTIONS = {
        enabled: true,
        oncePerSession: true,
        directDelayMs: 0,
        afterPortalDelayMs: 0,
        portalLaunchRatio: 0.50,
        staggerMs: 120,
        riseDurationMs: 280,
        settleDurationMs: 920,
        bouncePx: 22,
        bounceTiltDeg: 3.4,
        bounceVariance: 0.22,
        tiltVariance: 0.30,
        hoverBounce: true,
        hoverBouncePx: 15,
        hoverTiltDeg: 2.2,
        clickToggle: true,
        anchorTargetRatio: 0.44,
        sessionKey: null
    };

    const FIXED_DT = 1000 / 120; // 120Hz fixed-timestep physics integration

    function escapeHtml(str) {
        return String(str == null ? "" : str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function getDefaultSessionKey() {
        const path = (typeof window !== "undefined" && window.location && window.location.pathname) || "/";
        return "layer-stack-unfurled:" + path.replace(/index\.html$/, "");
    }

    function isReducedMotion() {
        try {
            return typeof window !== "undefined"
                && typeof window.matchMedia === "function"
                && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        } catch (_) {
            return false;
        }
    }

    function supportsFineHover() {
        try {
            if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
            return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
        } catch (_) {
            return true;
        }
    }

    function computeBodyBox(rect) {
        return {
            bodyW: rect && rect.width > 0 ? Math.min(200, rect.width * 0.72) : 130,
            bodyH: rect && rect.height > 0 ? Math.max(24, rect.height * 0.75) : 54
        };
    }

    function stepVesselSpring(state, frameDt, k, c) {
        const steps = Math.max(1, Math.round(frameDt / FIXED_DT));
        for (let s = 0; s < steps; s++) {
            const a = -k * state.y - c * state.vy;
            state.vy += a * FIXED_DT;
            state.y += state.vy * FIXED_DT;
        }
    }

    function resolveOptions(overrides) {
        const configDefaults = (typeof KITCHEN_CONFIG !== "undefined" && KITCHEN_CONFIG.layerStack) || {};
        return Object.assign({}, DEFAULT_OPTIONS, configDefaults, overrides || {});
    }

    function randFactor(variance) {
        if (!variance || variance <= 0) return 1;
        const clamped = Math.min(0.75, variance);
        return 1 + ((Math.random() * 2 - 1) * clamped);
    }

    function buildTierMarkup(item, isAnchor) {
        const classes = ["layer-stack-tier"];
        if (isAnchor) classes.push("layer-stack-tier--anchor");
        if (item.className) classes.push(item.className);

        const styles = [];
        if (item.flex != null) styles.push(`--tier-flex: ${item.flex}`);
        if (item.maxWidth) styles.push(`--tier-max-width: ${item.maxWidth}`);
        const styleAttr = styles.length ? ` style="${escapeHtml(styles.join("; "))}"` : "";

        const en = item.en ? `<span class="layer-stack-en">${escapeHtml(item.en)}</span>` : "";
        const ur = item.ur ? `<span class="layer-stack-ur" dir="rtl" lang="ur">${escapeHtml(item.ur)}</span>` : "";
        const sep = en && ur ? `<span class="layer-stack-sep" aria-hidden="true">/</span>` : "";

        return `
            <div class="${escapeHtml(classes.join(" "))}"${styleAttr}>
                <div class="layer-stack-art">
                    <img src="${escapeHtml(item.image || "")}" alt="" class="layer-stack-img">
                </div>
                <span class="layer-stack-leader" aria-hidden="true"></span>
                <span class="layer-stack-label">${en}${sep}${ur}</span>
            </div>
        `.trim();
    }

    /**
     * Generates a <figure class="layer-stack"> from a declarative spec and initializes it.
     */
    function render(containerEl, spec, options) {
        if (!containerEl || !spec || !spec.anchor) return null;
        const layers = Array.isArray(spec.layers) ? spec.layers : [];
        const allItems = layers.concat([spec.anchor]);
        const label = spec.ariaLabel
            || `Layered diagram of ${allItems.map(i => i.en || "").filter(Boolean).join(", ")}`;

        const tiersHtml = layers.map(item => buildTierMarkup(item, false)).join("\n")
            + "\n"
            + buildTierMarkup(spec.anchor, true);

        containerEl.innerHTML = `<figure class="layer-stack" aria-label="${escapeHtml(label)}">${tiersHtml}</figure>`;
        const stackEl = containerEl.querySelector(".layer-stack");
        return init(stackEl, options);
    }

    /**
     * Creates a single-tier rigid-body ceiling-bounce simulation (local y=0 at resting slot,
     * y > 0 downward toward anchor vessel). Uses vendored Matter.js when available, falling
     * back cleanly to an identical 120Hz Newtonian integrator.
     */
    function createCeilingBounceSim(params) {
        const {
            startY,
            initialDropPx,
            bodyW,
            bodyH,
            riseMs,
            bouncePx,
            tiltDeg,
            tiltSign,
            onFirstImpact
        } = params;

        const isHoverImpulse = typeof initialDropPx === "number" && initialDropPx > 0;
        const H0 = isHoverImpulse ? Math.max(6, initialDropPx) : Math.max(16, startY);
        const h1 = bouncePx > 0 ? Math.min(bouncePx, H0 * (isHoverImpulse ? 0.46 : 0.48)) : 0;
        const e = h1 > 0 ? Math.min(0.66, Math.sqrt(h1 / H0)) : 0;
        const absTilt = Math.abs(tiltDeg);
        const secondBounceDecay = 0.68;
        const angularDamp = 0.915;
        const maxCompressPx = Math.min(1.4, Math.max(0.5, H0 * 0.008));
        const compressDurationMs = 24;
        const getBounceE = (hits) => hits === 1 ? e : hits === 2 ? e * secondBounceDecay : e * 0.42;
        const state = { y: 0, angleDeg: 0, settled: false };

        let hitCount = 0;
        let lastHitStep = -999;
        let stepCount = 0;
        let compressStartMs = -1;
        let compressDepthPx = 0;
        let firstImpactFired = false;

        const fireFirstImpact = () => {
            if (!firstImpactFired) {
                firstImpactFired = true;
                if (typeof onFirstImpact === "function") onFirstImpact();
            }
        };

        if (typeof global.Matter !== "undefined") {
            const { Engine, World, Bodies, Body, Events, Resolver } = global.Matter;
            if (Resolver._restingThresh !== 0.04) {
                Resolver._restingThresh = 0.04;
            }

            const engine = Engine.create({ positionIterations: 10, velocityIterations: 8 });
            engine.gravity.scale = 0.001;
            // Negative gravity pulls upward toward the ceiling at y = -bodyH/2: H0 = 0.5 * |g| * riseMs^2
            engine.gravity.y = -(2 * H0) / (riseMs * riseMs * engine.gravity.scale);

            const ceilingThickness = 100;
            const ceiling = Bodies.rectangle(
                0,
                -(bodyH * 0.5) - (ceilingThickness * 0.5),
                Math.max(360, bodyW * 4),
                ceilingThickness,
                { isStatic: true, restitution: 0.2, friction: 0.65 }
            );

            const body = Bodies.rectangle(
                0,
                isHoverImpulse ? 0.5 : H0,
                Math.max(48, bodyW),
                Math.max(20, bodyH),
                { restitution: 0.2, friction: 0.55, frictionAir: 0.0022, density: 0.005, slop: 0.02 }
            );

            World.add(engine.world, [ceiling, body]);

            if (isHoverImpulse) {
                // Launch smoothly downward off the ceiling so gravity pulls it back up to bonk the ceiling
                // Matter.js velocity unit is px per default 16.667ms tick
                const v0PxPerMs = (2 * H0) / riseMs;
                Body.setVelocity(body, { x: 0, y: v0PxPerMs * (1000 / 60) });
                if (absTilt > 0) {
                    Body.setAngularVelocity(body, -tiltSign * absTilt * 0.0016);
                }
            }

            let preVy = 0;
            let pendingImpactVy = 0;

            Events.on(engine, "beforeUpdate", () => {
                preVy = body.velocity.y;
                if (hitCount > 0 && Math.abs(body.angularVelocity) > 1e-6) {
                    Body.setAngularVelocity(body, body.angularVelocity * angularDamp);
                }
            });

            Events.on(engine, "collisionStart", () => {
                if (stepCount - lastHitStep < 5) return;
                if (preVy < -0.22) {
                    pendingImpactVy = -preVy; // positive speed into ceiling
                }
            });

            Events.on(engine, "afterUpdate", () => {
                if (pendingImpactVy > 0) {
                    const impSpeed = pendingImpactVy;
                    pendingImpactVy = 0;
                    hitCount++;
                    lastHitStep = stepCount;

                    if (e > 0) {
                        // Reflect downward (+y) away from the ceiling
                        Body.setVelocity(body, { x: 0, y: impSpeed * getBounceE(hitCount) });
                    }
                    if (hitCount <= 2) {
                        compressStartMs = stepCount * FIXED_DT;
                        compressDepthPx = hitCount === 1 ? maxCompressPx : maxCompressPx * e;
                    }
                    if (hitCount === 1) {
                        if (absTilt > 0) {
                            Body.setAngularVelocity(body, tiltSign * absTilt * 0.0038);
                        }
                        fireFirstImpact();
                    }
                }
            });

            return {
                step() {
                    Engine.update(engine, FIXED_DT);
                    stepCount++;
                },
                read() {
                    const simMs = stepCount * FIXED_DT;
                    let compressOffset = 0;
                    if (compressStartMs >= 0) {
                        const cElapsed = simMs - compressStartMs;
                        if (cElapsed >= 0 && cElapsed < compressDurationMs) {
                            compressOffset = -compressDepthPx * Math.sin(Math.PI * (cElapsed / compressDurationMs));
                        }
                    }
                    const angleDeg = body.angle * (180 / Math.PI);
                    state.y = Math.max(0, body.position.y) + compressOffset;
                    state.angleDeg = angleDeg;
                    state.settled = hitCount >= 2 && Math.abs(body.position.y) < 0.45 && Math.abs(body.velocity.y) < 0.08 && Math.abs(angleDeg) < 0.08;
                    return state;
                },
                destroy() {
                    try {
                        Events.off(engine);
                        World.clear(engine.world, false);
                        Engine.clear(engine);
                    } catch (_) {}
                }
            };
        }

        // Pure 120Hz Newtonian fallback integrator (identical kinematics if Matter.js is absent)
        const accelY = -(2 * H0) / (riseMs * riseMs); // px/ms^2 upward
        let y = isHoverImpulse ? 0.5 : H0;
        let vy = isHoverImpulse ? (2 * H0) / riseMs : 0; // px/ms
        let angleDeg = 0;
        let angVel = isHoverImpulse ? -tiltSign * absTilt * 0.08 : 0; // deg/step
        const springK = 0.018;

        return {
            step() {
                stepCount++;
                vy += accelY * FIXED_DT;
                vy *= 0.998;
                y += vy * FIXED_DT;

                if (y <= 0) {
                    y = 0;
                    const impSpeed = -vy;
                    if (impSpeed > 0.03 && stepCount - lastHitStep >= 4) {
                        hitCount++;
                        lastHitStep = stepCount;
                        vy = impSpeed * getBounceE(hitCount);
                        if (hitCount === 1) {
                            angVel = tiltSign * absTilt * 0.22;
                            fireFirstImpact();
                        }
                    } else {
                        vy = 0;
                    }
                }

                if (hitCount > 0 || isHoverImpulse) {
                    angVel += -angleDeg * springK;
                    angVel *= 0.89;
                    angleDeg += angVel;
                }
            },
            read() {
                state.y = y;
                state.angleDeg = angleDeg;
                state.settled = hitCount >= 2 && y < 0.45 && Math.abs(vy) < 0.008 && Math.abs(angleDeg) < 0.08;
                return state;
            },
            destroy() {}
        };
    }

    /**
     * Initializes Newtonian ceiling-bounce choreography & click-to-tuck easter egg
     * on an existing <figure class="layer-stack"> element.
     */
    function init(stackEl, options) {
        if (typeof document === "undefined") return null;
        const root = document.documentElement;
        const stack = stackEl || document.querySelector(".layer-stack");
        if (!stack) {
            if (root && root.classList) root.classList.remove("layer-stack-pending");
            return null;
        }

        const cfg = resolveOptions(options);
        const sessionKey = cfg.sessionKey || getDefaultSessionKey();
        const reducedMotion = isReducedMotion();

        const allTiers = Array.from(stack.querySelectorAll(".layer-stack-tier"));
        const anchorTier = stack.querySelector(".layer-stack-tier--anchor") || allTiers[allTiers.length - 1];
        const anchorArt = anchorTier ? anchorTier.querySelector(".layer-stack-art") : null;
        const layerTiers = allTiers.filter(t => t !== anchorTier);

        if (anchorTier && !anchorTier.classList.contains("layer-stack-tier--anchor")) {
            anchorTier.classList.add("layer-stack-tier--anchor");
        }

        if (!anchorTier || layerTiers.length === 0 || !cfg.enabled || reducedMotion) {
            if (root && root.classList) root.classList.remove("layer-stack-pending");
            stack.classList.remove("is-collapsed", "is-simulating", "is-interactive");
            stack.classList.add("is-expanded");
            layerTiers.forEach(t => t.classList.add("is-revealed"));
            return {
                expand: () => {},
                collapse: () => {},
                toggle: () => {},
                isCollapsed: () => false,
                remeasure: () => {},
                destroy: () => {}
            };
        }

        if (cfg.hoverBounce) {
            stack.classList.add("has-hover-bounce");
        }

        const count = layerTiers.length;
        const layerItems = layerTiers.map(tier => ({
            tier,
            art: tier.querySelector(".layer-stack-art")
        }));

        // Measure resting vertical offset (dy > 0) from each tier center down to anchor bowl center
        const measureTierMetrics = () => {
            const metrics = [];
            const hasRect = typeof anchorTier.getBoundingClientRect === "function";
            const anchorRect = hasRect ? anchorTier.getBoundingClientRect() : null;
            const targetY = anchorRect && anchorRect.height > 0
                ? anchorRect.top + anchorRect.height * cfg.anchorTargetRatio
                : 0;

            layerItems.forEach(({ tier, art }, idx) => {
                const rect = hasRect ? tier.getBoundingClientRect() : null;
                const artRect = art && typeof art.getBoundingClientRect === "function" ? art.getBoundingClientRect() : rect;
                const fallbackDy = (count - idx) * 95;
                const dy = (anchorRect && anchorRect.height > 0 && rect)
                    ? Math.max(24, Math.round(targetY - (rect.top + rect.height * 0.5)))
                    : fallbackDy;
                const box = computeBodyBox(artRect);
                metrics.push({
                    tier,
                    art,
                    dy,
                    bodyW: box.bodyW,
                    bodyH: box.bodyH
                });
            });
            return metrics;
        };

        let alreadyPlayed = false;
        try {
            if (cfg.oncePerSession !== false) {
                alreadyPlayed = typeof sessionStorage !== "undefined"
                    && sessionStorage.getItem(sessionKey) === "1";
            }
        } catch (_) {}

        const timers = new Set();
        let activeRafId = null;
        let activeSims = [];
        const hoverRunners = new Map();
        let hoverRafId = null;
        let hoverLastTime = 0;
        let portalCleanup = null;
        let isCollapsed = false;
        let isDisposed = false;

        const schedule = (fn, ms) => {
            const id = setTimeout(() => {
                timers.delete(id);
                fn();
            }, ms);
            timers.add(id);
            return id;
        };

        const cancelTimer = (id) => {
            if (id != null && timers.has(id)) {
                clearTimeout(id);
                timers.delete(id);
            }
        };

        const stopHoverSims = () => {
            if (hoverRafId !== null && typeof cancelAnimationFrame === "function") {
                cancelAnimationFrame(hoverRafId);
                hoverRafId = null;
            }
            hoverRunners.forEach(r => {
                if (r.sim && typeof r.sim.destroy === "function") r.sim.destroy();
                if (r.art) {
                    r.art.style.transform = "";
                    r.art.classList.remove("is-bouncing");
                }
            });
            hoverRunners.clear();
        };

        const stopSimulation = () => {
            stopHoverSims();
            if (activeRafId !== null && typeof cancelAnimationFrame === "function") {
                cancelAnimationFrame(activeRafId);
                activeRafId = null;
            }
            activeSims.forEach(s => { if (s && typeof s.destroy === "function") s.destroy(); });
            activeSims = [];
            if (anchorArt) {
                anchorArt.style.transform = "";
            }
        };

        const setLayersTuckedVisual = (metrics) => {
            metrics.forEach(m => {
                m.tier.classList.remove("is-revealed");
                if (m.art) {
                    m.art.style.transform = `translate3d(0, ${m.dy}px, 0) scale(0.62)`;
                    m.art.style.opacity = "0";
                }
            });
        };

        const setLayersSettledVisual = () => {
            layerItems.forEach(({ tier, art }) => {
                tier.classList.add("is-revealed");
                if (art) {
                    art.style.transform = "";
                    art.style.opacity = "";
                }
            });
        };

        /**
         * Launches ingredients bottom-up out of the anchor vessel under calibrated
         * inverted gravity so each hits an invisible ceiling and bounces realistically.
         */
        const expandLayers = (animate) => {
            if (isDisposed) return;
            stopSimulation();
            isCollapsed = false;

            if (root && root.classList) {
                root.classList.remove("layer-stack-pending");
            }
            if (anchorArt && cfg.clickToggle) {
                anchorArt.setAttribute("aria-pressed", "true");
            }
            try {
                if (typeof sessionStorage !== "undefined") {
                    sessionStorage.setItem(sessionKey, "1");
                }
            } catch (_) {}

            if (!animate || typeof requestAnimationFrame !== "function") {
                stack.classList.remove("is-collapsed", "is-simulating");
                stack.classList.add("is-expanded");
                setLayersSettledVisual();
                return;
            }

            const metrics = measureTierMetrics();
            const isMobile = typeof window !== "undefined" && window.innerWidth <= 768;
            const baseBouncePx = (typeof cfg.bouncePx === "number" ? cfg.bouncePx : 22) * (isMobile ? 0.68 : 1);
            const baseTiltDeg = typeof cfg.bounceTiltDeg === "number" ? cfg.bounceTiltDeg : 3.4;

            stack.classList.remove("is-collapsed", "is-expanded");
            stack.classList.add("is-simulating");
            setLayersTuckedVisual(metrics);

            // Build per-tier Matter.js ceiling-bounce sims ordered bottom-up (onion -> ginger -> tomato -> chilli)
            const runners = metrics.map((m, idx) => {
                const expandOrder = (count - 1) - idx;
                const delayMs = expandOrder * cfg.staggerMs;
                // Slightly scale rise time with sqrt(distance) so higher tiers launch faster naturally
                const distRatio = Math.sqrt(m.dy / Math.max(100, metrics[count - 1].dy));
                const riseMs = Math.round(cfg.riseDurationMs * (0.88 + 0.22 * distRatio));
                const tierBounce = baseBouncePx > 0 ? baseBouncePx * randFactor(cfg.bounceVariance) : 0;
                const tiltSign = (expandOrder % 2 === 0 ? -1 : 1) * (Math.random() < 0.25 ? -1 : 1);
                const tierTilt = baseTiltDeg * randFactor(cfg.tiltVariance);

                const sim = createCeilingBounceSim({
                    startY: m.dy,
                    bodyW: m.bodyW,
                    bodyH: m.bodyH,
                    riseMs,
                    bouncePx: tierBounce,
                    tiltDeg: tierTilt,
                    tiltSign,
                    onFirstImpact: () => {
                        if (!isDisposed && !isCollapsed) {
                            m.tier.classList.add("is-revealed");
                        }
                    }
                });
                activeSims.push(sim);

                return {
                    tier: m.tier,
                    art: m.art,
                    dy: m.dy,
                    delayMs,
                    sim,
                    accumulator: 0,
                    done: false
                };
            });

            // Subtle spring impulse on the anchor karahi as it launches the ingredients
            const vessel = { y: 0, vy: 0.055 }; // tiny downward anticipation dip -> spring upward flick
            let vesselDone = false;

            const startTime = performance.now();
            let lastTime = startTime;
            const maxWindowMs = (count - 1) * cfg.staggerMs + cfg.settleDurationMs + 140;

            const tick = (now) => {
                if (isDisposed || isCollapsed) return;
                const elapsed = now - startTime;
                const frameDt = Math.min(40, Math.max(0, now - lastTime));
                lastTime = now;

                // Subtle damped spring impulse on anchor vessel at launch
                if (anchorArt && !vesselDone) {
                    stepVesselSpring(vessel, frameDt, 0.00055, 0.028);
                    if (elapsed > 480 && Math.abs(vessel.y) < 0.06 && Math.abs(vessel.vy) < 0.002) {
                        anchorArt.style.transform = "";
                        vesselDone = true;
                    } else {
                        anchorArt.style.transform = `translate3d(0, ${vessel.y.toFixed(2)}px, 0)`;
                    }
                }

                let allDone = true;

                runners.forEach(r => {
                    if (r.done) return;
                    const localElapsed = elapsed - r.delayMs;
                    if (localElapsed < 0) {
                        allDone = false;
                        return;
                    }

                    r.accumulator += Math.min(frameDt, localElapsed);
                    while (r.accumulator >= FIXED_DT) {
                        r.sim.step();
                        r.accumulator -= FIXED_DT;
                    }

                    const state = r.sim.read();
                    const forceFinish = localElapsed >= cfg.settleDurationMs;

                    if (state.settled || forceFinish) {
                        r.done = true;
                        r.tier.classList.add("is-revealed");
                        if (r.art) {
                            r.art.style.transform = "";
                            r.art.style.opacity = "";
                        }
                        return;
                    }

                    allDone = false;
                    // Smooth emergence out of the karahi rim (linear in launch time so ingredients
                    // appear briskly as they accelerate upward out of the vessel)
                    const climbProgress = Math.max(0, Math.min(1, 1 - (state.y / Math.max(1, r.dy))));
                    const appear = Math.min(1, Math.sqrt(climbProgress) / 0.42);
                    const scale = 0.64 + (0.36 * appear);

                    if (r.art) {
                        const rot = Math.abs(state.angleDeg) > 0.01 ? ` rotate(${state.angleDeg.toFixed(2)}deg)` : "";
                        const sc = scale < 0.999 ? ` scale(${scale.toFixed(3)})` : "";
                        r.art.style.transform = `translate3d(0, ${state.y.toFixed(2)}px, 0)${sc}${rot}`;
                        r.art.style.opacity = appear.toFixed(3);
                    }
                });

                if (allDone || elapsed >= maxWindowMs) {
                    stopSimulation();
                    stack.classList.remove("is-simulating", "is-collapsed");
                    stack.classList.add("is-expanded");
                    setLayersSettledVisual();
                    return;
                }

                activeRafId = requestAnimationFrame(tick);
            };

            activeRafId = requestAnimationFrame(tick);
        };

        /**
         * Drops layers top-down back into the anchor vessel under real downward gravity,
         * giving the vessel a weighted damped spring catch as they land.
         */
        const collapseLayers = () => {
            if (isDisposed) return;
            stopSimulation();
            isCollapsed = true;

            if (anchorArt) {
                anchorArt.setAttribute("aria-pressed", "false");
            }

            if (typeof requestAnimationFrame !== "function") {
                stack.classList.remove("is-expanded", "is-simulating");
                stack.classList.add("is-collapsed");
                return;
            }

            const metrics = measureTierMetrics();
            stack.classList.remove("is-expanded", "is-collapsed");
            stack.classList.add("is-simulating");

            // Hide hairline leaders & labels cleanly as layers drop
            metrics.forEach(m => m.tier.classList.remove("is-revealed"));

            const gravity = 0.0052; // px/ms^2 downward
            const drops = metrics.map((m, idx) => ({
                art: m.art,
                dy: m.dy,
                delayMs: idx * 60, // top-down: chilli -> tomato -> ginger -> onion
                y: 0,
                vy: -0.16, // tiny natural upward release before gravity pulls down
                angle: 0,
                angVel: ((idx % 2 === 0 ? 1 : -1) * 0.014),
                accumulator: 0,
                landed: false
            }));

            const vessel = { y: 0, vy: 0 };

            const startTime = performance.now();
            let lastTime = startTime;

            const tickDrop = (now) => {
                if (isDisposed || !isCollapsed) return;
                const elapsed = now - startTime;
                const frameDt = Math.min(40, Math.max(0, now - lastTime));
                lastTime = now;

                let allLanded = true;

                drops.forEach(d => {
                    if (d.landed) return;
                    const localElapsed = elapsed - d.delayMs;
                    if (localElapsed < 0) {
                        allLanded = false;
                        return;
                    }
                    d.accumulator += Math.min(frameDt, localElapsed);
                    while (d.accumulator >= FIXED_DT) {
                        d.vy += gravity * FIXED_DT;
                        d.y += d.vy * FIXED_DT;
                        d.angle += d.angVel * FIXED_DT;
                        d.accumulator -= FIXED_DT;
                    }

                    if (d.y >= d.dy) {
                        d.landed = true;
                        // Transfer small momentum impulse into the karahi catch spring
                        vessel.vy += 0.022;
                        if (d.art) {
                            d.art.style.transform = `translate3d(0, ${d.dy}px, 0) scale(0.62)`;
                            d.art.style.opacity = "0";
                        }
                        return;
                    }

                    allLanded = false;
                    const progress = Math.max(0, Math.min(1, d.y / Math.max(1, d.dy)));
                    const fade = progress > 0.68 ? Math.max(0, 1 - ((progress - 0.68) / 0.32)) : 1;
                    const scale = 1 - (0.36 * Math.max(0, (progress - 0.55) / 0.45));

                    if (d.art) {
                        d.art.style.transform = `translate3d(0, ${d.y.toFixed(2)}px, 0) scale(${scale.toFixed(3)}) rotate(${d.angle.toFixed(2)}deg)`;
                        d.art.style.opacity = fade.toFixed(3);
                    }
                });

                // Damped spring catch on anchor vessel
                if (anchorArt) {
                    stepVesselSpring(vessel, frameDt, 0.0007, 0.032);
                    anchorArt.style.transform = Math.abs(vessel.y) > 0.04
                        ? `translate3d(0, ${vessel.y.toFixed(2)}px, 0)`
                        : "";
                }

                const vesselSettled = Math.abs(vessel.y) < 0.06 && Math.abs(vessel.vy) < 0.002;
                if ((allLanded && vesselSettled) || elapsed > 1200) {
                    stopSimulation();
                    stack.classList.remove("is-simulating", "is-expanded");
                    stack.classList.add("is-collapsed");
                    return;
                }

                activeRafId = requestAnimationFrame(tickDrop);
            };

            activeRafId = requestAnimationFrame(tickDrop);
        };

        const toggleLayers = () => {
            if (isCollapsed) {
                expandLayers(true);
            } else {
                collapseLayers();
            }
        };

        if (alreadyPlayed) {
            expandLayers(false);
        } else {
            isCollapsed = true;
            stack.classList.remove("is-expanded", "is-simulating");
            stack.classList.add("is-collapsed");
            setLayersTuckedVisual(measureTierMetrics());

            const startUnfurl = () => {
                if (isDisposed) return;
                expandLayers(true);
            };

            const hasPortalEnter = root && root.classList
                && root.classList.contains("portal-enter-curtain")
                && !(root.dataset && root.dataset.portalEnterDone === "1");
            const appWrapper = document.querySelector(".app-wrapper");

            if (hasPortalEnter && appWrapper) {
                let portalStarted = false;
                let portalFallbackId = null;
                const onPortalDone = () => {
                    if (portalStarted || isDisposed) return;
                    portalStarted = true;
                    cancelTimer(portalFallbackId);
                    portalFallbackId = null;
                    if (portalCleanup) {
                        portalCleanup();
                        portalCleanup = null;
                    }
                    // Keep `portal-enter-curtain` on <html> so removing it does not revert
                    // .app-wrapper to `animation: page-enter` and flash the page at opacity 0.
                    if (root && root.dataset) root.dataset.portalEnterDone = "1";
                    if (cfg.afterPortalDelayMs > 0) {
                        schedule(startUnfurl, cfg.afterPortalDelayMs);
                    } else {
                        startUnfurl();
                    }
                };

                const computedAnim = typeof window !== "undefined" && typeof window.getComputedStyle === "function"
                    ? window.getComputedStyle(appWrapper).animationName
                    : "";

                if (computedAnim === "none") {
                    onPortalDone();
                } else {
                    const onAnimEnd = (e) => {
                        if (e.target === appWrapper && e.animationName === "portal-curtain-enter") {
                            onPortalDone();
                        }
                    };
                    appWrapper.addEventListener("animationend", onAnimEnd);
                    portalCleanup = () => appWrapper.removeEventListener("animationend", onAnimEnd);

                    const rawDur = root.style ? root.style.getPropertyValue("--portal-enter-duration") : "";
                    const parsedDur = parseInt(rawDur, 10);
                    const enterDurMs = (Number.isFinite(parsedDur) && parsedDur > 0) ? parsedDur : 520;
                    const ratio = (typeof cfg.portalLaunchRatio === "number" && cfg.portalLaunchRatio > 0 && cfg.portalLaunchRatio <= 1)
                        ? cfg.portalLaunchRatio
                        : 1;
                    // Launch right as the ease-out curtain visually settles (avoiding the motionless final tail)
                    const waitMs = ratio < 1 ? Math.round(enterDurMs * ratio) : enterDurMs + 60;
                    portalFallbackId = schedule(onPortalDone, waitMs);
                }
            } else if (cfg.directDelayMs > 0) {
                schedule(startUnfurl, cfg.directDelayMs);
            } else {
                startUnfurl();
            }
        }

        // Optional easter egg: click/tap the anchor vessel to drop layers in & relaunch
        let removeToggleListeners = null;
        if (cfg.clickToggle && anchorArt) {
            stack.classList.add("is-interactive");
            const anchorLabel = anchorTier.querySelector(".layer-stack-en");
            const vesselName = (anchorLabel && anchorLabel.textContent.trim()) || "vessel";
            anchorArt.setAttribute("role", "button");
            anchorArt.setAttribute("tabindex", "0");
            anchorArt.setAttribute("aria-label", `Toggle ingredients into ${vesselName}`);
            anchorArt.setAttribute("aria-pressed", isCollapsed ? "false" : "true");

            const onKeyDown = (e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleLayers();
                }
            };
            anchorArt.addEventListener("click", toggleLayers);
            anchorArt.addEventListener("keydown", onKeyDown);
            removeToggleListeners = () => {
                anchorArt.removeEventListener("click", toggleLayers);
                anchorArt.removeEventListener("keydown", onKeyDown);
            };
        }

        // Physics hover bounce on individual settled ingredients (desktop fine-pointer devices only)
        let removeHoverListeners = null;
        if (cfg.hoverBounce && supportsFineHover() && typeof requestAnimationFrame === "function") {
            const tickHover = (now) => {
                if (isDisposed || isCollapsed || stack.classList.contains("is-simulating")) {
                    stopHoverSims();
                    return;
                }
                const frameDt = Math.min(40, Math.max(0, now - hoverLastTime));
                hoverLastTime = now;

                hoverRunners.forEach((r, tier) => {
                    const elapsed = now - r.startTime;
                    r.accumulator += frameDt;
                    while (r.accumulator >= FIXED_DT) {
                        r.sim.step();
                        r.accumulator -= FIXED_DT;
                    }
                    const state = r.sim.read();
                    if (state.settled || elapsed >= 820) {
                        if (r.sim && typeof r.sim.destroy === "function") r.sim.destroy();
                        if (r.art) {
                            r.art.style.transform = "";
                            r.art.classList.remove("is-bouncing");
                        }
                        hoverRunners.delete(tier);
                        return;
                    }
                    if (r.art) {
                        const rot = Math.abs(state.angleDeg) > 0.01 ? ` rotate(${state.angleDeg.toFixed(2)}deg)` : "";
                        r.art.style.transform = `translate3d(0, ${state.y.toFixed(2)}px, 0)${rot}`;
                    }
                });

                if (hoverRunners.size > 0) {
                    hoverRafId = requestAnimationFrame(tickHover);
                } else {
                    hoverRafId = null;
                }
            };

            const lastHoverTrigger = new WeakMap();
            const hoverCleanups = [];

            layerItems.forEach(({ tier, art }) => {
                if (!art) return;

                const onEnter = () => {
                    if (isDisposed || isCollapsed || !stack.classList.contains("is-expanded") || stack.classList.contains("is-simulating")) {
                        return;
                    }
                    const now = performance.now();
                    const prev = lastHoverTrigger.get(tier) || 0;
                    if (hoverRunners.has(tier) || (now - prev) < 280) return;
                    lastHoverTrigger.set(tier, now);

                    const rect = typeof art.getBoundingClientRect === "function" ? art.getBoundingClientRect() : null;
                    const box = computeBodyBox(rect);
                    const dropPx = (typeof cfg.hoverBouncePx === "number" ? cfg.hoverBouncePx : 15) * randFactor(cfg.bounceVariance);
                    const tiltDeg = (typeof cfg.hoverTiltDeg === "number" ? cfg.hoverTiltDeg : 2.2) * randFactor(cfg.tiltVariance);
                    const tiltSign = Math.random() < 0.5 ? -1 : 1;

                    const sim = createCeilingBounceSim({
                        initialDropPx: dropPx,
                        bodyW: box.bodyW,
                        bodyH: box.bodyH,
                        riseMs: 145,
                        bouncePx: dropPx * 0.42,
                        tiltDeg,
                        tiltSign
                    });

                    art.classList.add("is-bouncing");
                    hoverRunners.set(tier, {
                        art,
                        sim,
                        startTime: now,
                        accumulator: 0
                    });

                    if (hoverRafId === null) {
                        hoverLastTime = now;
                        hoverRafId = requestAnimationFrame(tickHover);
                    }
                };

                tier.addEventListener("mouseenter", onEnter);
                hoverCleanups.push(() => tier.removeEventListener("mouseenter", onEnter));
            });

            removeHoverListeners = () => hoverCleanups.forEach(fn => fn());
        }

        const destroy = () => {
            isDisposed = true;
            stopSimulation();
            timers.forEach(id => clearTimeout(id));
            timers.clear();
            if (portalCleanup) {
                portalCleanup();
                portalCleanup = null;
            }
            if (removeToggleListeners) removeToggleListeners();
            if (removeHoverListeners) removeHoverListeners();
        };

        return {
            expand: (animate = true) => expandLayers(animate),
            collapse: () => collapseLayers(),
            toggle: () => toggleLayers(),
            isCollapsed: () => isCollapsed,
            remeasure: () => measureTierMetrics(),
            destroy
        };
    }

    global.KitchenLayerStack = {
        DEFAULT_OPTIONS,
        getDefaultSessionKey,
        render,
        init
    };
})(typeof window !== "undefined" ? window : globalThis);
