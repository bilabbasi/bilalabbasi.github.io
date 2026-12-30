/**
 * Recipe Engine for Bilal Abbasi's Personal Website
 * Renders recipe data (YAML inside JS) into responsive Side-by-Side and Step-by-Step layouts.
 */

(function () {
    let currentRecipeTitle = "";
    let currentRecipeStorageKey = "";
    const checkedIngredientIndices = new Set();
    const checkedStepIndices = new Set();
    let wakeLockSentinel = null;
    let wakeLockAttempted = false;

    function getRecipeStorageKey(title) {
        const pathPart = (typeof window !== "undefined" && window.location && window.location.pathname) || "";
        const slugMatch = pathPart.match(/\/recipes\/([^/]+)/);
        const slug = (slugMatch && slugMatch[1]) || String(title || "recipe").toLowerCase().replace(/[^a-z0-9]+/g, "_");
        return `kitchen_state:${slug}`;
    }

    function loadPersistedRecipeState(key) {
        checkedIngredientIndices.clear();
        checkedStepIndices.clear();
        if (!key) return;
        try {
            if (!window.localStorage) return;
            const raw = window.localStorage.getItem(key);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed.ingredients)) {
                parsed.ingredients.forEach(idx => checkedIngredientIndices.add(String(idx)));
            }
            if (Array.isArray(parsed.steps)) {
                parsed.steps.forEach(idx => checkedStepIndices.add(String(idx)));
            }
        } catch (e) {}
    }

    function savePersistedRecipeState() {
        if (!currentRecipeStorageKey) return;
        try {
            if (!window.localStorage) return;
            if (checkedIngredientIndices.size === 0 && checkedStepIndices.size === 0) {
                window.localStorage.removeItem(currentRecipeStorageKey);
            } else {
                window.localStorage.setItem(currentRecipeStorageKey, JSON.stringify({
                    ingredients: Array.from(checkedIngredientIndices),
                    steps: Array.from(checkedStepIndices)
                }));
            }
        } catch (e) {}
    }

    function updateResetButtonsVisibility() {
        const hasAny = checkedIngredientIndices.size > 0 || checkedStepIndices.size > 0;
        document.querySelectorAll('.recipe-progress-reset, .mobile-reset-bar').forEach(el => {
            el.classList.toggle('is-visible', hasAny);
        });
    }

    async function requestCookingWakeLock() {
        if (wakeLockAttempted || wakeLockSentinel || typeof navigator === "undefined" || !navigator.wakeLock) return;
        wakeLockAttempted = true;
        try {
            wakeLockSentinel = await navigator.wakeLock.request("screen");
            wakeLockSentinel.addEventListener("release", () => {
                wakeLockSentinel = null;
            });
        } catch (e) {
            wakeLockSentinel = null;
        }
    }

    function prefersReducedMotion() {
        return typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }

    function getRecipeModesConfig() {
        if (typeof window !== "undefined" && typeof window.getRecipeModesConfig === "function") {
            return window.getRecipeModesConfig();
        }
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

    // Shared procedural Qalam SVG stroke paths (reuses nav.js INK_BRUSH_PATHS when loaded)
    function renderQalamStrokeGroup(groupClass, transformAttr = "") {
        const paths = (typeof window !== "undefined" && window.INK_BRUSH_PATHS) || {
            BLEED: "M 0.8,9.3 C 5,4.9 22,3.8 60,4.4 C 108,5.0 156,5.8 200,5.4 C 219,5.3 233,6.2 239.6,7.5 C 232,9.3 214,10.1 190,10.0 C 144,9.8 96,11.2 48,11.5 C 18,11.7 5,10.9 0.8,9.3 Z",
            WASH: "M 1.2,9.2 C 6,5.4 22,4.4 60,4.9 C 108,5.4 156,6.1 200,5.8 C 218,5.7 232,6.5 239.2,7.5 C 231,8.9 214,9.6 192,9.5 C 146,9.3 98,10.6 50,10.9 C 20,11.1 6,10.5 1.2,9.2 Z",
            CORE_REST: "M 1.8,9.1 C 7,5.8 24,4.8 62,5.2 C 108,5.7 154,6.4 196,6.1 C 214,6.0 228,6.7 236.5,7.6 C 226,8.7 208,9.2 188,9.1 C 144,8.9 98,10.2 52,10.5 C 22,10.7 8,10.2 1.8,9.1 Z",
            BRISTLES: "M 182,5.9 C 204,5.7 224,6.2 239.4,7.1 M 176,9.3 C 200,9.5 220,9.0 237.8,8.2 M 14,10.4 C 42,10.9 78,10.6 114,9.9",
            DRY_STREAKS: "M 164,7.4 C 190,7.2 214,7.4 234,7.6"
        };
        const tAttr = transformAttr ? ` transform="${transformAttr}"` : "";
        return `
            <g class="${groupClass}"${tAttr}>
                <path class="nav-ink-bleed-path" d="${paths.BLEED}" />
                <path class="nav-ink-wash-path" d="${paths.WASH}" />
                <path class="nav-ink-core-path" d="${paths.CORE_REST}" />
                <path class="nav-ink-bristles-path" d="${paths.BRISTLES}" />
                <path class="nav-ink-dry-path" d="${paths.DRY_STREAKS}" />
            </g>`;
    }

    function normalizeRecipeMode(mode) {
        if (mode === "long" || mode === "step-by-step") return "long";
        return "short";
    }

    // Helper function to dynamically load nav.js if not already present
    function ensureNavComponent() {
        const navbarEl = document.querySelector("header.navbar");
        if (typeof window.renderRecipeNavbar !== "undefined") {
            if (typeof window.ensureInkFilterDefs === "function") {
                window.ensureInkFilterDefs();
            }
            if (navbarEl && currentRecipeTitle) {
                window.renderRecipeNavbar(navbarEl, currentRecipeTitle, "../../");
            }
            return;
        }
        if (document.querySelector('script[data-nav-loader]')) {
            return;
        }
        const s = document.createElement("script");
        s.setAttribute("data-nav-loader", "true");
        s.src = "../../../nav.js";
        s.defer = true;
        s.onload = () => {
            if (typeof window.ensureInkFilterDefs === "function") {
                window.ensureInkFilterDefs();
            }
            const nb = document.querySelector("header.navbar");
            if (nb && currentRecipeTitle && typeof window.renderRecipeNavbar === "function") {
                window.renderRecipeNavbar(nb, currentRecipeTitle, "../../");
                const isLong = document.getElementById('step-by-step')?.style.display !== 'none';
                syncNavbarModeButtons(isLong ? 'long' : 'short');
                updateNavbarScrollState();
            }
        };
        document.head.appendChild(s);
    }
    function renderIllustrationCreditHtml(extraClass = "") {
        const credit = (typeof KITCHEN_CONFIG !== "undefined" && KITCHEN_CONFIG.credits) || null;
        if (!credit || !credit.name || !credit.url) return "";
        const cls = extraClass ? `illustration-credit ${extraClass}` : "illustration-credit";
        return `<p class="${cls}">${escapeHtml(credit.label || "illustrations by")} <a href="${escapeHtml(credit.url)}" target="_blank" rel="noopener noreferrer" class="illustration-credit-link">${escapeHtml(credit.name)}<svg class="illustration-credit-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg></a></p>`;
    }

    // 1. Build the base HTML markup if not already present
    function ensureBaseMarkup() {
        const root = document.getElementById("recipe-root") || document.body;
        if (root.querySelector(".app-wrapper")) {
            return; // Already present
        }

        const hash = window.location.hash;
        const isLongMode = hash === '#long' || hash === '#step-by-step';
        const modes = getRecipeModesConfig();

        const markup = `
        <div class="app-wrapper">
            <header class="navbar" data-back="../../" data-back-label="← the kitchen">
                <nav class="nav-container" aria-label="Main Navigation">
                    <ul class="nav-links">
                        <li class="nav-item"><a href="../../" class="active" id="kitchen-tab">← the kitchen</a></li>
                    </ul>
                </nav>
            </header>

            <!-- Hero Section (First Page) -->
            <section class="hero-section">
                <!-- Main Content Area: Split into two columns -->
                <main class="main-content" id="me">
                    <!-- Left Column: Biography headings and list of links -->
                    <div class="info-column">
                        <div class="heading-group">
                            <h1 class="main-title" id="main-title">loading...</h1>
                            <h2 class="main-subtitle" id="main-subtitle"></h2>
                        </div>

                        <p class="bio-paragraph" id="bio-text">loading...</p>
                        <p class="recipe-cover-meta" id="recipe-cover-meta" hidden></p>

                        <div class="external-links" id="links-list"></div>
                    </div>

                    <!-- Right Column: Visual Sketch -->
                    <div class="visual-column">
                        <div class="sketch-container">
                            <img src="../../../assets/kitchen_sketch.png" alt="Recipe illustration" class="sketch-img">
                        </div>
                    </div>
                </main>

                ${renderIllustrationCreditHtml("hero-illustration-credit")}

                <!-- Mode selectors pointing to the short/long recipe layouts below (always neutral entry triggers) -->
                <div class="recipe-indicators" id="recipe-indicators" role="group" aria-label="Recipe layout view">
                    <div class="recipe-indicators-row">
                        <button type="button" class="scroll-indicator" id="indicator-short" data-mode="short" data-caption="${escapeHtml(modes.short.caption)}" onclick="selectRecipeMode('short')">
                            <span class="scroll-text">${escapeHtml(modes.short.label)}</span>
                            <span class="recipe-mode-touch-hint" aria-hidden="true">all at once</span>
                            <svg class="scroll-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                                <polyline points="6 9 12 15 18 9"></polyline>
                            </svg>
                        </button>
                        <span class="recipe-indicators-divider" aria-hidden="true">|</span>
                        <button type="button" class="scroll-indicator" id="indicator-long" data-mode="long" data-caption="${escapeHtml(modes.long.caption)}" onclick="selectRecipeMode('long')">
                            <span class="scroll-text">${escapeHtml(modes.long.label)}</span>
                            <span class="recipe-mode-touch-hint" aria-hidden="true">step by step</span>
                            <svg class="scroll-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                                <polyline points="6 9 12 15 18 9"></polyline>
                            </svg>
                        </button>
                    </div>
                    <div class="recipe-mode-caption" id="recipe-mode-caption" aria-live="polite">
                        <span class="recipe-mode-caption-item" data-caption-mode="short">${escapeHtml(modes.short.caption)}</span>
                        <span class="recipe-mode-caption-item" data-caption-mode="long">${escapeHtml(modes.long.caption)}</span>
                    </div>
                </div>
            </section>

            <!-- Menu Section (Second Page / Short View) -->
            <section class="menu-section" id="menu" style="${isLongMode ? 'display: none;' : ''}">
                <div class="menu-title-row">
                    <h2 class="menu-title">the recipe</h2>
                    <div class="menu-title-actions">
                        <span class="desktop-strike-hint" id="desktop-strike-hint" aria-hidden="true">click any ingredient or step to cross off</span>
                        <button type="button" class="recipe-progress-reset" aria-label="Reset crossed-off items">reset</button>
                    </div>
                </div>

                <div class="mobile-menu-tabs" id="mobile-menu-tabs" role="tablist" aria-label="Recipe sections">
                    <button type="button" class="mobile-menu-tab is-active" id="mobile-tab-ingredients" role="tab" aria-selected="true" aria-controls="menu-col-ingredients" data-pane="0">
                        <span class="mobile-menu-tab-label">ingredients</span>
                    </button>
                    <button type="button" class="mobile-menu-tab" id="mobile-tab-steps" role="tab" aria-selected="false" aria-controls="menu-col-steps" data-pane="1">
                        <span class="mobile-menu-tab-label">steps</span>
                    </button>
                    <span class="mobile-menu-tab-indicator" id="mobile-menu-tab-indicator" aria-hidden="true"></span>
                </div>

                <div class="menu-grid" id="menu-grid">
                    <!-- INGREDIENTS COLUMN -->
                    <div class="menu-column" id="menu-col-ingredients">
                        <h3 class="column-title">ingredients</h3>
                        <div class="menu-items" id="ingredients-list-container"></div>
                    </div>

                    <!-- STEPS COLUMN -->
                    <div class="menu-column steps-column" id="menu-col-steps">
                        <h3 class="column-title">steps</h3>
                        <div class="steps-scroll-wrapper">
                            <div class="menu-items steps-scroll-container" id="steps-scroll-container"></div>
                            <button type="button" class="scroll-down-btn" id="scroll-steps-btn" aria-label="Scroll steps down">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                                    <line x1="12" y1="5" x2="12" y2="19"></line>
                                    <polyline points="19 12 12 19 5 12"></polyline>
                                </svg>
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Footer -->
                <footer class="footer">
                    <p>&copy; 2026 Bilal Abbasi. All rights reserved.</p>
                    ${renderIllustrationCreditHtml("footer-illustration-credit")}
                </footer>
            </section>

            <!-- Step-by-Step Section (Alternative View / Long Walkthrough View) -->
            <section class="step-by-step-section" id="step-by-step" style="${isLongMode ? '' : 'display: none;'}">
                <!-- Centered Ingredients Page -->
                <div class="step-page ingredients-centered-page" id="step-page-ingredients" data-step="0">
                    <div class="centered-ingredients-content">
                        <div class="ingredients-centered-header">
                            <h2 class="ingredients-centered-title">mise en place</h2>
                            <button type="button" class="recipe-progress-reset" aria-label="Reset crossed-off items">reset</button>
                        </div>
                        <div class="ingredients-centered-list" id="ingredients-centered-list"></div>
                    </div>
                </div>

                <!-- Split steps layout (Sticky image on left, scrolling steps on right) -->
                <div class="split-steps-container">
                    <!-- Sticky Visual Column -->
                    <div class="visual-sticky-column">
                        <div class="sticky-sketch-container">
                            <div class="sketch-layers" id="sketch-layers"></div>
                        </div>
                        <div class="mobile-qalam-label" id="mobile-qalam-label" aria-hidden="true">mise en place</div>
                        <div class="mobile-qalam-progress-track" id="mobile-qalam-progress-track" aria-label="Step progress" role="slider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                            <svg class="qalam-track-svg" viewBox="0 0 240 16" preserveAspectRatio="none" focusable="false" aria-hidden="true">
                                <defs>
                                    <clipPath id="mobile-qalam-clip">
                                        <rect id="mobile-qalam-clip-rect" x="-5" y="-10" width="0" height="40" />
                                    </clipPath>
                                </defs>
                                <!-- Incomplete Grey Calligraphic Wash Track -->
                                ${renderQalamStrokeGroup("qalam-stroke-grey")}
                                <!-- Foreground Active Terracotta Qalam Stroke (Clipped to scroll progress) -->
                                <g clip-path="url(#mobile-qalam-clip)">
                                    ${renderQalamStrokeGroup("qalam-stroke-active")}
                                </g>
                            </svg>
                            <div class="mobile-qalam-progress-markers" id="mobile-qalam-progress-markers"></div>
                        </div>
                    </div>

                    <!-- Scrolling Steps Column -->
                    <div class="steps-scrolling-column" id="steps-scrolling-column"></div>
                </div>

                <!-- Footer for Step-by-Step view -->
                <footer class="footer">
                    <p>&copy; 2026 Bilal Abbasi. All rights reserved.</p>
                    ${renderIllustrationCreditHtml("footer-illustration-credit")}
                </footer>
            </section>
        </div>
        `;
        root.innerHTML = markup;

        // Ensure stationary progress bar is attached directly to document.body outside scrolling wrappers
        let progressContainer = document.getElementById("qalam-progress-container");
        if (!progressContainer) {
            progressContainer = document.createElement("aside");
            progressContainer.className = "qalam-progress-container";
            progressContainer.id = "qalam-progress-container";
            progressContainer.setAttribute("aria-label", "Step progress");
            progressContainer.innerHTML = `
                <div class="qalam-progress-tooltip" id="qalam-progress-tooltip"></div>
                <div class="qalam-progress-track">
                    <svg class="qalam-track-svg" viewBox="0 0 16 240" preserveAspectRatio="none" focusable="false" aria-hidden="true">
                        <defs>
                            <clipPath id="progress-ink-clip">
                                <rect id="progress-clip-rect" x="-50" y="0" width="100" height="0" />
                            </clipPath>
                        </defs>
                        <!-- Incomplete Track (Greyed-out procedural qalam stroke) -->
                        ${renderQalamStrokeGroup("qalam-stroke-grey", "matrix(0 1 -1 0 16 0)")}
                        <!-- Foreground Active Track (Terracotta procedural qalam stroke, clipped to progress) -->
                        <g clip-path="url(#progress-ink-clip)">
                            ${renderQalamStrokeGroup("qalam-stroke-active", "matrix(0 1 -1 0 16 0)")}
                        </g>
                    </svg>
                    <div class="qalam-progress-markers" id="qalam-progress-markers"></div>
                </div>
            `;
            document.body.appendChild(progressContainer);
        } else if (progressContainer.parentElement !== document.body) {
            document.body.appendChild(progressContainer);
        }

        // Single floating footnote card mounted on body so it never clips inside scroll containers
        let footnotePopover = document.getElementById("footnote-popover");
        if (!footnotePopover) {
            footnotePopover = document.createElement("div");
            footnotePopover.className = "footnote-popover";
            footnotePopover.id = "footnote-popover";
            footnotePopover.setAttribute("role", "dialog");
            footnotePopover.setAttribute("aria-label", "Ingredient note");
            footnotePopover.hidden = true;
            footnotePopover.innerHTML = `
                <div class="footnote-popover-header">
                    <span class="footnote-popover-label" id="footnote-popover-label"></span>
                    <button type="button" class="footnote-popover-close" id="footnote-popover-close" aria-label="Close note">&times;</button>
                </div>
                <p class="footnote-popover-text" id="footnote-popover-text"></p>
            `;
            document.body.appendChild(footnotePopover);
        } else if (footnotePopover.parentElement !== document.body) {
            document.body.appendChild(footnotePopover);
        }
    }

    // Helper function to normalize and resolve image paths
    function resolveImagePath(imgPath) {
        if (!imgPath) return '';
        if (imgPath.startsWith('http://') || imgPath.startsWith('https://') || imgPath.startsWith('/') || imgPath.startsWith('data:')) {
            return imgPath;
        }
        // Normalize paths pointing to shared root assets
        if (imgPath.startsWith('../../../assets/')) {
            return imgPath;
        }
        if (imgPath.startsWith('../../assets/')) {
            return '../' + imgPath;
        }
        if (imgPath.startsWith('../assets/')) {
            return '../../' + imgPath;
        }
        // If recipe references "assets/..." but file is shared root asset kitchen_sketch
        if (imgPath.includes('kitchen_sketch')) {
            return '../../../assets/' + imgPath.replace(/^(\.\/)?assets\//, '');
        }
        // Recipe-local asset (e.g., "assets/step1.png" or "./assets/step1.png")
        return imgPath;
    }

    const IMPLICIT_INGREDIENT_FORMS = new Set([
        "whole", "dry", "liquid", "powder", "melted", "granulated", "plain", "ground"
    ]);

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function formatInlineUrduParentheticalsHtml(rawText) {
        const escaped = escapeHtml(rawText || "");
        return escaped.replace(/\(([^()]*[\u0600-\u06FF][^()]*)\)/g, (_, urInner) => {
            return `<span class="urdu-paren">(<bdi lang="ur" dir="rtl" class="urdu-inline">${urInner}</bdi>)</span>`;
        });
    }

    function formatIngredientItem(entry) {
        if (!entry || typeof entry !== "object") {
            const raw = typeof entry === "string" ? entry : "";
            return { text: raw, html: formatInlineUrduParentheticalsHtml(raw), note: "" };
        }
        const catalog = (typeof INGREDIENT_CATALOG !== "undefined")
            ? INGREDIENT_CATALOG
            : { ingredients: {}, units: {} };
        const nameKey = entry.name || entry.id || "";
        const item = (catalog.ingredients && catalog.ingredients[nameKey]) || {
            en: String(nameKey).replace(/_/g, " "),
            ur: "",
            default_form: "whole"
        };
        const form = entry.form || entry.mode || item.default_form || "whole";
        const unitKey = entry.unit || "";
        const suppressWholeUnit = unitKey === "whole" && form !== "whole";
        const effectiveUnitKey = suppressWholeUnit ? "" : unitKey;
        const unitObj = (effectiveUnitKey && catalog.units && catalog.units[effectiveUnitKey]) || null;
        const unitLabel = unitObj ? unitObj.en : effectiveUnitKey;

        const amountRaw = (entry.amount !== undefined && entry.amount !== null)
            ? String(entry.amount).trim()
            : "";

        let namePart = item.en;
        if (form === "paste") {
            namePart = `${item.en} paste`;
        } else if (form && !IMPLICIT_INGREDIENT_FORMS.has(form)) {
            namePart = `${item.en}, ${form}`;
        }

        const isQuantified = /^\d/.test(amountRaw);
        let baseText = "";
        if (amountRaw && unitLabel) {
            const sep = unitLabel === "g" ? "" : " ";
            baseText = `${amountRaw}${sep}${unitLabel} ${namePart}`;
        } else if (amountRaw && isQuantified) {
            baseText = `${amountRaw} ${namePart}`;
        } else if (amountRaw) {
            baseText = `${namePart}, ${amountRaw}`;
        } else {
            baseText = namePart;
        }

        const mainText = item.ur ? `${baseText} (${item.ur})` : baseText;
        const mainHtml = item.ur
            ? `${escapeHtml(baseText)} <span class="urdu-paren">(<bdi lang="ur" dir="rtl" class="urdu-inline">${escapeHtml(item.ur)}</bdi>)</span>`
            : escapeHtml(baseText);

        const note = (typeof entry.note === "string") ? entry.note.trim() : "";
        return { text: mainText, html: mainHtml, note };
    }

    function renderStepInlineIngredientsHtml(sec) {
        if (!sec || typeof sec !== "object") return "";
        const stepIngs = Array.isArray(sec.ingredients) ? sec.ingredients : [];
        const stepTools = Array.isArray(sec.tools) ? sec.tools : [];
        if (stepIngs.length === 0 && stepTools.length === 0) return "";

        const catalog = (typeof INGREDIENT_CATALOG !== "undefined") ? INGREDIENT_CATALOG : { tools: {} };
        const ingParts = stepIngs.map(entry => {
            const formatted = formatIngredientItem(entry);
            return formatted.text.replace(/\s*\([^()]*[\u0600-\u06FF][^()]*\)/g, "").trim();
        }).filter(Boolean);
        const toolParts = stepTools.map(toolKey => {
            const tool = catalog.tools && catalog.tools[toolKey];
            return (tool && tool.en ? tool.en : String(toolKey).replace(/_/g, " ")).toLowerCase();
        }).filter(Boolean);

        return `
            <div class="step-inline-ingredients">
                <span class="step-inline-ingredients-label">for this step</span>
                ${ingParts.length > 0 ? `<p class="step-inline-ingredients-list">${escapeHtml(ingParts.join(" · "))}</p>` : ""}
                ${toolParts.length > 0 ? `<p class="step-inline-ingredients-tools">tools: ${escapeHtml(toolParts.join(", "))}</p>` : ""}
            </div>
        `;
    }

    function buildCoverMetaText(recipe) {
        const parts = [];
        if (recipe.time) parts.push(String(recipe.time).trim());
        if (recipe.serves) parts.push(`serves ${String(recipe.serves).trim()}`);
        const catalog = (typeof INGREDIENT_CATALOG !== "undefined") ? INGREDIENT_CATALOG : { tools: {} };
        const toolSet = new Set();
        (recipe.steps || []).forEach(sec => {
            if (sec && Array.isArray(sec.tools)) {
                sec.tools.forEach(tKey => {
                    const t = catalog.tools && catalog.tools[tKey];
                    toolSet.add((t && t.en ? t.en : String(tKey).replace(/_/g, " ")).toLowerCase());
                });
            }
        });
        if (toolSet.size > 0) {
            parts.push(`tools: ${Array.from(toolSet).join(", ")}`);
        }
        return parts.join(" · ");
    }

    // Render Recipe Content
    function renderRecipe(recipe) {
        currentRecipeTitle = (recipe.title || "the recipe").toLowerCase();
        const navbarEl = document.querySelector("header.navbar");
        if (navbarEl) {
            navbarEl.setAttribute("data-recipe-title", currentRecipeTitle);
            if (typeof window.renderRecipeNavbar === "function") {
                window.renderRecipeNavbar(navbarEl, currentRecipeTitle, "../../");
            }
        }
        ensureNavComponent();

        const rootEl = document.getElementById('recipe-root');
        if (window.RecipeFloatingStage) {
            window.RecipeFloatingStage.applyFloatingLensCssVars(rootEl);
        }

        // 1. Update Title and Headers
        currentRecipeStorageKey = getRecipeStorageKey(recipe.title);
        loadPersistedRecipeState(currentRecipeStorageKey);

        document.title = (recipe.title || "Recipe") + " — the kitchen";
        const titleEl = document.getElementById("main-title");
        if (titleEl) titleEl.textContent = recipe.title || "Recipe Name";

        const subtitleEl = document.getElementById("main-subtitle");
        if (subtitleEl) {
            const subText = recipe.subtitle || "";
            if (/[\u0600-\u06FF]/.test(subText)) {
                subtitleEl.innerHTML = `<bdi lang="ur" dir="rtl">${escapeHtml(subText)}</bdi>`;
            } else {
                subtitleEl.textContent = subText;
            }
        }

        const bioEl = document.getElementById("bio-text");
        if (bioEl) bioEl.textContent = recipe.description || "";

        const coverMetaEl = document.getElementById("recipe-cover-meta");
        if (coverMetaEl) {
            const metaText = buildCoverMetaText(recipe);
            coverMetaEl.textContent = metaText;
            coverMetaEl.hidden = !metaText;
        }

        const defaultRecipeImg = resolveImagePath(recipe.image || '../../../assets/kitchen_sketch.png');
        const mainImgEl = document.querySelector(".sketch-img");
        if (mainImgEl) {
            mainImgEl.src = defaultRecipeImg;
        }

        // 2. Render Ingredients Column (Side-by-Side View)
        const ingredientsContainer = document.getElementById("ingredients-list-container");
        if (recipe.ingredients && recipe.ingredients.length > 0) {
            let ingIdx = 0;
            const footnotes = [];
            const sectionsHtml = recipe.ingredients.map(sec => `
                <div class="recipe-section">
                    <h4 class="recipe-section-title">
                        <button type="button" class="recipe-section-toggle" aria-expanded="true">
                            <span>${formatInlineUrduParentheticalsHtml(sec.section || "")}</span>
                            <svg class="collapse-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                                <polyline points="6 9 12 15 18 9"></polyline>
                            </svg>
                        </button>
                    </h4>
                    <div class="recipe-section-content">
                        ${(sec.items || []).map(item => {
                            const formatted = formatIngredientItem(item);
                            let footnoteSupHtml = "";
                            if (formatted.note) {
                                const fnNum = footnotes.length + 1;
                                footnotes.push({ num: fnNum, text: formatted.note });
                                footnoteSupHtml = `<sup class="ingredient-footnote-sup"><button type="button" class="ingredient-footnote-ref" data-footnote-num="${fnNum}" data-footnote-text="${escapeHtml(formatted.note)}" aria-expanded="false" aria-label="View note ${fnNum}">${fnNum}</button></sup>`;
                            }
                            const curIdx = String(ingIdx++);
                            const isChecked = checkedIngredientIndices.has(curIdx);
                            return `
                            <div class="menu-item${isChecked ? " is-checked" : ""}" data-ingredient-idx="${curIdx}" role="checkbox" tabindex="0" aria-checked="${isChecked ? "true" : "false"}">
                                <p class="recipe-description"><span class="ingredient-text">${formatted.html}</span>${footnoteSupHtml}</p>
                            </div>`;
                        }).join("")}
                    </div>
                </div>
            `).join("");

            const footnotesHtml = footnotes.length > 0
                ? `
                <aside class="recipe-footnotes" aria-label="Ingredient notes">
                    <h4 class="recipe-footnotes-title">notes</h4>
                    <ol class="recipe-footnotes-list">
                        ${footnotes.map(fn => `
                            <li class="recipe-footnote-item">
                                <span class="recipe-footnote-num">${fn.num}</span>
                                <span class="recipe-footnote-text">${escapeHtml(fn.text)}</span>
                            </li>
                        `).join("")}
                    </ol>
                </aside>`
                : "";

            const strikeHintSeen = (() => {
                try {
                    return window.localStorage && window.localStorage.getItem("kitchen_strike_hint_seen") === "1";
                } catch (e) {
                    return false;
                }
            })();
            const desktopHintEl = document.getElementById("desktop-strike-hint");
            if (desktopHintEl) {
                desktopHintEl.classList.toggle("is-dismissed", strikeHintSeen);
            }
            const mobileHintHtml = strikeHintSeen
                ? ""
                : `<p class="mobile-ingredient-hint" aria-hidden="true">tap to cross off</p>`;
            const mobileResetHtml = `<div class="mobile-reset-bar"><button type="button" class="recipe-progress-reset" aria-label="Reset crossed-off items">reset</button></div>`;

            ingredientsContainer.innerHTML = mobileResetHtml + mobileHintHtml + sectionsHtml + footnotesHtml;
        } else {
            ingredientsContainer.innerHTML = `<p class="recipe-description">No ingredients listed.</p>`;
        }

        // 3. Render Steps Column (Side-by-Side View & Step-by-Step View)
        const stepsScrollContainer = document.getElementById("steps-scroll-container");
        const sketchLayers = document.getElementById("sketch-layers");
        const stepsScrollingColumn = document.getElementById("steps-scrolling-column");

        let stepsSideBySideHtml = "";
        let stepsStepByStepHtml = "";
        let sketchLayersHtml = "";
        let globalStepCounter = 0;
        let displayStepCounter = 0;
        let globalSectionCounter = 0;

        if (recipe.steps && recipe.steps.length > 0) {
            const hasAnyStructuredSteps = recipe.steps.some(sec => sec && typeof sec === 'object' && (Array.isArray(sec.ingredients) || Array.isArray(sec.tools)));
            const forceFloatingPreview = typeof window !== 'undefined' &&
                window.location &&
                new URLSearchParams(window.location.search).get('floating') === '1';
            const floatingItems = (hasAnyStructuredSteps && window.RecipeFloatingStage)
                ? window.RecipeFloatingStage.collectRecipeItems(recipe, resolveImagePath)
                : [];
            const useFloatingStage = Boolean(
                hasAnyStructuredSteps &&
                window.RecipeFloatingStage &&
                (forceFloatingPreview || window.RecipeFloatingStage.hasCompleteAssets(floatingItems, recipe))
            );
            recipe.steps.forEach(sec => {
                globalSectionCounter++;
                const formattedSectionNum = String(globalSectionCounter).padStart(2, '0');

                let sectionTitle = "";
                let sectionImage = null;
                let sectionItems = [];

                if (typeof sec === 'string') {
                    sectionItems = [sec];
                } else if (sec && typeof sec === 'object') {
                    if (Array.isArray(sec.items)) {
                        sectionTitle = sec.section || "";
                        sectionImage = sec.image || (sec.items[0] && typeof sec.items[0] === 'object' && sec.items[0].image) || null;
                        sectionItems = sec.items;
                    } else {
                        sectionTitle = sec.section || sec.title || "";
                        sectionImage = sec.image || null;
                        sectionItems = [sec.text || sec.step || sec.description || ""];
                    }
                }

                // Side-by-Side View
                if (sectionTitle) {
                    stepsSideBySideHtml += `
                        <div class="recipe-section">
                            <h4 class="recipe-section-title">
                                <button type="button" class="recipe-section-toggle" aria-expanded="true">
                                    <span>${formatInlineUrduParentheticalsHtml(sectionTitle)}</span>
                                    <svg class="collapse-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                                        <polyline points="6 9 12 15 18 9"></polyline>
                                    </svg>
                                </button>
                            </h4>
                            <div class="recipe-section-content">
                    `;
                }

                const isAlternativeSection = /^alternative\b/i.test(sectionTitle.trim());
                const sectionStepIndices = [];
                sectionItems.forEach((item, localIdx) => {
                    globalStepCounter++;
                    if (!isAlternativeSection) displayStepCounter++;
                    const stepKey = String(globalStepCounter);
                    sectionStepIndices.push(stepKey);
                    const stepText = typeof item === 'string' ? item : (item.text || item.step || "");
                    const numForCard = isAlternativeSection ? (localIdx + 1) : displayStepCounter;
                    const formattedStepNum = String(numForCard).padStart(2, '0');
                    const isChecked = checkedStepIndices.has(stepKey);

                    stepsSideBySideHtml += `
                        <div class="menu-item step-card${isChecked ? " is-checked" : ""}" data-step="${globalStepCounter}" data-step-idx="${stepKey}" role="checkbox" tabindex="0" aria-checked="${isChecked ? "true" : "false"}">
                            <span class="step-card-num">${formattedStepNum}</span>
                            <p class="recipe-description"><span class="step-card-text">${stepText}</span></p>
                        </div>
                    `;
                });

                if (sectionTitle) {
                    stepsSideBySideHtml += `
                            </div>
                        </div>
                    `;
                }

                // Step-by-Step View
                const inlineStepIngsHtml = !useFloatingStage ? renderStepInlineIngredientsHtml(sec) : "";
                if (sectionTitle) {
                    stepsStepByStepHtml += `
                        <div class="step-slide" data-step="${globalSectionCounter}">
                            <h3 class="step-section-heading">${formatInlineUrduParentheticalsHtml(sectionTitle)}</h3>
                            ${inlineStepIngsHtml}
                            <ol class="step-section-list">
                                ${sectionItems.map((item, localIdx) => {
                                    const stepKey = sectionStepIndices[localIdx];
                                    const isChecked = checkedStepIndices.has(stepKey);
                                    const stepText = typeof item === 'string' ? item : (item.text || item.step || "");
                                    return `<li class="step-section-item${isChecked ? " is-checked" : ""}" data-step-idx="${stepKey}" role="checkbox" tabindex="0" aria-checked="${isChecked ? "true" : "false"}"><span class="step-card-text">${stepText}</span></li>`;
                                }).join("")}
                            </ol>
                        </div>
                    `;
                } else {
                    const stepKey = sectionStepIndices[0];
                    const isChecked = checkedStepIndices.has(stepKey);
                    const stepText = typeof sectionItems[0] === 'string' ? sectionItems[0] : (sectionItems[0].text || sectionItems[0].step || "");
                    stepsStepByStepHtml += `
                        <div class="step-slide" data-step="${globalSectionCounter}">
                            <span class="step-number">step ${formattedSectionNum}</span>
                            ${inlineStepIngsHtml}
                            <p class="step-text step-section-item${isChecked ? " is-checked" : ""}" data-step-idx="${stepKey}" role="checkbox" tabindex="0" aria-checked="${isChecked ? "true" : "false"}"><span class="step-card-text">${stepText}</span></p>
                        </div>
                    `;
                }

                // Visual sketch layer for this step (single sketch when floating stage is inactive)
                if (!useFloatingStage) {
                    const stepVisualSrc = resolveImagePath(sectionImage || defaultRecipeImg);
                    sketchLayersHtml += `
                        <img src="${escapeHtml(stepVisualSrc)}" alt="Step ${globalSectionCounter} visual" class="sketch-layer" data-step="${globalSectionCounter}">
                    `;
                }
            });

            stepsScrollContainer.innerHTML = stepsSideBySideHtml;
            stepsScrollingColumn.innerHTML = stepsStepByStepHtml;

            if (useFloatingStage) {
                const Floating = window.RecipeFloatingStage;
                const stepSection = document.getElementById('step-by-step');
                if (stepSection) stepSection.classList.add('is-structured-steps');

                const seedKey = recipe.title || 'recipe';

                const heroSketchContainer = document.querySelector('.hero-section .sketch-container');
                if (heroSketchContainer) {
                    heroSketchContainer.classList.add('has-floating-stage');
                    heroSketchContainer.innerHTML = Floating.renderFloatingStageHtml(floatingItems, { isStepStage: false, seedKey });
                    Floating.bindFloatingStageInteractions(heroSketchContainer);
                    Floating.layoutFloatingStage(heroSketchContainer.querySelector('.floating-stage'));
                }

                sketchLayers.innerHTML = `
                    <div class="sketch-layer active step-floating-stage-layer" data-step="all">
                        ${Floating.renderFloatingStageHtml(floatingItems, { isStepStage: true, seedKey })}
                        ${Floating.renderMobileSwipeStageHtml(floatingItems, (recipe.steps || []).length)}
                    </div>
                `;
                Floating.bindFloatingStageInteractions(sketchLayers);
                Floating.bindMobileSwipeUrduToggles(sketchLayers);
                updateStickyLayers(1);
            } else {
                sketchLayers.innerHTML = sketchLayersHtml;
            }
        } else {
            stepsScrollContainer.innerHTML = `<p class="recipe-description">No steps listed.</p>`;
            stepsScrollingColumn.innerHTML = `<p class="step-text">No steps listed.</p>`;
            sketchLayers.innerHTML = `<img src="${escapeHtml(defaultRecipeImg)}" alt="Recipe visual" class="sketch-layer active" data-step="1">`;
        }

        // 4. Initialize interactions & hydrate persisted checkmarks
        initInteractions();
        updateResetButtonsVisibility();
        requestAnimationFrame(() => {
            syncCheckedIngredientStrikes();
            updateIngredientsOverflowFade();
        });
    }

    // Sync the scroll-revealed navbar mode switcher active state
    function syncNavbarModeButtons(mode) {
        const normalized = normalizeRecipeMode(mode);
        const btns = document.querySelectorAll('#recipe-nav-mode-switch .recipe-nav-mode-btn');
        btns.forEach(btn => {
            const isActive = btn.getAttribute('data-mode') === normalized;
            btn.classList.toggle('is-active', isActive);
            btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });
    }

    let cachedNavbarEl = null;
    let cachedHeroEl = null;
    let lastNavbarScrolled = null;
    let lastNavbarPastCover = null;

    // Reveal the subtle bottom hairline on scroll and the navbar mode switcher once past the hero cover
    function updateNavbarScrollState() {
        const navbarEl = cachedNavbarEl || (cachedNavbarEl = document.querySelector('header.navbar'));
        if (!navbarEl) return false;
        const isScrolled = window.scrollY > 12;
        if (isScrolled !== lastNavbarScrolled) {
            lastNavbarScrolled = isScrolled;
            navbarEl.classList.toggle('is-scrolled', isScrolled);
        }

        const heroEl = cachedHeroEl || (cachedHeroEl = document.querySelector('.hero-section'));
        if (!heroEl) {
            if (lastNavbarPastCover !== false) {
                lastNavbarPastCover = false;
                navbarEl.classList.remove('is-in-recipe');
            }
            return false;
        }
        const navH = window.innerWidth <= 900 ? 48 : 60;
        const pastCover = heroEl.getBoundingClientRect().bottom <= navH + 80;
        if (pastCover !== lastNavbarPastCover) {
            lastNavbarPastCover = pastCover;
            navbarEl.classList.toggle('is-in-recipe', pastCover);
        }
        return pastCover;
    }

    // Scroll directly to the top of a recipe section without letting WebKit scroll-snap clamp back to the hero cover
    function scrollToRecipeSection(sectionEl, instant = false) {
        if (!sectionEl) return;
        const navH = window.innerWidth <= 900 ? 48 : 60;
        const getTargetY = () => Math.max(0, Math.round(sectionEl.getBoundingClientRect().top + window.scrollY - navH));

        if (!instant) {
            window.scrollTo({ top: getTargetY(), behavior: 'smooth' });
            return;
        }

        const htmlEl = document.documentElement;
        const prevSnap = htmlEl.style.scrollSnapType;
        const prevBehavior = htmlEl.style.scrollBehavior;
        htmlEl.style.scrollSnapType = 'none';
        htmlEl.style.scrollBehavior = 'auto';

        const pin = () => {
            window.scrollTo(0, getTargetY());
            updateNavbarScrollState();
        };
        pin();
        requestAnimationFrame(() => {
            pin();
            requestAnimationFrame(() => {
                htmlEl.style.scrollSnapType = prevSnap;
                htmlEl.style.scrollBehavior = prevBehavior;
                updateNavbarScrollState();
            });
        });
    }

    let activeFootnoteBtn = null;
    let footnoteHideTimer = null;
    let footnoteOpenScrollY = 0;
    let footnoteOpenContainerTop = 0;
    let footnoteOpenContainerEl = null;

    function closeFootnotePopover(restoreFocus = false) {
        const popover = document.getElementById("footnote-popover");
        const prevBtn = activeFootnoteBtn;
        if (prevBtn) {
            prevBtn.classList.remove("is-open");
            prevBtn.setAttribute("aria-expanded", "false");
            activeFootnoteBtn = null;
        }
        if (popover && !popover.hidden) {
            popover.classList.remove("is-visible");
            if (footnoteHideTimer) clearTimeout(footnoteHideTimer);
            footnoteHideTimer = setTimeout(() => {
                footnoteHideTimer = null;
                if (!activeFootnoteBtn) popover.hidden = true;
            }, 190);
        }
        if (restoreFocus && prevBtn && typeof prevBtn.focus === "function") {
            prevBtn.focus();
        }
    }

    function openFootnotePopover(btn) {
        const popover = document.getElementById("footnote-popover");
        if (!popover || !btn) return;

        if (activeFootnoteBtn === btn) {
            closeFootnotePopover(false);
            return;
        }

        if (footnoteHideTimer) {
            clearTimeout(footnoteHideTimer);
            footnoteHideTimer = null;
        }
        if (activeFootnoteBtn) {
            activeFootnoteBtn.classList.remove("is-open");
            activeFootnoteBtn.setAttribute("aria-expanded", "false");
        }

        const fnNum = btn.getAttribute("data-footnote-num") || "";
        const fnText = btn.getAttribute("data-footnote-text") || "";
        const labelEl = document.getElementById("footnote-popover-label");
        const textEl = document.getElementById("footnote-popover-text");
        if (labelEl) labelEl.textContent = fnNum ? `note ${fnNum}` : "note";
        if (textEl) textEl.textContent = fnText;

        activeFootnoteBtn = btn;
        footnoteOpenScrollY = window.scrollY || 0;
        footnoteOpenContainerEl = btn.closest('#ingredients-list-container, #menu-grid');
        footnoteOpenContainerTop = footnoteOpenContainerEl ? footnoteOpenContainerEl.scrollTop : 0;
        btn.classList.add("is-open");
        btn.setAttribute("aria-expanded", "true");

        popover.hidden = false;
        popover.classList.remove("is-visible", "is-below");

        if (window.innerWidth <= 900) {
            popover.style.left = "";
            popover.style.top = "";
            popover.style.removeProperty("--caret-x");
        } else {
            popover.style.left = "0px";
            popover.style.top = "0px";

            const anchorRect = btn.getBoundingClientRect();
            const cardW = popover.offsetWidth || 240;
            const cardH = popover.offsetHeight || 76;
            const margin = 16;
            const gap = 10;
            const navH = 60;

            const anchorCenterX = anchorRect.left + anchorRect.width / 2;
            const left = Math.max(margin, Math.min(window.innerWidth - cardW - margin, anchorCenterX - cardW / 2));

            let top = anchorRect.top - cardH - gap;
            let isBelow = false;
            if (top < navH + 10) {
                top = anchorRect.bottom + gap;
                isBelow = true;
            }

            const caretX = Math.max(16, Math.min(cardW - 16, anchorCenterX - left));
            popover.style.left = `${Math.round(left)}px`;
            popover.style.top = `${Math.round(top)}px`;
            popover.style.setProperty("--caret-x", `${Math.round(caretX)}px`);
            popover.classList.toggle("is-below", isBelow);
        }

        requestAnimationFrame(() => {
            if (activeFootnoteBtn === btn) {
                popover.classList.add("is-visible");
            }
        });
    }

    function bindFootnotePopoverInteractions() {
        if (document.documentElement.dataset.footnotePopoverBound) return;
        document.documentElement.dataset.footnotePopoverBound = "true";

        document.addEventListener("click", (e) => {
            const refBtn = e.target.closest(".ingredient-footnote-ref");
            if (refBtn) {
                e.stopPropagation();
                openFootnotePopover(refBtn);
                return;
            }
            if (e.target.closest("#footnote-popover-close")) {
                closeFootnotePopover(true);
                return;
            }
            if (activeFootnoteBtn && !e.target.closest("#footnote-popover")) {
                closeFootnotePopover(false);
            }
        });

        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && activeFootnoteBtn) {
                e.preventDefault();
                closeFootnotePopover(true);
            }
        });
    }

    // View mode toggling ("short" = compact overview, "long" = guided walkthrough)
    window.selectRecipeMode = function (mode, shouldScroll = true, instantSwap = false) {
        closeFootnotePopover(false);
        const normalized = normalizeRecipeMode(mode);
        const sideBySideSection = document.getElementById('menu');
        const stepByStepSection = document.getElementById('step-by-step');

        if (!sideBySideSection || !stepByStepSection) return;

        syncNavbarModeButtons(normalized);
        if (shouldScroll) {
            requestCookingWakeLock();
        }

        if (normalized === 'short') {
            // Reveal incoming section BEFORE hiding outgoing section; clear inline display so CSS flex stays active
            sideBySideSection.style.display = '';
            stepByStepSection.style.display = 'none';

            try {
                if (window.location.hash === '#long' || window.location.hash === '#step-by-step') {
                    history.replaceState(null, '', window.location.pathname + window.location.search + '#short');
                }
            } catch (e) {}

            if (shouldScroll) {
                scrollToRecipeSection(sideBySideSection, instantSwap);
            }
            syncIngredientCheckedState(document.getElementById('ingredients-list-container'));
            syncStepCheckedState();
            syncMobileMenuTabs();
            updateIngredientsOverflowFade();
            requestAnimationFrame(() => syncCheckedIngredientStrikes());
            setTimeout(() => {
                updateScrollButtonVisibility();
                updateIngredientsOverflowFade();
                syncMobileMenuTabs();
                syncCheckedIngredientStrikes();
            }, 300);
            updateQalamProgress();
        } else if (normalized === 'long') {
            populateCenteredIngredients();
            // Reveal incoming section BEFORE hiding outgoing section; clear inline display so CSS flex stays active
            stepByStepSection.style.display = '';
            sideBySideSection.style.display = 'none';
            const stepStage = document.querySelector('#sketch-layers .floating-stage');
            if (stepStage && window.RecipeFloatingStage) {
                window.RecipeFloatingStage.layoutFloatingStage(stepStage, { activeOnly: Boolean(stepStage.querySelector('.floating-item.is-inactive')) });
            }

            try {
                if (window.location.hash !== '#long') {
                    history.replaceState(null, '', window.location.pathname + window.location.search + '#long');
                }
            } catch (e) {}

            syncStepCheckedState();
            requestAnimationFrame(() => syncCheckedIngredientStrikes());
            if (shouldScroll) {
                const resumeTarget = (instantSwap && lastActiveStep && lastActiveStep > 0)
                    ? document.querySelector(`#steps-scrolling-column .step-slide[data-step="${lastActiveStep}"]`)
                    : null;
                scrollToRecipeSection(resumeTarget || stepByStepSection, instantSwap);
            }
            updateQalamProgress();
        }
    };

    function syncIngredientCheckedState(containerEl) {
        if (!containerEl) return;
        containerEl.querySelectorAll('.menu-item[data-ingredient-idx]').forEach(item => {
            const idx = item.getAttribute('data-ingredient-idx');
            const shouldBeChecked = checkedIngredientIndices.has(idx);
            item.classList.toggle('is-checked', shouldBeChecked);
            item.setAttribute('aria-checked', shouldBeChecked ? 'true' : 'false');
            if (!shouldBeChecked) {
                item.querySelectorAll('.ingredient-qalam-strike').forEach(s => s.remove());
            }
        });
    }

    function syncStepCheckedState() {
        document.querySelectorAll('[data-step-idx]').forEach(item => {
            const idx = item.getAttribute('data-step-idx');
            const shouldBeChecked = checkedStepIndices.has(idx);
            item.classList.toggle('is-checked', shouldBeChecked);
            item.setAttribute('aria-checked', shouldBeChecked ? 'true' : 'false');
            if (!shouldBeChecked) {
                item.querySelectorAll('.ingredient-qalam-strike').forEach(s => s.remove());
            }
        });
    }

    function resetAllCheckedProgress() {
        checkedIngredientIndices.clear();
        checkedStepIndices.clear();
        savePersistedRecipeState();
        syncIngredientCheckedState(document.getElementById('ingredients-list-container'));
        syncIngredientCheckedState(document.getElementById('ingredients-centered-list'));
        syncStepCheckedState();
        updateResetButtonsVisibility();
    }

    function updateIngredientsOverflowFade() {
        const container = document.getElementById('ingredients-list-container');
        if (!container) return;
        if (window.innerWidth <= 900) {
            container.classList.remove('has-overflow-bottom');
            return;
        }
        const remaining = container.scrollHeight - container.scrollTop - container.clientHeight;
        container.classList.toggle('has-overflow-bottom', remaining > 12);
    }

    function syncResponsiveTabpanelAria() {
        const isMobile = window.innerWidth <= 900;
        const pairs = [
            ['menu-col-ingredients', 'mobile-tab-ingredients'],
            ['menu-col-steps', 'mobile-tab-steps']
        ];
        pairs.forEach(([panelId, tabId]) => {
            const panel = document.getElementById(panelId);
            if (!panel) return;
            if (isMobile) {
                panel.setAttribute('role', 'tabpanel');
                panel.setAttribute('aria-labelledby', tabId);
            } else {
                panel.removeAttribute('role');
                panel.removeAttribute('aria-labelledby');
            }
        });
    }

    function populateCenteredIngredients() {
        const sourceIngredients = document.getElementById('ingredients-list-container');
        const destIngredients = document.getElementById('ingredients-centered-list');
        if (sourceIngredients && destIngredients) {
            if (destIngredients.children.length === 0) {
                destIngredients.innerHTML = sourceIngredients.innerHTML;
                destIngredients.querySelectorAll('.mobile-reset-bar').forEach(el => el.remove());
                destIngredients.querySelectorAll('.recipe-section').forEach(sec => sec.classList.remove('collapsed'));
                destIngredients.querySelectorAll('.ingredient-qalam-strike').forEach(el => el.remove());
                destIngredients.querySelectorAll('.recipe-section-toggle').forEach(btn => {
                    const label = btn.querySelector('span');
                    const staticSpan = document.createElement('span');
                    staticSpan.innerHTML = label ? label.innerHTML : escapeHtml(btn.textContent.trim());
                    btn.replaceWith(staticSpan);
                });
                // Group ingredient section columns into a row so footnotes span their exact combined width
                const sections = Array.from(destIngredients.querySelectorAll(':scope > .recipe-section'));
                if (sections.length > 0) {
                    const row = document.createElement('div');
                    row.className = 'centered-sections-row';
                    destIngredients.insertBefore(row, sections[0]);
                    sections.forEach(sec => row.appendChild(sec));
                }
            }
            syncIngredientCheckedState(destIngredients);
        }
    }

    function buildQalamStrikeLines(menuItem, animate = true) {
        const textEl = menuItem.querySelector('.ingredient-text, .step-card-text');
        if (!textEl) return;
        menuItem.querySelectorAll('.ingredient-qalam-strike').forEach(el => el.remove());

        const itemRect = menuItem.getBoundingClientRect();
        const rawRects = Array.from(textEl.getClientRects()).filter(r => r.width > 1 && r.height > 1);
        if (rawRects.length === 0) return;

        // Merge client rects on the same visual line (e.g. mixed English + Urdu RTL runs)
        const lines = [];
        rawRects.forEach(r => {
            const midY = r.top + r.height / 2;
            const existing = lines.find(l => Math.abs(l.midY - midY) < Math.max(8, r.height * 0.45));
            if (existing) {
                existing.left = Math.min(existing.left, r.left);
                existing.right = Math.max(existing.right, r.right);
                existing.top = Math.min(existing.top, r.top);
                existing.bottom = Math.max(existing.bottom, r.bottom);
                existing.midY = (existing.top + existing.bottom) / 2;
            } else {
                lines.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, midY });
            }
        });

        const strokes = lines.map((line, idx) => {
            const strike = document.createElement('span');
            strike.className = 'ingredient-qalam-strike';
            strike.setAttribute('aria-hidden', 'true');
            const leftPx = Math.max(0, line.left - itemRect.left - 3);
            const widthPx = Math.max(8, (line.right - line.left) + 6);
            const topPx = line.midY - itemRect.top;
            strike.style.left = `${leftPx.toFixed(1)}px`;
            strike.style.top = `${topPx.toFixed(1)}px`;
            strike.style.width = `${widthPx.toFixed(1)}px`;
            if (animate) {
                strike.style.transitionDelay = `${idx * 75}ms`;
            } else {
                strike.classList.add('is-drawn');
            }
            menuItem.appendChild(strike);
            return strike;
        });

        if (animate) {
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    strokes.forEach(s => s.classList.add('is-drawn'));
                });
            });
        }
    }

    function syncCheckedIngredientStrikes() {
        document.querySelectorAll(
            '#ingredients-list-container .menu-item.is-checked, ' +
            '#ingredients-centered-list .menu-item.is-checked, ' +
            '#steps-scroll-container .step-card.is-checked, ' +
            '#steps-scrolling-column .step-section-item.is-checked'
        ).forEach(item => {
            buildQalamStrikeLines(item, false);
        });
    }

    function syncMobileMenuTabs() {
        if (window.innerWidth > 900) return;
        const tabsBar = document.getElementById('mobile-menu-tabs');
        const indicator = document.getElementById('mobile-menu-tab-indicator');
        const menuGrid = document.getElementById('menu-grid');
        if (!tabsBar || !indicator || !menuGrid) return;

        const tabs = Array.from(tabsBar.querySelectorAll('.mobile-menu-tab'));
        if (tabs.length < 2) return;

        const barRect = tabsBar.getBoundingClientRect();
        if (barRect.width === 0) return;

        const labelRects = tabs.map(tab => {
            const lbl = tab.querySelector('.mobile-menu-tab-label') || tab;
            return lbl.getBoundingClientRect();
        });

        const maxScroll = Math.max(1, menuGrid.scrollWidth - menuGrid.clientWidth);
        const progress = Math.max(0, Math.min(1, menuGrid.scrollLeft / maxScroll));

        const x0 = labelRects[0].left - barRect.left;
        const w0 = labelRects[0].width;
        const x1 = labelRects[1].left - barRect.left;
        const w1 = labelRects[1].width;

        const curX = x0 + (x1 - x0) * progress;
        const curW = w0 + (w1 - w0) * progress;

        indicator.style.transform = `translate3d(${curX.toFixed(1)}px, 0, 0)`;
        indicator.style.width = `${curW.toFixed(1)}px`;
        indicator.style.opacity = '0.92';

        const activeIdx = progress >= 0.5 ? 1 : 0;
        tabs.forEach((tab, idx) => {
            const isActive = idx === activeIdx;
            tab.classList.toggle('is-active', isActive);
            tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
        });
    }

    function updateScrollButtonVisibility() {
        const stepsContainer = document.getElementById('steps-scroll-container');
        const scrollStepsBtn = document.getElementById('scroll-steps-btn');
        if (stepsContainer && scrollStepsBtn) {
            if (stepsContainer.scrollHeight > stepsContainer.clientHeight) {
                scrollStepsBtn.classList.add('visible');
            } else {
                scrollStepsBtn.classList.remove('visible');
            }
        }
    }

    function setupQalamProgressBar() {
        if (window.RecipeQalamProgress) window.RecipeQalamProgress.setupQalamProgressBar();
    }

    function updateQalamProgress() {
        if (window.RecipeQalamProgress) window.RecipeQalamProgress.updateQalamProgress();
    }

    let stepObserver = null;
    const intersectingSteps = new Set();
    let lastActiveStep = null;

    function evaluateActiveStep() {
        if (intersectingSteps.size === 0) {
            if (lastActiveStep !== 0) {
                lastActiveStep = 0;
                updateStickyLayers(0);
            }
            return;
        }

        let activeStep = null;
        let closestDistance = Infinity;
        const targetY = window.innerHeight * (window.innerWidth <= 900 ? 0.68 : 0.5);

        intersectingSteps.forEach(stepNum => {
            const slide = document.querySelector(`.step-slide[data-step="${stepNum}"]`) || document.getElementById('step-page-ingredients');
            if (slide) {
                const rect = slide.getBoundingClientRect();
                const distance = Math.abs((rect.top + rect.height / 2) - targetY);
                if (distance < closestDistance) {
                    closestDistance = distance;
                    activeStep = stepNum;
                }
            }
        });

        if (activeStep !== null && activeStep !== lastActiveStep) {
            lastActiveStep = activeStep;
            updateStickyLayers(activeStep);
        }
    }

    function initInteractions() {
        const stepsContainer = document.getElementById('steps-scroll-container');
        const scrollStepsBtn = document.getElementById('scroll-steps-btn');

        if (scrollStepsBtn && stepsContainer && !scrollStepsBtn.dataset.listenerAdded) {
            scrollStepsBtn.dataset.listenerAdded = "true";
            scrollStepsBtn.addEventListener('click', () => {
                const scrollAmount = stepsContainer.clientHeight;
                const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
                if (stepsContainer.scrollTop + stepsContainer.clientHeight >= stepsContainer.scrollHeight - 10) {
                    stepsContainer.scrollTo({ top: 0, behavior });
                } else {
                    stepsContainer.scrollBy({ top: scrollAmount, behavior });
                }
            });
        }

        if (stepsContainer && scrollStepsBtn && !stepsContainer.dataset.listenerAdded) {
            stepsContainer.dataset.listenerAdded = "true";
            stepsContainer.addEventListener('scroll', () => {
                if (stepsContainer.scrollTop + stepsContainer.clientHeight >= stepsContainer.scrollHeight - 10) {
                    scrollStepsBtn.classList.add('at-end');
                } else {
                    scrollStepsBtn.classList.remove('at-end');
                }
            }, { passive: true });
        }

        updateScrollButtonVisibility();
        updateIngredientsOverflowFade();
        syncResponsiveTabpanelAria();

        const hash = window.location.hash;
        const initialMode = (hash === '#long' || hash === '#step-by-step') ? 'long' : 'short';

        if (initialMode === 'long') {
            window.selectRecipeMode('long', false);
        }

        // Hover / keyboard focus captions underneath the cover mode buttons
        const indicatorsGroup = document.getElementById('recipe-indicators');
        const modeCaptionEl = document.getElementById('recipe-mode-caption');
        if (indicatorsGroup && modeCaptionEl && !indicatorsGroup.dataset.captionBound) {
            indicatorsGroup.dataset.captionBound = "true";
            let hideCaptionTimer = null;
            const captionItems = Array.from(modeCaptionEl.querySelectorAll('.recipe-mode-caption-item'));

            const showCaption = (btn) => {
                if (hideCaptionTimer) {
                    clearTimeout(hideCaptionTimer);
                    hideCaptionTimer = null;
                }
                const mode = btn ? btn.getAttribute('data-mode') : '';
                if (!mode) return;
                captionItems.forEach(el => {
                    el.classList.toggle('is-active', el.getAttribute('data-caption-mode') === mode);
                });
                indicatorsGroup.classList.add('is-previewing');
            };

            const scheduleHideCaption = () => {
                if (hideCaptionTimer) clearTimeout(hideCaptionTimer);
                hideCaptionTimer = setTimeout(() => {
                    hideCaptionTimer = null;
                    indicatorsGroup.classList.remove('is-previewing');
                    captionItems.forEach(el => el.classList.remove('is-active'));
                }, 90);
            };

            indicatorsGroup.querySelectorAll('.scroll-indicator').forEach(btn => {
                btn.addEventListener('mouseenter', () => showCaption(btn));
                btn.addEventListener('mouseleave', scheduleHideCaption);
                btn.addEventListener('focus', () => showCaption(btn));
                btn.addEventListener('blur', scheduleHideCaption);
            });
        }

        if (!window.recipeModeListenerAdded) {
            window.recipeModeListenerAdded = true;
            window.addEventListener('hashchange', () => {
                if (window.location.hash === '#long' || window.location.hash === '#step-by-step') {
                    window.selectRecipeMode('long', true);
                } else if (window.location.hash === '#short' || window.location.hash === '#side-by-side' || window.location.hash === '#menu') {
                    window.selectRecipeMode('short', true);
                }
            });
        }

        // Collapsible recipe sections
        document.querySelectorAll('#menu .recipe-section-toggle').forEach(toggle => {
            if (toggle.dataset.listenerAdded) return;
            toggle.dataset.listenerAdded = "true";

            toggle.addEventListener('click', () => {
                const section = toggle.closest('.recipe-section');
                if (section) {
                    const isCollapsed = section.classList.toggle('collapsed');
                    toggle.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
                    updateScrollButtonVisibility();
                    updateIngredientsOverflowFade();
                    // Re-check once the 400ms CSS collapse/expand transition finishes
                    setTimeout(() => {
                        updateScrollButtonVisibility();
                        updateIngredientsOverflowFade();
                    }, 420);
                }
            });
        });

        // Conditional reset buttons (re-bound cleanly on each render)
        document.querySelectorAll('.recipe-progress-reset').forEach(btn => {
            if (btn.dataset.resetBound) return;
            btn.dataset.resetBound = "true";
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                resetAllCheckedProgress();
            });
        });

        // Mobile & tablet stationary 2-pane tabs + horizontal swipe sync + keyboard arrows
        const tabsBar = document.getElementById('mobile-menu-tabs');
        const menuGrid = document.getElementById('menu-grid');
        if (tabsBar && menuGrid && !tabsBar.dataset.listenerAdded) {
            tabsBar.dataset.listenerAdded = "true";
            const activatePane = (paneIdx) => {
                menuGrid.scrollTo({
                    left: paneIdx * menuGrid.clientWidth,
                    behavior: prefersReducedMotion() ? 'auto' : 'smooth'
                });
            };
            tabsBar.addEventListener('click', (e) => {
                const tab = e.target.closest('.mobile-menu-tab');
                if (!tab) return;
                const paneIdx = parseInt(tab.getAttribute('data-pane'), 10) || 0;
                activatePane(paneIdx);
            });
            tabsBar.addEventListener('keydown', (e) => {
                const tabs = Array.from(tabsBar.querySelectorAll('.mobile-menu-tab'));
                const cur = tabs.indexOf(document.activeElement);
                if (cur === -1) return;
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault();
                    const next = (cur + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
                    tabs[next].focus();
                    activatePane(next);
                }
            });

            let tabScrollRaf = null;
            menuGrid.addEventListener('scroll', () => {
                if (tabScrollRaf) return;
                tabScrollRaf = requestAnimationFrame(() => {
                    tabScrollRaf = null;
                    syncMobileMenuTabs();
                });
            }, { passive: true });
        }
        syncMobileMenuTabs();
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => {
                syncMobileMenuTabs();
                syncCheckedIngredientStrikes();
                updateIngredientsOverflowFade();
            });
        }

        // Click/tap/keyboard cross-off for ingredients (side-by-side + mise en place) and steps (both views)
        const toggleCheckableItem = (containerEl, itemEl) => {
            if (!itemEl) return;
            const isChecked = itemEl.classList.toggle('is-checked');
            itemEl.setAttribute('aria-checked', isChecked ? 'true' : 'false');

            const markHintSeen = () => {
                try {
                    if (window.localStorage) window.localStorage.setItem("kitchen_strike_hint_seen", "1");
                } catch (e) {}
                document.querySelectorAll(".mobile-ingredient-hint:not(.is-dismissed), .desktop-strike-hint:not(.is-dismissed)").forEach(hintEl => {
                    hintEl.classList.add("is-dismissed");
                });
            };

            const ingIdx = itemEl.getAttribute('data-ingredient-idx');
            const stepIdx = itemEl.getAttribute('data-step-idx');
            if (ingIdx !== null) {
                if (isChecked) {
                    checkedIngredientIndices.add(ingIdx);
                    markHintSeen();
                } else {
                    checkedIngredientIndices.delete(ingIdx);
                }
                const twinId = containerEl.id === 'ingredients-centered-list'
                    ? 'ingredients-list-container'
                    : 'ingredients-centered-list';
                const twinContainer = document.getElementById(twinId);
                const twinItem = twinContainer
                    ? twinContainer.querySelector(`.menu-item[data-ingredient-idx="${ingIdx}"]`)
                    : null;
                if (twinItem) {
                    twinItem.classList.toggle('is-checked', isChecked);
                    twinItem.setAttribute('aria-checked', isChecked ? 'true' : 'false');
                    if (!isChecked) {
                        twinItem.querySelectorAll('.ingredient-qalam-strike').forEach(s => s.remove());
                    }
                }
            } else if (stepIdx !== null) {
                if (isChecked) {
                    checkedStepIndices.add(stepIdx);
                    markHintSeen();
                } else {
                    checkedStepIndices.delete(stepIdx);
                }
                document.querySelectorAll(`[data-step-idx="${stepIdx}"]`).forEach(other => {
                    if (other === itemEl) return;
                    other.classList.toggle('is-checked', isChecked);
                    other.setAttribute('aria-checked', isChecked ? 'true' : 'false');
                    if (!isChecked) {
                        other.querySelectorAll('.ingredient-qalam-strike').forEach(s => s.remove());
                    }
                });
            }

            savePersistedRecipeState();
            updateResetButtonsVisibility();

            if (isChecked) {
                buildQalamStrikeLines(itemEl, !prefersReducedMotion());
            } else {
                const existingStrikes = itemEl.querySelectorAll('.ingredient-qalam-strike');
                existingStrikes.forEach(s => {
                    s.style.transitionDelay = '0ms';
                    s.classList.remove('is-drawn');
                });
                setTimeout(() => {
                    if (!itemEl.classList.contains('is-checked')) {
                        itemEl.querySelectorAll('.ingredient-qalam-strike').forEach(s => s.remove());
                    }
                }, 380);
            }
        };

        const bindQalamStrikeContainer = (containerEl) => {
            if (!containerEl || containerEl.dataset.strikeBound) return;
            containerEl.dataset.strikeBound = "true";
            containerEl.addEventListener('click', (e) => {
                if (e.target.closest('a, button')) return;
                const itemEl = e.target.closest('.menu-item[data-ingredient-idx], .step-card[data-step-idx], .step-section-item[data-step-idx]');
                if (itemEl) toggleCheckableItem(containerEl, itemEl);
            });
            containerEl.addEventListener('keydown', (e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                if (e.target.closest('a, button')) return;
                const itemEl = e.target.closest('.menu-item[data-ingredient-idx], .step-card[data-step-idx], .step-section-item[data-step-idx]');
                if (itemEl) {
                    e.preventDefault();
                    toggleCheckableItem(containerEl, itemEl);
                }
            });
        };
        bindQalamStrikeContainer(document.getElementById('ingredients-list-container'));
        bindQalamStrikeContainer(document.getElementById('ingredients-centered-list'));
        bindQalamStrikeContainer(document.getElementById('steps-scroll-container'));
        bindQalamStrikeContainer(document.getElementById('steps-scrolling-column'));
        bindFootnotePopoverInteractions();

        const ingListEl = document.getElementById('ingredients-list-container');
        if (ingListEl && !ingListEl.dataset.overflowFadeBound) {
            ingListEl.dataset.overflowFadeBound = "true";
            ingListEl.addEventListener('scroll', updateIngredientsOverflowFade, { passive: true });
        }

        [ingListEl, menuGrid].forEach(scrollEl => {
            if (scrollEl && !scrollEl.dataset.footnoteScrollBound) {
                scrollEl.dataset.footnoteScrollBound = "true";
                scrollEl.addEventListener('scroll', () => {
                    if (!activeFootnoteBtn) return;
                    if (scrollEl === footnoteOpenContainerEl && Math.abs(scrollEl.scrollTop - footnoteOpenContainerTop) <= 24) {
                        return;
                    }
                    closeFootnotePopover(false);
                }, { passive: true });
            }
        });

        // Keyboard j/k step navigation in the journey (when no input is focused)
        if (!document.documentElement.dataset.journeyKeyNavBound) {
            document.documentElement.dataset.journeyKeyNavBound = "true";
            document.addEventListener('keydown', (e) => {
                if (e.metaKey || e.ctrlKey || e.altKey) return;
                const tag = document.activeElement && document.activeElement.tagName;
                if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (document.activeElement && document.activeElement.isContentEditable)) {
                    return;
                }
                const stepSection = document.getElementById('step-by-step');
                if (!stepSection || stepSection.style.display === 'none') return;
                if (e.key !== 'j' && e.key !== 'k') return;
                const slides = [
                    document.getElementById('step-page-ingredients'),
                    ...Array.from(document.querySelectorAll('#steps-scrolling-column .step-slide'))
                ].filter(Boolean);
                if (slides.length === 0) return;
                const targetY = window.innerHeight * 0.5;
                let curIdx = 0;
                let bestDist = Infinity;
                slides.forEach((s, idx) => {
                    const r = s.getBoundingClientRect();
                    const d = Math.abs((r.top + r.height / 2) - targetY);
                    if (d < bestDist) {
                        bestDist = d;
                        curIdx = idx;
                    }
                });
                const nextIdx = e.key === 'j'
                    ? Math.min(slides.length - 1, curIdx + 1)
                    : Math.max(0, curIdx - 1);
                if (nextIdx !== curIdx) {
                    e.preventDefault();
                    slides[nextIdx].scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
                }
            });

            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') {
                    wakeLockAttempted = false;
                    if (lastNavbarPastCover) {
                        requestCookingWakeLock();
                    }
                }
            });
        }

        // Urdu Qalam Progress Bar
        setupQalamProgressBar();
        syncNavbarModeButtons(initialMode);
        updateNavbarScrollState();

        // IntersectionObserver for step-by-step slides
        if (stepObserver) {
            stepObserver.disconnect();
        }
        intersectingSteps.clear();
        lastActiveStep = null;

        stepObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                const stepNum = parseInt(entry.target.getAttribute('data-step'), 10);
                if (!isNaN(stepNum)) {
                    if (entry.isIntersecting) {
                        intersectingSteps.add(stepNum);
                    } else {
                        intersectingSteps.delete(stepNum);
                    }
                }
            });
            evaluateActiveStep();
        }, {
            root: null,
            rootMargin: '-10% 0px -10% 0px',
            threshold: 0
        });

        const ingredientsPage = document.getElementById('step-page-ingredients');
        if (ingredientsPage) {
            stepObserver.observe(ingredientsPage);
        }

        document.querySelectorAll('#steps-scrolling-column .step-slide').forEach(slide => {
            stepObserver.observe(slide);
        });
    }

    function updateStickyLayers(stepNum) {
        const floatingStageLayer = document.querySelector('#sketch-layers .step-floating-stage-layer');
        if (floatingStageLayer && window.RecipeFloatingStage) {
            window.RecipeFloatingStage.updateStickyFloatingLayer(floatingStageLayer, stepNum);
            return;
        }

        const layers = document.querySelectorAll('#sketch-layers .sketch-layer');
        if (layers.length === 1 && layers[0].getAttribute('data-step') === '1') {
            layers[0].classList.add('active');
            return;
        }

        layers.forEach(layer => {
            const layerStep = parseInt(layer.getAttribute('data-step'), 10);
            if (layerStep === stepNum) {
                layer.classList.add('active');
            } else {
                layer.classList.remove('active');
            }
        });
    }

    let resizeRafId = null;
    window.addEventListener('resize', () => {
        if (activeFootnoteBtn) closeFootnotePopover(false);
        if (resizeRafId) return;
        resizeRafId = requestAnimationFrame(() => {
            resizeRafId = null;
            updateScrollButtonVisibility();
            updateIngredientsOverflowFade();
            syncResponsiveTabpanelAria();
            if (window.RecipeQalamProgress) {
                window.RecipeQalamProgress.positionQalamProgressBar();
            }
            updateQalamProgress();
            syncMobileMenuTabs();
            syncCheckedIngredientStrikes();
            updateNavbarScrollState();
            if (window.RecipeFloatingStage) {
                if (window.innerWidth > 900 && typeof window.RecipeFloatingStage.clearMobileFocus === 'function') {
                    window.RecipeFloatingStage.clearMobileFocus(document);
                }
                document.querySelectorAll('.floating-stage').forEach(stage => {
                    window.RecipeFloatingStage.layoutFloatingStage(stage, { activeOnly: Boolean(stage.querySelector('.floating-item.is-inactive')) });
                });
            }
        });
    }, { passive: true });

    let scrollRafId = null;
    window.addEventListener('scroll', () => {
        if (activeFootnoteBtn && Math.abs((window.scrollY || 0) - footnoteOpenScrollY) > 24) {
            closeFootnotePopover(false);
        }
        if (scrollRafId) return;
        scrollRafId = requestAnimationFrame(() => {
            scrollRafId = null;
            // Read-heavy checks first before DOM writes to prevent forced synchronous layouts
            evaluateActiveStep();
            const pastCover = updateNavbarScrollState();
            updateQalamProgress();
            if (pastCover) {
                requestCookingWakeLock();
            }
        });
    }, { passive: true });

    // Main initialization on DOM load
    document.addEventListener("DOMContentLoaded", () => {
        ensureBaseMarkup();
        ensureNavComponent();

        // Update tab label from global config
        if (typeof KITCHEN_CONFIG !== 'undefined') {
            const kitchenTab = document.getElementById("kitchen-tab");
            if (kitchenTab) {
                kitchenTab.textContent = "← " + (KITCHEN_CONFIG.name || "the kitchen");
            }
        }

        // If RECIPE_DATA is already defined globally (loaded via <script src="recipe.js">)
        if (typeof RECIPE_DATA !== 'undefined') {
            try {
                const recipe = jsyaml.load(RECIPE_DATA);
                renderRecipe(recipe);
            } catch (err) {
                console.error("YAML parse error:", err);
            }
        }
    });
    if (typeof window !== "undefined") {
        window.RecipeEngineFormatters = { formatIngredientItem };
    }
})();
