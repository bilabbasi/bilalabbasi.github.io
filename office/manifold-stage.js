/**
 * office/manifold-stage.js — Sequential Manifold Illustration Choreography
 *
 * Animates the hand-inked watercolor functional-composition diagram on /office/:
 *   [Borderless Raccoon] --(continuous 3D fold + grid emergence)--> x --> f_1(x) --> f_2(f_1(x)) - - -> f_n(f_{n-1}(...(x)))
 *
 * Public API (window.OfficeManifoldStage):
 *   - OfficeManifoldStage.init(stageEl, options?)
 *   - Controller: { expand(animate?), collapse(animate?), toggle(), isCollapsed(), seekTo(ms), getTotalDurationMs(), destroy() }
 */
(function (global) {
    "use strict";

    const DEFAULT_OPTIONS = {
        enabled: true,
        oncePerSession: false,
        directDelayMs: 280,
        afterPortalDelayMs: 120,
        portalLaunchRatio: 0.55,
        introDropMs: 820,
        introOverlapMs: 90,
        stageStaggerMs: 400,
        dashedExtraPauseMs: 60,
        arrowDurationMs: 340,
        dashedArrowDurationMs: 440,
        manifoldOverlapRatio: 0.58,
        manifoldWashMs: 520,
        labelDelayMs: 140,
        labelDurationMs: 360,
        hoverHighlight: true,
        clickToggle: true,
        sessionKey: "office-manifold-played"
    };

    // Rigid 3D CSS projection geometry solved against original diamond corners
    const INTRO_GEOMETRY = {
        targetRotateXDeg: 61.0,
        targetRotateZDeg: -45.0,
        midPerspectiveScale: 2.35,
        restPerspectiveScale: 6.10,
        startY: -184.67,
        freeScale: 1.76,
        frameOpenScale: 1.08
    };

    // Exact pixel heights from 1200 x 1789 source canvas
    const STAGE_SPECS = [
        {
            index: 1,
            dashed: false,
            shaftH: 126,
            headH: 37,
            travelPct: (126 / 37) * 100,
            omega: 11.4,
            zeta: 0.90,
            initialRisePct: 7.2,
            initialScaleX: 0.945,
            initialScaleY: 0.875
        },
        {
            index: 2,
            dashed: false,
            shaftH: 137,
            headH: 37,
            travelPct: (137 / 37) * 100,
            omega: 11.2,
            zeta: 0.90,
            initialRisePct: 7.0,
            initialScaleX: 0.945,
            initialScaleY: 0.875
        },
        {
            index: 3,
            dashed: true,
            shaftH: 131,
            headH: 38,
            travelPct: (131 / 38) * 100,
            omega: 9.8,
            zeta: 0.92,
            initialRisePct: 5.8,
            initialScaleX: 0.952,
            initialScaleY: 0.885
        }
    ];

    function clamp01(v) {
        return v <= 0 ? 0 : (v >= 1 ? 1 : v);
    }

    function smoothstep(edge0, edge1, x) {
        const t = clamp01((x - edge0) / (edge1 - edge0));
        return t * t * (3 - 2 * t);
    }

    function makeCubicBezier(x1, y1, x2, y2) {
        const ax = 3 * x1 - 3 * x2 + 1;
        const bx = 3 * x2 - 6 * x1;
        const cx = 3 * x1;
        const ay = 3 * y1 - 3 * y2 + 1;
        const by = 3 * y2 - 6 * y1;
        const cy = 3 * y1;

        const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
        const sampleY = (t) => ((ay * t + by) * t + cy) * t;
        const sampleDerivX = (t) => (3 * ax * t + 2 * bx) * t + cx;

        return function (x) {
            if (x <= 0) return 0;
            if (x >= 1) return 1;
            let t = x;
            for (let i = 0; i < 6; i++) {
                const err = sampleX(t) - x;
                if (Math.abs(err) < 1e-5) return sampleY(t);
                const d = sampleDerivX(t);
                if (Math.abs(d) < 1e-6) break;
                t -= err / d;
            }
            let lo = 0;
            let hi = 1;
            t = x;
            for (let i = 0; i < 12; i++) {
                const est = sampleX(t);
                if (Math.abs(est - x) < 1e-5) break;
                if (est < x) lo = t;
                else hi = t;
                t = 0.5 * (lo + hi);
            }
            return sampleY(t);
        };
    }

    // Four purposeful motion curves covering organic ink emergence, glide, 3D tilt lag, and retract
    const easeEditorial = makeCubicBezier(0.22, 1.0, 0.36, 1.0);
    const easeGlide = makeCubicBezier(0.34, 0.02, 0.20, 1.0);
    const easeTilt = makeCubicBezier(0.38, 0.02, 0.18, 1.0);
    const easeRetract = makeCubicBezier(0.42, 0.0, 0.24, 1.0);

    /**
     * Exact analytical response of a normalized damped harmonic oscillator
     * starting at displacement 1 (velocity 0) relaxing toward 0.
     */
    function evalDampedSpring(tSec, omega, zeta) {
        if (tSec <= 0) return 1;
        const decay = Math.exp(-zeta * omega * tSec);
        if (decay < 1e-4) return 0;
        if (zeta < 1) {
            const wd = omega * Math.sqrt(1 - zeta * zeta);
            return decay * (Math.cos(wd * tSec) + (zeta * omega / wd) * Math.sin(wd * tSec));
        }
        if (zeta === 1) return decay * (1 + omega * tSec);
        const root = Math.sqrt(zeta * zeta - 1);
        const r1 = -omega * (zeta - root);
        const r2 = -omega * (zeta + root);
        return (-r2 / (r1 - r2)) * Math.exp(r1 * tSec) + (r1 / (r1 - r2)) * Math.exp(r2 * tSec);
    }

    function matchesMedia(query, fallback) {
        try {
            if (typeof window === "undefined" || typeof window.matchMedia !== "function") return fallback;
            return window.matchMedia(query).matches;
        } catch (_) {
            return fallback;
        }
    }

    function resolveOptions(overrides) {
        const configDefaults = (typeof OFFICE_CONFIG !== "undefined" && OFFICE_CONFIG.manifoldAnimation) || {};
        return Object.assign({}, DEFAULT_OPTIONS, configDefaults, overrides || {});
    }

    function setMask(el, value) {
        if (!el) return;
        el.style.webkitMaskImage = value;
        el.style.maskImage = value;
    }

    function clearLayerInline(el) {
        if (!el) return;
        el.style.transform = "";
        el.style.opacity = "";
        el.style.clipPath = "";
        setMask(el, "");
    }

    function buildTimeline(cfg) {
        const dropDur = cfg.introDropMs > 0 ? cfg.introDropMs : 0;
        const flowOffset = dropDur > 0
            ? Math.max(0, dropDur - Math.min(dropDur * 0.35, cfg.introOverlapMs || 0))
            : 0;
        const label0Start = dropDur > 0 ? Math.round(dropDur * 0.72) : 0;
        const label0Dur = dropDur > 0 ? Math.round(cfg.labelDurationMs * 0.85) : 0;

        let cursorMs = flowOffset;
        const stages = STAGE_SPECS.map((spec, idx) => {
            if (idx > 0) {
                cursorMs += cfg.stageStaggerMs + (spec.dashed ? cfg.dashedExtraPauseMs : 0);
            }
            const arrowDur = spec.dashed ? cfg.dashedArrowDurationMs : cfg.arrowDurationMs;
            const arrowStart = cursorMs;
            const manifoldStart = arrowStart + Math.round(arrowDur * cfg.manifoldOverlapRatio);
            const washDur = spec.dashed ? Math.round(cfg.manifoldWashMs * 1.08) : cfg.manifoldWashMs;
            const labelStart = manifoldStart + cfg.labelDelayMs;
            const labelDur = spec.dashed ? Math.round(cfg.labelDurationMs * 1.12) : cfg.labelDurationMs;
            const springSettleMs = Math.round(6.6 / (spec.zeta * spec.omega) * 1000);
            const stageEnd = Math.max(
                arrowStart + arrowDur,
                manifoldStart + Math.max(washDur, springSettleMs),
                labelStart + labelDur
            );
            return Object.assign({}, spec, {
                arrowStart, arrowDur, manifoldStart, washDur, labelStart, labelDur, stageEnd
            });
        });

        const totalDurationMs = Math.max(
            dropDur,
            label0Start + label0Dur,
            stages.reduce((max, s) => Math.max(max, s.stageEnd), 0)
        );
        return { dropDur, label0Start, label0Dur, stages, totalDurationMs };
    }

    function waitForImages(stageEl, timeoutMs) {
        const imgs = Array.from(stageEl.querySelectorAll("img"));
        if (imgs.length === 0 || typeof Promise === "undefined") return Promise.resolve();
        const decodePromises = imgs.map(img => {
            const decode = () => (typeof img.decode === "function" ? img.decode().catch(() => {}) : Promise.resolve());
            if (img.complete && img.naturalWidth > 0) return decode();
            return new Promise(resolve => {
                const done = () => {
                    img.removeEventListener("load", done);
                    img.removeEventListener("error", done);
                    decode().then(resolve);
                };
                img.addEventListener("load", done);
                img.addEventListener("error", done);
            });
        });
        return Promise.race([
            Promise.all(decodePromises),
            new Promise(resolve => setTimeout(resolve, timeoutMs || 1100))
        ]);
    }

    // --- Pure Frame Renderers ---

    function renderPlateTransition(baseEl, frameEl, gridEl, pRaw, stageW, useLiftCurve) {
        if (!baseEl) return;
        const p = clamp01(pRaw);
        const restPersp = stageW * INTRO_GEOMETRY.restPerspectiveScale;

        // Frame & 7x7 radial grid emerge naturally mid-flight during the 3D fold
        if (frameEl && gridEl) {
            if (p <= 0) {
                frameEl.style.opacity = "0";
                frameEl.style.transform = `scale(${INTRO_GEOMETRY.frameOpenScale})`;
                gridEl.style.opacity = "0";
                setMask(gridEl, "");
            } else if (p >= 0.72) {
                clearLayerInline(frameEl);
                clearLayerInline(gridEl);
            } else {
                const frameRaw = clamp01((p - 0.06) / 0.46);
                if (frameRaw <= 0) {
                    frameEl.style.opacity = "0";
                    frameEl.style.transform = `scale(${INTRO_GEOMETRY.frameOpenScale})`;
                } else if (frameRaw >= 1) {
                    clearLayerInline(frameEl);
                } else {
                    const fe = easeEditorial(frameRaw);
                    const fScale = 1 + (INTRO_GEOMETRY.frameOpenScale - 1) * (1 - fe);
                    frameEl.style.opacity = smoothstep(0.0, 0.55, frameRaw).toFixed(3);
                    frameEl.style.transform = fScale > 1.0005 ? `scale(${fScale.toFixed(4)})` : "";
                }

                const gridRaw = clamp01((p - 0.14) / 0.54);
                if (gridRaw <= 0) {
                    gridEl.style.opacity = "0";
                    setMask(gridEl, "");
                } else if (gridRaw >= 1) {
                    clearLayerInline(gridEl);
                } else {
                    const feather = 44;
                    const outer = easeEditorial(gridRaw) * (106 + feather);
                    gridEl.style.opacity = smoothstep(0.0, 0.45, gridRaw).toFixed(3);
                    setMask(
                        gridEl,
                        `radial-gradient(circle at 50% 50%, rgba(0,0,0,1) ${(outer - feather).toFixed(1)}%, rgba(0,0,0,0) ${outer.toFixed(1)}%)`
                    );
                }
            }
        }

        if (p <= 0) {
            baseEl.style.transform = `translate3d(0, ${INTRO_GEOMETRY.startY}%, 0) scale(${INTRO_GEOMETRY.freeScale.toFixed(4)})`;
            return;
        }
        if (p >= 1) {
            baseEl.style.transform = `perspective(${restPersp.toFixed(1)}px) rotateX(${INTRO_GEOMETRY.targetRotateXDeg}deg) rotateZ(${INTRO_GEOMETRY.targetRotateZDeg}deg)`;
            return;
        }

        const posP = easeGlide(p);
        const tiltP = useLiftCurve ? posP : easeTilt(p);
        const remPos = 1 - posP;
        const perspBlend = smoothstep(0.60, 1.0, tiltP);
        const perspPx = stageW * (
            INTRO_GEOMETRY.midPerspectiveScale * (1 - perspBlend)
            + INTRO_GEOMETRY.restPerspectiveScale * perspBlend
        );

        const dy = INTRO_GEOMETRY.startY * remPos;
        const sc = 1 + (INTRO_GEOMETRY.freeScale - 1) * remPos;
        const rotX = INTRO_GEOMETRY.targetRotateXDeg * tiltP;
        const rotZ = INTRO_GEOMETRY.targetRotateZDeg * tiltP;
        baseEl.style.transform =
            `translate3d(0, ${dy.toFixed(3)}%, 0) perspective(${perspPx.toFixed(1)}px) rotateX(${rotX.toFixed(3)}deg) rotateZ(${rotZ.toFixed(3)}deg) scale(${sc.toFixed(4)})`;
    }

    function renderFormulaReveal(el, localMs, durMs) {
        if (!el || durMs <= 0) return;
        if (localMs <= 0) {
            el.style.opacity = "0";
            el.style.transform = "translate3d(-8px, 0, 0)";
            setMask(el, "linear-gradient(to right, rgba(0,0,0,1) -45%, rgba(0,0,0,0) 0%)");
            return;
        }
        if (localMs >= durMs) {
            clearLayerInline(el);
            return;
        }
        const raw = clamp01(localMs / durMs);
        const lp = easeEditorial(raw);
        const feather = 48;
        const clearAt = lp * (100 + feather);
        el.style.opacity = smoothstep(0.0, 0.38, raw).toFixed(3);
        el.style.transform = `translate3d(${(-8 * (1 - lp)).toFixed(2)}px, 0, 0)`;
        setMask(
            el,
            `linear-gradient(to right, rgba(0,0,0,1) ${(clearAt - feather).toFixed(2)}%, rgba(0,0,0,0) ${clearAt.toFixed(2)}%)`
        );
    }

    function renderFormulaRetract(el, elapsedMs, startMs, durMs) {
        if (!el) return;
        const lp = easeRetract(clamp01((elapsedMs - startMs) / durMs));
        el.style.opacity = (1 - lp).toFixed(3);
        el.style.transform = `translate3d(${(-6 * lp).toFixed(2)}px, 0, 0)`;
    }

    function renderArrowReveal(part, spec, localMs, durMs) {
        if (localMs <= 0) {
            if (part.shaft) {
                part.shaft.style.opacity = "0";
                part.shaft.style.clipPath = "inset(100% 0 0 0)";
            }
            if (part.head) {
                part.head.style.opacity = "0";
                part.head.style.transform = `translate3d(0, ${spec.travelPct.toFixed(3)}%, 0) scale(0.8)`;
            }
            return;
        }
        if (localMs >= durMs) {
            clearLayerInline(part.shaft);
            clearLayerInline(part.head);
            return;
        }
        const rawP = clamp01(localMs / durMs);
        const p = easeGlide(rawP);
        const alpha = smoothstep(0.0, 0.20, rawP).toFixed(3);
        const headScale = 0.80 + 0.20 * smoothstep(0.0, 0.36, rawP);
        if (part.shaft) {
            part.shaft.style.opacity = alpha;
            part.shaft.style.clipPath = `inset(${((1 - p) * 100).toFixed(3)}% 0 0 0)`;
        }
        if (part.head) {
            part.head.style.opacity = alpha;
            const sc = headScale < 0.999 ? ` scale(${headScale.toFixed(4)})` : "";
            part.head.style.transform = `translate3d(0, ${((1 - p) * spec.travelPct).toFixed(3)}%, 0)${sc}`;
        }
    }

    function renderManifoldReveal(bodyEl, spec, localMs, washDur) {
        if (!bodyEl) return;
        if (localMs <= 0) {
            bodyEl.style.opacity = "0";
            bodyEl.style.transform = `translate3d(0, ${spec.initialRisePct}%, 0) scale(${spec.initialScaleX}, ${spec.initialScaleY})`;
            setMask(bodyEl, "linear-gradient(to top, rgba(0,0,0,1) -55%, rgba(0,0,0,0) 0%)");
            return;
        }
        const rem = evalDampedSpring(localMs / 1000, spec.omega, spec.zeta);
        const washRaw = clamp01(localMs / washDur);
        const washP = easeEditorial(washRaw);
        if (washRaw >= 1 && Math.abs(rem) < 0.0018) {
            clearLayerInline(bodyEl);
            return;
        }
        const dyPct = spec.initialRisePct * rem;
        const sx = 1 - (1 - spec.initialScaleX) * rem;
        const sy = 1 - (1 - spec.initialScaleY) * rem;
        bodyEl.style.transform = `translate3d(0, ${dyPct.toFixed(3)}%, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
        bodyEl.style.opacity = smoothstep(0.0, 0.34, washRaw).toFixed(3);
        if (washP >= 0.998) {
            setMask(bodyEl, "");
        } else {
            const feather = 56;
            const clearAt = washP * (100 + feather);
            setMask(
                bodyEl,
                `linear-gradient(to top, rgba(0,0,0,1) ${(clearAt - feather).toFixed(2)}%, rgba(0,0,0,0) ${clearAt.toFixed(2)}%)`
            );
        }
    }

    function awaitPortalEnter(root, appWrapper, cfg, schedule, cancelTimer, onReady) {
        let done = false;
        let fallbackId = null;
        let removeListener = null;

        const finish = () => {
            if (done) return;
            done = true;
            cancelTimer(fallbackId);
            fallbackId = null;
            if (removeListener) {
                removeListener();
                removeListener = null;
            }
            if (root && root.dataset) root.dataset.portalEnterDone = "1";
            if (cfg.afterPortalDelayMs > 0) schedule(onReady, cfg.afterPortalDelayMs);
            else onReady();
        };

        const computedAnim = typeof window !== "undefined" && typeof window.getComputedStyle === "function"
            ? window.getComputedStyle(appWrapper).animationName
            : "";
        if (computedAnim === "none") {
            finish();
            return null;
        }

        const onAnimEnd = (e) => {
            if (e.target === appWrapper && e.animationName === "portal-curtain-enter") finish();
        };
        appWrapper.addEventListener("animationend", onAnimEnd);
        removeListener = () => appWrapper.removeEventListener("animationend", onAnimEnd);

        const rawDur = root.style ? root.style.getPropertyValue("--portal-enter-duration") : "";
        const parsedDur = parseInt(rawDur, 10);
        const enterDurMs = (Number.isFinite(parsedDur) && parsedDur > 0) ? parsedDur : 520;
        const ratio = (typeof cfg.portalLaunchRatio === "number" && cfg.portalLaunchRatio > 0 && cfg.portalLaunchRatio <= 1)
            ? cfg.portalLaunchRatio
            : 1;
        fallbackId = schedule(finish, ratio < 1 ? Math.round(enterDurMs * ratio) : enterDurMs + 60);

        return () => {
            done = true;
            cancelTimer(fallbackId);
            if (removeListener) removeListener();
        };
    }

    // --- Stage Controller ---

    function init(stageEl, options) {
        if (typeof document === "undefined") return null;
        const root = document.documentElement;
        const stage = stageEl || document.querySelector(".manifold-stage");
        if (!stage) {
            if (root && root.classList) root.classList.remove("office-manifold-pending");
            return null;
        }

        const cfg = resolveOptions(options);
        const reducedMotion = matchesMedia("(prefers-reduced-motion: reduce)", false);
        const baseEl = stage.querySelector(".manifold-base");
        const plateGridEl = stage.querySelector(".manifold-plate-grid");
        const plateFrameEl = stage.querySelector(".manifold-plate-frame");
        const label0El = stage.querySelector(".manifold-label-0");

        const stageParts = STAGE_SPECS.map(spec => ({
            index: spec.index,
            shaft: stage.querySelector(`.manifold-arrow-${spec.index}-shaft`),
            head: stage.querySelector(`.manifold-arrow-${spec.index}-head`),
            body: stage.querySelector(`.manifold-body-${spec.index}`),
            label: stage.querySelector(`.manifold-label-${spec.index}`)
        }));

        const allAnimatedEls = [baseEl, plateGridEl, plateFrameEl, label0El];
        stageParts.forEach(p => allAnimatedEls.push(p.shaft, p.head, p.body, p.label));
        const clearAllInline = () => allAnimatedEls.forEach(clearLayerInline);

        const measureStageWidth = () => {
            if (typeof stage.getBoundingClientRect === "function") {
                const r = stage.getBoundingClientRect();
                if (r && r.width > 40) return r.width;
            }
            return 506;
        };

        const syncRestPerspectiveVar = () => {
            if (stage.style && typeof stage.style.setProperty === "function") {
                stage.style.setProperty(
                    "--manifold-rest-persp",
                    `${(measureStageWidth() * INTRO_GEOMETRY.restPerspectiveScale).toFixed(1)}px`
                );
            }
        };
        syncRestPerspectiveVar();

        if (!cfg.enabled || reducedMotion || stageParts.every(p => !p.body)) {
            if (root && root.classList) root.classList.remove("office-manifold-pending");
            stage.classList.remove("is-collapsed", "is-animating", "is-interactive", "has-hover-highlight");
            stage.classList.add("is-expanded");
            clearAllInline();
            return {
                expand: () => {},
                collapse: () => {},
                toggle: () => {},
                isCollapsed: () => false,
                seekTo: () => {},
                getTotalDurationMs: () => 0,
                destroy: () => {}
            };
        }

        const timeline = buildTimeline(cfg);
        const timers = new Set();
        let activeRafId = null;
        let portalCleanup = null;
        let observer = null;
        let launchCancelled = false;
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

        const cancelPendingLaunch = () => {
            launchCancelled = true;
            timers.forEach(id => clearTimeout(id));
            timers.clear();
            if (portalCleanup) {
                portalCleanup();
                portalCleanup = null;
            }
            if (observer) {
                observer.disconnect();
                observer = null;
            }
        };

        const stopAnimation = () => {
            if (activeRafId !== null && typeof cancelAnimationFrame === "function") {
                cancelAnimationFrame(activeRafId);
                activeRafId = null;
            }
        };

        const clearHoverStage = () => stage.removeAttribute("data-hover-stage");

        const syncTriggerAccessibility = () => {
            if (!cfg.clickToggle || !baseEl) return;
            baseEl.setAttribute("aria-pressed", isCollapsed ? "false" : "true");
            baseEl.setAttribute(
                "aria-label",
                isCollapsed
                    ? "Drop raccoon onto coordinate grid and play manifold composition"
                    : "Fold manifolds and lift raccoon back onto blank paper"
            );
        };

        const renderForwardAt = (elapsedMs, stageW) => {
            const w = stageW || measureStageWidth();
            const dropP = timeline.dropDur > 0 ? clamp01(elapsedMs / timeline.dropDur) : 1;
            renderPlateTransition(baseEl, plateFrameEl, plateGridEl, dropP, w, false);
            renderFormulaReveal(label0El, elapsedMs - timeline.label0Start, timeline.label0Dur);

            timeline.stages.forEach((s, idx) => {
                const part = stageParts[idx];
                renderArrowReveal(part, s, elapsedMs - s.arrowStart, s.arrowDur);
                renderManifoldReveal(part.body, s, elapsedMs - s.manifoldStart, s.washDur);
                renderFormulaReveal(part.label, elapsedMs - s.labelStart, s.labelDur);
            });
        };

        const settle = (collapsed) => {
            stopAnimation();
            isCollapsed = collapsed;
            if (!collapsed) syncRestPerspectiveVar();
            stage.classList.remove("is-animating", collapsed ? "is-expanded" : "is-collapsed");
            stage.classList.add(collapsed ? "is-collapsed" : "is-expanded");
            clearAllInline();
            syncTriggerAccessibility();
        };

        const expand = (animate = true) => {
            if (isDisposed) return;
            cancelPendingLaunch();
            stopAnimation();
            clearHoverStage();
            isCollapsed = false;

            if (root && root.classList) root.classList.remove("office-manifold-pending");
            syncRestPerspectiveVar();
            syncTriggerAccessibility();
            try {
                if (typeof sessionStorage !== "undefined" && cfg.sessionKey) {
                    sessionStorage.setItem(cfg.sessionKey, "1");
                }
            } catch (_) {}

            if (!animate || typeof requestAnimationFrame !== "function") {
                settle(false);
                return;
            }

            const stageW = measureStageWidth();
            stage.classList.remove("is-collapsed", "is-expanded");
            stage.classList.add("is-animating");
            renderForwardAt(0, stageW);

            const startTime = performance.now();
            const tick = (now) => {
                if (isDisposed || isCollapsed) return;
                const elapsed = Math.max(0, now - startTime);
                if (elapsed >= timeline.totalDurationMs + 30) {
                    settle(false);
                    return;
                }
                renderForwardAt(elapsed, stageW);
                activeRafId = requestAnimationFrame(tick);
            };
            activeRafId = requestAnimationFrame(tick);
        };

        const collapse = (animate = true) => {
            if (isDisposed) return;
            cancelPendingLaunch();
            stopAnimation();
            clearHoverStage();
            isCollapsed = true;

            if (root && root.classList) root.classList.remove("office-manifold-pending");
            syncTriggerAccessibility();

            if (!animate || typeof requestAnimationFrame !== "function") {
                settle(true);
                return;
            }

            const stageW = measureStageWidth();
            stage.classList.remove("is-expanded", "is-collapsed");
            stage.classList.add("is-animating");

            const stagger = 90;
            const bodyDur = 220;
            const arrowDelay = 65;
            const arrowDur = 210;
            const labelDur = 165;
            const manifoldsDoneMs = (STAGE_SPECS.length - 1) * stagger + arrowDelay + arrowDur;
            const label0Start = manifoldsDoneMs - 140;
            const liftStart = timeline.dropDur > 0 ? manifoldsDoneMs - 85 : manifoldsDoneMs;
            const liftDur = timeline.dropDur > 0 ? Math.round(timeline.dropDur * 0.84) : 0;
            const totalCollapseMs = Math.max(manifoldsDoneMs, liftStart + liftDur) + 30;
            const startTime = performance.now();

            const tickCollapse = (now) => {
                if (isDisposed || !isCollapsed) return;
                const elapsed = Math.max(0, now - startTime);

                STAGE_SPECS.forEach((spec, idx) => {
                    const part = stageParts[idx];
                    const t0 = ((STAGE_SPECS.length - 1) - idx) * stagger;

                    renderFormulaRetract(part.label, elapsed, t0, labelDur);

                    if (part.body) {
                        const bp = easeRetract(clamp01((elapsed - t0) / bodyDur));
                        const dy = spec.initialRisePct * 0.85 * bp;
                        const sx = 1 - (1 - spec.initialScaleX) * bp;
                        const sy = 1 - (1 - spec.initialScaleY) * bp;
                        part.body.style.opacity = (1 - bp).toFixed(3);
                        part.body.style.transform = `translate3d(0, ${dy.toFixed(3)}%, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
                    }

                    const ap = easeRetract(clamp01((elapsed - (t0 + arrowDelay)) / arrowDur));
                    const remain = 1 - ap;
                    const arrowAlpha = smoothstep(0.0, 0.25, remain).toFixed(3);
                    if (part.shaft) {
                        part.shaft.style.opacity = arrowAlpha;
                        part.shaft.style.clipPath = `inset(${(ap * 100).toFixed(3)}% 0 0 0)`;
                    }
                    if (part.head) {
                        part.head.style.opacity = arrowAlpha;
                        part.head.style.transform =
                            `translate3d(0, ${(ap * spec.travelPct).toFixed(3)}%, 0) scale(${(0.82 + 0.18 * remain).toFixed(4)})`;
                    }
                });

                if (timeline.dropDur > 0) {
                    renderFormulaRetract(label0El, elapsed, label0Start, 160);
                }
                if (liftDur > 0) {
                    renderPlateTransition(
                        baseEl,
                        plateFrameEl,
                        plateGridEl,
                        1 - clamp01((elapsed - liftStart) / liftDur),
                        stageW,
                        true
                    );
                }

                if (elapsed >= totalCollapseMs) {
                    settle(true);
                    return;
                }
                activeRafId = requestAnimationFrame(tickCollapse);
            };
            activeRafId = requestAnimationFrame(tickCollapse);
        };

        const toggle = () => (isCollapsed ? expand(true) : collapse(true));

        const seekTo = (ms) => {
            cancelPendingLaunch();
            stopAnimation();
            isCollapsed = false;
            syncRestPerspectiveVar();
            if (root && root.classList) root.classList.remove("office-manifold-pending");
            if (ms >= timeline.totalDurationMs) {
                settle(false);
                return;
            }
            stage.classList.remove("is-collapsed", "is-expanded");
            stage.classList.add("is-animating");
            renderForwardAt(Math.max(0, ms), measureStageWidth());
        };

        const cleanups = [];

        if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
            window.addEventListener("resize", syncRestPerspectiveVar, { passive: true });
            cleanups.push(() => window.removeEventListener("resize", syncRestPerspectiveVar));
        }

        if (cfg.clickToggle && baseEl) {
            stage.classList.add("is-interactive");
            baseEl.setAttribute("role", "button");
            baseEl.setAttribute("tabindex", "0");
            const onKeyDown = (e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggle();
                }
            };
            baseEl.addEventListener("click", toggle);
            baseEl.addEventListener("keydown", onKeyDown);
            cleanups.push(() => {
                baseEl.removeEventListener("click", toggle);
                baseEl.removeEventListener("keydown", onKeyDown);
            });
        }

        if (cfg.hoverHighlight && matchesMedia("(hover: hover) and (pointer: fine)", true)) {
            stage.classList.add("has-hover-highlight");
            stageParts.forEach(part => {
                [part.body, part.label].filter(Boolean).forEach(el => {
                    const onEnter = () => {
                        if (!isDisposed && !isCollapsed && !stage.classList.contains("is-animating")) {
                            stage.setAttribute("data-hover-stage", String(part.index));
                        }
                    };
                    const onLeave = () => {
                        if (stage.getAttribute("data-hover-stage") === String(part.index)) clearHoverStage();
                    };
                    el.addEventListener("mouseenter", onEnter);
                    el.addEventListener("mouseleave", onLeave);
                    cleanups.push(() => {
                        el.removeEventListener("mouseenter", onEnter);
                        el.removeEventListener("mouseleave", onLeave);
                    });
                });
            });
            stage.addEventListener("mouseleave", clearHoverStage);
            cleanups.push(() => stage.removeEventListener("mouseleave", clearHoverStage));
        }

        let alreadyPlayed = false;
        try {
            if (cfg.oncePerSession === true && cfg.sessionKey) {
                alreadyPlayed = typeof sessionStorage !== "undefined"
                    && sessionStorage.getItem(cfg.sessionKey) === "1";
            }
        } catch (_) {}

        if (alreadyPlayed) {
            expand(false);
        } else {
            isCollapsed = true;
            stage.classList.remove("is-expanded", "is-animating");
            stage.classList.add("is-collapsed");
            syncTriggerAccessibility();

            const launchWhenVisible = () => {
                if (isDisposed || launchCancelled) return;
                const triggerLaunch = () => {
                    if (isDisposed || launchCancelled) return;
                    waitForImages(stage, 1100).then(() => {
                        if (!isDisposed && !launchCancelled) expand(true);
                    });
                };

                const rect = typeof stage.getBoundingClientRect === "function" ? stage.getBoundingClientRect() : null;
                const vh = typeof window !== "undefined" ? (window.innerHeight || 800) : 800;
                const visibleHeight = rect
                    ? Math.max(0, Math.min(rect.bottom, vh) - Math.max(rect.top, 0))
                    : vh;
                const visibleRatio = rect && rect.height > 0 ? visibleHeight / rect.height : 1;

                if (visibleRatio < 0.62 && typeof IntersectionObserver === "function") {
                    observer = new IntersectionObserver((entries) => {
                        if (entries.some(e => e.isIntersecting)) {
                            observer.disconnect();
                            observer = null;
                            triggerLaunch();
                        }
                    }, { threshold: 0.58 });
                    observer.observe(stage);
                } else {
                    triggerLaunch();
                }
            };

            const hasPortalEnter = root && root.classList
                && root.classList.contains("portal-enter-curtain")
                && !(root.dataset && root.dataset.portalEnterDone === "1");
            const appWrapper = document.querySelector(".app-wrapper");

            if (hasPortalEnter && appWrapper) {
                portalCleanup = awaitPortalEnter(root, appWrapper, cfg, schedule, cancelTimer, launchWhenVisible);
            } else if (cfg.directDelayMs > 0) {
                schedule(launchWhenVisible, cfg.directDelayMs);
            } else {
                launchWhenVisible();
            }
        }

        const destroy = () => {
            isDisposed = true;
            cancelPendingLaunch();
            stopAnimation();
            cleanups.forEach(fn => fn());
        };

        return {
            expand,
            collapse,
            toggle,
            isCollapsed: () => isCollapsed,
            seekTo,
            getTotalDurationMs: () => timeline.totalDurationMs,
            destroy
        };
    }

    global.OfficeManifoldStage = {
        DEFAULT_OPTIONS,
        INTRO_GEOMETRY,
        STAGE_SPECS,
        evalDampedSpring,
        init
    };
})(typeof window !== "undefined" ? window : globalThis);
