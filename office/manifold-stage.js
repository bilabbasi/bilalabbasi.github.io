/**
 * office/manifold-stage.js — Sequential Manifold Illustration Choreography
 *
 * Animates the hand-inked watercolor functional-composition diagram on /office/:
 *   [Borderless Raccoon] --(continuous 3D fold + grid emergence)--> x --> f_1(x) --> f_2(f_1(x)) - - -> f_n(f_{n-1}(...(x)))
 *
 * Beat 0 (Single Fluid Transition into Coordinate Plane x):
 *   - Opens with the generous, borderless flat watercolor raccoon freely on the
 *     white paper (scale 1.76, zero grid/frame).
 *   - In ONE unbroken fluid glide, the raccoon descends, scales (1.76 -> 1.0),
 *     and folds in true CSS 3D perspective (rotateX 0 -> 61deg, rotateZ 0 -> -45deg)
 *     into the isometric diamond input x while the hand-drawn graphite square
 *     frame and 7x7 pixel grid emerge organically around it mid-transition.
 *
 * Beats 1-3 (Sequential Mapping Propagation):
 *   1. Hand-inked arrowhead leads smoothly upward while its exact shaft (or
 *      6-dash ellipsis for f_n) reveals frame-locked behind its chevron notch.
 *   2. Target watercolor manifold blooms upward from the arrow tip via a
 *      near-critically damped harmonic spring + soft feathered ink wash mask.
 *   3. Paired LaTeX formula writes left-to-right beside the settling manifold.
 *
 * Clicking/tapping the raccoon reverses smoothly: manifolds fold down, then
 * the tilted diamond lifts back up in one fluid gesture as the 7x7 grid and
 * frame dissolve away, returning to the big borderless raccoon on white paper.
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

    // Exact rigid 3D CSS projection geometry solved against original diamond corners
    const INTRO_GEOMETRY = {
        targetRotateXDeg: 61.0,
        targetRotateZDeg: -45.0,
        midPerspectiveScale: 2.35,
        restPerspectiveScale: 6.10,
        // Centered vertical pose across from Bilal's bio (~43% stage height)
        startY: -184.67,
        // Generous borderless opening scale smoothly easing to 1.0 resting diamond
        freeScale: 1.76,
        frameOpenScale: 1.08
    };

    // Exact pixel heights from assets/office/watercolor_office_image_transparent.png (1200 x 1789)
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

    /**
     * Exact cubic-bezier(x1, y1, x2, y2) evaluator (Newton-Raphson with bisection fallback).
     */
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

    // Editorial draftsman curves: unified continuous glide + organic ink emergence
    const easeDropPos = makeCubicBezier(0.34, 0.0, 0.18, 1.0);
    const easeDropTilt = makeCubicBezier(0.38, 0.02, 0.18, 1.0);
    const easeFrameIn = makeCubicBezier(0.22, 1.0, 0.36, 1.0);
    const easeGridBloom = makeCubicBezier(0.24, 0.96, 0.32, 1.0);
    const easeLift = makeCubicBezier(0.34, 0.02, 0.20, 1.0);
    const easeArrowSolid = makeCubicBezier(0.36, 0.04, 0.22, 1.0);
    const easeArrowDashed = makeCubicBezier(0.32, 0.06, 0.24, 1.0);
    const easeWash = makeCubicBezier(0.22, 1.0, 0.36, 1.0);
    const easeLabel = makeCubicBezier(0.22, 1.0, 0.36, 1.0);
    const easeRetract = makeCubicBezier(0.42, 0.0, 0.24, 1.0);

    /**
     * Exact analytical response of a normalized damped harmonic oscillator
     * starting at displacement 1 (velocity 0) relaxing toward target 0.
     */
    function evalDampedSpring(tSec, omega, zeta) {
        if (tSec <= 0) return 1;
        const decay = Math.exp(-zeta * omega * tSec);
        if (decay < 1e-4) return 0;
        if (zeta < 1) {
            const wd = omega * Math.sqrt(1 - zeta * zeta);
            return decay * (Math.cos(wd * tSec) + (zeta * omega / wd) * Math.sin(wd * tSec));
        }
        if (zeta === 1) {
            return decay * (1 + omega * tSec);
        }
        const root = Math.sqrt(zeta * zeta - 1);
        const r1 = -omega * (zeta - root);
        const r2 = -omega * (zeta + root);
        const c1 = -r2 / (r1 - r2);
        const c2 = r1 / (r1 - r2);
        return c1 * Math.exp(r1 * tSec) + c2 * Math.exp(r2 * tSec);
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

        const stages = [];
        let cursorMs = flowOffset;

        STAGE_SPECS.forEach((spec, idx) => {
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

            stages.push(Object.assign({}, spec, {
                arrowStart,
                arrowDur,
                manifoldStart,
                washDur,
                labelStart,
                labelDur,
                stageEnd
            }));
        });

        const totalDurationMs = Math.max(
            dropDur,
            label0Start + label0Dur,
            stages.reduce((max, s) => Math.max(max, s.stageEnd), 0)
        );
        return { dropDur, flowOffset, label0Start, label0Dur, stages, totalDurationMs };
    }

    function waitForImages(stageEl, timeoutMs) {
        const imgs = Array.from(stageEl.querySelectorAll("img"));
        if (imgs.length === 0 || typeof Promise === "undefined") {
            return Promise.resolve();
        }
        const decodePromises = imgs.map(img => {
            if (img.complete && img.naturalWidth > 0) {
                return typeof img.decode === "function" ? img.decode().catch(() => {}) : Promise.resolve();
            }
            return new Promise(resolve => {
                const done = () => {
                    img.removeEventListener("load", done);
                    img.removeEventListener("error", done);
                    if (typeof img.decode === "function") {
                        img.decode().catch(() => {}).then(resolve);
                    } else {
                        resolve();
                    }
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

    function init(stageEl, options) {
        if (typeof document === "undefined") return null;
        const root = document.documentElement;
        const stage = stageEl || document.querySelector(".manifold-stage");
        if (!stage) {
            if (root && root.classList) root.classList.remove("office-manifold-pending");
            return null;
        }

        const cfg = resolveOptions(options);
        const reducedMotion = isReducedMotion();
        const baseEl = stage.querySelector(".manifold-base");
        const plateGridEl = stage.querySelector(".manifold-plate-grid");
        const plateFrameEl = stage.querySelector(".manifold-plate-frame");
        const label0El = stage.querySelector(".manifold-label-0");
        const hasGridLayers = Boolean(plateGridEl && plateFrameEl);

        const stageParts = STAGE_SPECS.map(spec => ({
            index: spec.index,
            shaft: stage.querySelector(`.manifold-arrow-${spec.index}-shaft`),
            head: stage.querySelector(`.manifold-arrow-${spec.index}-head`),
            body: stage.querySelector(`.manifold-body-${spec.index}`),
            label: stage.querySelector(`.manifold-label-${spec.index}`)
        }));

        const allAnimatedEls = [];
        if (plateGridEl) allAnimatedEls.push(plateGridEl);
        if (plateFrameEl) allAnimatedEls.push(plateFrameEl);
        if (label0El) allAnimatedEls.push(label0El);
        stageParts.forEach(p => {
            if (p.shaft) allAnimatedEls.push(p.shaft);
            if (p.head) allAnimatedEls.push(p.head);
            if (p.body) allAnimatedEls.push(p.body);
            if (p.label) allAnimatedEls.push(p.label);
        });

        const clearAllInline = () => {
            allAnimatedEls.forEach(clearLayerInline);
            if (baseEl) clearLayerInline(baseEl);
        };

        const measureStageWidth = () => {
            if (typeof stage.getBoundingClientRect === "function") {
                const r = stage.getBoundingClientRect();
                if (r && r.width > 40) return r.width;
            }
            return 506;
        };

        const syncRestPerspectiveVar = () => {
            if (stage.style && typeof stage.style.setProperty === "function") {
                const restPersp = measureStageWidth() * INTRO_GEOMETRY.restPerspectiveScale;
                stage.style.setProperty("--manifold-rest-persp", `${restPersp.toFixed(1)}px`);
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

        const stopAnimation = () => {
            if (activeRafId !== null && typeof cancelAnimationFrame === "function") {
                cancelAnimationFrame(activeRafId);
                activeRafId = null;
            }
        };

        const clearHoverStage = () => {
            stage.removeAttribute("data-hover-stage");
        };

        /**
         * Renders Beat 0 as ONE single continuous transition (p: 0 -> 1):
         *   - p = 0: big borderless watercolor raccoon (scale 1.76, zero grid/frame)
         *   - 0 < p < 1: raccoon glides smoothly downward and tilts into 3D perspective
         *     while the outer hand-drawn frame (p in 0.06..0.52) and 7x7 pixel grid
         *     (p in 0.14..0.68) materialize organically around it mid-flight
         *   - p = 1: settled isometric diamond plane x (scale 1.0, 61deg / -45deg)
         */
        const applyPlateTransition = (pRaw, stageW, useLiftCurve) => {
            if (!baseEl) return;
            const p = clamp01(pRaw);
            const restPersp = stageW * INTRO_GEOMETRY.restPerspectiveScale;

            // 1. Sub-layers (outer frame & 7x7 pixel grid) emerge naturally during mid-transition
            if (hasGridLayers) {
                if (p <= 0) {
                    plateFrameEl.style.opacity = "0";
                    plateFrameEl.style.transform = `scale(${INTRO_GEOMETRY.frameOpenScale})`;
                    plateGridEl.style.opacity = "0";
                    setMask(plateGridEl, "");
                } else if (p >= 0.72) {
                    clearLayerInline(plateFrameEl);
                    clearLayerInline(plateGridEl);
                } else {
                    // Hand-drawn graphite border closes gently onto the plate as it begins tilting
                    const frameRaw = clamp01((p - 0.06) / 0.46);
                    if (frameRaw <= 0) {
                        plateFrameEl.style.opacity = "0";
                        plateFrameEl.style.transform = `scale(${INTRO_GEOMETRY.frameOpenScale})`;
                    } else if (frameRaw >= 1) {
                        clearLayerInline(plateFrameEl);
                    } else {
                        const fe = easeFrameIn(frameRaw);
                        const fScale = 1 + (INTRO_GEOMETRY.frameOpenScale - 1) * (1 - fe);
                        plateFrameEl.style.opacity = smoothstep(0.0, 0.55, frameRaw).toFixed(3);
                        plateFrameEl.style.transform = fScale > 1.0005 ? `scale(${fScale.toFixed(4)})` : "";
                    }

                    // 7x7 pixel sampling grid & warm paper wash blooms radially outward behind raccoon
                    const gridRaw = clamp01((p - 0.14) / 0.54);
                    if (gridRaw <= 0) {
                        plateGridEl.style.opacity = "0";
                        setMask(plateGridEl, "");
                    } else if (gridRaw >= 1) {
                        clearLayerInline(plateGridEl);
                    } else {
                        const ge = easeGridBloom(gridRaw);
                        const feather = 44;
                        const outer = ge * (106 + feather);
                        const inner = outer - feather;
                        plateGridEl.style.opacity = smoothstep(0.0, 0.45, gridRaw).toFixed(3);
                        setMask(
                            plateGridEl,
                            `radial-gradient(circle at 50% 50%, rgba(0,0,0,1) ${inner.toFixed(1)}%, rgba(0,0,0,0) ${outer.toFixed(1)}%)`
                        );
                    }
                }
            }

            // 2. Unified rigid 3D trajectory of the entire plate
            if (p <= 0) {
                baseEl.style.transform =
                    `translate3d(0, ${INTRO_GEOMETRY.startY}%, 0) scale(${INTRO_GEOMETRY.freeScale.toFixed(4)})`;
                return;
            }

            if (p >= 1) {
                baseEl.style.transform =
                    `perspective(${restPersp.toFixed(1)}px) rotateX(${INTRO_GEOMETRY.targetRotateXDeg}deg) rotateZ(${INTRO_GEOMETRY.targetRotateZDeg}deg)`;
                return;
            }

            const posP = useLiftCurve ? easeLift(p) : easeDropPos(p);
            const tiltP = useLiftCurve ? easeLift(p) : easeDropTilt(p);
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
        };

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

        const setHiddenVisual = () => {
            applyPlateTransition(0, measureStageWidth(), false);
            if (label0El && timeline.dropDur > 0) {
                label0El.style.opacity = "0";
                label0El.style.transform = "translate3d(-8px, 0, 0)";
                setMask(label0El, "linear-gradient(to right, rgba(0,0,0,1) -45%, rgba(0,0,0,0) 0%)");
            }
            stageParts.forEach((part, idx) => {
                const spec = STAGE_SPECS[idx];
                if (part.shaft) {
                    part.shaft.style.opacity = "0";
                    part.shaft.style.clipPath = "inset(100% 0 0 0)";
                }
                if (part.head) {
                    part.head.style.opacity = "0";
                    part.head.style.transform = `translate3d(0, ${spec.travelPct.toFixed(3)}%, 0) scale(0.8)`;
                }
                if (part.body) {
                    part.body.style.opacity = "0";
                    part.body.style.transform = `translate3d(0, ${spec.initialRisePct}%, 0) scale(${spec.initialScaleX}, ${spec.initialScaleY})`;
                    setMask(part.body, "linear-gradient(to top, rgba(0,0,0,1) -55%, rgba(0,0,0,0) 0%)");
                }
                if (part.label) {
                    part.label.style.opacity = "0";
                    part.label.style.transform = "translate3d(-8px, 0, 0)";
                    setMask(part.label, "linear-gradient(to right, rgba(0,0,0,1) -45%, rgba(0,0,0,0) 0%)");
                }
            });
        };

        /**
         * Renders the exact state of the forward pass at `elapsedMs` (>= 0).
         */
        const renderForwardAt = (elapsedMs, stageW) => {
            const w = stageW || measureStageWidth();

            // Beat 0: Continuous borderless -> 7x7 grid + 3D fold into x
            const dropP = timeline.dropDur > 0 ? clamp01(elapsedMs / timeline.dropDur) : 1;
            applyPlateTransition(dropP, w, false);

            if (label0El && timeline.label0Dur > 0) {
                const l0Local = elapsedMs - timeline.label0Start;
                if (l0Local <= 0) {
                    label0El.style.opacity = "0";
                    label0El.style.transform = "translate3d(-8px, 0, 0)";
                    setMask(label0El, "linear-gradient(to right, rgba(0,0,0,1) -45%, rgba(0,0,0,0) 0%)");
                } else if (l0Local >= timeline.label0Dur) {
                    clearLayerInline(label0El);
                } else {
                    const rawL = clamp01(l0Local / timeline.label0Dur);
                    const lp = easeLabel(rawL);
                    const feather = 48;
                    const clearAt = lp * (100 + feather);
                    const solidAt = clearAt - feather;
                    label0El.style.opacity = smoothstep(0.0, 0.38, rawL).toFixed(3);
                    label0El.style.transform = `translate3d(${(-8 * (1 - lp)).toFixed(2)}px, 0, 0)`;
                    setMask(
                        label0El,
                        `linear-gradient(to right, rgba(0,0,0,1) ${solidAt.toFixed(2)}%, rgba(0,0,0,0) ${clearAt.toFixed(2)}%)`
                    );
                }
            }

            // Beats 1-3: Sequential arrows, watercolor manifolds, and math labels
            timeline.stages.forEach((s, idx) => {
                const part = stageParts[idx];

                // 1. Arrow (tip-riding arrowhead + synchronized shaft reveal behind notch)
                const arrowLocal = elapsedMs - s.arrowStart;
                if (arrowLocal <= 0) {
                    if (part.shaft) {
                        part.shaft.style.opacity = "0";
                        part.shaft.style.clipPath = "inset(100% 0 0 0)";
                    }
                    if (part.head) {
                        part.head.style.opacity = "0";
                        part.head.style.transform = `translate3d(0, ${s.travelPct.toFixed(3)}%, 0) scale(0.8)`;
                    }
                } else if (arrowLocal >= s.arrowDur) {
                    if (part.shaft) {
                        part.shaft.style.opacity = "";
                        part.shaft.style.clipPath = "";
                    }
                    if (part.head) {
                        part.head.style.opacity = "";
                        part.head.style.transform = "";
                    }
                } else {
                    const rawP = clamp01(arrowLocal / s.arrowDur);
                    const p = s.dashed ? easeArrowDashed(rawP) : easeArrowSolid(rawP);
                    const clipTopPct = (1 - p) * 100;
                    const headOffsetPct = (1 - p) * s.travelPct;
                    const headAlpha = smoothstep(0.0, 0.20, rawP);
                    const headScale = 0.80 + 0.20 * smoothstep(0.0, 0.36, rawP);

                    if (part.shaft) {
                        part.shaft.style.opacity = headAlpha.toFixed(3);
                        part.shaft.style.clipPath = `inset(${clipTopPct.toFixed(3)}% 0 0 0)`;
                    }
                    if (part.head) {
                        part.head.style.opacity = headAlpha.toFixed(3);
                        const sc = headScale < 0.999 ? ` scale(${headScale.toFixed(4)})` : "";
                        part.head.style.transform = `translate3d(0, ${headOffsetPct.toFixed(3)}%, 0)${sc}`;
                    }
                }

                // 2. Watercolor Manifold (damped harmonic spring unfold + upward feathered ink wash)
                const manLocal = elapsedMs - s.manifoldStart;
                if (part.body) {
                    if (manLocal <= 0) {
                        part.body.style.opacity = "0";
                        part.body.style.transform = `translate3d(0, ${s.initialRisePct}%, 0) scale(${s.initialScaleX}, ${s.initialScaleY})`;
                        setMask(part.body, "linear-gradient(to top, rgba(0,0,0,1) -55%, rgba(0,0,0,0) 0%)");
                    } else {
                        const tSec = manLocal / 1000;
                        const rem = evalDampedSpring(tSec, s.omega, s.zeta);
                        const washRaw = clamp01(manLocal / s.washDur);
                        const washP = easeWash(washRaw);
                        const settled = washRaw >= 1 && Math.abs(rem) < 0.0018;

                        if (settled) {
                            clearLayerInline(part.body);
                        } else {
                            const dyPct = s.initialRisePct * rem;
                            const sx = 1 - (1 - s.initialScaleX) * rem;
                            const sy = 1 - (1 - s.initialScaleY) * rem;
                            part.body.style.transform = `translate3d(0, ${dyPct.toFixed(3)}%, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

                            const baseAlpha = smoothstep(0.0, 0.34, washRaw);
                            part.body.style.opacity = baseAlpha.toFixed(3);

                            if (washP >= 0.998) {
                                setMask(part.body, "");
                            } else {
                                const feather = 56;
                                const clearAt = washP * (100 + feather);
                                const solidAt = clearAt - feather;
                                setMask(
                                    part.body,
                                    `linear-gradient(to top, rgba(0,0,0,1) ${solidAt.toFixed(2)}%, rgba(0,0,0,0) ${clearAt.toFixed(2)}%)`
                                );
                            }
                        }
                    }
                }

                // 3. Mathematical Formula (left-to-right feathered ink glide)
                const labLocal = elapsedMs - s.labelStart;
                if (part.label) {
                    if (labLocal <= 0) {
                        part.label.style.opacity = "0";
                        part.label.style.transform = "translate3d(-8px, 0, 0)";
                        setMask(part.label, "linear-gradient(to right, rgba(0,0,0,1) -45%, rgba(0,0,0,0) 0%)");
                    } else if (labLocal >= s.labelDur) {
                        clearLayerInline(part.label);
                    } else {
                        const rawL = clamp01(labLocal / s.labelDur);
                        const lp = easeLabel(rawL);
                        const dxPx = -8 * (1 - lp);
                        const alpha = smoothstep(0.0, 0.38, rawL);
                        const feather = 48;
                        const clearAt = lp * (100 + feather);
                        const solidAt = clearAt - feather;

                        part.label.style.opacity = alpha.toFixed(3);
                        part.label.style.transform = `translate3d(${dxPx.toFixed(2)}px, 0, 0)`;
                        setMask(
                            part.label,
                            `linear-gradient(to right, rgba(0,0,0,1) ${solidAt.toFixed(2)}%, rgba(0,0,0,0) ${clearAt.toFixed(2)}%)`
                        );
                    }
                }
            });
        };

        const markExpandedFinal = () => {
            stopAnimation();
            isCollapsed = false;
            syncRestPerspectiveVar();
            stage.classList.remove("is-animating", "is-collapsed");
            stage.classList.add("is-expanded");
            clearAllInline();
            syncTriggerAccessibility();
        };

        const markCollapsedFinal = () => {
            stopAnimation();
            isCollapsed = true;
            stage.classList.remove("is-animating", "is-expanded");
            stage.classList.add("is-collapsed");
            clearAllInline();
            syncTriggerAccessibility();
        };

        const expand = (animate = true) => {
            if (isDisposed) return;
            stopAnimation();
            clearHoverStage();
            isCollapsed = false;

            if (root && root.classList) {
                root.classList.remove("office-manifold-pending");
            }
            syncRestPerspectiveVar();
            syncTriggerAccessibility();
            try {
                if (typeof sessionStorage !== "undefined" && cfg.sessionKey) {
                    sessionStorage.setItem(cfg.sessionKey, "1");
                }
            } catch (_) {}

            if (!animate || typeof requestAnimationFrame !== "function") {
                markExpandedFinal();
                return;
            }

            const stageW = measureStageWidth();
            stage.classList.remove("is-collapsed", "is-expanded");
            stage.classList.add("is-animating");
            setHiddenVisual();

            const startTime = performance.now();
            const tick = (now) => {
                if (isDisposed || isCollapsed) return;
                const elapsed = Math.max(0, now - startTime);
                if (elapsed >= timeline.totalDurationMs + 30) {
                    markExpandedFinal();
                    return;
                }
                renderForwardAt(elapsed, stageW);
                activeRafId = requestAnimationFrame(tick);
            };
            activeRafId = requestAnimationFrame(tick);
        };

        /**
         * Top-down reverse pass folding f_n -> f_2 -> f_1 back into x, then lifting
         * the diamond in one unbroken gesture back to the big borderless raccoon while
         * the 7x7 grid and frame dissolve naturally mid-lift.
         */
        const collapse = (animate = true) => {
            if (isDisposed) return;
            stopAnimation();
            clearHoverStage();
            isCollapsed = true;

            if (root && root.classList) {
                root.classList.remove("office-manifold-pending");
            }
            syncTriggerAccessibility();

            if (!animate || typeof requestAnimationFrame !== "function") {
                markCollapsedFinal();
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
            const label0Dur = 160;
            const liftStart = timeline.dropDur > 0 ? manifoldsDoneMs - 85 : manifoldsDoneMs;
            const liftDur = timeline.dropDur > 0 ? Math.round(timeline.dropDur * 0.84) : 0;
            const totalCollapseMs = Math.max(manifoldsDoneMs, liftStart + liftDur) + 30;
            const startTime = performance.now();

            const tickCollapse = (now) => {
                if (isDisposed || !isCollapsed) return;
                const elapsed = Math.max(0, now - startTime);

                // 1. Fold stages 3 -> 2 -> 1 cleanly back down
                STAGE_SPECS.forEach((spec, idx) => {
                    const part = stageParts[idx];
                    const revOrder = (STAGE_SPECS.length - 1) - idx;
                    const t0 = revOrder * stagger;

                    if (part.label) {
                        const lp = easeRetract(clamp01((elapsed - t0) / labelDur));
                        part.label.style.opacity = (1 - lp).toFixed(3);
                        part.label.style.transform = `translate3d(${(-6 * lp).toFixed(2)}px, 0, 0)`;
                    }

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
                    if (part.shaft) {
                        part.shaft.style.opacity = smoothstep(0.0, 0.25, remain).toFixed(3);
                        part.shaft.style.clipPath = `inset(${(ap * 100).toFixed(3)}% 0 0 0)`;
                    }
                    if (part.head) {
                        const headOffset = ap * spec.travelPct;
                        const headAlpha = smoothstep(0.0, 0.25, remain);
                        const headScale = 0.82 + 0.18 * remain;
                        part.head.style.opacity = headAlpha.toFixed(3);
                        part.head.style.transform = `translate3d(0, ${headOffset.toFixed(3)}%, 0) scale(${headScale.toFixed(4)})`;
                    }
                });

                // 2. Fade "x" and smoothly lift diamond back to big borderless raccoon in one breath
                if (label0El && timeline.dropDur > 0) {
                    const l0p = easeRetract(clamp01((elapsed - label0Start) / label0Dur));
                    label0El.style.opacity = (1 - l0p).toFixed(3);
                    label0El.style.transform = `translate3d(${(-6 * l0p).toFixed(2)}px, 0, 0)`;
                }

                if (liftDur > 0) {
                    const liftProgress = clamp01((elapsed - liftStart) / liftDur);
                    applyPlateTransition(1 - liftProgress, stageW, true);
                }

                if (elapsed >= totalCollapseMs) {
                    markCollapsedFinal();
                    return;
                }
                activeRafId = requestAnimationFrame(tickCollapse);
            };
            activeRafId = requestAnimationFrame(tickCollapse);
        };

        const toggle = () => {
            if (isCollapsed) expand(true);
            else collapse(true);
        };

        // Deterministic seek helper for visual verification & debugging
        const seekTo = (ms) => {
            stopAnimation();
            isCollapsed = false;
            syncRestPerspectiveVar();
            if (root && root.classList) root.classList.remove("office-manifold-pending");
            if (ms >= timeline.totalDurationMs) {
                markExpandedFinal();
                return;
            }
            stage.classList.remove("is-collapsed", "is-expanded");
            stage.classList.add("is-animating");
            renderForwardAt(Math.max(0, ms), measureStageWidth());
        };

        // Keep CSS perspective variable synchronized on viewport resize
        let removeResizeListener = null;
        if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
            const onResize = () => syncRestPerspectiveVar();
            window.addEventListener("resize", onResize, { passive: true });
            removeResizeListener = () => window.removeEventListener("resize", onResize);
        }

        // Single accessible interactive toggle on the unified raccoon plate
        let removeToggleListeners = null;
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
            removeToggleListeners = () => {
                baseEl.removeEventListener("click", toggle);
                baseEl.removeEventListener("keydown", onKeyDown);
            };
        }

        // Upstream composition path focus on desktop fine-pointer hover
        let removeHoverListeners = null;
        if (cfg.hoverHighlight && supportsFineHover()) {
            stage.classList.add("has-hover-highlight");
            const hoverCleanups = [];

            stageParts.forEach(part => {
                const targets = [part.body, part.label].filter(Boolean);
                targets.forEach(el => {
                    const onEnter = () => {
                        if (isDisposed || isCollapsed || stage.classList.contains("is-animating")) return;
                        stage.setAttribute("data-hover-stage", String(part.index));
                    };
                    const onLeave = () => {
                        if (stage.getAttribute("data-hover-stage") === String(part.index)) {
                            clearHoverStage();
                        }
                    };
                    el.addEventListener("mouseenter", onEnter);
                    el.addEventListener("mouseleave", onLeave);
                    hoverCleanups.push(() => {
                        el.removeEventListener("mouseenter", onEnter);
                        el.removeEventListener("mouseleave", onLeave);
                    });
                });
            });

            const onStageLeave = () => clearHoverStage();
            stage.addEventListener("mouseleave", onStageLeave);
            hoverCleanups.push(() => stage.removeEventListener("mouseleave", onStageLeave));

            removeHoverListeners = () => hoverCleanups.forEach(fn => fn());
        }

        // Decide whether to play on arrival or render settled immediately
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
                if (isDisposed) return;

                const triggerLaunch = () => {
                    if (isDisposed) return;
                    waitForImages(stage, 1100).then(() => {
                        if (!isDisposed) expand(true);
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
                        for (const entry of entries) {
                            if (entry.isIntersecting) {
                                if (observer) {
                                    observer.disconnect();
                                    observer = null;
                                }
                                triggerLaunch();
                                break;
                            }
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
                    if (root && root.dataset) root.dataset.portalEnterDone = "1";
                    if (cfg.afterPortalDelayMs > 0) {
                        schedule(launchWhenVisible, cfg.afterPortalDelayMs);
                    } else {
                        launchWhenVisible();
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
                    const waitMs = ratio < 1 ? Math.round(enterDurMs * ratio) : enterDurMs + 60;
                    portalFallbackId = schedule(onPortalDone, waitMs);
                }
            } else if (cfg.directDelayMs > 0) {
                schedule(launchWhenVisible, cfg.directDelayMs);
            } else {
                launchWhenVisible();
            }
        }

        const destroy = () => {
            isDisposed = true;
            stopAnimation();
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
            if (removeResizeListener) removeResizeListener();
            if (removeToggleListeners) removeToggleListeners();
            if (removeHoverListeners) removeHoverListeners();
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
