/**
 * nav.js - Shared Navigation & Qalam Ink Indicator Component
 * Renders Kitchen and recipe navbars, animates the procedural SVG qalam ink brush
 * indicator, and handles client-side tab transitions across Kitchen pages.
 *
 * Page-specific Kitchen content loaders (dashboard, customs, ammi) live in kitchen/kitchen.js.
 */

(function () {
    const INK_NAV_DEFAULTS = {
        strokeColor: null,                        // Uses CSS --ink-color when null
        bleedColor: null,                         // Uses CSS --ink-bleed-color when null
        strokeOpacity: 0.92,                      // Resting core pigment translucency (0.0 - 1.0)
        bleedOpacity: 0.36,                       // Wet edge bleed halo translucency (0.0 - 1.0)
        ghostOpacity: 0.24,                       // Hover brush ghost trail opacity (0.0 - 1.0)
        transitionDuration: 420,                  // Reed pen (qalam) travel duration in ms
        bloomDuration: 150,                       // Wet ink absorption bloom on landing in ms
        easing: "cubic-bezier(0.22, 1, 0.36, 1)", // Human motor deceleration curve
        inkBleedIntensity: 2.4,                   // SVG feDisplacementMap capillary scale
        paperTextureOpacity: 0.22,                // Microscopic paper-fiber tooth intensity
        anisotropicStretch: 1.0,                  // Horizontal tension stretch multiplier
        pressScaleY: 0.85                         // Vertical ink compression on click/press
    };

    /**
     * Procedural SVG brush stroke paths (viewBox="0 0 240 16").
     * CORE_REST, CORE_STRETCH, and CORE_SETTLE share an identical 6-segment cubic-bezier
     * topology (M ... C x6 ... Z) so the Web Animations API can morph path `d` cleanly.
     */
    const INK_BRUSH_PATHS = {
        CORE_REST: "M 1.8,9.1 C 7,5.8 24,4.8 62,5.2 C 108,5.7 154,6.4 196,6.1 C 214,6.0 228,6.7 236.5,7.6 C 226,8.7 208,9.2 188,9.1 C 144,8.9 98,10.2 52,10.5 C 22,10.7 8,10.2 1.8,9.1 Z",
        CORE_STRETCH: "M 0.8,8.3 C 12,6.6 36,6.0 74,6.3 C 116,6.6 158,6.9 198,6.6 C 218,6.5 232,7.0 239.0,7.7 C 230,8.4 212,8.8 192,8.7 C 148,8.5 104,9.2 58,9.4 C 26,9.5 10,9.1 0.8,8.3 Z",
        CORE_SETTLE: "M 1.5,9.3 C 6,5.2 22,4.2 60,4.7 C 106,5.2 152,6.0 194,5.7 C 213,5.6 228,6.4 237.2,7.5 C 227,9.0 209,9.6 189,9.5 C 145,9.3 99,10.7 53,11.0 C 22,11.2 7,10.6 1.5,9.3 Z",
        WASH: "M 1.2,9.2 C 6,5.4 22,4.4 60,4.9 C 108,5.4 156,6.1 200,5.8 C 218,5.7 232,6.5 239.2,7.5 C 231,8.9 214,9.6 192,9.5 C 146,9.3 98,10.6 50,10.9 C 20,11.1 6,10.5 1.2,9.2 Z",
        BLEED: "M 0.8,9.3 C 5,4.9 22,3.8 60,4.4 C 108,5.0 156,5.8 200,5.4 C 219,5.3 233,6.2 239.6,7.5 C 232,9.3 214,10.1 190,10.0 C 144,9.8 96,11.2 48,11.5 C 18,11.7 5,10.9 0.8,9.3 Z",
        BRISTLES: "M 182,5.9 C 204,5.7 224,6.2 239.4,7.1 M 176,9.3 C 200,9.5 220,9.0 237.8,8.2 M 14,10.4 C 42,10.9 78,10.6 114,9.9",
        DRY_STREAKS: "M 164,7.4 C 190,7.2 214,7.4 234,7.6"
    };

    function getInkConfig() {
        const externalConfig = (typeof KITCHEN_CONFIG !== "undefined" && KITCHEN_CONFIG.inkNav)
            ? KITCHEN_CONFIG.inkNav
            : {};
        const runtimeConfig = (typeof window !== "undefined" && window.INK_NAV_CONFIG)
            ? window.INK_NAV_CONFIG
            : {};
        return Object.assign({}, INK_NAV_DEFAULTS, externalConfig, runtimeConfig);
    }

    function getRecipeModesConfig() {
        const cfg = (typeof KITCHEN_CONFIG !== "undefined" && KITCHEN_CONFIG.recipeModes) || {};
        return {
            short: {
                label: (cfg.short && cfg.short.label) || "tl;dr",
                caption: (cfg.short && cfg.short.caption) || "everything, everywhere, all at once"
            },
            long: {
                label: (cfg.long && cfg.long.label) || "the journey",
                caption: (cfg.long && cfg.long.caption) || "the scenic, less cluttered, and less distracted route"
            }
        };
    }

    function isCollapsibleItem(item) {
        return item.id !== "kitchen" && item.id !== "customs";
    }

    /**
     * Injects the shared procedural SVG filter (<feTurbulence> + <feDisplacementMap>) once.
     */
    function ensureInkFilterDefs() {
        if (typeof document === "undefined" || !document.body || typeof document.body.appendChild !== "function") {
            return;
        }
        if (typeof document.getElementById === "function" && document.getElementById("nav-ink-svg-defs")) {
            return;
        }

        const cfg = getInkConfig();
        const svgDefs = document.createElement("div");
        svgDefs.id = "nav-ink-svg-defs";
        svgDefs.setAttribute("aria-hidden", "true");
        svgDefs.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;";
        svgDefs.innerHTML = `
            <svg width="0" height="0" aria-hidden="true" focusable="false">
                <defs>
                    <filter id="nav-ink-filter" x="-12%" y="-45%" width="124%" height="190%" color-interpolation-filters="sRGB">
                        <feTurbulence id="nav-ink-turbulence" type="fractalNoise" baseFrequency="0.045 0.18" numOctaves="3" seed="7" result="paperNoise" />
                        <feDisplacementMap id="nav-ink-displacement" in="SourceGraphic" in2="paperNoise" scale="${cfg.inkBleedIntensity}" xChannelSelector="R" yChannelSelector="G" result="displacedInk" />
                        <feGaussianBlur id="nav-ink-blur" in="displacedInk" stdDeviation="0.42" result="softBleed" />
                        <feColorMatrix id="nav-ink-grain-matrix" in="paperNoise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -${cfg.paperTextureOpacity} 1.05" result="paperGrainAlpha" />
                        <feComposite in="displacedInk" in2="paperGrainAlpha" operator="in" result="texturedCore" />
                        <feMerge>
                            <feMergeNode in="softBleed" />
                            <feMergeNode in="texturedCore" />
                        </feMerge>
                    </filter>
                </defs>
            </svg>
        `.trim();
        document.body.appendChild(svgDefs);
    }

    function createBrushSvgMarkup(isGhost) {
        if (isGhost) {
            return `<span class="nav-ink-stage"><svg class="nav-brush-svg" viewBox="0 0 240 16" preserveAspectRatio="none" focusable="false"><path class="nav-ink-wash-path" d="${INK_BRUSH_PATHS.WASH}" /><path class="nav-ink-core-path" d="${INK_BRUSH_PATHS.CORE_REST}" /><path class="nav-ink-bristles-path" d="${INK_BRUSH_PATHS.BRISTLES}" /></svg></span>`;
        }
        return `<span class="nav-ink-stage"><svg class="nav-brush-svg" viewBox="0 0 240 16" preserveAspectRatio="none" focusable="false"><path class="nav-ink-bleed-path" d="${INK_BRUSH_PATHS.BLEED}" /><path class="nav-ink-wash-path" d="${INK_BRUSH_PATHS.WASH}" /><path class="nav-ink-core-path" d="${INK_BRUSH_PATHS.CORE_REST}" /><path class="nav-ink-bristles-path" d="${INK_BRUSH_PATHS.BRISTLES}" /><path class="nav-ink-dry-path" d="${INK_BRUSH_PATHS.DRY_STREAKS}" /></svg></span>`;
    }

    function configureInkNavbar(options = {}) {
        if (typeof window !== "undefined") {
            window.INK_NAV_CONFIG = Object.assign({}, window.INK_NAV_CONFIG || {}, options);
        }
        const cfg = getInkConfig();

        if (typeof document !== "undefined" && document.documentElement && document.documentElement.style) {
            const rootStyle = document.documentElement.style;
            if (cfg.strokeColor) rootStyle.setProperty("--ink-color", cfg.strokeColor);
            if (cfg.bleedColor) rootStyle.setProperty("--ink-bleed-color", cfg.bleedColor);
            if (typeof cfg.strokeOpacity === "number") rootStyle.setProperty("--ink-opacity", String(cfg.strokeOpacity));
            if (typeof cfg.bleedOpacity === "number") rootStyle.setProperty("--ink-bleed-opacity", String(cfg.bleedOpacity));
            if (typeof cfg.ghostOpacity === "number") rootStyle.setProperty("--ink-ghost-opacity", String(cfg.ghostOpacity));
            if (typeof cfg.transitionDuration === "number") rootStyle.setProperty("--ink-duration", `${cfg.transitionDuration}ms`);
            if (typeof cfg.bloomDuration === "number") rootStyle.setProperty("--ink-bloom-duration", `${cfg.bloomDuration}ms`);
            if (cfg.easing) rootStyle.setProperty("--ink-easing", cfg.easing);
            if (typeof cfg.inkBleedIntensity === "number") rootStyle.setProperty("--ink-bleed-intensity", String(cfg.inkBleedIntensity));
            if (typeof cfg.paperTextureOpacity === "number") rootStyle.setProperty("--ink-paper-tooth", String(cfg.paperTextureOpacity));
            if (typeof cfg.pressScaleY === "number") rootStyle.setProperty("--ink-press-scale-y", String(cfg.pressScaleY));
        }

        if (typeof document !== "undefined" && typeof document.getElementById === "function") {
            const disp = document.getElementById("nav-ink-displacement");
            if (disp && typeof cfg.inkBleedIntensity === "number") {
                disp.setAttribute("scale", String(cfg.inkBleedIntensity));
            }
            const grain = document.getElementById("nav-ink-grain-matrix");
            if (grain && typeof cfg.paperTextureOpacity === "number") {
                grain.setAttribute("values", `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -${cfg.paperTextureOpacity} 1.05`);
            }
        }
        return cfg;
    }

    /**
     * Computes the relative path between two root-relative directory paths.
     * E.g. computeRelativePath("kitchen/ammi/", "kitchen/customs/") -> "../customs/"
     */
    function computeRelativePath(fromPath, toPath) {
        if (!toPath && toPath !== "") return "";
        fromPath = fromPath || "";
        toPath = toPath || "";
        if (fromPath === toPath) return "./";
        const fromParts = fromPath.replace(/\/$/, "").split("/").filter(Boolean);
        const toParts = toPath.replace(/\/$/, "").split("/").filter(Boolean);

        let common = 0;
        while (common < fromParts.length && common < toParts.length && fromParts[common] === toParts[common]) {
            common++;
        }

        const upStr = "../".repeat(fromParts.length - common);
        const downParts = toParts.slice(common);
        const downStr = downParts.length > 0 ? downParts.join("/") + "/" : "";
        return (upStr + downStr) || "./";
    }

    /**
     * Appends index.html to directory URLs when opened directly over file:///.
     */
    function withFileIndex(href) {
        if (!href) return href;
        if (typeof window !== "undefined" && window.location && window.location.protocol === "file:" && href.endsWith("/")) {
            return href + "index.html";
        }
        return href;
    }

    function resolveAssetPath(fromPath, assetRel) {
        const parts = (fromPath || "").replace(/\/$/, "").split("/").filter(Boolean);
        return "../".repeat(parts.length) + assetRel.replace(/^\//, "");
    }

    function getKitchenBaseLabel(item) {
        if (item && item.id === "kitchen" && typeof KITCHEN_CONFIG !== "undefined" && KITCHEN_CONFIG.name) {
            return KITCHEN_CONFIG.name;
        }
        return (item && (item.desktopLabel || item.label)) || "the kitchen";
    }

    function detectCurrentId(items) {
        const pathname = (typeof window !== "undefined" && window.location)
            ? window.location.pathname.replace(/\\/g, "/")
            : "";
        // Sort longest path first so subpages match before parent paths
        const sorted = items.slice().sort((a, b) => (b.path || "").length - (a.path || "").length);
        for (const item of sorted) {
            if (item.isText || !item.path) continue;
            const cleanPath = item.path.replace(/^\/|\/$/g, "");
            if (pathname.includes("/" + cleanPath + "/") ||
                pathname.endsWith("/" + cleanPath) ||
                pathname.endsWith("/" + cleanPath + "/index.html")) {
                return item.id;
            }
        }
        return items[0] ? items[0].id : null;
    }

    function escapeNavHtml(str) {
        return String(str == null ? "" : str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function getNavConfig(header) {
        const navKey = header.getAttribute("data-nav") || "kitchen";
        if (typeof NAVIGATION_CONFIG !== "undefined" && NAVIGATION_CONFIG[navKey]) {
            return NAVIGATION_CONFIG[navKey];
        }
        if (typeof KITCHEN_CONFIG !== "undefined" && KITCHEN_CONFIG.nav) {
            return KITCHEN_CONFIG.nav;
        }
        return [
            { id: "kitchen", label: "the kitchen", path: "kitchen/", focal: true, dividerAfter: true },
            { id: "customs", label: "customs", path: "kitchen/customs/" },
            { id: "ammi", label: "ammi", path: "kitchen/ammi/" }
        ];
    }

    /**
     * Renders primary navigation markup (<nav>, semantic links with aria-current="page")
     * and the mobile bilingual dropdown drawer into <header class="navbar">.
     */
    function renderNavbar(header) {
        const backUrl = header.getAttribute("data-back");
        if (backUrl) {
            const recipeTitle = header.getAttribute("data-recipe-title");
            if (recipeTitle) {
                renderRecipeNavbar(header, recipeTitle, backUrl);
                return;
            }
            const backLabel = header.getAttribute("data-back-label") || "← the kitchen";
            header.innerHTML = `
            <nav class="nav-container" aria-label="Breadcrumb">
                <ul class="nav-links">
                    <li class="nav-item"><a href="${escapeNavHtml(backUrl)}" class="active" id="kitchen-tab" aria-current="page">${escapeNavHtml(backLabel)}</a></li>
                    <li class="nav-indicator" aria-hidden="true" role="presentation"></li>
                </ul>
            </nav>`.trim();
            return;
        }

        const navConfig = getNavConfig(header);
        const currentId = header.getAttribute("data-current") || detectCurrentId(navConfig);
        const currentItem = navConfig.find(item => item.id === currentId) || navConfig[0];
        const fromPath = currentItem ? currentItem.path : "kitchen/";
        const initialHash = (typeof window !== "undefined" && window.location && window.location.hash) || "";

        const itemsHtml = [];
        navConfig.forEach(item => {
            const isActive = item.id === currentId;
            const hasRevolver = Boolean(item.alternateLabel && item.alternateHash);
            const useAlternate = isActive && hasRevolver && initialHash === item.alternateHash;
            const href = (isActive && hasRevolver && !useAlternate)
                ? item.alternateHash
                : ((item.path !== undefined) ? withFileIndex(computeRelativePath(fromPath, item.path)) : "");
            const classes = [];
            if (isActive) classes.push("nav-home");
            if (item.focal) classes.push("nav-focal");
            if (item.id === "bilal" || item.isHome) classes.push("nav-item-bilal");

            const classAttr = classes.length ? ` class="${classes.join(" ")}"` : "";
            const idAttr = item.id === "kitchen" ? ` id="kitchen-tab"` : "";
            const ariaCurrent = isActive ? ` aria-current="page"` : "";
            const homeAttr = item.isHome ? ` data-is-home="true"` : "";
            const slotAttr = hasRevolver
                ? ` data-slot-mode="${useAlternate ? "alternate" : "primary"}"`
                : "";

            const label = useAlternate ? item.alternateLabel : getKitchenBaseLabel(item);

            const collapsible = isCollapsibleItem(item);
            const collapsibleClass = collapsible ? " nav-item-collapsible" : "";
            const isBilal = item.id === "bilal" || item.isHome;
            const bilalLiClass = isBilal ? " nav-item-bilal" : "";
            const urduAttrs = isBilal && /[\u0600-\u06FF]/.test(label) ? ` lang="ur" dir="rtl"` : "";

            const labelHtml = hasRevolver
                ? `<span class="nav-slot-revolver"><span class="nav-slot-face">${escapeNavHtml(label)}</span></span>`
                : escapeNavHtml(label);

            const innerHtml = item.isText
                ? `<span class="nav-text" data-nav-id="${escapeNavHtml(item.id)}" aria-disabled="true" title="coming soon">${escapeNavHtml(label)}</span>`
                : `<a href="${escapeNavHtml(href)}"${classAttr}${idAttr}${homeAttr}${slotAttr} data-nav-id="${escapeNavHtml(item.id)}"${urduAttrs}${ariaCurrent}>${labelHtml}</a>`;

            itemsHtml.push(`<li class="nav-item${collapsibleClass}${bilalLiClass}" data-nav-id="${escapeNavHtml(item.id)}">${innerHtml}</li>`);
            if (item.dividerAfter) {
                const dividerCollapsibleClass = collapsible ? " nav-divider-collapsible" : "";
                itemsHtml.push(`<li class="nav-divider${dividerCollapsibleClass}" aria-hidden="true">|</li>`);
            }
        });

        itemsHtml.push(`<li class="nav-indicator" aria-hidden="true" role="presentation"></li>`);

        const isCollapsedActive = navConfig.some(item => item.id === currentId && isCollapsibleItem(item));
        const toggleActiveClass = isCollapsedActive ? " is-subpage-active" : "";

        // Mobile drawer contains only items collapsed out of the horizontal top bar
        const dropdownItemsHtml = [];
        navConfig.forEach(item => {
            if (!isCollapsibleItem(item)) return;

            const isActive = item.id === currentId;
            const href = (item.path !== undefined && item.path !== null) ? withFileIndex(computeRelativePath(fromPath, item.path)) : "";
            const label = (item.id === "kitchen" && typeof KITCHEN_CONFIG !== "undefined" && KITCHEN_CONFIG.name)
                ? KITCHEN_CONFIG.name
                : item.label;
            const urduLabel = item.urdu
                || (typeof KITCHEN_CONFIG !== "undefined" && KITCHEN_CONFIG.spaces && KITCHEN_CONFIG.spaces[item.id] ? KITCHEN_CONFIG.spaces[item.id].urdu : "")
                || "";

            const activeClass = isActive ? " is-active" : "";
            const ariaCurrent = isActive ? ` aria-current="page"` : "";
            const homeAttr = item.isHome ? ` data-is-home="true"` : "";

            if (item.isText) {
                dropdownItemsHtml.push(`
                    <div class="mobile-nav-link mobile-nav-text" data-mobile-nav-id="${escapeNavHtml(item.id)}" aria-disabled="true">
                        <span class="mobile-nav-label-en">${escapeNavHtml(label)} <span class="mobile-nav-soon">soon</span></span>
                        <span class="mobile-nav-label-ur" lang="ur" dir="rtl">${escapeNavHtml(urduLabel)}</span>
                    </div>
                `.trim());
            } else {
                dropdownItemsHtml.push(`
                    <a href="${escapeNavHtml(href)}" class="mobile-nav-link${activeClass}" data-mobile-nav-id="${escapeNavHtml(item.id)}"${ariaCurrent}${homeAttr}>
                        <span class="mobile-nav-label-en">${escapeNavHtml(label)}</span>
                        <span class="mobile-nav-label-ur" lang="ur" dir="rtl">${escapeNavHtml(urduLabel)}</span>
                    </a>
                `.trim());
            }
        });

        const logoSrc = resolveAssetPath(fromPath, "assets/kitchen_collapsible_menu_logo_2.png");

        header.innerHTML = `
            <nav class="nav-container" aria-label="Primary">
                <ul class="nav-links">
                    ${itemsHtml.join("\n                    ")}
                </ul>
                <button class="mobile-nav-toggle${toggleActiveClass}" type="button" aria-expanded="false" aria-controls="mobile-nav-dropdown" aria-label="Toggle navigation menu">
                    <img class="mobile-toggle-icon" src="${logoSrc}" alt="" aria-hidden="true">
                    <svg class="mobile-toggle-close" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="3" y1="3" x2="13" y2="13"></line><line x1="13" y1="3" x2="3" y2="13"></line></svg>
                </button>
            </nav>
            <div class="mobile-nav-dropdown" id="mobile-nav-dropdown" aria-hidden="true">
                <div class="mobile-nav-items">
                    ${dropdownItemsHtml.join("\n                    ")}
                </div>
            </div>
            <div class="mobile-nav-backdrop" aria-hidden="true"></div>`.trim();

        setupMobileNavToggle(header);
    }

    function setupMobileNavToggle(header) {
        if (!header) return;
        const toggleBtn = header.querySelector ? header.querySelector(".mobile-nav-toggle") : null;
        const dropdown = header.querySelector ? header.querySelector(".mobile-nav-dropdown") : null;
        const backdrop = header.querySelector ? header.querySelector(".mobile-nav-backdrop") : null;
        if (!toggleBtn || !dropdown) return;

        const handleKeydown = (e) => {
            if (e.key === "Escape") {
                closeMenu();
                if (toggleBtn.focus) toggleBtn.focus();
            }
        };

        const openMenu = () => {
            header.classList.add("is-menu-open");
            toggleBtn.setAttribute("aria-expanded", "true");
            dropdown.setAttribute("aria-hidden", "false");
            if (typeof document !== "undefined" && document.addEventListener) {
                document.addEventListener("keydown", handleKeydown);
            }
        };

        const closeMenu = () => {
            header.classList.remove("is-menu-open");
            toggleBtn.setAttribute("aria-expanded", "false");
            dropdown.setAttribute("aria-hidden", "true");
            if (typeof document !== "undefined" && document.removeEventListener) {
                document.removeEventListener("keydown", handleKeydown);
            }
        };

        const toggleMenu = () => {
            if (header.classList.contains("is-menu-open")) closeMenu();
            else openMenu();
        };

        if (toggleBtn.addEventListener) toggleBtn.addEventListener("click", toggleMenu);
        if (backdrop && backdrop.addEventListener) backdrop.addEventListener("click", closeMenu);
        const links = dropdown.querySelectorAll ? dropdown.querySelectorAll("a.mobile-nav-link") : [];
        if (links.forEach) {
            links.forEach(l => {
                if (l.addEventListener) l.addEventListener("click", closeMenu);
            });
        }
    }

    function ensureIndicator(navLinks) {
        if (!navLinks) return null;
        ensureInkFilterDefs();

        let indicator = navLinks.querySelector(".nav-indicator");
        if (!indicator && typeof document !== "undefined" && typeof document.createElement === "function") {
            indicator = document.createElement("li");
            indicator.className = "nav-indicator";
            indicator.setAttribute("aria-hidden", "true");
            indicator.setAttribute("role", "presentation");
            if (typeof navLinks.appendChild === "function") {
                navLinks.appendChild(indicator);
            }
        }

        if (indicator && typeof indicator.querySelector === "function" && !indicator.querySelector(".nav-ink-stage")) {
            indicator.innerHTML = createBrushSvgMarkup(false);
            if (indicator.classList && typeof indicator.classList.add === "function") {
                indicator.classList.add("is-ink-hydrated");
            }
        }

        if (typeof navLinks.querySelector === "function" &&
            typeof navLinks.appendChild === "function" &&
            typeof document !== "undefined" &&
            typeof document.createElement === "function") {
            let ghost = navLinks.querySelector(".nav-indicator-ghost");
            if (!ghost && indicator && typeof indicator.querySelector === "function") {
                ghost = document.createElement("li");
                ghost.className = "nav-indicator-ghost";
                ghost.setAttribute("aria-hidden", "true");
                ghost.setAttribute("role", "presentation");
                ghost.innerHTML = createBrushSvgMarkup(true);
                navLinks.appendChild(ghost);
            }
        }

        return indicator;
    }

    function getActiveNavTarget(navLinks) {
        if (!navLinks) return null;
        return navLinks.querySelector(".nav-home") || navLinks.querySelector(".active");
    }

    function prefersReducedMotion() {
        return typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }

    /**
     * Positions and animates the qalam ink indicator under targetLink using FLIP + WAAPI.
     */
    function updateIndicator(navLinks, targetLink, animate = true) {
        if (!navLinks) return;
        if (!targetLink) {
            targetLink = navLinks.querySelector(".nav-item a.active") || navLinks.querySelector(".nav-item a");
        }
        if (!targetLink) return;
        const indicator = ensureIndicator(navLinks);
        if (!indicator) return;

        const linksRect = navLinks.getBoundingClientRect();
        const targetRect = targetLink.getBoundingClientRect();
        if (targetRect.width === 0 || (typeof navLinks.contains === "function" && !navLinks.contains(targetLink))) {
            if (navLinks.classList && typeof navLinks.classList.remove === "function") {
                navLinks.classList.remove("has-indicator");
            }
            if (indicator.style) {
                indicator.style.width = "0px";
                indicator.style.transform = "";
            }
            delete indicator._inkState;
            return;
        }

        const x = targetRect.left - linksRect.left;
        const width = targetRect.width;
        const stage = (typeof indicator.querySelector === "function")
            ? indicator.querySelector(".nav-ink-stage")
            : null;

        let prevX = indicator._inkState ? indicator._inkState.left : undefined;
        let prevWidth = indicator._inkState ? indicator._inkState.width : undefined;

        if (stage && indicator._inkState && stage._activeAnim && typeof stage.getBoundingClientRect === "function") {
            const liveRect = stage.getBoundingClientRect();
            if (liveRect && liveRect.width > 0) {
                prevX = liveRect.left - linksRect.left;
                prevWidth = liveRect.width;
            }
        }

        const dx = (prevX !== undefined) ? (x - prevX) : 0;
        const direction = dx > 0.5 ? 1 : (dx < -0.5 ? -1 : 0);

        indicator._inkState = { left: x, width, direction };
        if (navLinks.dataset) {
            navLinks.dataset.inkDirection = direction > 0 ? "right" : (direction < 0 ? "left" : "rest");
        }

        const cfg = getInkConfig();
        const shouldAnimate = Boolean(
            animate &&
            !prefersReducedMotion() &&
            prevX !== undefined &&
            prevWidth !== undefined &&
            (Math.abs(dx) > 0.5 || Math.abs(width - prevWidth) > 0.5)
        );

        if (!animate) {
            indicator.style.transition = "none";
        } else if (!stage) {
            indicator.style.transition = `transform ${cfg.transitionDuration}ms ${cfg.easing}, width ${cfg.transitionDuration}ms ${cfg.easing}`;
        } else {
            indicator.style.transition = "opacity 0.2s ease";
        }

        indicator.style.transform = `translateX(${x}px)`;
        indicator.style.width = `${width}px`;
        if (navLinks.classList && typeof navLinks.classList.add === "function") {
            navLinks.classList.add("has-indicator");
        }

        if (shouldAnimate && stage && typeof stage.animate === "function") {
            if (stage._activeAnim && typeof stage._activeAnim.cancel === "function") {
                stage._activeAnim.cancel();
            }

            const startScaleX = Math.max(0.2, prevWidth / width);
            const avgWidth = (prevWidth + width) * 0.5;
            const stretchPx = Math.min(Math.abs(dx) * 0.44, 68) * cfg.anisotropicStretch;
            const midWidth = avgWidth + stretchPx;
            const midScaleX = Math.max(startScaleX, midWidth / width);
            const midTranslateX = direction >= 0
                ? (-dx * 0.46) - (midWidth - width) * 0.34
                : (-dx * 0.30) - (midWidth - width) * 0.66;
            const settleOvershootX = direction * 1.1;

            stage._activeAnim = stage.animate([
                { transform: `translate3d(${-dx}px, 0, 0) scaleX(${startScaleX.toFixed(4)}) scaleY(0.92)`, offset: 0 },
                { transform: `translate3d(${midTranslateX.toFixed(2)}px, 0, 0) scaleX(${midScaleX.toFixed(4)}) scaleY(0.84)`, offset: 0.42 },
                { transform: `translate3d(${settleOvershootX.toFixed(2)}px, 0, 0) scaleX(0.972) scaleY(1.06)`, offset: 0.84 },
                { transform: "translate3d(0, 0, 0) scaleX(1) scaleY(1)", offset: 1 }
            ], {
                duration: cfg.transitionDuration,
                easing: cfg.easing,
                fill: "none"
            });

            const corePath = stage.querySelector ? stage.querySelector(".nav-ink-core-path") : null;
            const bleedPath = stage.querySelector ? stage.querySelector(".nav-ink-bleed-path") : null;
            const svgEl = stage.querySelector ? stage.querySelector(".nav-brush-svg") : null;
            const totalBloomWindow = cfg.transitionDuration + cfg.bloomDuration;

            if (corePath && typeof corePath.animate === "function") {
                corePath.animate([
                    { d: `path("${INK_BRUSH_PATHS.CORE_REST}")`, offset: 0 },
                    { d: `path("${INK_BRUSH_PATHS.CORE_STRETCH}")`, offset: 0.42 },
                    { d: `path("${INK_BRUSH_PATHS.CORE_SETTLE}")`, offset: 0.85 },
                    { d: `path("${INK_BRUSH_PATHS.CORE_REST}")`, offset: 1 }
                ], {
                    duration: totalBloomWindow,
                    easing: cfg.easing
                });
            }

            const landingOffset = Math.min(0.78, (cfg.transitionDuration * 0.72) / totalBloomWindow);
            const peakBloomOffset = Math.min(0.92, (cfg.transitionDuration * 0.96) / totalBloomWindow);

            if (bleedPath && typeof bleedPath.animate === "function") {
                bleedPath.animate([
                    { opacity: cfg.bleedOpacity * 0.55, transform: "scaleY(0.82)", offset: 0 },
                    { opacity: cfg.bleedOpacity * 0.65, transform: "scaleY(0.86)", offset: landingOffset },
                    { opacity: Math.min(0.75, cfg.bleedOpacity * 1.65), transform: "scaleY(1.22)", offset: peakBloomOffset },
                    { opacity: cfg.bleedOpacity, transform: "scaleY(1)", offset: 1 }
                ], {
                    duration: totalBloomWindow,
                    easing: "ease-out"
                });
            }

            if (svgEl && typeof svgEl.animate === "function") {
                svgEl.animate([
                    { opacity: cfg.strokeOpacity * 0.84, offset: 0 },
                    { opacity: cfg.strokeOpacity * 0.88, offset: landingOffset },
                    { opacity: Math.min(1, cfg.strokeOpacity * 1.08), offset: peakBloomOffset },
                    { opacity: cfg.strokeOpacity, offset: 1 }
                ], {
                    duration: totalBloomWindow,
                    easing: "ease-out"
                });
            }
        }
    }

    function updateGhostIndicator(navLinks, hoveredLink) {
        if (!navLinks || typeof navLinks.querySelector !== "function") return;
        ensureIndicator(navLinks);
        const ghost = navLinks.querySelector(".nav-indicator-ghost");
        if (!ghost) return;

        const activeLink = getActiveNavTarget(navLinks);
        if (!hoveredLink || hoveredLink === activeLink) {
            ghost.classList.remove("is-visible", "is-pressed");
            return;
        }

        const linksRect = navLinks.getBoundingClientRect();
        const targetRect = hoveredLink.getBoundingClientRect();
        if (targetRect.width === 0) return;

        const x = targetRect.left - linksRect.left;
        const width = targetRect.width;
        const wasVisible = ghost.classList.contains("is-visible");
        const prevX = ghost._ghostX;
        const prevWidth = ghost._ghostWidth;

        ghost._ghostX = x;
        ghost._ghostWidth = width;
        ghost.style.transform = `translateX(${x}px)`;
        ghost.style.width = `${width}px`;
        ghost.classList.add("is-visible");

        const stage = ghost.querySelector ? ghost.querySelector(".nav-ink-stage") : null;
        if (stage && typeof stage.animate === "function" && !prefersReducedMotion()) {
            const cfg = getInkConfig();
            if (wasVisible && prevX !== undefined && prevWidth !== undefined && Math.abs(x - prevX) > 0.5) {
                const dx = x - prevX;
                const startScaleX = Math.max(0.25, prevWidth / width);
                stage.animate([
                    { transform: `translate3d(${-dx}px, 0, 0) scaleX(${startScaleX.toFixed(3)}) scaleY(0.9)` },
                    { transform: "translate3d(0, 0, 0) scaleX(1) scaleY(1)" }
                ], {
                    duration: Math.round(cfg.transitionDuration * 0.75),
                    easing: cfg.easing
                });
            } else if (!wasVisible) {
                stage.animate([
                    { transform: "scaleX(0.86) scaleY(0.85)", opacity: 0.2 },
                    { transform: "scaleX(1) scaleY(1)", opacity: 1 }
                ], {
                    duration: 180,
                    easing: cfg.easing
                });
            }
        }
    }

    function setPressedState(navLinks, isPressed) {
        if (!navLinks || typeof navLinks.querySelector !== "function") return;
        const indicator = navLinks.querySelector(".nav-indicator");
        const ghost = navLinks.querySelector(".nav-indicator-ghost");
        [indicator, ghost].forEach(el => {
            if (!el || !el.classList) return;
            if (isPressed) el.classList.add("is-pressed");
            else el.classList.remove("is-pressed");
        });
    }

    let isTransitioning = false;
    let scrollSpyLockUntil = 0;

    function isReducedMotionPreferred() {
        return typeof window !== "undefined"
            && typeof window.matchMedia === "function"
            && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }

    /**
     * Contextually swaps the Kitchen navbar slot between "the kitchen" (when viewing
     * the Kitchen hero or subpages) and "the menu" (when scrolled to #menu),
     * revolving like a miniature cylindrical reel and resizing the Qalam ink underline.
     */
    function syncKitchenSlot(header, showAlternate, instant = false) {
        if (!header) return;
        const navLinks = header.querySelector(".nav-links");
        if (!navLinks) return;
        const navConfig = getNavConfig(header);
        const kitchenItem = navConfig.find(it => it.id === "kitchen");
        if (!kitchenItem || !kitchenItem.alternateLabel || !kitchenItem.alternateHash) return;

        const link = navLinks.querySelector('a[data-nav-id="kitchen"]');
        if (!link) return;

        const currentRoute = header.getAttribute("data-current");
        const isOnKitchen = currentRoute === "kitchen";
        const shouldUseAlt = Boolean(showAlternate) && isOnKitchen;
        const desiredMode = shouldUseAlt ? "alternate" : "primary";
        const currentItem = navConfig.find(it => it.id === currentRoute) || kitchenItem;
        const fromPath = currentItem ? currentItem.path : "kitchen/";
        const nextHref = (isOnKitchen && !shouldUseAlt)
            ? kitchenItem.alternateHash
            : withFileIndex(computeRelativePath(fromPath, kitchenItem.path));
        const nextLabel = shouldUseAlt ? kitchenItem.alternateLabel : getKitchenBaseLabel(kitchenItem);

        const revolver = link.querySelector ? link.querySelector(".nav-slot-revolver") : null;
        const currentFace = revolver ? revolver.querySelector(".nav-slot-face:not(.nav-slot-face--out)") : null;
        const prevLabel = (currentFace ? currentFace.textContent : link.textContent || "").trim();
        const prevMode = link.getAttribute("data-slot-mode");
        const changed = prevMode !== desiredMode || prevLabel !== nextLabel;

        link.setAttribute("data-slot-mode", desiredMode);
        link.setAttribute("href", nextHref);

        if (prevLabel !== nextLabel) {
            const shouldAnimate = !instant && !isReducedMotionPreferred() && revolver && typeof document !== "undefined" && typeof document.createElement === "function";
            if (shouldAnimate) {
                if (revolver._revolveTimer) {
                    clearTimeout(revolver._revolveTimer);
                    revolver._revolveTimer = null;
                }
                // Clear any previous outgoing ghost face before launching the new roll
                revolver.querySelectorAll(".nav-slot-face--out").forEach(el => el.remove());

                // Hero ("the kitchen") -> Menu ("the menu") rolls upward; Menu -> Hero rolls downward
                const dir = shouldUseAlt ? "up" : "down";
                if (currentFace) {
                    currentFace.className = `nav-slot-face nav-slot-face--out nav-slot-face--out-${dir}`;
                    currentFace.setAttribute("aria-hidden", "true");
                }

                const nextFace = document.createElement("span");
                nextFace.className = `nav-slot-face nav-slot-face--in-${dir}`;
                nextFace.textContent = nextLabel;
                revolver.appendChild(nextFace);

                revolver._revolveTimer = setTimeout(() => {
                    revolver._revolveTimer = null;
                    revolver.querySelectorAll(".nav-slot-face--out").forEach(el => el.remove());
                    nextFace.className = "nav-slot-face";
                }, 650);
            } else if (revolver) {
                if (revolver._revolveTimer) {
                    clearTimeout(revolver._revolveTimer);
                    revolver._revolveTimer = null;
                }
                revolver.innerHTML = `<span class="nav-slot-face">${escapeNavHtml(nextLabel)}</span>`;
            } else {
                link.textContent = nextLabel;
            }
        }

        if (!instant && changed && (link.classList.contains("nav-home") || link.classList.contains("active"))) {
            updateGhostIndicator(navLinks, null);
            updateIndicator(navLinks, link, false);
        }
    }

    /**
     * Client-side tab transition across Kitchen pages that keeps the navbar DOM and
     * gliding ink indicator intact across route swaps.
     */
    async function performPageTransition(href, targetNavId, pushState = true) {
        if (isTransitioning) return;
        isTransitioning = true;

        const appWrapper = document.querySelector(".app-wrapper");
        const header = document.querySelector("header.navbar");
        const navLinks = header ? header.querySelector(".nav-links") : null;

        try {
            // 1. Fade out outgoing content nodes (preserving navbar & footer)
            const contentNodes = appWrapper ? Array.from(appWrapper.children).filter(el =>
                !el.classList.contains("navbar") && !el.classList.contains("footer")
            ) : [];

            contentNodes.forEach(node => {
                node.style.transition = "opacity 0.15s ease";
                node.style.opacity = "0";
            });

            // 2. Fetch target page HTML using its canonical URL (preserving any section #hash)
            const targetUrl = new URL(href, window.location.href);
            const targetHash = targetUrl.hash || "";
            targetUrl.hash = "";
            if (!targetUrl.pathname.endsWith("/") && !targetUrl.pathname.split("/").pop().includes(".")) {
                targetUrl.pathname += "/";
            }
            const response = await fetch(targetUrl.href);
            if (!response.ok) throw new Error(`HTTP ${response.status} loading ${targetUrl.href}`);
            const htmlText = await response.text();

            const newDoc = new DOMParser().parseFromString(htmlText, "text/html");

            // 3. Extract and validate incoming content before removing current DOM
            const newWrapper = newDoc.querySelector(".app-wrapper");
            const newContentNodes = newWrapper ? Array.from(newWrapper.children).filter(el =>
                !el.classList.contains("navbar") && !el.classList.contains("footer")
            ) : [];

            if (!newWrapper || newContentNodes.length === 0) {
                throw new Error("No content nodes found in target document");
            }

            // 4. Wait for fade-out before swapping
            await new Promise(r => setTimeout(r, 140));

            // 5. Update history & document title
            const historyHref = targetUrl.href + targetHash;
            if (pushState && window.history && window.history.pushState) {
                window.history.pushState({ href: historyHref, targetNavId }, newDoc.title || "", historyHref);
            }
            if (newDoc.title) {
                document.title = newDoc.title;
            }

            // 6. Normalize relative media paths against target URL so cross-depth images never 404
            contentNodes.forEach(node => node.remove());
            newWrapper.querySelectorAll("img[src]").forEach(img => {
                const rawSrc = img.getAttribute("src");
                if (rawSrc && !rawSrc.startsWith("http://") && !rawSrc.startsWith("https://") && !rawSrc.startsWith("data:") && !rawSrc.startsWith("/")) {
                    try {
                        img.src = new URL(rawSrc, targetUrl.href).href;
                    } catch (_) {}
                }
            });

            // 7. Mount incoming content visible above the footer
            const footer = appWrapper ? appWrapper.querySelector(".footer") : null;
            newContentNodes.forEach(newNode => {
                const importedNode = document.importNode(newNode, true);
                importedNode.style.opacity = "1";
                importedNode.style.transform = "none";
                if (footer && appWrapper) {
                    appWrapper.insertBefore(importedNode, footer);
                } else if (appWrapper) {
                    appWrapper.appendChild(importedNode);
                }
            });

            // 8. Update navbar state & relative links in place without rebuilding .nav-links
            if (header && navLinks) {
                const newHeader = newDoc.querySelector("header.navbar");
                const finalTargetId = targetNavId || (newHeader ? newHeader.getAttribute("data-current") : null);

                if (finalTargetId) {
                    header.setAttribute("data-current", finalTargetId);

                    let targetActiveLink = null;
                    navLinks.querySelectorAll(".nav-item a").forEach(a => {
                        if (a.getAttribute("data-nav-id") === finalTargetId) {
                            a.classList.add("nav-home");
                            a.classList.remove("active");
                            a.setAttribute("aria-current", "page");
                            targetActiveLink = a;
                        } else {
                            a.classList.remove("nav-home", "active");
                            a.removeAttribute("aria-current");
                        }
                    });

                    const navConfig = getNavConfig(header);
                    const currentItem = navConfig.find(item => item.id === finalTargetId);
                    const fromPath = currentItem ? currentItem.path : "kitchen/";

                    navConfig.forEach(item => {
                        if (item.isText || item.path === undefined || item.path === null) return;
                        const newRelHref = withFileIndex(computeRelativePath(fromPath, item.path));
                        const itemLink = navLinks.querySelector(`a[data-nav-id="${item.id}"]`);
                        if (itemLink) itemLink.setAttribute("href", newRelHref);
                        const mobileLink = header.querySelector(`a.mobile-nav-link[data-mobile-nav-id="${item.id}"]`);
                        if (mobileLink) {
                            mobileLink.setAttribute("href", newRelHref);
                            const isTarget = item.id === finalTargetId;
                            mobileLink.classList.toggle("is-active", isTarget);
                            if (isTarget) mobileLink.setAttribute("aria-current", "page");
                            else mobileLink.removeAttribute("aria-current");
                        }
                    });

                    // Sync contextual "the kitchen" <-> "the menu" single-slot swap
                    const kitchenItem = navConfig.find(it => it.id === "kitchen");
                    const isAtMenu = finalTargetId === "kitchen" && Boolean(kitchenItem && targetHash === kitchenItem.alternateHash);
                    syncKitchenSlot(header, isAtMenu, true);

                    const toggleImg = header.querySelector(".mobile-toggle-icon");
                    if (toggleImg) {
                        toggleImg.setAttribute("src", resolveAssetPath(fromPath, "assets/kitchen_collapsible_menu_logo_2.png"));
                    }
                    const toggleBtn = header.querySelector(".mobile-nav-toggle");
                    if (toggleBtn) {
                        const isSubpage = isCollapsibleItem({ id: finalTargetId });
                        toggleBtn.classList.toggle("is-subpage-active", isSubpage);
                    }

                    if (targetActiveLink) {
                        updateGhostIndicator(navLinks, null);
                        updateIndicator(navLinks, targetActiveLink, true);
                    }
                }
            }

            // 9. Initialize incoming page content and position scroll (section #hash or top)
            if (typeof window.initActivePageContent === "function") {
                window.initActivePageContent();
            }

            const hashTarget = targetHash ? document.getElementById(targetHash.slice(1)) : null;
            if (hashTarget) {
                scrollSpyLockUntil = Date.now() + 400;
                hashTarget.scrollIntoView({ behavior: "instant" });
            } else {
                window.scrollTo({ top: 0, left: 0, behavior: "instant" });
                if (document.documentElement) document.documentElement.scrollTop = 0;
                if (document.body) document.body.scrollTop = 0;
            }
        } catch (err) {
            console.warn("Client-side transition fallback:", err);
            if (pushState) {
                window.location.href = href;
            } else {
                window.location.reload();
            }
        } finally {
            isTransitioning = false;
        }
    }

    function onNavbarClick(e) {
        const link = e.target.closest(".nav-item a, .mobile-nav-link");
        if (!link) return;
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

        const header = link.closest("header.navbar");
        const navLinks = header ? header.querySelector(".nav-links") : null;
        if (navLinks) setPressedState(navLinks, false);

        if (header && header.classList.contains("is-menu-open")) {
            header.classList.remove("is-menu-open");
            const toggle = header.querySelector(".mobile-nav-toggle");
            if (toggle) toggle.setAttribute("aria-expanded", "false");
            const dropdown = header.querySelector(".mobile-nav-dropdown");
            if (dropdown) dropdown.setAttribute("aria-hidden", "true");
        }

        const href = link.getAttribute("href");
        if (!href || href.startsWith("http") || href.startsWith("//") || link.target === "_blank") {
            return;
        }
        if (link.getAttribute("data-is-home") === "true") return;

        const targetNavId = link.getAttribute("data-nav-id") || link.getAttribute("data-mobile-nav-id");
        if (!targetNavId || targetNavId === "bilal") return;

        const isFileProtocol = typeof window !== "undefined" && window.location && window.location.protocol === "file:";
        const scrollBehavior = isReducedMotionPreferred() ? "auto" : "smooth";

        // Single-slot contextual jump to section (e.g. clicking "the kitchen" while on Kitchen hero to jump to #menu)
        if (href.startsWith("#")) {
            const sectionEl = document.getElementById(href.slice(1));
            if (sectionEl) {
                e.preventDefault();
                scrollSpyLockUntil = Date.now() + 700;
                if (!isFileProtocol && window.history && window.history.pushState && window.location.hash !== href) {
                    window.history.pushState({ href: window.location.pathname + href, targetNavId }, "", href);
                }
                syncKitchenSlot(header, true, false);
                sectionEl.scrollIntoView({ behavior: scrollBehavior });
            }
            return;
        }

        if (link.classList.contains("nav-home") || link.classList.contains("active") || link.classList.contains("is-active")) {
            e.preventDefault();
            if (targetNavId === "kitchen") {
                scrollSpyLockUntil = Date.now() + 700;
                syncKitchenSlot(header, false, false);
            }
            if (window.scrollY > 0 || window.location.hash) {
                if (!isFileProtocol && window.location.hash && window.history && window.history.pushState) {
                    window.history.pushState({ href: window.location.pathname, targetNavId }, "", window.location.pathname);
                }
                window.scrollTo({ top: 0, behavior: scrollBehavior });
            }
            return;
        }

        if (isTransitioning) {
            e.preventDefault();
            return;
        }

        const appWrapper = document.querySelector(".app-wrapper");
        if (isFileProtocol || !appWrapper || typeof window.fetch !== "function" || !window.history.pushState) {
            return;
        }

        if (navLinks) {
            updateGhostIndicator(navLinks, null);
            if (navLinks.contains(link)) {
                updateIndicator(navLinks, link, true);
            } else if (navLinks.classList) {
                navLinks.classList.remove("has-indicator");
            }
        }

        e.preventDefault();
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
        if (document.documentElement) document.documentElement.scrollTop = 0;
        if (document.body) document.body.scrollTop = 0;
        performPageTransition(href, targetNavId, true);
    }

    function onNavbarKeydown(e) {
        const link = e.target.closest(".nav-item a");
        if (!link) return;
        const header = link.closest("header.navbar");
        const navLinks = header ? header.querySelector(".nav-links") : null;
        if (!navLinks) return;

        const tabs = Array.from(navLinks.querySelectorAll(".nav-item a"));
        if (tabs.length <= 1) return;

        const currentIndex = tabs.indexOf(link);
        if (currentIndex === -1) return;

        let nextIndex = -1;
        if (e.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
        else if (e.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
        else if (e.key === "Home") nextIndex = 0;
        else if (e.key === "End") nextIndex = tabs.length - 1;

        if (nextIndex !== -1) {
            e.preventDefault();
            const nextTab = tabs[nextIndex];
            if (typeof nextTab.focus === "function") nextTab.focus();
            updateGhostIndicator(navLinks, nextTab);
        }
    }

    function attachContinuousNav(header) {
        if (!header) return;

        const navLinks = header.querySelector(".nav-links");
        if (navLinks) {
            ensureIndicator(navLinks);
            requestAnimationFrame(() => {
                const active = getActiveNavTarget(navLinks);
                if (active) updateIndicator(navLinks, active, false);
            });
            if (typeof document !== "undefined" && document.fonts && document.fonts.ready) {
                document.fonts.ready.then(() => {
                    const active = getActiveNavTarget(navLinks);
                    if (active) updateIndicator(navLinks, active, false);
                });
            }
        }

        if (header.dataset.continuousAttached) return;
        header.dataset.continuousAttached = "true";

        window.addEventListener("resize", () => {
            const nl = header.querySelector(".nav-links");
            if (!nl) return;
            const active = getActiveNavTarget(nl);
            if (active) updateIndicator(nl, active, false);
        });

        header.addEventListener("mouseover", (e) => {
            const link = e.target.closest(".nav-item a");
            const nl = header.querySelector(".nav-links");
            if (link && nl && nl.contains(link)) {
                updateGhostIndicator(nl, link);
            }
        });

        header.addEventListener("mouseout", (e) => {
            const nl = header.querySelector(".nav-links");
            if (!nl) return;
            if (!e.relatedTarget || !nl.contains(e.relatedTarget)) {
                updateGhostIndicator(nl, null);
                setPressedState(nl, false);
            }
        });

        header.addEventListener("mousedown", (e) => {
            const link = e.target.closest(".nav-item a");
            const nl = header.querySelector(".nav-links");
            if (link && nl && nl.contains(link)) {
                setPressedState(nl, true);
            }
        });

        header.addEventListener("mouseup", () => {
            const nl = header.querySelector(".nav-links");
            if (nl) setPressedState(nl, false);
        });

        header.addEventListener("keydown", onNavbarKeydown);
        header.addEventListener("click", onNavbarClick);
    }

    /**
     * Renders stationary recipe navbar: "← the kitchen | <recipe_name>"
     * alongside the scroll-revealed mode switcher. Idempotent per recipe title.
     */
    function renderRecipeNavbar(header, recipeTitle, backUrl) {
        if (!header) header = document.querySelector("header.navbar[data-back]") || document.querySelector("header.navbar");
        if (!header) return;

        const effectiveBackUrl = withFileIndex(backUrl || header.getAttribute("data-back") || "../../");
        const backLabel = header.getAttribute("data-back-label") || "← the kitchen";
        const title = (recipeTitle || header.getAttribute("data-recipe-title") || "the recipe").toLowerCase();

        const alreadyRendered = header.getAttribute("data-recipe-nav-mode") === "breadcrumb" &&
            header.getAttribute("data-recipe-title") === title &&
            header.querySelector &&
            header.querySelector("#recipe-top-tab");
        if (alreadyRendered) {
            const existingNavLinks = header.querySelector(".nav-links");
            const activeLink = existingNavLinks && (existingNavLinks.querySelector("#recipe-top-tab") || existingNavLinks.querySelector(".active"));
            if (existingNavLinks && activeLink) {
                updateIndicator(existingNavLinks, activeLink, false);
            }
            return;
        }

        header.setAttribute("data-recipe-title", title);
        header.setAttribute("data-recipe-nav-mode", "breadcrumb");
        ensureInkFilterDefs();

        const modes = getRecipeModesConfig();
        const shortMode = modes.short;
        const longMode = modes.long;
        const hash = (typeof window !== "undefined" && window.location && window.location.hash) || "";
        const initialLongMode = hash === "#long" || hash === "#step-by-step";

        header.innerHTML = `
        <div class="recipe-nav-mode-switch" id="recipe-nav-mode-switch" role="group" aria-label="Switch recipe view">
            <button type="button" class="recipe-nav-mode-btn${!initialLongMode ? " is-active" : ""}" data-mode="short" aria-pressed="${!initialLongMode}" aria-label="${escapeNavHtml(shortMode.label)}: ${escapeNavHtml(shortMode.caption)}" title="${escapeNavHtml(shortMode.caption)}">
                <span class="recipe-nav-mode-label">${escapeNavHtml(shortMode.label)}</span>
                <svg class="recipe-nav-mode-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                    <rect x="2" y="2.5" width="4.75" height="11" rx="1"></rect>
                    <rect x="9.25" y="2.5" width="4.75" height="11" rx="1"></rect>
                </svg>
            </button>
            <span class="recipe-nav-mode-sep" aria-hidden="true">|</span>
            <button type="button" class="recipe-nav-mode-btn${initialLongMode ? " is-active" : ""}" data-mode="long" aria-pressed="${initialLongMode}" aria-label="${escapeNavHtml(longMode.label)}: ${escapeNavHtml(longMode.caption)}" title="${escapeNavHtml(longMode.caption)}">
                <span class="recipe-nav-mode-label">${escapeNavHtml(longMode.label)}</span>
                <svg class="recipe-nav-mode-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                    <rect x="2" y="2.5" width="12" height="6" rx="1"></rect>
                    <rect x="2" y="10.5" width="12" height="3" rx="0.8" opacity="0.55"></rect>
                </svg>
            </button>
        </div>
        <nav class="nav-container" aria-label="Breadcrumb">
            <ul class="nav-links has-indicator">
                <li class="nav-item"><a href="${escapeNavHtml(effectiveBackUrl)}" id="kitchen-tab">${escapeNavHtml(backLabel)}</a></li>
                <li class="nav-divider" aria-hidden="true">|</li>
                <li class="nav-item"><a href="#me" class="recipe-top-link active" id="recipe-top-tab" aria-current="page">${escapeNavHtml(title)}</a></li>
                <li class="nav-indicator" aria-hidden="true" role="presentation"></li>
            </ul>
        </nav>`.trim();

        const modeSwitch = header.querySelector("#recipe-nav-mode-switch");
        if (modeSwitch && modeSwitch.addEventListener) {
            modeSwitch.addEventListener("click", (e) => {
                const btn = e.target && e.target.closest ? e.target.closest(".recipe-nav-mode-btn") : null;
                if (!btn || btn.classList.contains("is-active")) return;
                e.preventDefault();
                e.stopPropagation();
                const mode = btn.getAttribute("data-mode");
                if (mode && typeof window !== "undefined" && typeof window.selectRecipeMode === "function") {
                    window.selectRecipeMode(mode, true, true);
                }
            });
        }

        const topLink = header.querySelector("#recipe-top-tab");
        if (topLink) {
            topLink.addEventListener("click", (e) => {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: "smooth" });
            });
        }

        const navLinks = header.querySelector(".nav-links");
        if (navLinks) {
            ensureIndicator(navLinks);
            attachContinuousNav(header);
            const positionActive = () => {
                const activeLink = navLinks.querySelector("#recipe-top-tab") || navLinks.querySelector(".active");
                if (activeLink) updateIndicator(navLinks, activeLink, false);
            };
            positionActive();
            requestAnimationFrame(positionActive);
            setTimeout(positionActive, 40);
            setTimeout(positionActive, 120);
        }
    }

    let cachedPrimaryNavbar = null;

    function initNavbars() {
        if (typeof document === "undefined") return;
        if (typeof window !== "undefined" && typeof window.initActivePageContent === "function") {
            window.initActivePageContent();
        }
        const headers = document.querySelectorAll("header.navbar");
        cachedPrimaryNavbar = headers[0] || null;
        headers.forEach(header => {
            const hasExplicitAttr = header.hasAttribute("data-current") ||
                header.hasAttribute("data-nav") ||
                header.hasAttribute("data-back");

            if (hasExplicitAttr) {
                renderNavbar(header);
                attachContinuousNav(header);
            } else if (header.querySelector(".nav-links")) {
                attachContinuousNav(header);
            }
        });
    }

    if (typeof document !== "undefined") {
        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", initNavbars);
        } else {
            initNavbars();
        }

        // Sticky scrolled border toggle + single-slot "the kitchen" <-> "the menu" scroll-spy
        window.addEventListener("scroll", () => {
            const navbar = cachedPrimaryNavbar || document.querySelector("header.navbar");
            if (!navbar || navbar.getAttribute("data-recipe-nav-mode") === "breadcrumb") return;
            navbar.classList.toggle("is-scrolled", window.scrollY > 20);

            if (isTransitioning || Date.now() < scrollSpyLockUntil) return;
            if (navbar.getAttribute("data-current") !== "kitchen") return;
            const menuEl = document.getElementById("menu");
            if (!menuEl || typeof menuEl.getBoundingClientRect !== "function") return;
            const threshold = Math.max(180, (window.innerHeight || 800) * 0.42);
            const inMenu = menuEl.getBoundingClientRect().top <= threshold;
            syncKitchenSlot(navbar, inMenu, false);
        }, { passive: true });

        window.addEventListener("popstate", () => {
            const header = cachedPrimaryNavbar || document.querySelector("header.navbar");
            if (header && (header.hasAttribute("data-nav") || header.hasAttribute("data-current"))) {
                const navConfig = getNavConfig(header);
                const detectedId = detectCurrentId(navConfig);
                const currentRoute = header.getAttribute("data-current");

                if (detectedId === currentRoute) {
                    const behavior = isReducedMotionPreferred() ? "auto" : "smooth";
                    scrollSpyLockUntil = Date.now() + 700;
                    if (currentRoute === "kitchen") {
                        syncKitchenSlot(header, window.location.hash === "#menu", false);
                    }
                    if (!window.location.hash) {
                        window.scrollTo({ top: 0, behavior });
                    } else {
                        const target = document.getElementById(window.location.hash.slice(1));
                        if (target) target.scrollIntoView({ behavior });
                    }
                    return;
                }

                performPageTransition(window.location.href, detectedId, false);
            }
        });
    }

    if (typeof window !== "undefined") {
        window.withFileIndex = withFileIndex;
        window.getRecipeModesConfig = getRecipeModesConfig;
        window.renderSiteNavbar = renderNavbar;
        window.initSiteNavbars = initNavbars;
        window.renderRecipeNavbar = renderRecipeNavbar;
        window.ensureInkFilterDefs = ensureInkFilterDefs;
        window.updateNavIndicator = updateIndicator;
        window.updateNavGhostIndicator = updateGhostIndicator;
        window.setNavPressedState = setPressedState;
        window.configureInkNavbar = configureInkNavbar;
        window.INK_NAV_DEFAULTS = INK_NAV_DEFAULTS;
        window.INK_BRUSH_PATHS = INK_BRUSH_PATHS;
    }
})();
