// =========================================================================
// GATEWAY PAGE CONTROLLER, BARREL REEL & NIGHTCRAWLER SMOKE POOF
// =========================================================================
(function () {
    "use strict";

    function initGateway() {
        const config = (typeof GATEWAY_CONFIG !== 'undefined') ? GATEWAY_CONFIG : {
            name: "i'm bilal",
            links: [
                { label: "office", url: "office/", target: "office" },
                { label: "kitchen", url: "kitchen/", target: "kitchen" }
            ],
            reel: {
                colors: {
                    office: "#3d68a8",
                    kitchen: "#b83b14"
                }
            }
        };

        if (config.name) {
            document.title = config.name;
        }

        // Render navigation links dynamically from configuration
        const navContainer = document.getElementById("gateway-nav");
        const linksContainer = document.getElementById("gateway-links");
        const secondaryLinksContainer = document.getElementById("gateway-secondary-links");
        if (linksContainer && config.links && config.links.length > 0) {
            linksContainer.innerHTML = config.links.map((link, index) => {
                const isKitchen = link.url.includes("kitchen");
                const extraClass = isKitchen ? "gateway-link-kitchen" : "gateway-link-office";
                const targetKey = link.target || (isKitchen ? "kitchen" : "office");
                const linkHtml = `<a href="${link.url}" class="gateway-link ${extraClass}" data-reel="${targetKey}">${link.label}</a>`;
                return index < config.links.length - 1
                    ? `${linkHtml}<span class="gateway-divider" aria-hidden="true">|</span>`
                    : linkHtml;
            }).join("");
        }
        if (secondaryLinksContainer && config.secondaryLinks && config.secondaryLinks.length > 0) {
            secondaryLinksContainer.innerHTML = config.secondaryLinks.map(link => {
                const targetKey = link.target || "runner";
                return `<a href="${link.url}" class="gateway-link gateway-link-secondary gateway-link-${targetKey}" data-reel="${targetKey}">${link.label}</a>`;
            }).join("");
        }

        // =====================================================================
        // Circular Infinite Reel Controller & Easter Egg Scroller
        // =====================================================================
        const reelEl = document.getElementById("gateway-reel");
        const trackEl = document.getElementById("reel-track");
        const anchorEl = document.querySelector(".reel-baseline-anchor");

        const items = (config.reel && Array.isArray(config.reel.items)) ? config.reel.items : [];
        const itemColors = {};
        items.forEach(it => {
            if (it.id && it.color) itemColors[it.id] = it.color;
        });
        const kitchenColor = itemColors.cook || (config.reel && config.reel.colors && config.reel.colors.kitchen) || "#b83b14";
        const officeColor = itemColors.scientist || (config.reel && config.reel.colors && config.reel.colors.office) || "#3d68a8";
        const runnerColor = itemColors.runner || "#15803d";
        document.documentElement.style.setProperty("--gateway-kitchen-color", kitchenColor);
        document.documentElement.style.setProperty("--gateway-office-color", officeColor);
        document.documentElement.style.setProperty("--gateway-runner-color", runnerColor);

        const N = items.length;
        const runnerIndex = items.findIndex(it => it.id === "runner" || it.target === "runner");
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
        const transitionMode = (config.reel && config.reel.transitionMode) || "barrel";
        const isSmokeMode = transitionMode === "smoke" && N > 0;
        const smokeCfg = Object.assign({
            poofDuration: 820,
            puffCount: 36,
            displacementScale: 42,
            colors: ["#1e293b", "#4b5563", "#3d68a8", "#b83b14"],
            stateColors: {
                office: ["#18181b", "#1e293b", "#3d68a8", "#4b5563"],
                kitchen: ["#292524", "#721817", "#b83b14", "#c55c00"],
                runner: ["#18181b", "#1e293b", "#15803d", "#4b5563"]
            },
            exitSmoke: true,
            exitFadeDuration: 180,
            exitPuffScale: 1.0,
            exitFooterSmoke: true
        }, (config.reel && config.reel.smoke) || {});
        const exitFadeDurationMs = (typeof smokeCfg.exitFadeDuration === "number" && smokeCfg.exitFadeDuration >= 0)
            ? smokeCfg.exitFadeDuration
            : 180;
        document.documentElement.style.setProperty("--smoke-exit-duration", `${exitFadeDurationMs}ms`);

        const prefersReducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        if (isSmokeMode && reelEl) {
            reelEl.classList.add("is-smoke-mode");
        }

        // Build 3 sets of items for barrel mode, or single active Bamf stage for smoke mode
        let trackHtml = "";
        if (!isSmokeMode) {
            for (let c = 0; c < 3; c++) {
                items.forEach((item, idx) => {
                    const isMiddleCycle = (c === 1);
                    const originalIdAttr = isMiddleCycle ? ` id="reel-item-${item.id}"` : "";
                    trackHtml += `<span class="reel-item reel-${item.id}"${originalIdAttr} data-item-id="${item.id}" data-cycle="${c}" data-index="${idx}">${item.label}</span>`;
                });
            }
        }
        if (trackEl) {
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

        // Tight single-row barrel: viewport height is 1 * H, center is 0.5 * H.
        // Item index K has center (K + 0.5) * H, so T = K * H centers item K.
        function getTargetOffset(state) {
            const H = getItemHeight();
            if (state === "kitchen") {
                const idx = (cookIndex >= 0 ? cookIndex : 1);
                return (N + idx) * H;
            } else if (state === "office") {
                const idx = (scientistIndex >= 0 ? scientistIndex : 2);
                return (N + idx) * H;
            } else if (state === "runner") {
                const idx = (runnerIndex >= 0 ? runnerIndex : 0);
                return (N + idx) * H;
            } else {
                return (N + activeIndex) * H;
            }
        }

        // Preview query param for headless verification (?state=office, ?state=kitchen, ?state=runner, ?state=resting, ?item=cyclist, etc.)
        const urlParams = new URLSearchParams(window.location.search);
        const previewState = urlParams.get("state");
        const previewItem = urlParams.get("item");

        function pickRandomLandingIndex() {
            if (N <= 1) return 0;
            let lastIdx = -1;
            try {
                const raw = window.sessionStorage && window.sessionStorage.getItem("gateway_last_reel_idx");
                if (raw !== null) lastIdx = parseInt(raw, 10);
            } catch (_) {}
            let nextIdx = Math.floor(Math.random() * N);
            if (nextIdx === lastIdx) {
                nextIdx = (nextIdx + 1 + Math.floor(Math.random() * (N - 1))) % N;
            }
            try {
                if (window.sessionStorage) window.sessionStorage.setItem("gateway_last_reel_idx", String(nextIdx));
            } catch (_) {}
            return nextIdx;
        }

        let activeIndex = (!previewState && !previewItem)
            ? pickRandomLandingIndex()
            : (scientistIndex >= 0 ? scientistIndex : 0);
        let currentState = "resting";
        if (previewState === "office" || previewState === "kitchen" || previewState === "runner" || previewState === "resting") {
            currentState = previewState;
            if (previewState === "kitchen" && cookIndex >= 0) activeIndex = cookIndex;
            if (previewState === "office" && scientistIndex >= 0) activeIndex = scientistIndex;
            if (previewState === "runner" && runnerIndex >= 0) activeIndex = runnerIndex;
        }

        let currentT = getTargetOffset(currentState);
        const cardEl = document.querySelector(".gateway-card");
        if (cardEl) {
            cardEl.setAttribute("data-state", currentState);
        }

        if (previewItem) {
            const itemIdx = items.findIndex(it => it.id === previewItem);
            if (itemIdx >= 0) {
                activeIndex = itemIdx;
                currentT = (N + itemIdx) * getItemHeight();
                currentState = "scrolling";
            }
        }

        if (reelEl) {
            reelEl.setAttribute("data-state", currentState);
        }

        let leaveTimer = null;
        let animRafId = null;
        let activeReelEngine = null;
        let momentumRafId = null;
        let autoplayTimer = null;
        let isLinkHovered = false;

        // =====================================================================
        // Nightcrawler ("Bamf") Smoke Poof Engine (SVG Turbulence + Canvas 2D)
        // =====================================================================
        let bamfCanvas = null;
        let bamfCtx = null;
        let bamfPuffs = [];
        let bamfLoopId = null;
        let bamfPhraseEl = null;
        let bamfAnimId = null;
        let bamfSpritesByKey = {};
        let bamfWheelLockUntil = 0;
        const bamfDispEl = document.getElementById("bamf-disp-map");
        const bamfTurbEl = document.getElementById("bamf-turb");

        function hexToRgb(hex) {
            const clean = String(hex || "#1e293b").replace("#", "");
            const full = clean.length === 3 ? clean.split("").map(c => c + c).join("") : clean;
            const num = parseInt(full.slice(0, 6), 16);
            if (Number.isNaN(num)) return { r: 30, g: 41, b: 59 };
            return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
        }

        function buildBamfSprites(stateKey = "resting") {
            const key = (smokeCfg.stateColors && smokeCfg.stateColors[stateKey]) ? stateKey : "resting";
            if (bamfSpritesByKey[key]) return bamfSpritesByKey[key];
            const palette = (key !== "resting" && smokeCfg.stateColors && Array.isArray(smokeCfg.stateColors[key]))
                ? smokeCfg.stateColors[key]
                : (Array.isArray(smokeCfg.colors) && smokeCfg.colors.length > 0
                    ? smokeCfg.colors
                    : ["#1e293b", "#4b5563", "#3d68a8", "#b83b14"]);
            bamfSpritesByKey[key] = palette.map((hex, pIdx) => {
                const { r, g, b } = hexToRgb(hex);
                const size = 128;
                const c = document.createElement("canvas");
                c.width = size;
                c.height = size;
                const ctx = c.getContext("2d");

                // Asymmetric curling wisp cluster (elongated multi-lobe smoke plume, not round dots)
                const count = 11;
                for (let k = 0; k < count; k++) {
                    const a = (k / count) * Math.PI * 2 + pIdx * 0.7;
                    const dist = k === 0 ? 0 : (10 + (k % 3) * 11);
                    const lx = 64 + Math.cos(a) * dist * 1.18;
                    const ly = 64 + Math.sin(a) * dist * 0.72;
                    const rad = k === 0 ? 34 : (16 + ((k * 7) % 18));
                    const alpha = k === 0 ? 0.34 : (0.14 + ((k % 4) * 0.045));
                    const grad = ctx.createRadialGradient(lx, ly, 1, lx, ly, rad);
                    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha})`);
                    grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${(alpha * 0.42).toFixed(3)})`);
                    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
                    ctx.fillStyle = grad;
                    ctx.beginPath();
                    ctx.arc(lx, ly, rad, 0, Math.PI * 2);
                    ctx.fill();
                }

                // Subtle crisp curling tendril arc inside each puff for Nightcrawler comic-smoke texture
                ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.16)`;
                ctx.lineWidth = 2.4;
                ctx.lineCap = "round";
                ctx.beginPath();
                ctx.moveTo(30, 74);
                ctx.bezierCurveTo(46, 44, 78, 42, 98, 66);
                ctx.stroke();

                return c;
            });
            return bamfSpritesByKey[key];
        }

        function ensureBamfStage() {
            if (!isSmokeMode || !reelEl || !trackEl) return;
            const viewportEl = document.getElementById("reel-viewport");
            if (!bamfCanvas && viewportEl) {
                bamfCanvas = document.createElement("canvas");
                bamfCanvas.className = "bamf-canvas";
                bamfCanvas.setAttribute("aria-hidden", "true");
                viewportEl.appendChild(bamfCanvas);
                bamfCtx = bamfCanvas.getContext("2d");
            }
            if (!bamfPhraseEl) {
                bamfPhraseEl = document.createElement("span");
                bamfPhraseEl.className = "bamf-phrase";
                trackEl.appendChild(bamfPhraseEl);
            }
            syncBamfCanvasSize();
        }

        function syncBamfCanvasSize() {
            if (!bamfCanvas || !bamfCtx) return;
            const viewportEl = document.getElementById("reel-viewport");
            if (!viewportEl) return;
            const r = viewportEl.getBoundingClientRect();
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            const w = Math.max(1, Math.round(r.width));
            const h = Math.max(1, Math.round(r.height));
            if (bamfCanvas.width !== w * dpr || bamfCanvas.height !== h * dpr) {
                bamfCanvas.width = w * dpr;
                bamfCanvas.height = h * dpr;
                bamfCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
            }
        }

        function getPhraseColorForItem(item, state) {
            if (!item) return "var(--text-title, #1e293b)";
            if (item.id === "cook" && state === "kitchen") return kitchenColor;
            if (item.id === "scientist" && state === "office") return officeColor;
            if (item.id === "runner" && state === "runner") return runnerColor;
            return "var(--text-title, #1e293b)";
        }

        function applyStaticSmokeItem(index, state) {
            if (!bamfPhraseEl || !items[index]) return;
            const item = items[index];
            bamfPhraseEl.textContent = item.label;
            bamfPhraseEl.setAttribute("data-item-id", item.id);
            bamfPhraseEl.id = `reel-item-${item.id}`;
            bamfPhraseEl.style.color = getPhraseColorForItem(item, state);
            bamfPhraseEl.style.opacity = "1";
            bamfPhraseEl.style.filter = "none";
            bamfPhraseEl.style.transform = "scale(1)";
            if (bamfDispEl) bamfDispEl.setAttribute("scale", "0");
        }

        function spawnBamfPuffs(count, burstSpeed = 1.0, stateKey = "resting") {
            if (!bamfCanvas) return;
            syncBamfCanvasSize();
            const sprites = buildBamfSprites(stateKey);
            const viewportEl = document.getElementById("reel-viewport");
            const vRect = viewportEl.getBoundingClientRect();
            const pRect = bamfPhraseEl ? bamfPhraseEl.getBoundingClientRect() : vRect;

            // Measure actual text span inside bamfPhraseEl so puffs hug the word tightly
            let spanW = Math.min(vRect.width * 0.72, 260);
            if (bamfPhraseEl && bamfPhraseEl.firstChild) {
                const rng = document.createRange();
                rng.selectNodeContents(bamfPhraseEl);
                const tr = rng.getBoundingClientRect();
                if (tr.width > 10) spanW = tr.width;
            }
            const cx = (pRect.left - vRect.left) + (pRect.width * 0.5);
            const cy = (pRect.top - vRect.top) + (pRect.height * 0.5);

            for (let i = 0; i < count; i++) {
                const u = (Math.random() - 0.5) * spanW * 1.06;
                const v = (Math.random() - 0.5) * 26;
                const angle = Math.atan2(v, u * 0.45) + (Math.random() - 0.5) * 0.9;
                const speed = (0.35 + Math.random() * 1.35) * burstSpeed;
                const isCore = i < count * 0.35;
                bamfPuffs.push({
                    x: cx + u,
                    y: cy + v,
                    vx: Math.cos(angle) * speed * (isCore ? 0.55 : 1.15),
                    vy: (Math.sin(angle) * speed * 0.45) - (0.35 + Math.random() * 0.65),
                    size: isCore ? (42 + Math.random() * 34) : (26 + Math.random() * 34),
                    grow: isCore ? 0.55 : 0.42,
                    rot: Math.random() * Math.PI * 2,
                    vRot: (Math.random() - 0.5) * 0.035,
                    life: 0,
                    maxLife: isCore ? (36 + Math.random() * 20) : (42 + Math.random() * 26),
                    alphaPeak: isCore ? (0.48 + Math.random() * 0.22) : (0.30 + Math.random() * 0.22),
                    curlPhase: Math.random() * Math.PI * 2,
                    curlFreq: 0.09 + Math.random() * 0.07,
                    sprite: sprites[Math.floor(Math.random() * sprites.length)]
                });
            }
            startBamfCanvasLoop();
        }

        function startBamfCanvasLoop() {
            if (bamfLoopId || !bamfCtx || !bamfCanvas) return;
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            const tick = () => {
                const w = bamfCanvas.width / dpr;
                const h = bamfCanvas.height / dpr;
                bamfCtx.clearRect(0, 0, w, h);

                for (let i = bamfPuffs.length - 1; i >= 0; i--) {
                    const p = bamfPuffs[i];
                    p.life++;
                    if (p.life >= p.maxLife) {
                        bamfPuffs.splice(i, 1);
                        continue;
                    }
                    const t = p.life / p.maxLife;
                    // Fast Bamf pop-in (first 16%), smooth exponential fade-out
                    const alpha = t < 0.16
                        ? (t / 0.16) * p.alphaPeak
                        : p.alphaPeak * Math.pow(1 - (t - 0.16) / 0.84, 1.55);

                    p.vx *= 0.96;
                    p.vy = p.vy * 0.97 - 0.015;
                    p.x += p.vx + Math.sin(p.curlPhase + p.life * p.curlFreq) * 0.42;
                    p.y += p.vy;
                    p.rot += p.vRot;
                    p.size += p.grow * (1 - t * 0.55);

                    bamfCtx.save();
                    bamfCtx.globalAlpha = Math.max(0, alpha);
                    bamfCtx.translate(p.x, p.y);
                    bamfCtx.rotate(p.rot);
                    bamfCtx.drawImage(p.sprite, -p.size * 0.5, -p.size * 0.5, p.size, p.size);
                    bamfCtx.restore();
                }

                if (bamfPuffs.length > 0) {
                    bamfLoopId = requestAnimationFrame(tick);
                } else {
                    bamfLoopId = null;
                    bamfCtx.clearRect(0, 0, w, h);
                }
            };
            bamfLoopId = requestAnimationFrame(tick);
        }

        let exitBamfLoopId = null;
        function cancelExitBamf() {
            if (exitBamfLoopId) {
                cancelAnimationFrame(exitBamfLoopId);
                exitBamfLoopId = null;
            }
        }

        function spawnExitBamf(portal, stateKey, elements) {
            cancelExitBamf();
            if (!portal || !elements || elements.length === 0 || prefersReducedMotion) return;
            const exitCanvas = document.createElement("canvas");
            exitCanvas.className = "bamf-exit-canvas";
            exitCanvas.setAttribute("aria-hidden", "true");
            portal.insertBefore(exitCanvas, portal.firstChild);

            const ctx = exitCanvas.getContext("2d");
            if (!ctx) return;

            const dpr = Math.min(2, window.devicePixelRatio || 1);
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            exitCanvas.width = vw * dpr;
            exitCanvas.height = vh * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            const sprites = buildBamfSprites(stateKey);
            const puffs = [];

            elements.forEach((el) => {
                if (!el) return;
                const r = el.getBoundingClientRect();
                if (r.width <= 0 || r.height <= 0) return;

                // Measure exact text bounds when possible so smoke hugs the letters
                let box = r;
                try {
                    const rng = document.createRange();
                    rng.selectNodeContents(el);
                    const tr = rng.getBoundingClientRect();
                    if (tr.width > 0 && tr.height > 0) box = tr;
                } catch (_) {}

                const isFooter = el.classList && el.classList.contains("gateway-footer");
                const isLarge = box.height > 36;
                const puffMult = (typeof smokeCfg.exitPuffScale === "number" && smokeCfg.exitPuffScale >= 0)
                    ? smokeCfg.exitPuffScale
                    : 1;
                const count = Math.round((isFooter ? 18 : (isLarge ? 32 : 14)) * puffMult);
                if (count <= 0) return;
                const baseSize = isLarge ? 38 : (isFooter ? 18 : 22);

                for (let i = 0; i < count; i++) {
                    const cx = box.left + Math.random() * box.width;
                    const cy = box.top + Math.random() * box.height;
                    const angle = Math.atan2(cy - (box.top + box.height * 0.5), cx - (box.left + box.width * 0.5)) + (Math.random() - 0.5) * 0.8;
                    const speed = (0.30 + Math.random() * 1.15) * (isLarge ? 1.0 : 0.75);
                    puffs.push({
                        x: cx,
                        y: cy,
                        vx: Math.cos(angle) * speed,
                        vy: (Math.sin(angle) * speed * 0.5) - (0.30 + Math.random() * 0.55),
                        size: baseSize + Math.random() * (baseSize * 0.75),
                        grow: isLarge ? 0.52 : 0.34,
                        rot: Math.random() * Math.PI * 2,
                        vRot: (Math.random() - 0.5) * 0.035,
                        life: 0,
                        maxLife: 34 + Math.random() * 22,
                        alphaPeak: isFooter ? (0.20 + Math.random() * 0.14) : (0.32 + Math.random() * 0.22),
                        curlPhase: Math.random() * Math.PI * 2,
                        curlFreq: 0.09 + Math.random() * 0.07,
                        sprite: sprites[Math.floor(Math.random() * sprites.length)]
                    });
                }
            });

            const tick = () => {
                ctx.clearRect(0, 0, vw, vh);
                for (let i = puffs.length - 1; i >= 0; i--) {
                    const p = puffs[i];
                    p.life++;
                    if (p.life >= p.maxLife) {
                        puffs.splice(i, 1);
                        continue;
                    }
                    const t = p.life / p.maxLife;
                    const alpha = t < 0.16
                        ? (t / 0.16) * p.alphaPeak
                        : p.alphaPeak * Math.pow(1 - (t - 0.16) / 0.84, 1.55);

                    p.vx *= 0.96;
                    p.vy = p.vy * 0.97 - 0.014;
                    p.x += p.vx + Math.sin(p.curlPhase + p.life * p.curlFreq) * 0.38;
                    p.y += p.vy;
                    p.rot += p.vRot;
                    p.size += p.grow * (1 - t * 0.55);

                    ctx.save();
                    ctx.globalAlpha = Math.max(0, alpha);
                    ctx.translate(p.x, p.y);
                    ctx.rotate(p.rot);
                    ctx.drawImage(p.sprite, -p.size * 0.5, -p.size * 0.5, p.size, p.size);
                    ctx.restore();
                }

                if (puffs.length > 0 && exitCanvas.isConnected) {
                    exitBamfLoopId = requestAnimationFrame(tick);
                } else {
                    exitBamfLoopId = null;
                    ctx.clearRect(0, 0, vw, vh);
                }
            };

            exitBamfLoopId = requestAnimationFrame(tick);
        }

        function poofToIndex(targetIdx, targetState, durationOverride = null, onComplete = null) {
            ensureBamfStage();
            if (!bamfPhraseEl || !items[targetIdx]) {
                if (onComplete) onComplete();
                return;
            }
            if (bamfAnimId) {
                cancelAnimationFrame(bamfAnimId);
                bamfAnimId = null;
            }

            const curId = bamfPhraseEl.getAttribute("data-item-id");
            const nextItem = items[targetIdx];
            if (curId === nextItem.id) {
                bamfPhraseEl.style.color = getPhraseColorForItem(nextItem, targetState);
                if (onComplete) onComplete();
                return;
            }

            activeIndex = targetIdx;
            if (prefersReducedMotion) {
                applyStaticSmokeItem(targetIdx, targetState);
                if (onComplete) onComplete();
                return;
            }

            const rawDuration = (typeof durationOverride === "number")
                ? durationOverride
                : (typeof smokeCfg.poofDuration === "number" ? smokeCfg.poofDuration : 320);
            if (rawDuration <= 0) {
                applyStaticSmokeItem(targetIdx, targetState);
                if (onComplete) onComplete();
                return;
            }
            const totalMs = rawDuration;
            const maxDisp = typeof smokeCfg.displacementScale === "number" ? smokeCfg.displacementScale : 42;
            const puffCount = typeof smokeCfg.puffCount === "number" ? smokeCfg.puffCount : 36;
            const outEnd = 0.34;
            const inStart = 0.28;
            const inEnd = 0.78;
            let swapped = false;
            let trailingBurst = false;

            if (bamfTurbEl) {
                bamfTurbEl.setAttribute("seed", String(1 + Math.floor(Math.random() * 99)));
            }
            // Initial Bamf pop right as the old title starts imploding
            spawnBamfPuffs(Math.round(puffCount * 0.78), 1.05, targetState);

            const startTime = performance.now();
            const step = (now) => {
                const p = Math.min(1, (now - startTime) / totalMs);

                if (p < outEnd) {
                    const k = p / outEnd;
                    const easeIn = k * k;
                    const disp = maxDisp * easeIn;
                    const blur = 6.5 * easeIn;
                    const scale = 1 - (0.09 * easeIn);
                    bamfPhraseEl.style.opacity = String(Math.max(0, 1 - easeIn * 1.15));
                    bamfPhraseEl.style.transform = `scale(${scale.toFixed(3)})`;
                    if (bamfDispEl) bamfDispEl.setAttribute("scale", disp.toFixed(1));
                    bamfPhraseEl.style.filter = maxDisp > 0
                        ? `url(#bamf-smoke-filter) blur(${blur.toFixed(2)}px)`
                        : `blur(${blur.toFixed(2)}px)`;
                } else if (!swapped) {
                    swapped = true;
                    bamfPhraseEl.textContent = nextItem.label;
                    bamfPhraseEl.setAttribute("data-item-id", nextItem.id);
                    bamfPhraseEl.id = `reel-item-${nextItem.id}`;
                    bamfPhraseEl.style.color = getPhraseColorForItem(nextItem, targetState);
                }

                if (p >= inStart && p < inEnd) {
                    if (!trailingBurst && p >= 0.36) {
                        trailingBurst = true;
                        spawnBamfPuffs(Math.max(6, Math.round(puffCount * 0.28)), 0.55, targetState);
                    }
                    const k = (p - inStart) / (inEnd - inStart);
                    const easeOut = 1 - Math.pow(1 - k, 3);
                    const rem = 1 - easeOut;
                    const disp = maxDisp * 0.78 * rem;
                    const blur = 6.0 * rem;
                    const scale = 1 + (0.05 * rem);
                    bamfPhraseEl.style.opacity = String(Math.min(1, easeOut * 1.12));
                    bamfPhraseEl.style.transform = `scale(${scale.toFixed(3)})`;
                    if (bamfDispEl) bamfDispEl.setAttribute("scale", disp.toFixed(1));
                    bamfPhraseEl.style.filter = maxDisp > 0
                        ? `url(#bamf-smoke-filter) blur(${blur.toFixed(2)}px)`
                        : `blur(${blur.toFixed(2)}px)`;
                } else if (p >= inEnd) {
                    applyStaticSmokeItem(targetIdx, targetState);
                }

                if (p < 1) {
                    bamfAnimId = requestAnimationFrame(step);
                } else {
                    bamfAnimId = null;
                    applyStaticSmokeItem(targetIdx, targetState);
                    if (onComplete) onComplete();
                }
            };

            bamfAnimId = requestAnimationFrame(step);
        }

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
                activeIndex = (activeIndex + 1) % N;
                currentState = "resting";
                if (reelEl) reelEl.setAttribute("data-state", "resting");
                if (cardEl) cardEl.setAttribute("data-state", "resting");
                if (isSmokeMode) {
                    poofToIndex(activeIndex, "resting");
                    return;
                }
                const H = getItemHeight();
                // Advance forward by exactly one slot with cylindrical bounce
                const nextT = Math.round(currentT / H) * H + H;
                animateTo(nextT, turnDurationMs, null, true, false);
            }, autoplayIntervalMs);
        }

        function renderTrack() {
            if (isSmokeMode || !trackEl) return;
            const H = getItemHeight();
            const C = N * H;

            // Circular wrap currentT into Copy 1 range [0.5 * C, 1.5 * C)
            while (currentT < 0.5 * C) currentT += C;
            while (currentT >= 1.5 * C) currentT -= C;

            trackEl.style.transform = `translate3d(0, ${-currentT}px, 0)`;

            const viewportCenterY = 0.5 * H;
            const children = trackEl.children;
            const totalChildren = children.length;

            for (let i = 0; i < totalChildren; i++) {
                const el = children[i];
                const itemCenterY = (i + 0.5) * H;
                const screenDist = itemCenterY - currentT - viewportCenterY;
                const d = screenDist / H; // signed slot offset from center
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
                    } else if (absD < 0.35 && itemId === "runner" && currentState === "runner") {
                        el.style.color = runnerColor;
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

        // Back-out spring easing for subtle mechanical barrel detent bounce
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
            if (shortestPath) {
                const delta = ((targetT - currentT) % C + C * 1.5) % C - 0.5 * C;
                endT = currentT + delta;
            }
            const startT = currentT;

            // Use Matter.js spring-detent physics for lively mechanical bounce on landing
            if (withBounce && !prefersReducedMotion && typeof Matter !== "undefined" && Math.abs(endT - startT) > 0.5) {
                const { Engine, World, Bodies, Body, Events } = Matter;
                const engine = Engine.create({
                    gravity: { x: 0, y: 0, scale: 0 },
                    positionIterations: 2,
                    velocityIterations: 2
                });
                activeReelEngine = engine;
                const reelBody = Bodies.circle(0, startT, 8, {
                    frictionAir: 0.115,
                    mass: 1
                });
                World.add(engine.world, [reelBody]);

                const springK = 0.0036;
                Events.on(engine, "beforeUpdate", () => {
                    const dy = endT - reelBody.position.y;
                    Body.setVelocity(reelBody, {
                        x: 0,
                        y: reelBody.velocity.y + dy * springK
                    });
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

                    const distLeft = Math.abs(currentT - endT);
                    const vel = Math.abs(reelBody.velocity.y);
                    const settled = elapsed > 280 && distLeft < 0.25 && vel < 0.05;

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
                const elapsed = now - startTime;
                const progress = Math.min(1, elapsed / duration);
                const t = easeOutBack(progress, overshoot);
                currentT = startT + (endT - startT) * t;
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

            if (reelEl) {
                reelEl.setAttribute("data-state", newState);
            }
            if (cardEl) {
                cardEl.setAttribute("data-state", newState);
            }

            if (isSmokeMode) {
                if (newState === "office" || newState === "kitchen" || newState === "runner") {
                    const targetIdx = newState === "kitchen"
                        ? (cookIndex >= 0 ? cookIndex : 1)
                        : newState === "runner"
                            ? (runnerIndex >= 0 ? runnerIndex : 0)
                            : (scientistIndex >= 0 ? scientistIndex : 2);
                    poofToIndex(targetIdx, newState, durationOverride, onComplete);
                } else {
                    if (bamfPhraseEl && items[activeIndex]) {
                        bamfPhraseEl.style.color = getPhraseColorForItem(items[activeIndex], newState);
                    }
                    if (onComplete) onComplete();
                }
                return;
            }

            if (newState === "office" || newState === "kitchen" || newState === "runner") {
                const targetT = getTargetOffset(newState);
                const H = getItemHeight();
                const C = N * H;
                const delta = C > 0
                    ? ((targetT - currentT) % C + C * 1.5) % C - 0.5 * C
                    : 0;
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

        // Expose globally for tests and inspectability
        window.setReelState = setReelState;

        // =====================================================================
        // Free-Scroll & Magnetic Snap Physics (Vertical Cylindrical Barrel)
        // =====================================================================
        let velocity = 0;
        let isDragging = false;
        let touchStartY = 0;
        let lastTouchY = 0;
        let lastTouchTime = 0;

        function snapToNearest() {
            const H = getItemHeight();
            const nearestSlot = Math.round(currentT / H);
            activeIndex = ((nearestSlot % N) + N) % N;
            animateTo(nearestSlot * H, 320, () => {
                startAutoplay();
            }, true, false);
        }

        const wheelSensitivity = (config.reel && typeof config.reel.wheelSensitivity === "number")
            ? config.reel.wheelSensitivity
            : 0.35;
        const friction = (config.reel && typeof config.reel.friction === "number")
            ? config.reel.friction
            : 0.92;

        function startMomentum() {
            cancelMomentum();
            cancelAnimation();

            function physicsStep() {
                currentT += velocity;
                velocity *= friction;
                renderTrack();

                if (Math.abs(velocity) > 0.35) {
                    momentumRafId = requestAnimationFrame(physicsStep);
                } else {
                    momentumRafId = null;
                    snapToNearest();
                }
            }

            momentumRafId = requestAnimationFrame(physicsStep);
        }

        if (reelEl) {
            function poofByStep(dir) {
                if (N <= 1) return;
                stopAutoplay();
                const nextIdx = ((activeIndex + dir) % N + N) % N;
                currentState = "resting";
                reelEl.setAttribute("data-state", "resting");
                if (cardEl) cardEl.setAttribute("data-state", "resting");
                poofToIndex(nextIdx, "resting", 620, startAutoplay);
            }

            // Click listener (Smoke mode: poof to next descriptor)
            reelEl.addEventListener("click", () => {
                if (isNavigating || !isSmokeMode) return;
                poofByStep(1);
            });

            // Wheel / Trackpad listener
            reelEl.addEventListener("wheel", (e) => {
                if (isNavigating) return;
                e.preventDefault();
                if (isSmokeMode) {
                    const now = performance.now();
                    if (now < bamfWheelLockUntil || Math.abs(e.deltaY) < 4) return;
                    bamfWheelLockUntil = now + 480;
                    poofByStep(e.deltaY > 0 ? 1 : -1);
                    return;
                }
                stopAutoplay();
                cancelAnimation();
                cancelMomentum();
                currentState = "scrolling";
                reelEl.setAttribute("data-state", "scrolling");
                if (cardEl) cardEl.setAttribute("data-state", "scrolling");

                velocity += e.deltaY * wheelSensitivity;
                const maxVel = getItemHeight() * 1.4;
                if (velocity > maxVel) velocity = maxVel;
                if (velocity < -maxVel) velocity = -maxVel;

                startMomentum();
            }, { passive: false });

            // Touch listeners (Mobile vertical swipe)
            reelEl.addEventListener("touchstart", (e) => {
                if (isNavigating || isSmokeMode || e.touches.length !== 1) return;
                stopAutoplay();
                cancelAnimation();
                cancelMomentum();
                currentState = "scrolling";
                reelEl.setAttribute("data-state", "scrolling");
                if (cardEl) cardEl.setAttribute("data-state", "scrolling");

                touchStartY = e.touches[0].clientY;
                lastTouchY = touchStartY;
                lastTouchTime = performance.now();
                isDragging = true;
                velocity = 0;
            }, { passive: true });

            reelEl.addEventListener("touchmove", (e) => {
                if (!isDragging || e.touches.length !== 1) return;
                const touchY = e.touches[0].clientY;
                const deltaY = lastTouchY - touchY;
                const now = performance.now();
                const dt = Math.max(1, now - lastTouchTime);
                velocity = (deltaY / dt) * 16;
                lastTouchY = touchY;
                lastTouchTime = now;

                currentT += deltaY;
                renderTrack();
            }, { passive: true });

            reelEl.addEventListener("touchend", () => {
                if (!isDragging) return;
                isDragging = false;
                startMomentum();
            });

            reelEl.addEventListener("touchcancel", () => {
                if (!isDragging) return;
                isDragging = false;
                startMomentum();
            });

            // Mouse drag listeners (Desktop vertical drag)
            reelEl.addEventListener("mousedown", (e) => {
                if (isNavigating || isSmokeMode || e.button !== 0) return;
                stopAutoplay();
                cancelAnimation();
                cancelMomentum();
                currentState = "scrolling";
                reelEl.setAttribute("data-state", "scrolling");
                if (cardEl) cardEl.setAttribute("data-state", "scrolling");

                touchStartY = e.clientY;
                lastTouchY = touchStartY;
                lastTouchTime = performance.now();
                isDragging = true;
                velocity = 0;
                reelEl.classList.add("is-dragging");
            });

            window.addEventListener("mousemove", (e) => {
                if (!isDragging) return;
                const touchY = e.clientY;
                const deltaY = lastTouchY - touchY;
                const now = performance.now();
                const dt = Math.max(1, now - lastTouchTime);
                velocity = (deltaY / dt) * 16;
                lastTouchY = touchY;
                lastTouchTime = now;

                currentT += deltaY;
                renderTrack();
            });

            window.addEventListener("mouseup", () => {
                if (!isDragging) return;
                isDragging = false;
                reelEl.classList.remove("is-dragging");
                startMomentum();
            });
        }

        function startIntroRoll() {
            if (isSmokeMode) {
                ensureBamfStage();
                applyStaticSmokeItem(activeIndex, currentState);
                startAutoplay();
                return;
            }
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
            if (isSmokeMode) {
                ensureBamfStage();
                applyStaticSmokeItem(activeIndex, currentState);
                return;
            }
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

        // Initial render & start descriptor cadence
        measureItemHeight();
        startIntroRoll();

        // Wire click listeners: provide choreographed transition (revolver roll -> hold highlight -> smooth exit fade -> navigation)
        let isNavigating = false;
        let navTimers = [];
        // Total time before changing pages (default 900ms). Can also be set via config.navigationDelay in config.js
        const NAVIGATION_DELAY_MS = (config.navigationDelay && typeof config.navigationDelay === "number")
            ? config.navigationDelay
            : 900;
        // Begins exit fade 350ms before navigation so the title stays highlighted on screen for the hold duration
        const EXIT_FADE_DELAY_MS = Math.max(200, NAVIGATION_DELAY_MS - 350);

        function scheduleNavTimer(fn, ms) {
            const id = setTimeout(fn, ms);
            navTimers.push(id);
            return id;
        }

        function clearNavTimers() {
            navTimers.forEach(clearTimeout);
            navTimers = [];
        }


        const transitions = (typeof window.GatewayTransitions !== "undefined")
            ? window.GatewayTransitions.create({
                portalConfig: config.portalTransition,
                prefersReducedMotion,
                previewMode: urlParams.get("mode")
            })
            : null;

        function handleSmokeIsolation({ portal, card, footer, targetKey }) {
            if (!(isSmokeMode && smokeCfg.exitSmoke !== false && !prefersReducedMotion)) {
                return false;
            }
            const staticEl = document.getElementById("gateway-static");
            const linkEls = linksContainer ? Array.from(linksContainer.children) : [];
            const secondaryEls = secondaryLinksContainer ? Array.from(secondaryLinksContainer.children) : [];
            const exitTargets = [staticEl, ...linkEls, ...secondaryEls];
            if (smokeCfg.exitFooterSmoke !== false && footer) {
                exitTargets.push(footer);
            }
            spawnExitBamf(portal, targetKey, exitTargets.filter(Boolean));
            if (card) card.classList.add("is-smoke-isolating");
            if (footer) {
                footer.classList.add(smokeCfg.exitFooterSmoke !== false ? "is-smoke-exiting" : "is-exiting");
            }
            return true;
        }

        const linkDelegateRoot = navContainer || linksContainer;
        if (linkDelegateRoot) {
            linkDelegateRoot.addEventListener("click", (event) => {
                const link = event.target.closest("a[data-reel]");
                if (!link) return;

                // Support keyboard modifiers (Cmd+Click, Ctrl+Click, Shift+Click) to open new tabs natively
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
                    return;
                }

                event.preventDefault();
                if (isNavigating) return;
                isNavigating = true;

                const targetKey = link.getAttribute("data-reel");
                const targetHref = link.getAttribute("href");

                // Add active class for immediate tactile feedback
                document.querySelectorAll(".gateway-link").forEach(l => l.classList.remove("is-selected"));
                link.classList.add("is-selected");

                if (transitions && transitions.isEnabledFor(targetKey)) {
                    stopAutoplay();
                    transitions.run({
                        targetKey,
                        targetHref,
                        items,
                        kitchenColor,
                        officeColor,
                        runnerColor,
                        reelEl,
                        trackEl,
                        setReelState,
                        getActiveItem: () => (isSmokeMode && bamfPhraseEl) ? bamfPhraseEl : null,
                        onIsolate: handleSmokeIsolation
                    });
                    return;
                }

                // 1. Immediately trigger the revolver to the target state
                setReelState(targetKey);

                // 2. Initiate graceful exit dissolve once the descriptor locks into position
                scheduleNavTimer(() => {
                    const card = document.querySelector(".gateway-card");
                    const footer = document.querySelector(".gateway-footer");
                    if (card) card.classList.add("is-exiting");
                    if (footer) footer.classList.add("is-exiting");
                }, EXIT_FADE_DELAY_MS);

                // 3. Navigate as exit transition completes
                scheduleNavTimer(() => {
                    window.location.href = targetHref;
                }, NAVIGATION_DELAY_MS);
            });

            // Wire hover listeners with a 100ms grace period on mouseleave to avoid flicker
            linkDelegateRoot.addEventListener("mouseover", (event) => {
                if (isNavigating) return;
                const link = event.target.closest("a[data-reel]");
                if (link) {
                    isLinkHovered = true;
                    const targetKey = link.getAttribute("data-reel");
                    setReelState(targetKey);
                }
            });

            linkDelegateRoot.addEventListener("mouseout", (event) => {
                if (isNavigating) return;
                const fromLink = event.target.closest("a[data-reel]");
                if (!fromLink) return;
                const toLink = event.relatedTarget && event.relatedTarget.closest
                    ? event.relatedTarget.closest("a[data-reel]")
                    : null;
                if (toLink === fromLink || toLink) return;
                isLinkHovered = false;
                clearLeaveTimer();
                leaveTimer = setTimeout(() => {
                    setReelState("resting");
                    if (!autoplayTimer) startAutoplay();
                }, 100);
            });

            // Mirror hover behavior for keyboard focus
            linkDelegateRoot.addEventListener("focusin", (event) => {
                if (isNavigating) return;
                const link = event.target.closest("a[data-reel]");
                if (link) {
                    isLinkHovered = true;
                    const targetKey = link.getAttribute("data-reel");
                    setReelState(targetKey);
                }
            });

            linkDelegateRoot.addEventListener("focusout", () => {
                if (isNavigating) return;
                clearLeaveTimer();
                leaveTimer = setTimeout(() => {
                    if (!linkDelegateRoot.contains(document.activeElement)) {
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
            cancelExitBamf();
            if (reelEl) reelEl.style.visibility = "";
            const dividerEl = document.querySelector(".gateway-divider-line");
            if (dividerEl) dividerEl.style.visibility = "";
            const card = document.querySelector(".gateway-card");
            const footer = document.querySelector(".gateway-footer");
            if (card) {
                card.classList.remove("is-exiting");
                card.classList.remove("is-isolating");
                card.classList.remove("is-smoke-isolating");
            }
            if (footer) {
                footer.classList.remove("is-exiting");
                footer.classList.remove("is-smoke-exiting");
            }
            document.querySelectorAll(".gateway-link").forEach(l => l.classList.remove("is-selected"));
            if (!previewState && !previewItem) {
                activeIndex = pickRandomLandingIndex();
                currentState = "resting";
                if (reelEl) reelEl.setAttribute("data-state", "resting");
                if (cardEl) cardEl.setAttribute("data-state", "resting");
                startIntroRoll();
            }
        }

        // Restore clean resting state on browser Back button (BFCache) or tab reactivate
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
