/**
 * Applies KITCHEN_CONFIG.theme to CSS custom properties on kitchen and recipe pages.
 * Runs synchronously in <head> before first paint to prevent a flash of unstyled colors,
 * while keeping /office/ and the root gateway strictly untouched.
 */
(function () {
    if (typeof KITCHEN_CONFIG === "undefined" || !KITCHEN_CONFIG.theme) return;

    function isKitchenPage() {
        if (typeof window === "undefined" || !window.location) return true;
        const path = window.location.pathname || "";

        if (path.includes("/office/") || path.endsWith("/office") || path.endsWith("/office/index.html")) {
            return false;
        }

        if (typeof document !== "undefined" && document.querySelector) {
            if (document.querySelector('link[href*="kitchen.css"], link[href*="recipe.css"], link[href*="recipe-"]')) {
                return true;
            }
        }

        // Match kitchen/ or recipes/ as a whole path segment so an ancestor folder
        // containing "kitchen" in its name never leaks kitchen colors onto /office/.
        return /\/(kitchen|recipes)(\/|$)/.test(path);
    }

    let themeApplied = false;
    let layerStackPendingChecked = false;

    function armLayerStackPending(root) {
        if (layerStackPendingChecked) return;
        layerStackPendingChecked = true;

        // Prevent a first-frame flash of expanded layer-stack tiers before
        // kitchen/layer-stack.js measures vessel-origin coordinates and unfurls.
        // Any Kitchen or recipe page opting into arrival animation simply adds
        // `data-animate-on-load` to its `layer-stack.css` <link>.
        const animCfg = KITCHEN_CONFIG.layerStack;
        const hasAnimStackLink = typeof document !== "undefined"
            && typeof document.querySelector === "function"
            && Boolean(document.querySelector('link[href*="layer-stack.css"][data-animate-on-load]'));

        if (!hasAnimStackLink || (animCfg && animCfg.enabled === false)) return;

        let reducedMotion = false;
        try {
            reducedMotion = typeof window !== "undefined"
                && typeof window.matchMedia === "function"
                && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        } catch (_) {}

        const path = (typeof window !== "undefined" && window.location && window.location.pathname) || "/";
        const sessionKey = (animCfg && animCfg.sessionKey)
            || ("layer-stack-unfurled:" + path.replace(/index\.html$/, ""));

        let alreadyPlayed = false;
        try {
            if (!animCfg || animCfg.oncePerSession !== false) {
                alreadyPlayed = typeof sessionStorage !== "undefined"
                    && sessionStorage.getItem(sessionKey) === "1";
            }
        } catch (_) {}

        if (!reducedMotion && !alreadyPlayed && root.classList) {
            root.classList.add("layer-stack-pending");
        }
    }

    function applyTheme() {
        if (!isKitchenPage()) return;
        if (typeof document === "undefined" || !document.documentElement) return;
        themeApplied = true;

        const root = document.documentElement;
        const theme = KITCHEN_CONFIG.theme;
        const editorialAccent = theme.accent || theme.anchor;
        const urduColor = theme.urdu || editorialAccent;
        const popColor = theme.pop || editorialAccent;

        if (theme.canvas) {
            root.style.setProperty("--bg-main", theme.canvas);
        }
        if (theme.ink) {
            root.style.setProperty("--text-title", theme.ink);
        }
        if (theme.body) {
            root.style.setProperty("--text-body", theme.body);
        }
        if (theme.anchor) {
            root.style.setProperty("--link-color", theme.anchor);
        }
        if (theme.distinct) {
            root.style.setProperty("--link-hover", theme.distinct);
        }
        if (editorialAccent) {
            root.style.setProperty("--color-accent", editorialAccent);
            root.style.setProperty("--text-subtitle", editorialAccent);
        }
        if (popColor) {
            root.style.setProperty("--color-pop", popColor);
        }
        if (urduColor) {
            root.style.setProperty("--color-urdu", urduColor);
        }

        armLayerStackPending(root);

        if (theme.urduFont) {
            const family = typeof theme.urduFont === "string" ? theme.urduFont : theme.urduFont.family;
            const query = typeof theme.urduFont === "string"
                ? theme.urduFont.trim().replace(/\s+/g, "+")
                : (theme.urduFont.googleFonts || (family ? family.trim().replace(/\s+/g, "+") : ""));

            if (family) {
                root.style.setProperty(
                    "--font-urdu",
                    `'${family}', 'Urdu Typesetting', 'Jameel Noori Nastaleeq', 'Geeza Pro', Tahoma, serif`
                );
            }
            if (query && document.head && document.createElement) {
                const href = `https://fonts.googleapis.com/css2?family=${query}&display=block`;
                let link = document.getElementById ? document.getElementById("kitchen-urdu-font") : null;
                if (!link) {
                    link = document.createElement("link");
                    link.id = "kitchen-urdu-font";
                    link.rel = "stylesheet";
                    link.href = href;
                    document.head.appendChild(link);
                } else if (link.href !== href) {
                    link.href = href;
                }
            }
        }
    }

    KITCHEN_CONFIG.applyTheme = applyTheme;

    if (typeof document !== "undefined" && document.documentElement) {
        applyTheme();
    }
    if (typeof document !== "undefined" && document.addEventListener) {
        document.addEventListener("DOMContentLoaded", () => {
            if (!themeApplied) applyTheme();
        });
    }
})();
