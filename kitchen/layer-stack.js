/**
 * kitchen/layer-stack.js — Reusable Layered Watercolor Stack & Unfurl Engine
 *
 * Powers sequential bottom-up "bloom out of the vessel" animations for
 * /kitchen/ and any opt-in recipe page (dependency-free, file:///-safe).
 *
 * Public API (window.KitchenLayerStack):
 *
 *   1. Animate an existing declarative <figure class="layer-stack"> element:
 *        const ctrl = KitchenLayerStack.init(document.querySelector(".layer-stack"), options);
 *
 *   2. Generate & mount a layered stack diagram from data (e.g. on a recipe page):
 *        const ctrl = KitchenLayerStack.render(containerEl, {
 *            ariaLabel: "Layered diagram of ingredients entering the karahi",
 *            anchor: { image: "../../ingredients/images/tools/karahi.png", en: "karahi", ur: "کڑاہی" },
 *            layers: [
 *                { image: "../../ingredients/images/green_chilli/sliced.png", en: "green chilli", ur: "ہری مرچ", flex: 0.76, maxWidth: "72%" },
 *                { image: "../../ingredients/images/tomato/chopped.png",      en: "tomato",       ur: "ٹماٹر",   flex: 0.90, maxWidth: "82%" },
 *                { image: "../../ingredients/images/onion/sliced.png",        en: "onion",        ur: "پیاز",    flex: 0.98, maxWidth: "74%" }
 *            ]
 *        }, options);
 *
 *   Controller methods: { expand(animate?), collapse(), toggle(), isCollapsed(), remeasure(), destroy() }
 */
(function (global) {
    "use strict";

    const DEFAULT_OPTIONS = {
        enabled: true,
        oncePerSession: true,
        directDelayMs: 180,
        afterPortalDelayMs: 160,
        staggerMs: 115,
        durationMs: 620,
        labelDelayMs: 120,
        clickToggle: true,
        anchorTargetRatio: 0.44,
        sessionKey: null
    };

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

    function resolveOptions(overrides) {
        const configDefaults = (typeof KITCHEN_CONFIG !== "undefined" && KITCHEN_CONFIG.layerStack) || {};
        return Object.assign({}, DEFAULT_OPTIONS, configDefaults, overrides || {});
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
     * `spec.layers` should be ordered top-to-bottom; `spec.anchor` sits at the bottom.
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
     * Initializes sequential unfurl choreography and optional click-to-tuck easter egg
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
            stack.classList.remove("is-collapsed", "is-animated", "is-interactive");
            stack.classList.add("is-expanded");
            return {
                expand: () => {},
                collapse: () => {},
                toggle: () => {},
                isCollapsed: () => false,
                remeasure: () => {},
                destroy: () => {}
            };
        }

        stack.style.setProperty("--stack-dur", `${cfg.durationMs}ms`);

        const count = layerTiers.length;
        layerTiers.forEach((tier, idx) => {
            const expandOrder = (count - 1) - idx; // bottom-up from the anchor vessel
            const collapseOrder = idx;             // top-down back into the anchor vessel
            const tierDelay = expandOrder * cfg.staggerMs;
            tier.style.setProperty("--tier-delay", `${tierDelay}ms`);
            tier.style.setProperty("--leader-delay", `${tierDelay + cfg.labelDelayMs}ms`);
            tier.style.setProperty("--label-delay", `${tierDelay + cfg.labelDelayMs + 55}ms`);
            tier.style.setProperty("--collapse-label-delay", `${collapseOrder * 55}ms`);
            tier.style.setProperty("--collapse-delay", `${collapseOrder * 65 + 45}ms`);
        });

        const measureOriginOffsets = () => {
            if (typeof anchorTier.getBoundingClientRect !== "function") return;
            const anchorRect = anchorTier.getBoundingClientRect();
            if (!anchorRect || anchorRect.height === 0) return;
            const targetY = anchorRect.top + anchorRect.height * cfg.anchorTargetRatio;
            layerTiers.forEach(tier => {
                const rect = tier.getBoundingClientRect();
                const dy = Math.round(targetY - (rect.top + rect.height * 0.5));
                tier.style.setProperty("--stack-origin-y", `${dy}px`);
            });
        };

        let alreadyPlayed = false;
        try {
            if (cfg.oncePerSession !== false) {
                alreadyPlayed = typeof sessionStorage !== "undefined"
                    && sessionStorage.getItem(sessionKey) === "1";
            }
        } catch (_) {}

        const timers = [];
        const schedule = (fn, ms) => {
            const id = setTimeout(fn, ms);
            timers.push(id);
            return id;
        };

        let isCollapsed = false;
        let isDisposed = false;

        const expandLayers = (animate) => {
            if (isDisposed) return;
            measureOriginOffsets();
            isCollapsed = false;
            if (animate) {
                stack.classList.add("is-animated");
                void stack.offsetWidth;
            }
            stack.classList.remove("is-collapsed");
            stack.classList.add("is-expanded");
            if (anchorArt && cfg.clickToggle) {
                anchorArt.setAttribute("aria-pressed", "true");
            }
            if (root && root.classList) {
                root.classList.remove("layer-stack-pending");
            }
            try {
                if (typeof sessionStorage !== "undefined") {
                    sessionStorage.setItem(sessionKey, "1");
                }
            } catch (_) {}
        };

        const collapseLayers = () => {
            if (isDisposed) return;
            measureOriginOffsets();
            isCollapsed = true;
            stack.classList.add("is-animated");
            void stack.offsetWidth;
            stack.classList.remove("is-expanded");
            stack.classList.add("is-collapsed");
            if (anchorArt) {
                anchorArt.setAttribute("aria-pressed", "false");
                const settleAt = (count - 1) * 65 + 310;
                schedule(() => {
                    if (isDisposed || !isCollapsed) return;
                    anchorArt.classList.add("is-settling");
                    schedule(() => anchorArt.classList.remove("is-settling"), 220);
                }, settleAt);
            }
        };

        const toggleLayers = () => {
            if (isCollapsed) {
                expandLayers(true);
            } else {
                collapseLayers();
            }
        };

        let portalCleanup = null;

        if (alreadyPlayed) {
            measureOriginOffsets();
            expandLayers(false);
        } else {
            isCollapsed = true;
            stack.classList.remove("is-expanded", "is-animated");
            stack.classList.add("is-collapsed");
            measureOriginOffsets();

            const startUnfurl = () => {
                if (isDisposed) return;
                if (typeof requestAnimationFrame === "function") {
                    requestAnimationFrame(() => {
                        if (isDisposed) return;
                        measureOriginOffsets();
                        requestAnimationFrame(() => expandLayers(true));
                    });
                } else {
                    expandLayers(true);
                }
            };

            const hasPortalEnter = root && root.classList && root.classList.contains("portal-enter-curtain");
            const appWrapper = document.querySelector(".app-wrapper");

            if (hasPortalEnter && appWrapper) {
                let portalStarted = false;
                const onPortalDone = () => {
                    if (portalStarted || isDisposed) return;
                    portalStarted = true;
                    if (root && root.classList) root.classList.remove("portal-enter-curtain");
                    schedule(startUnfurl, cfg.afterPortalDelayMs);
                };

                const computedAnim = typeof window !== "undefined" && typeof window.getComputedStyle === "function"
                    ? window.getComputedStyle(appWrapper).animationName
                    : "";

                if (computedAnim === "none") {
                    onPortalDone();
                } else {
                    const onAnimEnd = (e) => {
                        if (e.target === appWrapper && e.animationName === "portal-curtain-enter") {
                            appWrapper.removeEventListener("animationend", onAnimEnd);
                            onPortalDone();
                        }
                    };
                    appWrapper.addEventListener("animationend", onAnimEnd);
                    portalCleanup = () => appWrapper.removeEventListener("animationend", onAnimEnd);

                    const rawDur = root.style ? root.style.getPropertyValue("--portal-enter-duration") : "";
                    const parsedDur = parseInt(rawDur, 10);
                    const fallbackMs = (Number.isFinite(parsedDur) && parsedDur > 0 ? parsedDur : 520) + 60;
                    schedule(onPortalDone, fallbackMs);
                }
            } else {
                schedule(startUnfurl, cfg.directDelayMs);
            }
        }

        // Optional easter egg: click/tap the anchor vessel to tuck layers in & expand again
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

        const onResize = () => measureOriginOffsets();
        if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
            window.addEventListener("resize", onResize, { passive: true });
        }

        const destroy = () => {
            isDisposed = true;
            timers.forEach(id => clearTimeout(id));
            if (portalCleanup) portalCleanup();
            if (removeToggleListeners) removeToggleListeners();
            if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
                window.removeEventListener("resize", onResize);
            }
        };

        return {
            expand: (animate = true) => expandLayers(animate),
            collapse: () => collapseLayers(),
            toggle: () => toggleLayers(),
            isCollapsed: () => isCollapsed,
            remeasure: () => measureOriginOffsets(),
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
