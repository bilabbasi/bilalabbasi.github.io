/**
 * office.js - Controller for /office/index.html
 * Renders OFFICE_CONFIG metadata, loads office/bio.md via marked.min.js,
 * generates animated platform profile links, and manages the contact modal.
 */

document.addEventListener("DOMContentLoaded", () => {
    if (typeof OFFICE_CONFIG === "undefined") return;

    // Sync hover accent with "the scientist" color in config.js
    const scientistItem = (typeof GATEWAY_CONFIG !== "undefined" && GATEWAY_CONFIG.reel && Array.isArray(GATEWAY_CONFIG.reel.items))
        ? GATEWAY_CONFIG.reel.items.find(it => it.id === "scientist" || it.target === "office")
        : null;
    if (scientistItem && scientistItem.color) {
        document.documentElement.style.setProperty("--scientist-color", scientistItem.color);
    }

    // 1. Update browser tab title & icon size knob from config.js
    if (OFFICE_CONFIG.name) document.title = OFFICE_CONFIG.name;
    if (typeof OFFICE_CONFIG.iconSize === "number" && OFFICE_CONFIG.iconSize > 0) {
        document.documentElement.style.setProperty("--office-icon-size", `${OFFICE_CONFIG.iconSize}px`);
    }

    // 2. Sync name and subtitle with config.js (HTML carries matching first-paint defaults)
    const titleHeading = document.getElementById("main-title");
    if (titleHeading && OFFICE_CONFIG.name) titleHeading.textContent = OFFICE_CONFIG.name;

    const subtitleHeading = document.getElementById("main-subtitle");
    if (subtitleHeading && OFFICE_CONFIG.subtitle) subtitleHeading.textContent = OFFICE_CONFIG.subtitle;

    // 3. Load biography from Markdown (office/bio.md) and append contact trigger
    const contactLabel = (OFFICE_CONFIG.contact && OFFICE_CONFIG.contact.label) || "Get in touch.";
    const bioEl = document.getElementById("bio-text");
    const modalTitleEl = document.getElementById("contact-modal-title");
    if (modalTitleEl) {
        modalTitleEl.textContent = contactLabel.replace(/\.$/, "");
    }

    function renderBioMarkdown(markdown) {
        if (!bioEl) return;
        const trimmed = (markdown || "").trim();
        let html = "";
        if (trimmed) {
            html = (typeof marked !== "undefined" && marked.parse)
                ? marked.parse(trimmed)
                : trimmed.split(/\n\s*\n/).map(p => `<p>${p.trim().replace(/\n/g, "<br>")}</p>`).join("");
        }
        bioEl.innerHTML = `${html}<p class="bio-contact-line"><button type="button" class="bio-contact-trigger" id="contact-trigger">${contactLabel}</button></p>`;

        bioEl.querySelectorAll("a[href]").forEach(link => {
            const href = link.getAttribute("href") || "";
            if (/^https?:\/\//i.test(href)) {
                link.setAttribute("target", "_blank");
                link.setAttribute("rel", "noopener noreferrer");
            }
        });
    }

    if (bioEl) {
        const bioPath = OFFICE_CONFIG.bioFile || "bio.md";
        const bioUrl = new URL(bioPath, window.location.href).href;
        fetch(bioUrl)
            .then(res => {
                if (!res.ok) throw new Error(`Could not fetch ${bioPath}`);
                return res.text();
            })
            .then(renderBioMarkdown)
            .catch(err => {
                console.warn("Could not load office bio markdown:", err);
                renderBioMarkdown(OFFICE_CONFIG.bio || "");
            });
    }

    // 4. Generate social/profile links with animated platform icons
    function getExternalLinkIcon(link) {
        const key = `${link.label || ""} ${link.url || ""}`.toLowerCase();
        const wrapSvg = (cls, inner) => `
            <svg class="external-link-icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                ${inner}
            </svg>`;

        if (key.includes("linkedin")) {
            return wrapSvg("icon-linkedin", `
                <rect class="icon-li-frame" x="3" y="3" width="18" height="18" rx="3.5"></rect>
                <line class="icon-li-stem" x1="8" y1="11" x2="8" y2="16.5"></line>
                <circle class="icon-li-dot" cx="8" cy="7.75" r="1.05" fill="currentColor" stroke="none"></circle>
                <path class="icon-li-arch" d="M12 16.5v-5.5m0 2.1c0-1.35 1.05-2.2 2.3-2.2 1.35 0 2.2.85 2.2 2.45v3.15"></path>`);
        }
        if (key.includes("scholar")) {
            return wrapSvg("icon-scholar", `
                <g class="icon-sch-cap-group">
                    <path class="icon-sch-cap" d="M2.5 9.5L12 5l9.5 4.5L12 14 2.5 9.5z"></path>
                </g>
                <path class="icon-sch-base" d="M6.5 11.7v4.4c0 1.4 2.5 2.7 5.5 2.7s5.5-1.3 5.5-2.7v-4.4"></path>
                <g class="icon-sch-tassel">
                    <line x1="20" y1="10.2" x2="20" y2="15.8"></line>
                    <circle cx="20" cy="16.8" r="1.05" fill="currentColor" stroke="none"></circle>
                </g>`);
        }
        if (key.includes("github")) {
            return wrapSvg("icon-github", `
                <path class="icon-gh-tail" d="M9 18.2c-3.8 1.25-4.3-1.85-5.7-2.2"></path>
                <path class="icon-gh-body" d="M15 21v-3.2c0-.95-.35-1.6-.75-2 2.7-.3 5.5-1.35 5.5-6 0-1.3-.45-2.4-1.25-3.25.12-.32.55-1.6-.12-3.3 0 0-1-.32-3.38 1.25a11.7 11.7 0 0 0-6 0C6.62 2.93 5.62 3.25 5.62 3.25c-.67 1.7-.24 2.98-.12 3.3-.8.85-1.25 1.95-1.25 3.25 0 4.65 2.8 5.7 5.5 6-.4.38-.75 1.05-.75 2V21"></path>`);
        }
        return wrapSvg("icon-arrow", `
            <line x1="7" y1="17" x2="17" y2="7"></line>
            <polyline points="7 7 17 7 17 17"></polyline>`);
    }

    const linksList = document.getElementById("links-list");
    if (linksList && OFFICE_CONFIG.links) {
        linksList.innerHTML = OFFICE_CONFIG.links.map(link => `
            <a href="${link.url}" target="_blank" rel="noopener noreferrer" class="external-link" aria-label="${link.label}">
                ${getExternalLinkIcon(link)}
                <span class="external-link-label"><span>${link.label}</span></span>
            </a>
        `).join("");
    }

    // 5. Contact modal with XOR-obfuscated mailto delivery + fallback actions
    const modal = document.getElementById("contact-modal");
    const closeBtn = document.getElementById("contact-close");
    const cancelBtn = document.getElementById("contact-cancel");
    const form = document.getElementById("contact-form");
    const formCopyBtn = document.getElementById("contact-form-copy-btn");
    const nameInput = document.getElementById("contact-name");
    const subjectInput = document.getElementById("contact-subject");
    const messageInput = document.getElementById("contact-message");
    const fallbackBox = document.getElementById("contact-fallback");
    const mailtoLink = document.getElementById("contact-mailto-link");
    const gmailLink = document.getElementById("contact-gmail-link");
    const copyBtn = document.getElementById("contact-copy-btn");
    const editDraftBtn = document.getElementById("contact-edit-btn");

    function decodeContactEmail() {
        const cfg = OFFICE_CONFIG.contact;
        if (!cfg || !Array.isArray(cfg.codes)) return "";
        return cfg.codes.map(c => String.fromCharCode(c ^ cfg.key)).join("");
    }

    async function copyEmailFromButton(btn) {
        if (!btn) return;
        const recipient = decodeContactEmail();
        if (!recipient) return;
        try {
            await navigator.clipboard.writeText(recipient);
            btn.textContent = "Copied!";
        } catch {
            btn.textContent = recipient;
        }
    }

    function getModalFocusables() {
        if (!modal) return [];
        return Array.from(modal.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
            .filter(el => !el.closest("[hidden]") && el.offsetParent !== null);
    }

    function openModal() {
        if (!modal) return;
        if (fallbackBox) fallbackBox.hidden = true;
        if (form) form.hidden = false;
        if (formCopyBtn) formCopyBtn.textContent = "Copy email";
        if (copyBtn) copyBtn.textContent = "Copy email";
        modal.classList.add("is-open");
        modal.setAttribute("aria-hidden", "false");
        const firstField = nameInput || messageInput;
        if (firstField) setTimeout(() => firstField.focus(), 50);
    }

    function closeModal() {
        if (!modal) return;
        modal.classList.remove("is-open");
        modal.setAttribute("aria-hidden", "true");
        const trigger = document.getElementById("contact-trigger");
        if (trigger) trigger.focus();
    }

    if (modal) {
        if (bioEl) {
            bioEl.addEventListener("click", (e) => {
                if (e.target.closest("#contact-trigger")) {
                    openModal();
                }
            });
        }
        if (closeBtn) closeBtn.addEventListener("click", closeModal);
        if (cancelBtn) cancelBtn.addEventListener("click", closeModal);
        if (formCopyBtn) formCopyBtn.addEventListener("click", () => copyEmailFromButton(formCopyBtn));
        if (copyBtn) copyBtn.addEventListener("click", () => copyEmailFromButton(copyBtn));
        if (editDraftBtn) {
            editDraftBtn.addEventListener("click", () => {
                if (fallbackBox) fallbackBox.hidden = true;
                if (form) form.hidden = false;
                if (messageInput) messageInput.focus();
            });
        }
        modal.addEventListener("click", (e) => {
            if (e.target === modal) closeModal();
        });
        document.addEventListener("keydown", (e) => {
            if (!modal.classList.contains("is-open")) return;
            if (e.key === "Escape") {
                closeModal();
                return;
            }
            if (e.key === "Tab") {
                const focusables = getModalFocusables();
                if (focusables.length === 0) return;
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                if (e.shiftKey) {
                    if (document.activeElement === first || !modal.contains(document.activeElement)) {
                        e.preventDefault();
                        last.focus();
                    }
                } else if (document.activeElement === last || !modal.contains(document.activeElement)) {
                    e.preventDefault();
                    first.focus();
                }
            }
        });
    }

    if (form) {
        form.addEventListener("submit", (e) => {
            e.preventDefault();
            const recipient = decodeContactEmail();
            if (!recipient) return;

            const name = (nameInput?.value || "").trim();
            const subject = (subjectInput?.value || "").trim() || "Hello from bilalabbasi.com";
            const rawBody = (messageInput?.value || "").trim();
            const body = name ? `${rawBody}\n\n— ${name}` : rawBody;

            const mailtoUrl = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
            const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipient)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

            // Trigger native mail client via synthetic anchor click (more reliable than location.href)
            const a = document.createElement("a");
            a.href = mailtoUrl;
            a.style.display = "none";
            document.body.appendChild(a);
            a.click();
            a.remove();

            if (mailtoLink) mailtoLink.href = mailtoUrl;
            if (gmailLink) gmailLink.href = gmailUrl;
            if (copyBtn) copyBtn.textContent = "Copy email";
            form.hidden = true;
            if (fallbackBox) fallbackBox.hidden = false;
            const nextFocus = gmailLink || mailtoLink || copyBtn || closeBtn;
            if (nextFocus) nextFocus.focus();
        });
    }

    // 6. Keep local file:/// compatibility on the stealthy back arrow
    const backLink = document.getElementById("office-back-link");
    if (backLink && window.location.protocol === "file:") {
        backLink.setAttribute("href", "../index.html");
    }

    // 7. Initialize sequential watercolor manifold choreography
    const manifoldStageEl = document.getElementById("office-manifold-stage");
    if (manifoldStageEl && window.OfficeManifoldStage && typeof window.OfficeManifoldStage.init === "function") {
        window.officeManifoldStage = window.OfficeManifoldStage.init(manifoldStageEl);
    }
});
