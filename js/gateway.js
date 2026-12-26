// =========================================================================
// GATEWAY PAGE CONTROLLER & CIRCULAR DESCRIPTOR REEL
// =========================================================================
// Renders gateway links from GATEWAY_CONFIG, drives the infinite cylindrical
// descriptor reel (autoplay, hover/focus lock, wheel/touch/drag momentum),
// and delegates page exits to GatewayTransitions.

(function () {
    "use strict";

    function initGateway() {
        const config = (typeof GATEWAY_CONFIG !== "undefined") ? GATEWAY_CONFIG : {
            name: "i'm bilal",
            links: [
                { label: "office", url: "office/", target: "office" },
                { label: "kitchen", url: "kitchen/", target: "kitchen" }
            ],
            reel: {
                colors: { office: "#3d68a8", kitchen: "#b83b14" }
            }
        };

        if (config.name) {
            document.title = config.name;
        }

        const linksContainer = document.getElementById("gateway-links");
        if (linksContainer && config.links && config.links.length > 0) {
            linksContainer.innerHTML = config.links.map((link, index) => {
                const isKitchen = link.url.includes("kitchen");
                const extraClass = isKitchen ? "gateway-link-kitchen" : "gateway-link-office";
                const targetKey = isKitchen ? "kitchen" : "office";
                const linkHtml = `<a href="${link.url}" class="gateway-link ${extraClass}" data-reel="${targetKey}">${link.label}</a>`;
                return index < config.links.length - 1
                    ? `${linkHtml}<span class="gateway-divider" aria-hidden="true">|</span>`
                    : linkHtml;
            }).join("");
        }

        const reelEl = document.getElementById("gateway-reel");
        const trackEl = document.getElementById("reel-track");
        const anchorEl = document.querySelector(".reel-baseline-anchor");
        const cardEl = document.querySelector(".gateway-card");

        const items = (config.reel && Array.isArray(config.reel.items)) ? config.reel.items : [];
        const itemColors = {};
        items.forEach(it => {
            if (it.id && it.color) itemColors[it.id] = it.color;
        });
        const kitchenColor = itemColors.cook || (config.reel && config.reel.colors && config.reel.colors.kitchen) || "#b83b14";
        const officeColor = itemColors.scientist || (config.reel && config.reel.colors && config.reel.colors.office) || "#3d68a8";
        document.documentElement.style.setProperty("--gateway-kitchen-color", kitchenColor);
        document.documentElement.style.setProperty("--gateway-office-color", officeColor);

        const N = items.length;
        const cookIndex = items.findIndex(it => it.id === "cook" || it.target === "kitchen");
        const scientistIndex = items.findIndex(it => it.id === "scientist" || it.target === "office");

        const introRollEnabled = !(config.reel && config.reel.introRoll === false);
        const introSpinItems = (config.reel && typeof config.reel.introSpinItems === "number")
            ? config.reel.introSpinItems
            : 5;
        const introDurationMs = (config.reel && typeof config.reel.introDuration === "number")
            ? config.reel.introDuration
            : 1550;
        const autoplayIntervalMs = (config.reel && typeof config.reel.autoplayInterval === "number")
            ? config.reel.autoplayInterval
            : 3000;
        const turnDurationMs = (config.reel && typeof config.reel.turnDuration === "number")
            ? config.reel.turnDuration
            : 680;
        const bounceOvershoot = (config.reel && typeof config.reel.bounce === "number")
            ? config.reel.bounce
            : 1.35;
        const wheelSensitivity = (config.reel && typeof config.reel.wheelSensitivity === "number")
            ? config.reel.wheelSensitivity
            : 0.35;
        const friction = (config.reel && typeof config.reel.friction === "number")
            ? config.reel.friction
            : 0.92;
        const prefersReducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        // Build 3 sets of items for seamless circular infinite wrapping
        if (trackEl && N > 0) {
            let trackHtml = "";
            for (let c = 0; c < 3; c++) {
                items.forEach((item, idx) => {
                    const idAttr = (c === 1) ? ` id="reel-item-${item.id}"` : "";
                    trackHtml += `<span class="reel-item reel-${item.id}"${idAttr} data-item-id="${item.id}" data-cycle="${c}" data-index="${idx}">${item.label}</span>`;
                });
            }
            trackEl.innerHTML = trackHtml;
        }

        // Cache row height to avoid forcing synchronous layout reflows on every 60fps frame
        let cachedItemHeight = 0;
        function measureItemHeight() {
            if (anchorEl) {
                const rectH = anchorEl.getBoundingClientRect().height;
                if (rectH > 0) {
                    cachedItemHeight = rectH;
                    return cachedItemHeight;
                }
                if (anchorEl.offsetHeight > 0) {
                    cachedItemHeight = anchorEl.offsetHeight;
                    return cachedItemHeight;
                }
            }
            cachedItemHeight = 68;
            return cachedItemHeight;
        }

        function getItemHeight() {
            return cachedItemHeight > 0 ? cachedItemHeight : measureItemHeight();
        }

        function getTargetOffset(state) {
            const H = getItemHeight();
            if (state === "kitchen") {
                return (N + (cookIndex >= 0 ? cookIndex : 1)) * H;
            }
            if (state === "office") {
                return (N + (scientistIndex >= 0 ? scientistIndex : 2)) * H;
            }
            return (N + activeIndex) * H;
        }

        const urlParams = new URLSearchParams(window.location.search);
        const previewState = urlParams.get("state");
        const previewItem = urlParams.get("item");
        const previewMode = urlParams.get("mode");

        const introExcludeSet = new Set(
            (config.reel && Array.isArray(config.reel.introExclude))
                ? config.reel.introExclude
                : []
        );

        function pickRandomLandingIndex() {
            if (N <= 1) return 0;
            const candidates = [];
            for (let i = 0; i < N; i++) {
                if (!introExcludeSet.has(items[i].id)) candidates.push(i);
            }
            const pool = candidates.length > 0 ? candidates : items.map((_, i) => i);
            if (pool.length === 1) return pool[0];

            let lastIdx = -1;
            try {
                const raw = window.sessionStorage && window.sessionStorage.getItem("gateway_last_reel_idx");
                if (raw !== null) lastIdx = parseInt(raw, 10);
            } catch (_) {}

            const filtered = pool.filter(idx => idx !== lastIdx);
            const choices = filtered.length > 0 ? filtered : pool;
            const nextIdx = choices[Math.floor(Math.random() * choices.length)];
            try {
                if (window.sessionStorage) window.sessionStorage.setItem("gateway_last_reel_idx", String(nextIdx));
            } catch (_) {}
            return nextIdx;
        }

        let activeIndex = (!previewState && !previewItem) ? pickRandomLandingIndex() : 0;
        let currentState = "resting";
        if (previewState === "office" || previewState === "kitchen" || previewState === "resting") {
            currentState = previewState;
            if (previewState === "kitchen" && cookIndex >= 0) activeIndex = cookIndex;
            if (previewState === "office" && scientistIndex >= 0) activeIndex = scientistIndex;
        }

        let currentT = getTargetOffset(currentState);
        if (previewItem) {
            const itemIdx = items.findIndex(it => it.id === previewItem);
            if (itemIdx >= 0) {
                activeIndex = itemIdx;
                currentT = (N + itemIdx) * getItemHeight();
                currentState = "scrolling";
            }
        }

        function syncStateAttributes(state) {
            if (reelEl) reelEl.setAttribute("data-state", state);
            if (cardEl) cardEl.setAttribute("data-state", state);
        }
        syncStateAttributes(currentState);

        let leaveTimer = null;
        let animRafId = null;
        let activeReelEngine = null;
        let momentumRafId = null;
        let autoplayTimer = null;
        let isLinkHovered = false;
        let isNavigating = false;
        let navTimers = [];

        const transitions = (typeof window.GatewayTransitions !== "undefined")
            ? window.GatewayTransitions.create({
                portalConfig: config.portalTransition,
                prefersReducedMotion,
                previewMode
            })
            : null;

        function clearLeaveTimer() {
            if (leaveTimer) {
                clearTimeout(leaveTimer);
                leaveTimer = null;
            }
        }

        let isIntroRolling = false;
        let introState = null;

        function cancelAnimation() {
            isIntroRolling = false;
            introState = null;
            if (animRafId) {
                cancelAnimationFrame(animRafId);
                animRafId = null;
            }
            if (activeReelEngine && typeof Matter !== "undefined") {
                Matter.Events.off(activeReelEngine);
                Matter.World.clear(activeReelEngine.world, false);
                Matter.Engine.clear(activeReelEngine);
                activeReelEngine = null;
            }
        }

        function cancelMomentum() {
            if (momentumRafId) {
                cancelAnimationFrame(momentumRafId);
                momentumRafId = null;
            }
        }

        function stopAutoplay() {
            if (autoplayTimer) {
                clearInterval(autoplayTimer);
                autoplayTimer = null;
            }
        }

        function startAutoplay() {
            stopAutoplay();
            if (prefersReducedMotion || autoplayIntervalMs <= 0 || N <= 1) return;
            if (previewState || previewItem) return;
            autoplayTimer = setInterval(() => {
                if (isNavigating || isDragging || isLinkHovered || document.hidden) return;
                const H = getItemHeight();
                activeIndex = (activeIndex + 1) % N;
                currentState = "resting";
                syncStateAttributes("resting");
                const nextT = Math.round(currentT / H) * H + H;
                animateTo(nextT, turnDurationMs, null, true, false);
            }, autoplayIntervalMs);
        }

        function renderTrack() {
            if (!trackEl || N <= 0) return;
            const H = getItemHeight();
            const C = N * H;

            // Circular wrap currentT into middle cycle [0.5 * C, 1.5 * C)
            while (currentT < 0.5 * C) currentT += C;
            while (currentT >= 1.5 * C) currentT -= C;

            trackEl.style.transform = `translate3d(0, ${-currentT}px, 0)`;

            const viewportCenterY = 0.5 * H;
            const children = trackEl.children;
            for (let i = 0; i < children.length; i++) {
                const el = children[i];
                const itemCenterY = (i + 0.5) * H;
                const d = (itemCenterY - currentT - viewportCenterY) / H;
                const absD = Math.abs(d);

                if (absD < 1.15) {
                    // Inline perspective avoids iOS Safari's overflow+mask+preserve-3d clipping bug
                    const angleDeg = Math.max(-72, Math.min(72, -d * 62));
                    const scale = Math.max(0.84, 1 - absD * 0.14);
                    const opacity = Math.max(0, 1 - absD * 1.12);
                    el._isHidden = false;
                    el.style.opacity = opacity.toFixed(3);
                    el.style.transform = absD < 0.01
                        ? "none"
                        : `perspective(460px) rotateX(${angleDeg.toFixed(1)}deg) scale(${scale.toFixed(3)})`;

                    const itemId = el.getAttribute("data-item-id");
                    if (absD < 0.35 && itemId === "cook" && currentState === "kitchen") {
                        el.style.color = kitchenColor;
                    } else if (absD < 0.35 && itemId === "scientist" && currentState === "office") {
                        el.style.color = officeColor;
                    } else if (absD < 0.45) {
                        el.style.color = "var(--text-title, #18181b)";
                    } else {
                        el.style.color = "var(--text-muted, #6b7280)";
                    }
                } else if (!el._isHidden) {
                    el._isHidden = true;
                    el.style.opacity = "0";
                    el.style.transform = "none";
                }
            }
        }

        function easeOutBack(x, s) {
            if (s <= 0) return 1 - Math.pow(1 - x, 3);
            const c3 = s + 1;
            return 1 + c3 * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
        }

        function animateTo(targetT, duration = turnDurationMs, onComplete = null, withBounce = true, shortestPath = true) {
            cancelAnimation();
            cancelMomentum();
            const H = getItemHeight();
            const C = N * H;

            let endT = targetT;
            if (shortestPath && C > 0) {
                const delta = ((targetT - currentT) % C + C * 1.5) % C - 0.5 * C;
                endT = currentT + delta;
            }
            const startT = currentT;

            // Use Matter.js spring-detent physics for mechanical bounce on landing
            if (withBounce && !prefersReducedMotion && typeof Matter !== "undefined" && Math.abs(endT - startT) > 0.5) {
                const { Engine, World, Bodies, Body, Events } = Matter;
                const engine = Engine.create({
                    gravity: { x: 0, y: 0, scale: 0 },
                    positionIterations: 2,
                    velocityIterations: 2
                });
                activeReelEngine = engine;
                const reelBody = Bodies.circle(0, startT, 8, { frictionAir: 0.115, mass: 1 });
                World.add(engine.world, [reelBody]);

                const springK = 0.0036;
                Events.on(engine, "beforeUpdate", () => {
                    const dy = endT - reelBody.position.y;
                    Body.setVelocity(reelBody, { x: 0, y: reelBody.velocity.y + dy * springK });
                });

                const fixedDt = 1000 / 120;
                const speedScale = 680 / Math.max(240, duration);
                const maxDuration = Math.max(duration * 2.2, 1600);
                const startTime = performance.now();
                let lastTime = startTime;
                let accumulator = 0;

                function physicsStep(now) {
                    const elapsed = now - startTime;
                    const dt = Math.min(40, Math.max(0, now - lastTime)) * speedScale;
                    lastTime = now;
                    accumulator += dt;

                    let substeps = 0;
                    while (accumulator >= fixedDt && substeps < 8) {
                        Engine.update(engine, fixedDt);
                        accumulator -= fixedDt;
                        substeps++;
                    }

                    currentT = reelBody.position.y;
                    renderTrack();

                    const settled = elapsed > 280 && Math.abs(currentT - endT) < 0.25 && Math.abs(reelBody.velocity.y) < 0.05;
                    if (!settled && elapsed < maxDuration) {
                        animRafId = requestAnimationFrame(physicsStep);
                    } else {
                        cancelAnimation();
                        currentT = endT;
                        activeIndex = ((Math.round(currentT / H) % N) + N) % N;
                        renderTrack();
                        if (onComplete) onComplete();
                    }
                }

                animRafId = requestAnimationFrame(physicsStep);
                return;
            }

            const startTime = performance.now();
            const overshoot = withBounce && !prefersReducedMotion ? bounceOvershoot : 0;

            function step(now) {
                const progress = Math.min(1, (now - startTime) / duration);
                currentT = startT + (endT - startT) * easeOutBack(progress, overshoot);
                renderTrack();

                if (progress < 1) {
                    animRafId = requestAnimationFrame(step);
                } else {
                    animRafId = null;
                    currentT = endT;
                    activeIndex = ((Math.round(currentT / H) % N) + N) % N;
                    renderTrack();
                    if (onComplete) onComplete();
                }
            }

            animRafId = requestAnimationFrame(step);
        }

        function setReelState(newState, onComplete = null, durationOverride = null, withBounce = true) {
            if (!newState || newState === "idle") {
                newState = "resting";
            }
            currentState = newState;

            clearLeaveTimer();
            syncStateAttributes(newState);

            if (newState === "office" || newState === "kitchen") {
                const targetT = getTargetOffset(newState);
                const C = N * getItemHeight();
                const delta = C > 0 ? ((targetT - currentT) % C + C * 1.5) % C - 0.5 * C : 0;
                if (Math.abs(delta) < 1.5) {
                    cancelAnimation();
                    cancelMomentum();
                    currentT = targetT;
                    renderTrack();
                    if (onComplete) onComplete();
                } else {
                    animateTo(targetT, durationOverride || 560, onComplete, withBounce, true);
                }
            } else {
                renderTrack();
                if (onComplete) onComplete();
            }
        }

        window.setReelState = setReelState;

        // Free-scroll & magnetic snap physics (wheel, touch swipe, mouse drag)
        let velocity = 0;
        let isDragging = false;
        let lastPointerY = 0;
        let lastPointerTime = 0;

        function snapToNearest() {
            const H = getItemHeight();
            const nearestSlot = Math.round(currentT / H);
            activeIndex = ((nearestSlot % N) + N) % N;
            animateTo(nearestSlot * H, 320, () => {
                startAutoplay();
            }, true, false);
        }

        function startMomentum() {
            cancelMomentum();
            cancelAnimation();

            function step() {
                currentT += velocity;
                velocity *= friction;
                renderTrack();

                if (Math.abs(velocity) > 0.35) {
                    momentumRafId = requestAnimationFrame(step);
                } else {
                    momentumRafId = null;
                    snapToNearest();
                }
            }

            momentumRafId = requestAnimationFrame(step);
        }

        function beginFreeScroll() {
            stopAutoplay();
            cancelAnimation();
            cancelMomentum();
            currentState = "scrolling";
            syncStateAttributes("scrolling");
        }

        function updateDrag(clientY) {
            const deltaY = lastPointerY - clientY;
            const now = performance.now();
            const dt = Math.max(1, now - lastPointerTime);
            velocity = (deltaY / dt) * 16;
            lastPointerY = clientY;
            lastPointerTime = now;
            currentT += deltaY;
            renderTrack();
        }

        if (reelEl) {
            reelEl.addEventListener("wheel", (e) => {
                if (isNavigating) return;
                e.preventDefault();
                beginFreeScroll();
                velocity += e.deltaY * wheelSensitivity;
                const maxVel = getItemHeight() * 1.4;
                velocity = Math.max(-maxVel, Math.min(maxVel, velocity));
                startMomentum();
            }, { passive: false });

            reelEl.addEventListener("touchstart", (e) => {
                if (isNavigating || e.touches.length !== 1) return;
                beginFreeScroll();
                lastPointerY = e.touches[0].clientY;
                lastPointerTime = performance.now();
                isDragging = true;
                velocity = 0;
            }, { passive: true });

            reelEl.addEventListener("touchmove", (e) => {
                if (!isDragging || e.touches.length !== 1) return;
                updateDrag(e.touches[0].clientY);
            }, { passive: true });

            const endTouch = () => {
                if (!isDragging) return;
                isDragging = false;
                startMomentum();
            };
            reelEl.addEventListener("touchend", endTouch);
            reelEl.addEventListener("touchcancel", endTouch);

            reelEl.addEventListener("mousedown", (e) => {
                if (isNavigating || e.button !== 0) return;
                beginFreeScroll();
                lastPointerY = e.clientY;
                lastPointerTime = performance.now();
                isDragging = true;
                velocity = 0;
                reelEl.classList.add("is-dragging");
            });

            window.addEventListener("mousemove", (e) => {
                if (!isDragging) return;
                updateDrag(e.clientY);
            });

            window.addEventListener("mouseup", () => {
                if (!isDragging) return;
                isDragging = false;
                reelEl.classList.remove("is-dragging");
                startMomentum();
            });
        }

        function startIntroRoll() {
            if (!introRollEnabled || prefersReducedMotion || previewState || previewItem || N <= 1 || introSpinItems <= 0) {
                renderTrack();
                startAutoplay();
                return;
            }
            cancelAnimation();
            cancelMomentum();
            stopAutoplay();

            const H = getItemHeight();
            const targetSlot = N + activeIndex;
            const startSlot = targetSlot - introSpinItems;
            let startTime = null;
            const duration = Math.max(400, introDurationMs);

            isIntroRolling = true;
            introState = { startSlot, targetSlot };
            currentT = startSlot * H;
            renderTrack();

            function introStep(now) {
                if (!isIntroRolling || isNavigating || isDragging || isLinkHovered) {
                    isIntroRolling = false;
                    introState = null;
                    animRafId = null;
                    return;
                }
                // Anchor start time to the first painted frame so slow mobile first-paints never skip the roll
                if (startTime === null) {
                    startTime = now;
                }
                const liveH = getItemHeight();
                const startT = introState.startSlot * liveH;
                const endT = introState.targetSlot * liveH;
                const p = Math.min(1, Math.max(0, (now - startTime) / duration));

                // Already coasting at frame 1 (non-zero initial slope), decelerating smoothly into a subtle detent settle
                const coast = 1 - Math.pow(1 - p, 3.2);
                let detentOffset = 0;
                if (bounceOvershoot > 0 && p > 0.68 && p < 1) {
                    const u = (p - 0.68) / 0.32;
                    detentOffset = Math.sin(u * Math.PI) * Math.pow(1 - u, 1.3) * (liveH * 0.14 * bounceOvershoot);
                }

                currentT = startT + (endT - startT) * coast + detentOffset;
                renderTrack();

                if (p < 1) {
                    animRafId = requestAnimationFrame(introStep);
                } else {
                    isIntroRolling = false;
                    introState = null;
                    animRafId = null;
                    currentT = endT;
                    activeIndex = ((Math.round(currentT / liveH) % N) + N) % N;
                    renderTrack();
                    startAutoplay();
                }
            }

            animRafId = requestAnimationFrame(introStep);
        }

        function syncStaticPosition() {
            const prevH = getItemHeight();
            const nextH = measureItemHeight();
            if (isIntroRolling || animRafId || momentumRafId) {
                if (prevH > 0 && nextH > 0 && prevH !== nextH) {
                    currentT = (currentT / prevH) * nextH;
                }
                renderTrack();
                return;
            }
            if (currentState !== "scrolling") {
                currentT = getTargetOffset(currentState);
            }
            renderTrack();
        }

        window.addEventListener("resize", syncStaticPosition);
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(syncStaticPosition);
        }

        measureItemHeight();
        startIntroRoll();

        const navigationDelayMs = (config.navigationDelay && typeof config.navigationDelay === "number")
            ? config.navigationDelay
            : 900;
        const exitFadeDelayMs = Math.max(200, navigationDelayMs - 350);

        function scheduleNavTimer(fn, ms) {
            const id = setTimeout(fn, ms);
            navTimers.push(id);
            return id;
        }

        function clearNavTimers() {
            navTimers.forEach(clearTimeout);
            navTimers = [];
        }

        if (linksContainer) {
            linksContainer.addEventListener("click", (event) => {
                const link = event.target.closest("a[data-reel]");
                if (!link) return;
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

                event.preventDefault();
                if (isNavigating) return;
                isNavigating = true;
                stopAutoplay();

                const targetKey = link.getAttribute("data-reel");
                const targetHref = link.getAttribute("href");

                document.querySelectorAll(".gateway-link").forEach(l => l.classList.remove("is-selected"));
                link.classList.add("is-selected");

                if (transitions && transitions.isEnabledFor(targetKey)) {
                    transitions.run({
                        targetKey,
                        targetHref,
                        items,
                        kitchenColor,
                        officeColor,
                        reelEl,
                        trackEl,
                        setReelState
                    });
                    return;
                }

                // Fallback simple fade transition
                setReelState(targetKey);
                scheduleNavTimer(() => {
                    const footer = document.querySelector(".gateway-footer");
                    if (cardEl) cardEl.classList.add("is-exiting");
                    if (footer) footer.classList.add("is-exiting");
                }, exitFadeDelayMs);
                scheduleNavTimer(() => {
                    window.location.href = targetHref;
                }, navigationDelayMs);
            });

            const onLinkHighlight = (event) => {
                if (isNavigating) return;
                const link = event.target.closest("a[data-reel]");
                if (link) {
                    isLinkHovered = true;
                    setReelState(link.getAttribute("data-reel"));
                }
            };

            linksContainer.addEventListener("mouseover", onLinkHighlight);
            linksContainer.addEventListener("focusin", onLinkHighlight);

            linksContainer.addEventListener("mouseleave", () => {
                if (isNavigating) return;
                isLinkHovered = false;
                clearLeaveTimer();
                leaveTimer = setTimeout(() => {
                    setReelState("resting");
                    if (!autoplayTimer) startAutoplay();
                }, 100);
            });

            linksContainer.addEventListener("focusout", () => {
                if (isNavigating) return;
                clearLeaveTimer();
                leaveTimer = setTimeout(() => {
                    if (!linksContainer.contains(document.activeElement)) {
                        isLinkHovered = false;
                        setReelState("resting");
                        if (!autoplayTimer) startAutoplay();
                    }
                }, 100);
            });
        }

        function resetGatewayState() {
            isNavigating = false;
            clearNavTimers();
            if (transitions) transitions.cancel();
            if (reelEl) reelEl.style.visibility = "";
            const dividerEl = document.querySelector(".gateway-divider-line");
            if (dividerEl) dividerEl.style.visibility = "";
            const footer = document.querySelector(".gateway-footer");
            if (cardEl) {
                cardEl.classList.remove("is-exiting", "is-isolating");
            }
            if (footer) footer.classList.remove("is-exiting");
            document.querySelectorAll(".gateway-link").forEach(l => l.classList.remove("is-selected"));
            if (!previewState && !previewItem) {
                activeIndex = pickRandomLandingIndex();
                currentState = "resting";
                syncStateAttributes("resting");
                startIntroRoll();
            }
        }

        window.addEventListener("pageshow", (event) => {
            if ((event && event.persisted) || isNavigating) {
                resetGatewayState();
            }
        });
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible" && isNavigating) {
                resetGatewayState();
            }
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initGateway);
    } else {
        initGateway();
    }
})();
