/* =========================================================================
   KITCHEN WIP SCATTERED INGREDIENT HALO (scatter-ingredients.js)
   =========================================================================
   Scatters hand-drawn ingredient illustrations in a concentrated,
   non-overlapping organic halo around the centered frosted-glass title card
   on /kitchen/index.html, sourced from INGREDIENT_CATALOG.existingAssets.
   ========================================================================= */

(function () {
    function shuffle(list) {
        const arr = list.slice();
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    function normalizeAssetPath(rawPath) {
        return String(rawPath || '').replace(/^(\.\.\/)+/, '');
    }

    function collectShowcaseAssets(includeTools) {
        const catalog = (typeof INGREDIENT_CATALOG !== 'undefined') ? INGREDIENT_CATALOG : null;
        if (!catalog || !Array.isArray(catalog.existingAssets)) return [];
        return catalog.existingAssets
            .filter(p => includeTools || !p.includes('/images/tools/'))
            .map(normalizeAssetPath)
            .filter(Boolean);
    }

    function overlapsRect(cx, cy, halfSize, rect) {
        return (
            cx + halfSize > rect.left &&
            cx - halfSize < rect.right &&
            cy + halfSize > rect.top &&
            cy - halfSize < rect.bottom
        );
    }

    function initScatterIngredients() {
        const stage = document.getElementById('ingredient-scatter');
        const card = document.getElementById('wip-center-card');
        if (!stage || !card) return;

        const cfg = (typeof KITCHEN_CONFIG !== 'undefined' && KITCHEN_CONFIG.heroShowcase) || {};
        const fadeDurationMs = cfg.fadeDurationMs ?? 950;
        const waveStepMs = cfg.waveStepMs ?? 140;
        const itemsPerWave = Math.max(1, cfg.itemsPerWave ?? 3);
        const includeTools = cfg.includeTools ?? true;
        const assets = shuffle(collectShowcaseAssets(includeTools));
        if (assets.length === 0) return;

        stage.style.setProperty('--scatter-fade-ms', `${fadeDurationMs}ms`);
        stage.style.setProperty('--scatter-transform-ms', `${Math.round(fadeDurationMs * 1.04)}ms`);

        const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const items = [];
        let hasScheduledReveal = false;

        function decodeAllVisible(visible) {
            const tasks = visible.map(item => {
                const img = item.el;
                if (img.complete && img.naturalWidth > 0) {
                    return typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
                }
                return new Promise(resolve => {
                    const done = () => {
                        if (typeof img.decode === 'function') {
                            img.decode().then(resolve, resolve);
                        } else {
                            resolve();
                        }
                    };
                    img.addEventListener('load', done, { once: true });
                    img.addEventListener('error', resolve, { once: true });
                });
            });
            const timeout = new Promise(resolve => window.setTimeout(resolve, 1000));
            return Promise.race([Promise.allSettled(tasks), timeout]);
        }

        function startBackLabelReel() {
            const backLink = document.getElementById('wip-back-link');
            const track = document.getElementById('wip-back-reel-track');
            if (!backLink || !track) return;

            const enLabel = track.querySelector('.wip-back-label.is-en');
            const urLabel = track.querySelector('.wip-back-label.is-ur');

            function syncUnderlineMetrics(lang) {
                const target = lang === 'ur' ? urLabel : enLabel;
                if (target) {
                    const widthPx = Math.ceil(target.getBoundingClientRect().width);
                    if (widthPx > 0) {
                        backLink.style.setProperty('--underline-w', `${widthPx}px`);
                    }
                }
                // Urdu Nastaliq descenders sit lower than English Inter, so drop the stroke closer to the bottom edge
                backLink.style.setProperty('--underline-y', lang === 'ur' ? '1px' : '7px');
            }

            syncUnderlineMetrics('en');

            const rowHeight = 38;
            if (new URLSearchParams(window.location.search).get('back') === 'ur') {
                track.style.transition = 'none';
                track.style.transform = `translate3d(0, ${-rowHeight}px, 0)`;
                syncUnderlineMetrics('ur');
                return;
            }
            if (reducedMotion) return;

            let step = 0;

            window.setInterval(() => {
                if (document.hidden) return;
                step += 1;
                const activeLang = (step === 1) ? 'ur' : 'en';
                syncUnderlineMetrics(activeLang);
                track.style.transition = 'transform 620ms cubic-bezier(0.34, 1.45, 0.64, 1)';
                track.style.transform = `translate3d(0, ${-step * rowHeight}px, 0)`;

                if (step === 2) {
                    window.setTimeout(() => {
                        track.style.transition = 'none';
                        track.style.transform = 'translate3d(0, 0, 0)';
                        step = 0;
                    }, 640);
                }
            }, 2600);
        }

        function revealBackLink(delayMs) {
            const backLink = document.getElementById('wip-back-link');
            if (!backLink) return;
            if (window.location.protocol === 'file:') {
                backLink.setAttribute('href', '../index.html');
            }
            if (!reducedMotion && delayMs > 0) {
                backLink.style.transitionDelay = `${delayMs}ms`;
            }
            backLink.classList.add('is-visible');
            startBackLabelReel();
        }

        function revealVisibleItems() {
            if (hasScheduledReveal) return;
            hasScheduledReveal = true;
            const visible = shuffle(items.filter(it => it.el.style.display !== 'none'));
            decodeAllVisible(visible).then(() => {
                requestAnimationFrame(() => {
                    let maxDelayMs = 0;
                    visible.forEach((item, idx) => {
                        if (!reducedMotion) {
                            const wave = Math.floor(idx / itemsPerWave);
                            const delay = wave * waveStepMs;
                            if (delay > maxDelayMs) maxDelayMs = delay;
                            item.el.style.transitionDelay = `${delay}ms`;
                        }
                        item.el.classList.add('is-visible');
                    });
                    revealBackLink(reducedMotion ? 0 : maxDelayMs + Math.round(fadeDurationMs * 0.35));
                });
            });
        }

        function layout() {
            const stageRect = stage.getBoundingClientRect();
            const cardRect = card.getBoundingClientRect();
            if (stageRect.width === 0 || stageRect.height === 0) return;

            const isMobile = stageRect.width <= 768;
            const isSmallMobile = stageRect.width <= 480;

            const baseSize = isSmallMobile ? 44 : (isMobile ? 52 : 74);
            const activeCount = assets.length;

            const stageCenterX = isMobile ? stageRect.width / 2 : (cardRect.left - stageRect.left) + cardRect.width / 2;
            const stageCenterY = (cardRect.top - stageRect.top) + cardRect.height / 2;

            // Full-width horizontal band around the centered text so images only appear above & below
            const cardPadTop = isMobile ? 26 : 28;
            const cardPadBottom = isMobile ? 38 : 42;
            const bandTop = (cardRect.top - stageRect.top) - cardPadTop;
            const bandBottom = (cardRect.bottom - stageRect.top) + cardPadBottom;

            const cardHalfW = cardRect.width / 2;
            const cardHalfH = (bandBottom - bandTop) / 2;

            // Concentrated outer boundary above & below the center text
            const margin = isMobile ? 14 : 28;
            const maxRx = Math.min(stageRect.width / 2 - margin - baseSize * 0.45, cardHalfW + (isMobile ? 110 : 180));
            const maxRy = Math.min(stageRect.height / 2 - margin - baseSize * 0.45, cardHalfH + (isMobile ? 220 : 210));

            const placed = [];
            const goldenAngle = Math.PI * (3 - Math.sqrt(5));
            const angleOffset = Math.random() * Math.PI * 2;

            // Ensure items exist in DOM once
            if (items.length === 0) {
                for (let i = 0; i < assets.length; i++) {
                    const img = document.createElement('img');
                    img.className = 'scatter-img';
                    img.src = assets[i];
                    img.alt = '';
                    img.setAttribute('aria-hidden', 'true');
                    img.decoding = 'async';
                    const rot = (Math.random() * 26 - 13).toFixed(1);
                    const scale = (0.86 + Math.random() * 0.24).toFixed(2);
                    img.style.setProperty('--scatter-rot', `${rot}deg`);
                    img.style.setProperty('--scatter-scale', scale);
                    stage.appendChild(img);
                    items.push({ el: img, scale: Number(scale), x: 0, y: 0 });
                }
            }

            // Place all items along an expanding golden-angle elliptical spiral starting near the text
            let spiralStep = 0;
            const maxSteps = 2200;

            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                if (i >= activeCount) {
                    item.el.style.display = 'none';
                    continue;
                }
                item.el.style.display = 'block';

                const itemSize = baseSize * item.scale;
                const half = itemSize * 0.5;
                const minGap = isMobile ? 2 : 10;
                let found = null;

                while (spiralStep < maxSteps) {
                    const t = spiralStep / 220;
                    const theta = angleOffset + spiralStep * goldenAngle;
                    spiralStep++;

                    // Radial growth from just outside text edge toward maxRx/maxRy
                    const rNorm = Math.min(1.04, 0.26 + Math.sqrt(t) * 0.42);
                    const jitterX = (Math.random() - 0.5) * (isMobile ? 10 : 18);
                    const jitterY = (Math.random() - 0.5) * (isMobile ? 10 : 18);

                    const cx = stageCenterX + Math.cos(theta) * maxRx * rNorm + jitterX;
                    const cy = stageCenterY + Math.sin(theta) * maxRy * rNorm + jitterY;

                    // Keep within concentrated viewport bounds (and above footer)
                    const bottomGuard = isMobile ? 44 : 56;
                    if (
                        cx - half < margin ||
                        cx + half > stageRect.width - margin ||
                        cy - half < margin ||
                        cy + half > stageRect.height - bottomGuard
                    ) {
                        continue;
                    }

                    // Keep the entire horizontal text band clear (no images on the sides)
                    if (cy + half > bandTop && cy - half < bandBottom) {
                        continue;
                    }

                    // Avoid overlapping already-placed ingredients
                    let collides = false;
                    for (let p = 0; p < placed.length; p++) {
                        const other = placed[p];
                        const dx = cx - other.cx;
                        const dy = cy - other.cy;
                        const minDist = (half + other.half) * (isMobile ? 0.78 : 0.84) + minGap;
                        if (dx * dx + dy * dy < minDist * minDist) {
                            collides = true;
                            break;
                        }
                    }

                    if (!collides) {
                        found = { cx, cy, half };
                        break;
                    }
                }

                if (!found) {
                    item.el.style.display = 'none';
                    continue;
                }

                placed.push(found);
                item.x = found.cx;
                item.y = found.cy;
                item.el.style.width = `${itemSize}px`;
                item.el.style.height = `${itemSize}px`;
                item.el.style.left = `${found.cx - half}px`;
                item.el.style.top = `${found.cy - half}px`;
                if (hasScheduledReveal) {
                    item.el.classList.add('is-visible');
                }
            }

            if (!hasScheduledReveal) {
                requestAnimationFrame(revealVisibleItems);
            }
        }

        function start() {
            layout();
        }

        if (document.fonts && document.fonts.status !== 'loaded' && document.fonts.ready) {
            Promise.race([
                document.fonts.ready,
                new Promise(resolve => window.setTimeout(resolve, 220))
            ]).then(start);
        } else {
            start();
        }

        let resizeTimer = null;
        window.addEventListener('resize', () => {
            if (resizeTimer) window.clearTimeout(resizeTimer);
            resizeTimer = window.setTimeout(layout, 120);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initScatterIngredients);
    } else {
        initScatterIngredients();
    }
})();
