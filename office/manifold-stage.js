/**
 * office/manifold-stage.js — Sequential Manifold Illustration Choreography
 *
 * Animates the hand-inked watercolor functional-composition diagram on /office/:
 *   x  -->  f_1(x)  -->  f_2(f_1(x))  - - ->  f_n(f_{n-1}(...(x)))
 *
 * Each mapping step runs frame-locked in a single 120Hz fixed-timestep engine:
 *   1. Arrowhead leads smoothly upward along the vertical axis while the exact
 *      hand-inked shaft (or 6-dash ellipsis for f_n) reveals right behind its notch.
 *   2. Before the arrow settles, the target watercolor manifold unfolds upward
 *      from the arrowhead's arrival point via a near-critically damped harmonic
 *      spring paired with a soft bottom-to-top watercolor wash mask.
 *   3. The paired LaTeX formula glides left-to-right beside the settling manifold.
 *
 * Also supports:
 *   - Gateway portal curtain handoff (html.portal-enter-curtain) without first-frame flash
 *   - Mobile viewport entry via IntersectionObserver when the artwork sits below the fold
 *   - Clicking/tapping the raccoon base (x) to smoothly fold and replay the forward pass
 *   - Desktop hover upstream-path illumination (x -> ... -> f_k)
 *   - Full prefers-reduced-motion and zero-dependency local file:/// support
 *
 * Public API (window.OfficeManifoldStage):
 *   - OfficeManifoldStage.init(stageEl, options?)
 *   - Controller: { expand(animate?), collapse(animate?), toggle(), isCollapsed(), seekTo(ms), destroy() }
 */
(function (global) {
    "use strict";

    const DEFAULT_OPTIONS = {
        enabled: true,
        oncePerSession: false,
        directDelayMs: 120,
        afterPortalDelayMs: 0,
        portalLaunchRatio: 0.48,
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

    // Exact pixel heights from assets/office/watercolor_office_image_transparent.png (1200 x 1789)
    // travelPct = (shaftHeight / headHeight) * 100 translates the arrowhead notch cleanly to the shaft tail
    const STAGE_SPECS = [
        {
            index: 1,
            dashed: false,
            shaftH: 126,
            headH: 37,
            travelPct: (126 / 37) * 100,
            // Spring params: near-critically damped (zeta ~ 0.90) for silky, zero-clunk settle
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
            // Slightly calmer natural frequency for the larger apex steel-blue manifold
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

    // Editorial draftsman curves: calligraphic acceleration off origin, silk-smooth settle
    const easeArrowSolid = makeCubicBezier(0.36, 0.04, 0.22, 1.0);
    const easeArrowDashed = makeCubicBezier(0.32, 0.06, 0.24, 1.0);
    const easeWash = makeCubicBezier(0.22, 1.0, 0.36, 1.0);
    const easeLabel = makeCubicBezier(0.22, 1.0, 0.36, 1.0);
    const easeRetract = makeCubicBezier(0.42, 0.0, 0.24, 1.0);

    /**
     * Exact analytical response of a normalized damped harmonic oscillator
     * starting at displacement 1 (velocity 0) relaxing toward target 0:
     *   x'' + 2*zeta*omega*x' + omega^2*x = 0
     * Returns remaining displacement in [~-0.002, 1] at time tSec >= 0.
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
        const stages = [];
        let cursorMs = 0;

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
            // Analytical settling tail: spring decays < 0.002 around ~580-680ms
            const springSettleMs = Math.round(6.6 / (spec.zeta * spec.omega) * 1000);
            const stageEnd = Math.max(arrowStart + arrowDur, manifoldStart + Math.max(washDur, springSettleMs), labelStart + labelDur);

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

        const totalDurationMs = stages.reduce((max, s) => Math.max(max, s.stageEnd), 0);
        return { stages, totalDurationMs };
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
        const stageParts = STAGE_SPECS.map(spec => ({
            index: spec.index,
            shaft: stage.querySelector(`.manifold-arrow-${spec.index}-shaft`),
            head: stage.querySelector(`.manifold-arrow-${spec.index}-head`),
            body: stage.querySelector(`.manifold-body-${spec.index}`),
            label: stage.querySelector(`.manifold-label-${spec.index}`)
        }));

        const allAnimatedEls = [];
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

        if (!cfg.enabled || reducedMotion || allAnimatedEls.length === 0) {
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

        const setHiddenVisual = () => {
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
         * Used both by the 60/120fps requestAnimationFrame loop and for deterministic inspection.
         */
        const renderForwardAt = (elapsedMs) => {
            // Whisper-light causal poise impulse on base (x) at t = 0..420ms (~1.4px max)
            if (baseEl) {
                if (elapsedMs > 0 && elapsedMs < 460) {
                    const t = elapsedMs / 1000;
                    // Smooth single pulse downward then gentle settle to 0
                    const pulse = Math.sin(Math.min(Math.PI, t * 14.5)) * Math.exp(-t * 9.5);
                    const yPx = 1.6 * pulse;
                    baseEl.style.transform = Math.abs(yPx) > 0.03 ? `translate3d(0, ${yPx.toFixed(2)}px, 0)` : "";
                } else {
                    baseEl.style.transform = "";
                }
            }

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
            stage.classList.remove("is-animating", "is-collapsed");
            stage.classList.add("is-expanded");
            clearAllInline();
            if (baseEl && cfg.clickToggle) {
                baseEl.setAttribute("aria-pressed", "true");
            }
        };

        const expand = (animate = true) => {
            if (isDisposed) return;
            stopAnimation();
            clearHoverStage();
            isCollapsed = false;

            if (root && root.classList) {
                root.classList.remove("office-manifold-pending");
            }
            if (baseEl && cfg.clickToggle) {
                baseEl.setAttribute("aria-pressed", "true");
            }
            try {
                if (typeof sessionStorage !== "undefined" && cfg.sessionKey) {
                    sessionStorage.setItem(cfg.sessionKey, "1");
                }
            } catch (_) {}

            if (!animate || typeof requestAnimationFrame !== "function") {
                markExpandedFinal();
                return;
            }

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
                renderForwardAt(elapsed);
                activeRafId = requestAnimationFrame(tick);
            };
            activeRafId = requestAnimationFrame(tick);
        };

        /**
         * Top-down reverse pass folding f_n -> f_2 -> f_1 cleanly back into x.
         */
        const collapse = (animate = true) => {
            if (isDisposed) return;
            stopAnimation();
            clearHoverStage();
            isCollapsed = true;

            if (root && root.classList) {
                root.classList.remove("office-manifold-pending");
            }
            if (baseEl && cfg.clickToggle) {
                baseEl.setAttribute("aria-pressed", "false");
            }

            if (!animate || typeof requestAnimationFrame !== "function") {
                stage.classList.remove("is-expanded", "is-animating");
                stage.classList.add("is-collapsed");
                setHiddenVisual();
                return;
            }

            stage.classList.remove("is-expanded", "is-collapsed");
            stage.classList.add("is-animating");

            const stagger = 95;
            const bodyDur = 230;
            const arrowDelay = 70;
            const arrowDur = 220;
            const labelDur = 170;
            const totalCollapseMs = (STAGE_SPECS.length - 1) * stagger + arrowDelay + arrowDur + 40;
            const startTime = performance.now();

            const tickCollapse = (now) => {
                if (isDisposed || !isCollapsed) return;
                const elapsed = Math.max(0, now - startTime);

                // Iterate top-down: index 2 (f_n), index 1 (f_2), index 0 (f_1)
                STAGE_SPECS.forEach((spec, idx) => {
                    const part = stageParts[idx];
                    const revOrder = (STAGE_SPECS.length - 1) - idx;
                    const t0 = revOrder * stagger;

                    // Label folds out right-to-left softly
                    if (part.label) {
                        const lp = easeRetract(clamp01((elapsed - t0) / labelDur));
                        part.label.style.opacity = (1 - lp).toFixed(3);
                        part.label.style.transform = `translate3d(${(-6 * lp).toFixed(2)}px, 0, 0)`;
                    }

                    // Manifold folds gently downward into arrow tip
                    if (part.body) {
                        const bp = easeRetract(clamp01((elapsed - t0) / bodyDur));
                        const dy = spec.initialRisePct * 0.85 * bp;
                        const sx = 1 - (1 - spec.initialScaleX) * bp;
                        const sy = 1 - (1 - spec.initialScaleY) * bp;
                        part.body.style.opacity = (1 - bp).toFixed(3);
                        part.body.style.transform = `translate3d(0, ${dy.toFixed(3)}%, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
                    }

                    // Arrow retracts smoothly down along its shaft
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

                if (elapsed >= totalCollapseMs) {
                    stopAnimation();
                    stage.classList.remove("is-animating", "is-expanded");
                    stage.classList.add("is-collapsed");
                    setHiddenVisual();
                    if (baseEl) clearLayerInline(baseEl);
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
            if (root && root.classList) root.classList.remove("office-manifold-pending");
            if (ms >= timeline.totalDurationMs) {
                markExpandedFinal();
                return;
            }
            stage.classList.remove("is-collapsed", "is-expanded");
            stage.classList.add("is-animating");
            renderForwardAt(Math.max(0, ms));
        };

        // Interactive click/tap easter egg on base (x)
        let removeToggleListeners = null;
        if (cfg.clickToggle && baseEl) {
            stage.classList.add("is-interactive");
            baseEl.setAttribute("role", "button");
            baseEl.setAttribute("tabindex", "0");
            baseEl.setAttribute("aria-label", "Replay manifold composition animation from input x");
            baseEl.setAttribute("aria-pressed", "true");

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
            setHiddenVisual();

            const launchWhenVisible = () => {
                if (isDisposed) return;

                const triggerLaunch = () => {
                    if (isDisposed) return;
                    waitForImages(stage, 1100).then(() => {
                        if (!isDisposed) expand(true);
                    });
                };

                // Wait until the anchor base (x) is actually visible in the viewport (e.g. when
                // mobile users scroll past the bio) so they watch the arrows draw upward out of x.
                const watchEl = baseEl || stage;
                const rect = typeof watchEl.getBoundingClientRect === "function" ? watchEl.getBoundingClientRect() : null;
                const vh = typeof window !== "undefined" ? (window.innerHeight || 800) : 800;
                const visibleHeight = rect
                    ? Math.max(0, Math.min(rect.bottom, vh) - Math.max(rect.top, 0))
                    : vh;
                const visibleRatio = rect && rect.height > 0 ? visibleHeight / rect.height : 1;

                if (visibleRatio < 0.35 && typeof IntersectionObserver === "function") {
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
                    }, { threshold: 0.25 });
                    observer.observe(watchEl);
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
                    // Keep `portal-enter-curtain` on <html> so removing it never reverts to `page-enter`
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
        STAGE_SPECS,
        evalDampedSpring,
        init
    };
})(typeof window !== "undefined" ? window : globalThis);
