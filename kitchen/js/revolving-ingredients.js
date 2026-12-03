/* =========================================================================
   KITCHEN WIP REVOLVING INGREDIENT SHOWCASE (revolving-ingredients.js)
   =========================================================================
   Displays a quiet, titleless revolving door of hand-drawn ingredient
   illustrations on the /kitchen/ holding page, sourced dynamically from
   INGREDIENT_CATALOG.existingAssets.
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

    function initRevolvingIngredients() {
        const stage = document.getElementById('ingredient-revolver');
        if (!stage) return;

        const cfg = (typeof KITCHEN_CONFIG !== 'undefined' && KITCHEN_CONFIG.heroShowcase) || {};
        const intervalMs = cfg.intervalMs ?? 2800;
        const transitionMs = cfg.transitionMs ?? 720;
        const includeTools = cfg.includeTools ?? true;

        const assets = shuffle(collectShowcaseAssets(includeTools));
        if (assets.length === 0) return;

        stage.style.setProperty('--revolver-duration', `${transitionMs}ms`);

        const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        const slots = [0, 1].map(() => {
            const img = document.createElement('img');
            img.className = 'revolver-img';
            img.alt = '';
            img.setAttribute('aria-hidden', 'true');
            img.decoding = 'async';
            stage.appendChild(img);
            return img;
        });

        let activeSlot = 0;
        let currentIndex = 0;
        let timerId = null;
        let isTransitioning = false;

        function preload(index) {
            const next = new Image();
            next.src = assets[index % assets.length];
        }

        function showInitial() {
            const img = slots[activeSlot];
            img.src = assets[0];
            img.classList.add('is-active');
            if (assets.length > 1) preload(1);
        }

        function advance() {
            if (assets.length < 2 || isTransitioning) return;
            isTransitioning = true;

            const nextIndex = (currentIndex + 1) % assets.length;
            const outgoing = slots[activeSlot];
            const incomingSlot = 1 - activeSlot;
            const incoming = slots[incomingSlot];

            const commitSwap = () => {
                incoming.style.transition = 'none';
                incoming.classList.remove('is-active', 'is-exiting');
                incoming.classList.add('is-entering');
                void incoming.offsetWidth;
                incoming.style.transition = '';

                requestAnimationFrame(() => {
                    outgoing.classList.remove('is-active');
                    outgoing.classList.add('is-exiting');

                    incoming.classList.remove('is-entering');
                    incoming.classList.add('is-active');

                    activeSlot = incomingSlot;
                    currentIndex = nextIndex;
                    preload((currentIndex + 1) % assets.length);

                    const settleDelay = reducedMotion ? 20 : transitionMs;
                    window.setTimeout(() => {
                        outgoing.classList.remove('is-exiting');
                        isTransitioning = false;
                    }, settleDelay);
                });
            };

            incoming.src = assets[nextIndex];
            if (incoming.complete && incoming.naturalWidth > 0) {
                commitSwap();
            } else {
                const onReady = () => {
                    incoming.removeEventListener('load', onReady);
                    incoming.removeEventListener('error', onError);
                    commitSwap();
                };
                const onError = () => {
                    incoming.removeEventListener('load', onReady);
                    incoming.removeEventListener('error', onError);
                    isTransitioning = false;
                };
                incoming.addEventListener('load', onReady);
                incoming.addEventListener('error', onError);
            }
        }

        function startTimer() {
            if (reducedMotion || intervalMs <= 0 || assets.length < 2) return;
            stopTimer();
            timerId = window.setInterval(advance, intervalMs);
        }

        function stopTimer() {
            if (timerId !== null) {
                window.clearInterval(timerId);
                timerId = null;
            }
        }

        stage.addEventListener('click', () => {
            advance();
            startTimer();
        });

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                stopTimer();
            } else {
                startTimer();
            }
        });

        showInitial();
        startTimer();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initRevolvingIngredients);
    } else {
        initRevolvingIngredients();
    }
})();
