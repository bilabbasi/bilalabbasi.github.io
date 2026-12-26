/* =========================================================================
   URDU QALAM PROGRESS BAR (qalam-progress.js)
   =========================================================================
   Manages the desktop vertical qalam progress bar, mobile horizontal qalam
   progress track, ink-blot step markers, scrubbing, and mobile swipe sync.
   ========================================================================= */

(function () {
    let progressSlides = [];
    let desktopMarkers = [];
    let mobileMarkers = [];
    let dom = {};
    let lastClosestIdx = -1;
    let lastClipH = "";
    let lastMobileClipW = "";
    let lastAriaVal = -1;
    let lastVisible = null;

    const INK_BLOT_PATHS = [
        {
            core: "M 10,4.2 C 13.5,4.0 16.2,6.5 15.8,10.1 C 15.4,13.8 12.8,16.0 9.2,15.7 C 5.6,15.4 3.8,12.8 4.2,9.2 C 4.6,5.6 6.8,4.4 10,4.2 Z",
            bleed: "M 10,2.5 C 14.8,2.2 18.2,5.5 17.7,10.3 C 17.2,15.2 13.7,18.0 8.8,17.6 C 4.0,17.2 1.8,13.8 2.3,9.0 C 2.8,4.2 5.5,2.7 10,2.5 Z"
        },
        {
            core: "M 10.2,4.4 C 14.0,3.8 16.4,6.8 15.7,10.6 C 15.0,14.2 12.0,16.2 8.4,15.5 C 4.8,14.8 3.5,12.0 4.2,8.4 C 4.9,4.8 6.8,4.8 10.2,4.4 Z",
            bleed: "M 10.3,2.6 C 15.2,2.0 18.5,6.0 17.6,10.8 C 16.7,15.5 12.8,18.2 7.8,17.3 C 2.9,16.4 1.5,12.8 2.4,7.9 C 3.3,3.0 5.8,3.1 10.3,2.6 Z"
        },
        {
            core: "M 9.8,4.3 C 13.6,4.3 16.1,6.6 15.9,10.2 C 15.7,13.8 13.1,16.1 9.5,15.8 C 5.8,15.5 3.7,13.0 4.0,9.4 C 4.3,5.8 6.4,4.3 9.8,4.3 Z",
            bleed: "M 9.8,2.4 C 14.7,2.4 18.1,5.5 17.8,10.4 C 17.5,15.3 14.0,18.2 9.0,17.8 C 4.1,17.4 1.7,14.1 2.1,9.2 C 2.5,4.3 5.3,2.4 9.8,2.4 Z"
        },
        {
            core: "M 10.1,4.0 C 13.8,4.2 16.0,6.7 15.6,10.3 C 15.2,13.9 12.5,16.0 8.9,15.7 C 5.3,15.4 3.7,12.7 4.1,9.1 C 4.5,5.5 6.7,3.8 10.1,4.0 Z",
            bleed: "M 10.2,2.2 C 15.1,2.5 18.0,5.8 17.5,10.6 C 17.0,15.4 13.6,18.0 8.7,17.6 C 3.8,17.2 1.9,13.7 2.4,8.9 C 2.9,4.1 5.7,2.0 10.2,2.2 Z"
        }
    ];

    function createInkBlotMarkup(blot) {
        return `
            <div class="qalam-marker-halo" aria-hidden="true"></div>
            <svg class="ink-blot-svg" viewBox="0 0 20 20" focusable="false" aria-hidden="true">
                <path class="ink-blot-bleed" d="${blot.bleed}" />
                <path class="ink-blot-core" d="${blot.core}" />
            </svg>
        `;
    }

    function syncMarkerStates(markers, closestIdx) {
        for (let idx = 0; idx < markers.length; idx++) {
            const m = markers[idx];
            m.classList.toggle("is-passed", idx < closestIdx);
            m.classList.toggle("is-active", idx === closestIdx);
        }
    }

    function getSlideTitle(slide, idx) {
        if (idx === 0) return "mise en place";
        const headingEl = slide.querySelector(".step-section-heading");
        if (headingEl) return headingEl.textContent.trim().toLowerCase();
        const numberEl = slide.querySelector(".step-number");
        if (numberEl) {
            const raw = numberEl.textContent.trim().toLowerCase();
            return raw.replace(/^step\s*\d*[.:]*\s*/i, "").trim() || raw;
        }
        return "step";
    }

    function positionQalamProgressBar() {
        const container = dom.container || document.getElementById("qalam-progress-container");
        if (!container) return;
        if (window.innerWidth <= 900) {
            container.style.left = "";
            container.style.right = "";
            container.style.transform = "";
            return;
        }
        const topTab = document.querySelector("#recipe-top-tab") || document.querySelector(".navbar .nav-links .active");
        if (topTab) {
            const tabRect = topTab.getBoundingClientRect();
            if (tabRect.width > 0) {
                const centerX = tabRect.left + (tabRect.width / 2);
                container.style.left = `${centerX.toFixed(1)}px`;
                container.style.right = "auto";
                container.style.transform = "translate(-50%, -50%)";
            }
        }
    }

    function prefersReducedMotion() {
        return typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }

    function scrollToSlide(slide, instant = false) {
        if (!slide) return;
        const behavior = (instant || prefersReducedMotion()) ? "auto" : "smooth";
        slide.scrollIntoView({ behavior });
    }

    function setupQalamProgressBar() {
        const container = document.getElementById("qalam-progress-container");
        const markersContainer = document.getElementById("qalam-progress-markers");
        const mobileMarkersContainer = document.getElementById("mobile-qalam-progress-markers");
        const track = container ? container.querySelector(".qalam-progress-track") : null;
        const tooltip = document.getElementById("qalam-progress-tooltip");
        if (!container || !markersContainer || !track) return;

        dom = {
            stepSection: document.getElementById("step-by-step"),
            container,
            clipRect: document.getElementById("progress-clip-rect"),
            mobileClip: document.getElementById("mobile-qalam-clip-rect"),
            mobileTrack: document.getElementById("mobile-qalam-progress-track"),
            mobileLabel: document.getElementById("mobile-qalam-label"),
            mobileSwipeViewport: document.querySelector(".mobile-step-swipe-viewport"),
            hero: document.querySelector(".hero-section")
        };

        markersContainer.innerHTML = "";
        if (mobileMarkersContainer) mobileMarkersContainer.innerHTML = "";
        desktopMarkers = [];
        mobileMarkers = [];
        lastClosestIdx = -1;
        lastClipH = "";
        lastMobileClipW = "";
        lastAriaVal = -1;
        lastVisible = null;

        progressSlides = [
            document.getElementById("step-page-ingredients"),
            ...Array.from(document.querySelectorAll("#steps-scrolling-column .step-slide"))
        ].filter(Boolean);

        const total = progressSlides.length;
        if (total === 0) return;

        progressSlides.forEach((slide, idx) => {
            const blot = INK_BLOT_PATHS[idx % INK_BLOT_PATHS.length];
            const blotMarkup = createInkBlotMarkup(blot);
            const title = getSlideTitle(slide, idx);
            const pct = total > 1 ? (idx / (total - 1)) * 100 : 50;

            const marker = document.createElement("button");
            marker.type = "button";
            marker.className = "qalam-step-marker";
            marker.setAttribute("data-step-index", idx);
            marker.setAttribute("data-title", title);
            marker.setAttribute("title", title);
            marker.setAttribute("aria-label", `Jump to ${title}`);
            marker.innerHTML = blotMarkup;
            marker.style.top = `${pct}%`;

            if (tooltip) {
                const showTip = () => {
                    tooltip.textContent = title;
                    tooltip.style.top = `${pct}%`;
                    tooltip.classList.add("is-visible");
                };
                const hideTip = () => {
                    tooltip.classList.remove("is-visible");
                };
                marker.addEventListener("mouseenter", showTip);
                marker.addEventListener("mouseleave", hideTip);
                marker.addEventListener("focus", showTip);
                marker.addEventListener("blur", hideTip);
            }

            marker.addEventListener("click", (e) => {
                e.stopPropagation();
                scrollToSlide(slide, false);
            });
            markersContainer.appendChild(marker);
            desktopMarkers.push(marker);

            if (mobileMarkersContainer) {
                const mMarker = document.createElement("button");
                mMarker.type = "button";
                mMarker.className = "mobile-qalam-marker";
                mMarker.setAttribute("data-step-index", idx);
                mMarker.setAttribute("data-title", title);
                mMarker.setAttribute("aria-label", `Jump to ${title}`);
                mMarker.innerHTML = blotMarkup;
                mMarker.style.left = `${pct}%`;
                mMarker.addEventListener("click", (e) => {
                    e.stopPropagation();
                    scrollToSlide(slide, false);
                });
                mobileMarkersContainer.appendChild(mMarker);
                mobileMarkers.push(mMarker);
            }
        });

        if (!track.dataset.listenerAdded) {
            track.dataset.listenerAdded = "true";
            track.addEventListener("click", (e) => {
                if (e.target.closest(".qalam-step-marker")) return;
                const rect = track.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                const targetIdx = Math.round(ratio * (progressSlides.length - 1));
                scrollToSlide(progressSlides[targetIdx], false);
            });
        }

        if (dom.mobileTrack && !dom.mobileTrack.dataset.listenerAdded) {
            dom.mobileTrack.dataset.listenerAdded = "true";
            dom.mobileTrack.setAttribute("tabindex", "0");
            let lastScrubIdx = -1;
            const handleScrub = (clientX, isDrag) => {
                const bRect = dom.mobileTrack.getBoundingClientRect();
                const clickRatio = Math.max(0, Math.min(1, (clientX - bRect.left) / bRect.width));
                const targetIdx = Math.round(clickRatio * (progressSlides.length - 1));
                if (isDrag && targetIdx === lastScrubIdx) return;
                lastScrubIdx = targetIdx;
                scrollToSlide(progressSlides[targetIdx], isDrag);
            };
            dom.mobileTrack.addEventListener("click", (e) => handleScrub(e.clientX, false));
            dom.mobileTrack.addEventListener("touchstart", () => { lastScrubIdx = -1; }, { passive: true });
            dom.mobileTrack.addEventListener("touchmove", (e) => {
                if (e.touches && e.touches[0]) handleScrub(e.touches[0].clientX, true);
            }, { passive: true });
            dom.mobileTrack.addEventListener("keydown", (e) => {
                const curIdx = Math.max(0, mobileMarkers.findIndex(m => m.classList.contains("is-active")));
                let nextIdx = -1;
                if (e.key === "ArrowRight" || e.key === "ArrowDown") nextIdx = Math.min(progressSlides.length - 1, curIdx + 1);
                else if (e.key === "ArrowLeft" || e.key === "ArrowUp") nextIdx = Math.max(0, curIdx - 1);
                else if (e.key === "Home") nextIdx = 0;
                else if (e.key === "End") nextIdx = progressSlides.length - 1;
                if (nextIdx !== -1 && nextIdx !== curIdx) {
                    e.preventDefault();
                    scrollToSlide(progressSlides[nextIdx], false);
                }
            });
        }

        positionQalamProgressBar();
        updateQalamProgress();
    }

    function updateQalamProgress() {
        const { stepSection, container, clipRect, mobileClip, mobileTrack, mobileSwipeViewport, hero } = dom;
        if (!stepSection || !container || progressSlides.length === 0) return;

        if (stepSection.style.display === "none") {
            if (lastVisible !== false) {
                lastVisible = false;
                container.classList.remove("is-visible");
            }
            return;
        }

        const sectionRect = stepSection.getBoundingClientRect();
        const isMiseEnPlaceInPlace = hero ? (hero.getBoundingClientRect().bottom <= 62) : (sectionRect.top <= 62);
        const isInView = isMiseEnPlaceInPlace && sectionRect.bottom > 120;
        const isMobile = window.innerWidth <= 900;

        if (!isInView) {
            if (lastVisible !== false) {
                lastVisible = false;
                container.classList.remove("is-visible");
            }
            if (mobileSwipeViewport && isMobile && window.RecipeFloatingStage) {
                window.RecipeFloatingStage.updateMobileSwipeStage(mobileSwipeViewport, window.innerHeight * 0.72, progressSlides);
            }
            return;
        }

        if (lastVisible !== true) {
            lastVisible = true;
            container.classList.add("is-visible");
            positionQalamProgressBar();
        }

        const total = progressSlides.length;
        if (total <= 1) {
            if (clipRect && lastClipH !== "240") {
                lastClipH = "240";
                clipRect.setAttribute("height", "240");
            }
            return;
        }

        // Measure all slide rects once per frame and reuse across progress + mobile swipe
        const slideRects = progressSlides.map(slide => slide.getBoundingClientRect());
        const targetY = isMobile ? window.innerHeight * 0.72 : window.innerHeight * 0.5;
        let closestIdx = 0;
        let closestDist = Infinity;

        for (let idx = 0; idx < total; idx++) {
            const r = slideRects[idx];
            const dist = Math.abs((r.top + r.height / 2) - targetY);
            if (dist < closestDist) {
                closestDist = dist;
                closestIdx = idx;
            }
        }

        const firstRect = slideRects[0];
        const lastRect = slideRects[total - 1];
        const firstCenter = firstRect.top + firstRect.height / 2;
        const lastCenter = lastRect.top + lastRect.height / 2;
        const totalDist = lastCenter - firstCenter;

        const ratio = totalDist > 0
            ? Math.max(0, Math.min(1, (targetY - firstCenter) / totalDist))
            : closestIdx / (total - 1);

        if (!isMobile && clipRect) {
            const nextH = Math.max(0, Math.min(240, ratio * 240)).toFixed(1);
            if (nextH !== lastClipH) {
                lastClipH = nextH;
                clipRect.setAttribute("height", nextH);
            }
        }

        if (isMobile) {
            if (mobileClip) {
                const nextW = Math.max(0, Math.min(250, ratio * 250)).toFixed(1);
                if (nextW !== lastMobileClipW) {
                    lastMobileClipW = nextW;
                    mobileClip.setAttribute("width", nextW);
                }
            }

            if (mobileSwipeViewport && window.RecipeFloatingStage) {
                window.RecipeFloatingStage.updateMobileSwipeStage(mobileSwipeViewport, targetY, progressSlides, slideRects);
            }

            if (mobileTrack) {
                const pctVal = Math.round(ratio * 100);
                if (pctVal !== lastAriaVal) {
                    lastAriaVal = pctVal;
                    mobileTrack.setAttribute("aria-valuenow", pctVal);
                }
                if (closestIdx !== lastClosestIdx) {
                    const curTitle = getSlideTitle(progressSlides[closestIdx], closestIdx);
                    mobileTrack.setAttribute("aria-valuetext", curTitle);
                    if (dom.mobileLabel) {
                        const stepTotal = Math.max(1, total - 1);
                        dom.mobileLabel.textContent = closestIdx === 0
                            ? "mise en place"
                            : `${closestIdx}/${stepTotal} · ${curTitle}`;
                    }
                }
            }
        }

        if (closestIdx !== lastClosestIdx) {
            lastClosestIdx = closestIdx;
            syncMarkerStates(desktopMarkers, closestIdx);
            if (isMobile) syncMarkerStates(mobileMarkers, closestIdx);
        }
    }

    window.RecipeQalamProgress = {
        positionQalamProgressBar,
        setupQalamProgressBar,
        updateQalamProgress
    };
})();
