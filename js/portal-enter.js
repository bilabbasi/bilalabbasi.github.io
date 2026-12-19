/**
 * Reads the gateway curtain handoff payload from sessionStorage before first paint
 * so arriving on /office/ or /kitchen/ plays the matching entrance animation.
 *
 * Usage (synchronous in <head>):
 *   <script src="../js/portal-enter.js" data-target="office"></script>
 */
(function () {
    const scriptEl = document.currentScript;
    const expectedTarget = scriptEl && scriptEl.dataset ? scriptEl.dataset.target : "";
    if (!expectedTarget) return;

    try {
        const raw = sessionStorage.getItem("gateway-portal-enter");
        if (!raw) return;
        sessionStorage.removeItem("gateway-portal-enter");

        const payload = JSON.parse(raw);
        if (payload && payload.target === expectedTarget && (Date.now() - payload.ts) < 3000) {
            if (typeof payload.enterDuration === "number") {
                document.documentElement.style.setProperty("--portal-enter-duration", `${payload.enterDuration}ms`);
            }
            document.documentElement.classList.add("portal-enter-curtain");
        }
    } catch (_) {}
})();
