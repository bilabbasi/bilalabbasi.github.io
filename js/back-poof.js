/**
 * js/back-poof.js
 *
 * Adds a Nightcrawler-style Canvas 2D smoke poof when clicking the stealthy
 * back arrow on /office/ and /kitchen/, using GATEWAY_CONFIG.reel.smoke colors.
 */
(function () {
    function hexToRgb(hex) {
        const clean = String(hex || "#1e293b").replace("#", "");
        const full = clean.length === 3 ? clean.split("").map(c => c + c).join("") : clean;
        const num = parseInt(full.slice(0, 6), 16);
        if (Number.isNaN(num)) return { r: 30, g: 41, b: 59 };
        return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
    }

    function buildSprites(palette) {
        return palette.map((hex, pIdx) => {
            const { r, g, b } = hexToRgb(hex);
            const size = 96;
            const c = document.createElement("canvas");
            c.width = size;
            c.height = size;
            const ctx = c.getContext("2d");
            const count = 9;
            for (let k = 0; k < count; k++) {
                const a = (k / count) * Math.PI * 2 + pIdx * 0.7;
                const dist = k === 0 ? 0 : (8 + (k % 3) * 8);
                const lx = 48 + Math.cos(a) * dist * 1.15;
                const ly = 48 + Math.sin(a) * dist * 0.75;
                const rad = k === 0 ? 26 : (12 + ((k * 7) % 14));
                const alpha = k === 0 ? 0.36 : (0.14 + ((k % 4) * 0.045));
                const grad = ctx.createRadialGradient(lx, ly, 1, lx, ly, rad);
                grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha})`);
                grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${(alpha * 0.42).toFixed(3)})`);
                grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(lx, ly, rad, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.16)`;
            ctx.lineWidth = 2;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(24, 56);
            ctx.bezierCurveTo(36, 34, 58, 32, 74, 50);
            ctx.stroke();
            return c;
        });
    }

    function getPalette(spaceKey) {
        const cfg = (typeof GATEWAY_CONFIG !== "undefined" && GATEWAY_CONFIG.reel && GATEWAY_CONFIG.reel.smoke) || {};
        if (cfg.stateColors && Array.isArray(cfg.stateColors[spaceKey]) && cfg.stateColors[spaceKey].length > 0) {
            return cfg.stateColors[spaceKey];
        }
        return spaceKey === "kitchen"
            ? ["#292524", "#721817", "#b83b14", "#c55c00"]
            : ["#18181b", "#1e293b", "#3d68a8", "#4b5563"];
    }

    function initBackPoof() {
        const link = document.getElementById("office-back-link") || document.getElementById("kitchen-back-link") || document.querySelector(".stealth-back-link");
        if (!link) return;

        const homeHref = window.location.protocol === "file:" ? "../index.html" : "../";
        link.setAttribute("href", homeHref);

        const spaceKey = link.id.includes("kitchen") || window.location.pathname.includes("/kitchen") ? "kitchen" : "office";
        const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        let isLeaving = false;

        function resetLink() {
            isLeaving = false;
            link.style.opacity = "";
            link.style.filter = "";
            link.style.transform = "";
            link.style.transition = "";
            document.querySelectorAll(".back-poof-canvas").forEach(el => el.remove());
        }

        window.addEventListener("pageshow", resetLink);

        link.addEventListener("click", (event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            if (reducedMotion) return;
            event.preventDefault();
            if (isLeaving) return;
            isLeaving = true;

            const rect = link.getBoundingClientRect();
            const boxSize = 180;
            const canvas = document.createElement("canvas");
            canvas.className = "back-poof-canvas";
            canvas.setAttribute("aria-hidden", "true");
            const cx = rect.left + rect.width * 0.5;
            const cy = rect.top + rect.height * 0.5;
            canvas.style.cssText = `position:fixed;left:${Math.round(cx - boxSize / 2)}px;top:${Math.round(cy - boxSize / 2)}px;width:${boxSize}px;height:${boxSize}px;pointer-events:none;z-index:999;`;

            const dpr = Math.min(2, window.devicePixelRatio || 1);
            canvas.width = boxSize * dpr;
            canvas.height = boxSize * dpr;
            document.body.appendChild(canvas);

            const ctx = canvas.getContext("2d");
            if (!ctx) {
                window.location.href = homeHref;
                return;
            }
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            const sprites = buildSprites(getPalette(spaceKey));
            const puffs = [];
            const half = boxSize * 0.5;
            for (let i = 0; i < 24; i++) {
                const a = Math.random() * Math.PI * 2;
                const speed = 0.28 + Math.random() * 1.1;
                const isCore = i < 9;
                puffs.push({
                    x: half + (Math.random() - 0.5) * 20,
                    y: half + (Math.random() - 0.5) * 14,
                    vx: Math.cos(a) * speed * (isCore ? 0.6 : 1.1),
                    vy: (Math.sin(a) * speed * 0.65) - (0.25 + Math.random() * 0.45),
                    size: isCore ? (28 + Math.random() * 20) : (18 + Math.random() * 22),
                    grow: 0.48,
                    rot: Math.random() * Math.PI * 2,
                    vRot: (Math.random() - 0.5) * 0.04,
                    life: 0,
                    maxLife: 24 + Math.random() * 14,
                    alphaPeak: isCore ? 0.50 : 0.34,
                    curlPhase: Math.random() * Math.PI * 2,
                    curlFreq: 0.11 + Math.random() * 0.07,
                    sprite: sprites[Math.floor(Math.random() * sprites.length)]
                });
            }

            link.style.transition = "opacity 130ms ease-out, filter 130ms ease-out, transform 130ms ease-out";
            link.style.opacity = "0";
            link.style.filter = "blur(4px)";
            link.style.transform = "translateX(-6px) scale(0.82)";

            const start = performance.now();
            const navDelayMs = 260;

            function tick(now) {
                ctx.clearRect(0, 0, boxSize, boxSize);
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

                    p.vx *= 0.95;
                    p.vy = p.vy * 0.96 - 0.015;
                    p.x += p.vx + Math.sin(p.curlPhase + p.life * p.curlFreq) * 0.35;
                    p.y += p.vy;
                    p.rot += p.vRot;
                    p.size += p.grow * (1 - t * 0.5);

                    ctx.save();
                    ctx.globalAlpha = Math.max(0, alpha);
                    ctx.translate(p.x, p.y);
                    ctx.rotate(p.rot);
                    ctx.drawImage(p.sprite, -p.size * 0.5, -p.size * 0.5, p.size, p.size);
                    ctx.restore();
                }

                if (now - start >= navDelayMs) {
                    window.location.href = homeHref;
                    return;
                }
                requestAnimationFrame(tick);
            }

            requestAnimationFrame(tick);
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initBackPoof);
    } else {
        initBackPoof();
    }
})();
