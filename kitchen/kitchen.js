/**
 * kitchen/kitchen.js - Dynamic page controllers for The Kitchen section
 * Renders split bilingual space headers, the Kitchen dashboard & recipe menu grid,
 * and Markdown essays on /kitchen/customs/ and /kitchen/ammi/.
 *
 * Called on initial load and after SPA tab transitions by nav.js via window.initActivePageContent().
 */

(function () {
    function escapeHtml(str) {
        return String(str == null ? "" : str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function slugifyId(str) {
        return String(str || "other")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "") || "other";
    }

    function shouldShowTestRecipes() {
        if (typeof window === "undefined" || !window.location) return false;
        const search = window.location.search || "";
        if (/(?:^|[?&])dev=1(?:&|$)/.test(search)) return true;
        if (window.location.protocol === "file:") return true;
        const host = (window.location.hostname || "").toLowerCase();
        if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".local")) return true;
        // Private LAN (RFC 1918) & Tailscale (100.64.0.0/10) dev server hosts used by ./serve.sh
        if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[0-1])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(host)) {
            return true;
        }
        return false;
    }

    function withFileIndex(href) {
        if (typeof window !== "undefined" && typeof window.withFileIndex === "function") {
            return window.withFileIndex(href);
        }
        if (!href) return href;
        if (typeof window !== "undefined" && window.location && window.location.protocol === "file:" && href.endsWith("/")) {
            return href + "index.html";
        }
        return href;
    }

    function renderMarkdown(markdown) {
        if (typeof marked !== "undefined" && marked.parse) {
            return marked.parse(markdown);
        }
        return (markdown || "")
            .trim()
            .split(/\n\s*\n/)
            .map(p => `<p>${p.trim().replace(/\n/g, "<br>")}</p>`)
            .join("");
    }

    /**
     * Renders bipartite English/Urdu space headers (<header class="split-title-header">)
     * using metadata in KITCHEN_CONFIG.spaces and theme color fallback in KITCHEN_CONFIG.theme.urdu.
     */
    function renderSplitHeaders() {
        if (typeof document === "undefined") return;
        if (typeof KITCHEN_CONFIG === "undefined" || !KITCHEN_CONFIG.spaces) return;

        const defaultUrduColor = (KITCHEN_CONFIG.theme && (KITCHEN_CONFIG.theme.urdu || KITCHEN_CONFIG.theme.accent)) || "";
        const splitHeaders = document.querySelectorAll("header.split-title-header");
        splitHeaders.forEach(header => {
            let spaceId = header.getAttribute("data-space");
            if (!spaceId) {
                const navbar = document.querySelector("header.navbar");
                if (navbar) spaceId = navbar.getAttribute("data-current");
            }
            if (!spaceId || !KITCHEN_CONFIG.spaces[spaceId]) return;

            const space = KITCHEN_CONFIG.spaces[spaceId];
            const urduColor = header.getAttribute("data-urdu-color")
                || space.urduColor
                || space.color
                || defaultUrduColor;
            const urduStyle = urduColor ? ` style="color: ${escapeHtml(urduColor)};"` : "";
            header.innerHTML = `
                <h1 class="about-title">${escapeHtml(space.title)}</h1>
                <div class="split-title-right">
                    <div class="split-title-urdu" dir="rtl" lang="ur"${urduStyle}>${escapeHtml(space.urdu)}</div>
                </div>
            `.trim();
        });
    }

    let cleanupKitchenIndicator = null;

    /**
     * Initializes the main Kitchen landing page (hero copy, layered karahi stack,
     * recipe menu grid, and mobile category accordions).
     */
    function initKitchenDashboard() {
        if (typeof KITCHEN_CONFIG === "undefined") return;
        if (typeof cleanupKitchenIndicator === "function") {
            cleanupKitchenIndicator();
            cleanupKitchenIndicator = null;
        }

        const stackEl = typeof document !== "undefined" ? document.querySelector(".layer-stack") : null;
        if (stackEl && typeof window !== "undefined" && window.KitchenLayerStack && typeof window.KitchenLayerStack.init === "function") {
            const stackCtrl = window.KitchenLayerStack.init(stackEl);
            if (stackCtrl && typeof stackCtrl.destroy === "function") {
                cleanupKitchenIndicator = stackCtrl.destroy;
            }
        }

        document.title = KITCHEN_CONFIG.name;
        const titleEl = document.getElementById("main-title");
        if (titleEl) titleEl.textContent = KITCHEN_CONFIG.name;
        const subtitleEl = document.getElementById("main-subtitle");
        if (subtitleEl) subtitleEl.textContent = KITCHEN_CONFIG.subtitle;
        const bioEl = document.getElementById("bio-text");
        if (bioEl) bioEl.textContent = KITCHEN_CONFIG.bio;

        const linksList = document.getElementById("links-list");
        if (linksList) {
            const links = KITCHEN_CONFIG.links || [];
            linksList.innerHTML = links.map(link => `
                <a href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer" class="external-link">
                    ${escapeHtml(link.label)}
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                        <line x1="7" y1="17" x2="17" y2="7"></line>
                        <polyline points="7 7 17 7 17 17"></polyline>
                    </svg>
                </a>
            `).join("");
        }

        const scrollMenuBtn = document.getElementById("kitchen-scroll-menu");
        if (scrollMenuBtn && !scrollMenuBtn.dataset.listenerAdded) {
            scrollMenuBtn.dataset.listenerAdded = "true";
            scrollMenuBtn.addEventListener("click", () => {
                const menuEl = document.getElementById("menu");
                if (menuEl) {
                    const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                    menuEl.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
                }
            });
        }

        const menuGrid = document.getElementById("recipes-menu-grid");
        if (menuGrid) {
            const showTest = shouldShowTestRecipes();
            const recipes = (KITCHEN_CONFIG.recipes || []).filter(r => showTest || !r.isTest);
            const categories = {
                chicken: { title: "chicken", titleUrdu: "مرغ", items: [] },
                meat: { title: "meat", titleUrdu: "گوشت", items: [] },
                veg: { title: "veg", titleUrdu: "سبزی", items: [] },
                dessert: { title: "dessert", titleUrdu: "میٹھی", items: [] }
            };
            recipes.forEach(recipe => {
                const cat = recipe.category || "other";
                if (!categories[cat]) {
                    categories[cat] = {
                        title: cat,
                        titleUrdu: recipe.categoryUrdu || "",
                        items: []
                    };
                }
                categories[cat].items.push(recipe);
            });

            const isMobileViewport = typeof window !== "undefined" && window.innerWidth <= 768;

            menuGrid.innerHTML = Object.values(categories).map(cat => {
                const catSlug = slugifyId(cat.title);
                const hasItems = cat.items.length > 0;
                const colClasses = ["menu-column"];
                if (!hasItems) colClasses.push("is-empty");
                const ariaExpandedAttr = isMobileViewport ? ` aria-expanded="false"` : "";

                return `
                <div class="${colClasses.join(" ")}" data-category="${escapeHtml(cat.title)}">
                    <h3 class="menu-heading">
                        <button class="column-title" type="button"${ariaExpandedAttr} aria-controls="menu-items-${catSlug}">
                            <span class="column-title-text">${escapeHtml(cat.title)}${!hasItems ? ` <span class="menu-empty-pill">soon</span>` : ""}</span>
                            <span class="column-title-right">
                                ${cat.titleUrdu ? `<span class="urdu-title" lang="ur" dir="rtl">${escapeHtml(cat.titleUrdu)}</span>` : ""}
                                <svg class="menu-collapse-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                                    <polyline points="6 9 12 15 18 9"></polyline>
                                </svg>
                            </span>
                        </button>
                    </h3>
                    <div class="menu-items" id="menu-items-${catSlug}">
                        ${hasItems ? cat.items.map(item => `
                            <div class="menu-item">
                                <a href="${escapeHtml(withFileIndex(item.url))}" class="recipe-link${item.isTest ? " is-test" : ""}">
                                    <span class="recipe-name">${escapeHtml(item.name)}</span>
                                    ${item.isTest ? `<span class="pop-tag recipe-dev-tag">dev</span>` : ""}
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"
                                        stroke-linecap="round" stroke-linejoin="round" class="link-arrow" aria-hidden="true" focusable="false">
                                        <line x1="7" y1="17" x2="17" y2="7"></line>
                                        <polyline points="7 7 17 7 17 17"></polyline>
                                    </svg>
                                </a>
                                <p class="recipe-description">${escapeHtml(item.description)}</p>
                            </div>
                        `).join("") : `<p class="menu-empty-note">ammi’s recipes in preparation</p>`}
                    </div>
                </div>
            `;
            }).join("");

            const syncMenuAccordionAria = () => {
                const mobile = typeof window !== "undefined" && window.innerWidth <= 768;
                menuGrid.querySelectorAll(".menu-column").forEach(col => {
                    const titleBtn = col.querySelector(".column-title");
                    if (!titleBtn) return;
                    if (mobile) {
                        titleBtn.setAttribute("aria-expanded", col.classList.contains("is-open") ? "true" : "false");
                    } else {
                        titleBtn.removeAttribute("aria-expanded");
                    }
                });
            };

            // Collapsible category accordions on mobile
            menuGrid.querySelectorAll(".menu-column").forEach(col => {
                const titleBtn = col.querySelector(".column-title");
                if (titleBtn) {
                    titleBtn.addEventListener("click", () => {
                        if (typeof window !== "undefined" && window.innerWidth > 768) return;
                        const isNowOpen = col.classList.toggle("is-open");
                        titleBtn.setAttribute("aria-expanded", isNowOpen ? "true" : "false");
                    });
                }
            });

            if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
                const onMenuResize = () => syncMenuAccordionAria();
                window.addEventListener("resize", onMenuResize, { passive: true });
                const prevCleanup = cleanupKitchenIndicator;
                cleanupKitchenIndicator = () => {
                    if (typeof prevCleanup === "function") prevCleanup();
                    window.removeEventListener("resize", onMenuResize);
                };
            }
        }
    }

    function mountCustomsMarkdown(thisSpaceEl, markdown) {
        let html = renderMarkdown(markdown);
        if (!html.includes('href="#arrival-picture"')) {
            html = html.replace(/\b(for them)\b/gi, '<a href="#arrival-picture" class="customs-link">$1</a>');
        }
        thisSpaceEl.innerHTML = html;
        if (!window.location.hash) {
            window.scrollTo({ top: 0, left: 0, behavior: "instant" });
            if (document.documentElement) document.documentElement.scrollTop = 0;
            if (document.body) document.body.scrollTop = 0;
        }
        thisSpaceEl.querySelectorAll('a[href="#arrival-picture"]').forEach(link => {
            link.classList.add("customs-link");
            link.addEventListener("click", (e) => {
                e.preventDefault();
                const target = document.getElementById("arrival-picture");
                if (target) {
                    const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
                    history.pushState(null, "", "#arrival-picture");
                }
            });
        });
    }

    /**
     * Initializes /kitchen/customs/ by loading and rendering this_space.md
     * (with file:/// fallback to window.KITCHEN_CUSTOMS_MD from this_space.js).
     */
    function initCustomsPage() {
        if (typeof KITCHEN_CONFIG !== "undefined") {
            document.title = (KITCHEN_CONFIG.name || "the kitchen") + " — customs";
        }
        const thisSpaceEl = document.getElementById("this-space-content");
        if (!thisSpaceEl || thisSpaceEl.children.length > 0) return;

        const isFile = typeof window !== "undefined" && window.location && window.location.protocol === "file:";
        if (isFile && typeof window.KITCHEN_CUSTOMS_MD === "string") {
            mountCustomsMarkdown(thisSpaceEl, window.KITCHEN_CUSTOMS_MD);
            return;
        }

        const mdUrl = new URL("this_space.md", window.location.href).href;
        fetch(mdUrl)
            .then(res => {
                if (!res.ok) throw new Error("Could not fetch this_space.md");
                return res.text();
            })
            .then(markdown => {
                mountCustomsMarkdown(thisSpaceEl, markdown);
            })
            .catch(err => {
                if (typeof window !== "undefined" && typeof window.KITCHEN_CUSTOMS_MD === "string") {
                    mountCustomsMarkdown(thisSpaceEl, window.KITCHEN_CUSTOMS_MD);
                } else {
                    console.warn("Could not load this_space.md:", err);
                }
            });
    }

    /**
     * Initializes /kitchen/ammi/ by loading and rendering us.md
     * (with file:/// fallback to window.KITCHEN_AMMI_MD from us.js).
     */
    function initAmmiPage() {
        if (typeof KITCHEN_CONFIG !== "undefined") {
            document.title = (KITCHEN_CONFIG.name || "the kitchen") + " — ammi";
        }
        const usSpaceEl = document.getElementById("us-content");
        if (!usSpaceEl || usSpaceEl.children.length > 0) return;

        const isFile = typeof window !== "undefined" && window.location && window.location.protocol === "file:";
        if (isFile && typeof window.KITCHEN_AMMI_MD === "string") {
            usSpaceEl.innerHTML = renderMarkdown(window.KITCHEN_AMMI_MD);
            return;
        }

        const mdUrl = new URL("us.md", window.location.href).href;
        fetch(mdUrl)
            .then(res => {
                if (!res.ok) throw new Error("Could not fetch us.md");
                return res.text();
            })
            .then(markdown => {
                usSpaceEl.innerHTML = renderMarkdown(markdown);
            })
            .catch(err => {
                if (typeof window !== "undefined" && typeof window.KITCHEN_AMMI_MD === "string") {
                    usSpaceEl.innerHTML = renderMarkdown(window.KITCHEN_AMMI_MD);
                } else {
                    console.warn("Could not load us.md:", err);
                }
            });
    }

    function buildIllustrationCreditInnerHtml(credit) {
        const label = credit.label || "illustrations by";
        return `${escapeHtml(label)} <a href="${escapeHtml(credit.url)}" target="_blank" rel="noopener noreferrer" class="illustration-credit-link">${escapeHtml(credit.name)}<svg class="illustration-credit-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg></a>`;
    }

    /**
     * Renders Elisa's quiet illustration credit from KITCHEN_CONFIG.credits:
     * - Desktop (>900px): tucked flush bottom-left on the Kitchen hero (open folio margin).
     * - Mobile / compact (<=900px): hidden from the tight hero and shown quietly in the footer.
     */
    function renderIllustrationCredit() {
        if (typeof document === "undefined" || typeof document.querySelector !== "function") return;
        const credit = (typeof KITCHEN_CONFIG !== "undefined" && KITCHEN_CONFIG.credits) || null;
        if (!credit || !credit.name || !credit.url) return;

        const innerHtml = buildIllustrationCreditInnerHtml(credit);

        const hero = document.querySelector(".hero-section");
        if (hero && (!hero.querySelector || !hero.querySelector(".hero-illustration-credit"))) {
            const p = document.createElement("p");
            p.className = "illustration-credit hero-illustration-credit";
            p.innerHTML = innerHtml;
            hero.appendChild(p);
        }

        if (typeof document.querySelectorAll === "function") {
            document.querySelectorAll("footer.footer").forEach(footer => {
                if (!footer || (footer.querySelector && footer.querySelector(".footer-illustration-credit"))) return;
                const p = document.createElement("p");
                p.className = "illustration-credit footer-illustration-credit";
                p.innerHTML = innerHtml;
                footer.appendChild(p);
            });
        }
    }

    /**
     * Runs the active Kitchen page initializer(s) for the current DOM.
     */
    function initActivePageContent() {
        if (typeof cleanupKitchenIndicator === "function") {
            cleanupKitchenIndicator();
            cleanupKitchenIndicator = null;
        }
        renderSplitHeaders();
        renderIllustrationCredit();
        if (document.getElementById("recipes-menu-grid") || document.getElementById("main-title")) {
            initKitchenDashboard();
        }
        if (document.getElementById("this-space-content")) {
            initCustomsPage();
        }
        if (document.getElementById("us-content")) {
            initAmmiPage();
        }
    }

    if (typeof window !== "undefined") {
        window.renderSplitHeaders = renderSplitHeaders;
        window.renderIllustrationCredit = renderIllustrationCredit;
        window.initKitchenDashboard = initKitchenDashboard;
        window.initCustomsPage = initCustomsPage;
        window.initAmmiPage = initAmmiPage;
        window.initActivePageContent = initActivePageContent;
    }
})();
