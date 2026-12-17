// =========================================================================
// KITCHEN POT-RIM CURTAIN SINK, WAVE & SPLASH ENGINE (Zero-Dependency 2D Canvas)
// =========================================================================
// Mirrors "the scientist"'s Hairline Curtain stage, treating the horizontal
// hairline as the liquid surface / rim of an invisible pot:
//   1. Hairline expands dead-flat from the 44px divider while "the cook" falls
//      with a subtle off-balance lean so one side leads into the surface.
//   2. On impact, "the cook" breaks through with zero air-bounce:
//      - Buoyant fluid physics creates a readable plunge tilt (~7-10 deg),
//        a brief viscous buoyant catch/rock in the broth, and a heavy angled
//        submersion until the last corner slips below the hairline.
//      - A 1D damped wave simulation fires off-center under the leading end
//        first, then under the trailing end a beat later, sending asymmetric
//        capillary ripples outward across the screen while masking everything
//        below the live moving wave curve in opaque paper white.
//      - Smooth culinary liquid crests & parabolic droplets erupt first from
//        the leading side, followed by the trailing side as it enters.
//   3. Once fully submerged, the ripples calm and the hairline retracts cleanly.

(function () {
    "use strict";

    // Appetizing culinary watercolor palette anchored on "the cook"'s terracotta (#b83b14)
    const SPLASH_PALETTE = [
        { r: 184, g: 59,  b: 20 },  // terracotta primary (#b83b14)
        { r: 162, g: 38,  b: 14 },  // deep Kashmiri chili (#a2260e)
        { r: 218, g: 102, b: 12 },  // roasted saffron / tadka (#da660c)
        { r: 232, g: 162, b: 20 },  // golden turmeric / haldi (#e8a214)
        { r: 152, g: 58,  b: 16 }   // warm caramelized masala (#983a10)
    ];

    function randBetween(min, max) {
        return min + Math.random() * (max - min);
    }

    function pickColor(weights) {
        if (weights) {
            const u = Math.random();
            let acc = 0;
            for (let i = 0; i < weights.length; i++) {
                acc += weights[i];
                if (u <= acc) return SPLASH_PALETTE[i];
            }
        }
        return SPLASH_PALETTE[Math.floor(Math.random() * SPLASH_PALETTE.length)];
    }

    function rgba(c, a) {
        return `rgba(${c.r}, ${c.g}, ${c.b}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;
    }

    function makeOrganicRadii(lobes, minR, maxR) {
        const arr = [];
        for (let i = 0; i < lobes; i++) {
            arr.push(randBetween(minR, maxR));
        }
        return arr;
    }

    function drawOrganicBlob(ctx, radii, r) {
        const n = radii.length;
        const pts = new Array(n);
        for (let i = 0; i < n; i++) {
            const ang = (i / n) * Math.PI * 2;
            const rad = r * radii[i];
            pts[i] = { x: Math.cos(ang) * rad, y: Math.sin(ang) * rad };
        }
        const first = pts[0];
        const last = pts[n - 1];
        ctx.beginPath();
        ctx.moveTo((last.x + first.x) * 0.5, (last.y + first.y) * 0.5);
        for (let i = 0; i < n; i++) {
            const p0 = pts[i];
            const p1 = pts[(i + 1) % n];
            ctx.quadraticCurveTo(p0.x, p0.y, (p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5);
        }
        ctx.closePath();
    }

    function easeOutQuintic(u) {
        return 1 - Math.pow(1 - Math.max(0, Math.min(1, u)), 3.6);
    }

    function easeInOutRetract(u) {
        const x = Math.max(0, Math.min(1, u));
        return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    }

    /**
     * Runs the Wave-Clipped Pot-Rim Fall, Buoyant Tilt Sink, Asymmetric Splash & Retract.
     */
    function run(options) {
        const {
            portalEl,
            phraseEl,
            horizonY,
            startPhraseTop,
            impactPhraseTop,
            startLineWidth = 44,
            phraseW,
            phraseH,
            visibleGlyphH = 0,
            lineExpandMs = 340,
            fallDurationMs = 300,
            sinkDurationMs = 1150,
            holdAfterSinkMs = 80,
            retractDurationMs = 280,
            waveAmplitude = 1.0,
            waveDamping = 2.75,
            splashIntensity = 1.0,
            splashDroplets = 1.0,
            onImpact = null,
            onComplete = null
        } = options;

        if (!portalEl || !phraseEl) return null;

        const waveAmp = (typeof waveAmplitude === "number" && Number.isFinite(waveAmplitude))
            ? Math.max(0, Math.min(5, waveAmplitude))
            : 1.0;
        const damping = (typeof waveDamping === "number" && Number.isFinite(waveDamping))
            ? Math.max(0.3, Math.min(20, waveDamping))
            : 2.75;
        const splashAmp = (typeof splashIntensity === "number" && Number.isFinite(splashIntensity))
            ? Math.max(0, Math.min(4, splashIntensity))
            : 1.0;
        const dropletMul = (typeof splashDroplets === "number" && Number.isFinite(splashDroplets))
            ? Math.max(0, Math.min(4, splashDroplets))
            : 1.0;

        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const isMobile = vw <= 900;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const pageBg = window.getComputedStyle(document.body).backgroundColor || "#ffffff";
        const solidBg = (pageBg === "rgba(0, 0, 0, 0)" || pageBg === "transparent") ? "#ffffff" : pageBg;

        // Layer 2 (above phrase, multiply blend): culinary splash crests & droplets
        const splashH = Math.min(vh, Math.ceil(horizonY + 48));
        const splashCanvas = document.createElement("canvas");
        splashCanvas.className = "gateway-pot-canvas";
        splashCanvas.width = Math.round(vw * dpr);
        splashCanvas.height = Math.round(splashH * dpr);
        splashCanvas.style.width = `${vw}px`;
        splashCanvas.style.height = `${splashH}px`;

        // Layer 3 (topmost): opaque paper curtain below live 1D wave curve + 1px rippling hairline
        const waveCanvas = document.createElement("canvas");
        waveCanvas.className = "gateway-pot-wave-canvas";
        waveCanvas.width = Math.round(vw * dpr);
        waveCanvas.height = Math.round(vh * dpr);
        waveCanvas.style.width = `${vw}px`;
        waveCanvas.style.height = `${vh}px`;

        portalEl.appendChild(splashCanvas);
        portalEl.appendChild(waveCanvas);

        const sCtx = splashCanvas.getContext("2d");
        const wCtx = waveCanvas.getContext("2d");

        const cx = vw * 0.5;
        const halfW = Math.max(60, phraseW * 0.5);
        const scaleFactor = isMobile ? Math.max(0.74, vw / 480) : Math.max(0.88, Math.min(1.18, vw / 1200));

        // Randomized leading end per click: -1 = left ("the") dips first, +1 = right ("cook") dips first
        const leadSide = Math.random() < 0.5 ? -1 : 1;

        // -----------------------------------------------------------------
        // 1. 1D Damped Wave Equation Solver (off-center asymmetric excitation)
        // -----------------------------------------------------------------
        const N = isMobile ? 130 : 190;
        const waveH = new Float32Array(N);
        const waveV = new Float32Array(N);
        const waveNextV = new Float32Array(N);

        const waveFixedDt = 1 / 240;
        const waveC2 = isMobile ? 6400 : 9200;
        const waveTension = 16.0;
        let waveAccum = 0;

        // Excite a localized zone along the hairline (centerX, spanHalfW, downward velocity strength)
        const exciteZone = (zoneCenterX, zoneHalfW, strength) => {
            const scaledStrength = strength * waveAmp;
            if (scaledStrength === 0) return;
            const leftPx = zoneCenterX - zoneHalfW * 1.42;
            const rightPx = zoneCenterX + zoneHalfW * 1.42;

            for (let i = 1; i < N - 1; i++) {
                const x = (i / (N - 1)) * vw;
                if (x < leftPx || x > rightPx) continue;
                const nx = (x - zoneCenterX) / Math.max(12, zoneHalfW);
                const absNx = Math.abs(nx);

                let impulse = 0;
                if (absNx <= 1.0) {
                    const bell = Math.cos(absNx * Math.PI * 0.5);
                    impulse = scaledStrength * (bell * bell);
                } else {
                    const sh = (absNx - 1.0) / 0.42;
                    impulse = -scaledStrength * 0.44 * Math.sin(sh * Math.PI);
                }
                waveV[i] += impulse;
            }
        };

        const stepWave = (dt) => {
            waveAccum += Math.min(0.05, dt);
            let substeps = 0;
            while (waveAccum >= waveFixedDt && substeps < 14) {
                for (let i = 1; i < N - 1; i++) {
                    const laplacian = waveH[i - 1] + waveH[i + 1] - 2.0 * waveH[i];
                    const accel = waveC2 * laplacian - waveTension * waveH[i] - damping * waveV[i];
                    waveNextV[i] = waveV[i] + accel * waveFixedDt;
                }
                for (let i = 1; i < N - 1; i++) {
                    waveV[i] = waveNextV[i];
                    waveH[i] += waveV[i] * waveFixedDt;
                }
                waveH[0] = waveH[1] * 0.82;
                waveV[0] = waveV[1] * 0.82;
                waveH[N - 1] = waveH[N - 2] * 0.82;
                waveV[N - 1] = waveV[N - 2] * 0.82;

                waveAccum -= waveFixedDt;
                substeps++;
            }
        };

        // -----------------------------------------------------------------
        // 2. Buoyant Tilt & Viscous Immersion Kinematics
        // -----------------------------------------------------------------
        // Per-click randomized tilt angles (visible, lively, yet refined & editorial)
        const fallLeanDeg = leadSide * randBetween(2.4, 3.8);       // subtle off-balance lean during fall
        const plungeTiltDeg = leadSide * randBetween(6.8, 9.8);     // readable tilt as leading end dives in
        const rockBackDeg = leadSide * randBetween(3.6, 5.4);       // buoyant counter-rock when broth pushes back
        const finalDiveDeg = leadSide * randBetween(8.2, 11.8);     // angled glide as the waterlogged word sinks
        const maxLateralSlipPx = leadSide * randBetween(8, 15) * scaleFactor;

        const fallDist = Math.max(1, impactPhraseTop - startPhraseTop);
        const fallSec = Math.max(0.16, fallDurationMs / 1000);
        const gravityFall = (2 * fallDist) / (fallSec * fallSec);

        // Account for tilted trailing corner height so even the highest letter corner fully submerges
        const maxTiltRad = (Math.abs(finalDiveDeg) * Math.PI) / 180;
        const cornerLiftPx = halfW * Math.sin(maxTiltRad);
        const effectiveGlyphH = visibleGlyphH > 12 ? visibleGlyphH : (phraseH * 0.68);
        const waveClearancePx = 20 + Math.max(0, waveAmp - 1) * 14;
        const submergedTop = impactPhraseTop + effectiveGlyphH + cornerLiftPx + waveClearancePx;
        const sinkDist = submergedTop - impactPhraseTop;

        const sinkSec = Math.max(0.65, sinkDurationMs / 1000);
        const holdSec = Math.max(0, holdAfterSinkMs / 1000);
        const expandSec = Math.max(0.18, lineExpandMs / 1000);
        const retractSec = Math.max(0.16, retractDurationMs / 1000);

        const sinkEndSec = fallSec + sinkSec + holdSec;
        const totalSec = sinkEndSec + retractSec;

        // Evaluates vertical depth (0..1), tilt angle (deg), and subtle angled lateral slip (px)
        // during the post-impact immersion:
        //   - 0.00 -> 0.16: Initial plunge (momentum carries leading end in, tilting into plungeTiltDeg)
        //   - 0.16 -> 0.38: Viscous buoyant catch (broth resists briefly, tiny gentle upward bob/hesitation
        //                   while the trailing end slaps in and rocks the angle slightly back toward rockBackDeg)
        //   - 0.38 -> 1.00: Heavy waterlogged angled sink (tips into finalDiveDeg and glides down smoothly)
        const evalBuoyantSink = (uRaw) => {
            const u = Math.max(0, Math.min(1, uRaw));

            // 1. Vertical immersion with authentic viscous buoyant hesitation around u ≈ 0.22
            //    Base monotonic progression + a gentle damped buoyant pushback pulse (never bounces out!)
            const plunge = 0.24 * (1 - Math.exp(-9.5 * u));
            const buoyantCatch = -0.055 * Math.sin(Math.min(1, u / 0.42) * Math.PI) * Math.exp(-3.2 * u);
            const heavySink = 0.76 * Math.pow(Math.max(0, (u - 0.10) / 0.90), 1.48);
            const depthFrac = Math.max(0, Math.min(1, plunge + buoyantCatch + heavySink));

            // 2. Expressive buoyant rocking tilt: fallLean -> plungeTilt -> buoyant rock-back -> angled dive
            let tiltDeg;
            if (u < 0.18) {
                const k = u / 0.18;
                const ease = 1 - Math.pow(1 - k, 2.4);
                tiltDeg = fallLeanDeg + (plungeTiltDeg - fallLeanDeg) * ease;
            } else if (u < 0.44) {
                const k = (u - 0.18) / 0.26;
                // Smooth cosine rock-back as trailing end enters and broth pushes back on leading end
                const ease = 0.5 - 0.5 * Math.cos(k * Math.PI);
                tiltDeg = plungeTiltDeg + (rockBackDeg - plungeTiltDeg) * ease;
            } else {
                const k = (u - 0.44) / 0.56;
                const ease = k * k * (3 - 2 * k);
                tiltDeg = rockBackDeg + (finalDiveDeg - rockBackDeg) * ease;
            }

            // 3. Subtle lateral glide along the angled dive plane (gives unmistakable organic weight)
            const slipX = maxLateralSlipPx * Math.pow(u, 1.35);

            return { depthFrac, tiltDeg, slipX };
        };

        // -----------------------------------------------------------------
        // 3. Asymmetric Liquid Splash Sheets & Droplets Coupled to leadSide
        // -----------------------------------------------------------------
        // Leading side gets a taller, earlier splash crest; trailing side follows ~75ms later!
        const trailDelaySec = 0.075;
        const leadCrests = [
            { pos: leadSide * (0.94 + randBetween(-0.06, 0.08)), amp: randBetween(30, 42), width: randBetween(0.20, 0.28), drift: leadSide * 0.34 },
            { pos: leadSide * (0.42 + randBetween(-0.08, 0.08)), amp: randBetween(16, 24), width: randBetween(0.22, 0.30), drift: leadSide * 0.14 },
            { pos: leadSide * randBetween(0.0, 0.14), amp: randBetween(9, 15), width: randBetween(0.26, 0.35), drift: leadSide * 0.05 }
        ];
        const trailCrests = [
            { pos: -leadSide * (0.90 + randBetween(-0.06, 0.08)), amp: randBetween(22, 32), width: randBetween(0.20, 0.28), drift: -leadSide * 0.30 },
            { pos: -leadSide * (0.38 + randBetween(-0.08, 0.08)), amp: randBetween(12, 18), width: randBetween(0.22, 0.30), drift: -leadSide * 0.12 }
        ];
        const saffronCrests = [
            { pos: leadSide * (0.82 + randBetween(-0.08, 0.08)), amp: randBetween(20, 30), width: randBetween(0.22, 0.30), drift: leadSide * 0.28 },
            { pos: -leadSide * (0.76 + randBetween(-0.08, 0.08)), amp: randBetween(14, 22), width: randBetween(0.22, 0.32), drift: -leadSide * 0.24 }
        ];

        const droplets = [];
        const splashGravity = (isMobile ? 880 : 1040) * scaleFactor;

        const spawnDirectionalWave = (waveDelaySec, sideBias, count, speedMul, sizeMul, stickChance) => {
            if (splashAmp <= 0 || dropletMul <= 0) return;
            const actualCount = Math.round(count * dropletMul);
            const speedAmp = Math.sqrt(splashAmp);
            const sizeAmp = Math.pow(splashAmp, 0.3);
            for (let i = 0; i < actualCount; i++) {
                // sideBias === 0 -> both sides; -1 or +1 -> concentrated on that end of "the cook"
                const side = sideBias !== 0 ? sideBias : (Math.random() < 0.5 ? -1 : 1);
                const offsetFrac = (Math.random() < 0.78)
                    ? side * randBetween(0.32, 1.12)
                    : side * randBetween(0.0, 0.45);
                const x0 = cx + offsetFrac * halfW;
                const y0 = horizonY - randBetween(2, 6);

                const elevDeg = randBetween(30, 76);
                const elevRad = elevDeg * (Math.PI / 180);
                const speed = randBetween(220, 550) * speedMul * speedAmp * scaleFactor;

                const vx = side * Math.cos(elevRad) * speed * randBetween(0.75, 1.42) + randBetween(-28, 28);
                const vy = -Math.sin(elevRad) * speed;

                const isHeroDrop = Math.random() < 0.26;
                const radius = (isHeroDrop ? randBetween(4.0, 8.2) : randBetween(1.4, 3.8)) * sizeMul * sizeAmp * scaleFactor;
                const willStick = Math.random() < stickChance;
                const apexTime = Math.max(0.08, -vy / splashGravity);
                const stickAtSec = apexTime * randBetween(0.72, 1.18);

                const col = pickColor([0.36, 0.20, 0.24, 0.15, 0.05]);
                droplets.push({
                    delaySec: waveDelaySec + randBetween(0.0, 0.038),
                    x0, y0,
                    vx, vy,
                    r: radius,
                    col,
                    alpha: isHeroDrop ? randBetween(0.74, 0.92) : randBetween(0.62, 0.88),
                    willStick,
                    stickAtSec,
                    stickScale: randBetween(1.16, 1.44),
                    radii: makeOrganicRadii(isHeroDrop ? 9 : 7, 0.78, 1.20),
                    rot: randBetween(0, Math.PI * 2)
                });
            }
        };

        // Wave 1 (t = 0): Leading side pierces first -> bigger, higher initial splash!
        spawnDirectionalWave(0.0, leadSide, isMobile ? 18 : 26, 1.06, 1.04, 0.30);
        // Wave 2 (t = +75ms): Trailing side slaps into the surface -> complementary splash!
        spawnDirectionalWave(trailDelaySec, -leadSide, isMobile ? 13 : 19, 0.88, 0.94, 0.24);
        // Wave 3 (t = +260ms): Soft secondary immersion plop as the broth closes over the center
        spawnDirectionalWave(0.26, 0, isMobile ? 8 : 12, 0.52, 0.74, 0.14);

        // Sample live 1D wave displacement at arbitrary screen x so splash sheets sit seamlessly on the moving wave
        const sampleWaveY = (x) => {
            const idxF = Math.max(0, Math.min(N - 1, (x / Math.max(1, vw)) * (N - 1)));
            const i0 = Math.floor(idxF);
            const i1 = Math.min(N - 1, i0 + 1);
            const frac = idxF - i0;
            return horizonY + waveH[i0] * (1 - frac) + waveH[i1] * frac;
        };

        const drawLiquidSheet = (crests, postSec, riseSec, fallSec, color, maxAlpha) => {
            if (splashAmp <= 0) return;
            const totalWave = riseSec + fallSec;
            if (postSec <= 0 || postSec >= totalWave) return;

            let ampEnv;
            let driftU;
            if (postSec < riseSec) {
                const u = postSec / riseSec;
                ampEnv = 1 - Math.pow(1 - u, 3);
                driftU = u * 0.55;
            } else {
                const u = (postSec - riseSec) / fallSec;
                ampEnv = Math.pow(1 - u, 1.75);
                driftU = 0.55 + u * 0.55;
            }
            if (ampEnv < 0.01) return;

            const spanHalf = halfW * 1.70;
            const xStart = cx - spanHalf;
            const xEnd = cx + spanHalf;
            const samples = 52;

            sCtx.save();
            sCtx.fillStyle = rgba(color, maxAlpha * Math.min(1, ampEnv * 1.4));
            sCtx.beginPath();
            sCtx.moveTo(xStart, sampleWaveY(xStart) + 32);

            for (let i = 0; i <= samples; i++) {
                const t = i / samples;
                const x = xStart + (xEnd - xStart) * t;
                const nx = (x - cx) / halfW;

                let h = 0;
                for (let c = 0; c < crests.length; c++) {
                    const cr = crests[c];
                    const center = cr.pos + cr.drift * driftU;
                    const d = (nx - center) / cr.width;
                    h += cr.amp * Math.exp(-d * d);
                }
                const edgeFade = Math.sin(t * Math.PI);
                const finalH = h * splashAmp * scaleFactor * ampEnv * Math.pow(edgeFade, 0.35);
                sCtx.lineTo(x, sampleWaveY(x) - finalH);
            }

            sCtx.lineTo(xEnd, sampleWaveY(xEnd) + 32);
            sCtx.closePath();
            sCtx.fill();
            sCtx.restore();
        };

        const drawDroplet = (d, postSec, fadeMul) => {
            const age = postSec - d.delaySec;
            if (age <= 0) return;

            const alpha = d.alpha * fadeMul;
            if (alpha <= 0.005) return;

            if (d.willStick && age >= d.stickAtSec) {
                const tLand = d.stickAtSec;
                const x = d.x0 + d.vx * tLand;
                const y = d.y0 + d.vy * tLand + 0.5 * splashGravity * tLand * tLand;
                if (y > horizonY + 28) return;

                const soakAge = age - tLand;
                const soakU = Math.min(1, soakAge / 0.28);
                const soakEase = 1 - Math.pow(1 - soakU, 2.4);
                const r = d.r * (1.0 + (d.stickScale - 1.0) * soakEase);

                sCtx.save();
                sCtx.translate(x, y);
                sCtx.rotate(d.rot);
                drawOrganicBlob(sCtx, d.radii, r);
                sCtx.fillStyle = rgba(d.col, alpha * 0.80);
                sCtx.fill();
                sCtx.restore();
                return;
            }

            const x = d.x0 + d.vx * age;
            const y = d.y0 + d.vy * age + 0.5 * splashGravity * age * age;
            if (y > horizonY + 34) return;

            const curVy = d.vy + splashGravity * age;
            const speed = Math.hypot(d.vx, curVy);
            const elong = 1.0 + Math.min(0.32, speed / 1350);
            const angle = Math.atan2(curVy, d.vx);

            sCtx.save();
            sCtx.translate(x, y);
            sCtx.rotate(angle);
            sCtx.scale(elong, 1.0 / Math.sqrt(elong));
            drawOrganicBlob(sCtx, d.radii, d.r);
            sCtx.fillStyle = rgba(d.col, alpha * 0.90);
            sCtx.fill();
            sCtx.restore();
        };

        const drawWaveCurtain = (elapsedSec) => {
            if (!wCtx) return;
            wCtx.save();
            wCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
            wCtx.clearRect(0, 0, vw, vh);

            let lineHalfSpan;
            let lineAlphaMul = 1.0;
            let calmFactor = 1.0;

            if (elapsedSec < expandSec) {
                const eu = easeOutQuintic(elapsedSec / expandSec);
                lineHalfSpan = (startLineWidth * 0.5) + ((vw * 0.5) - (startLineWidth * 0.5)) * eu;
            } else if (elapsedSec < sinkEndSec) {
                lineHalfSpan = vw * 0.5;
            } else {
                const ru = Math.min(1, (elapsedSec - sinkEndSec) / retractSec);
                const easeR = easeInOutRetract(ru);
                lineHalfSpan = (vw * 0.5) * (1 - easeR);
                lineAlphaMul = 1 - easeR;
                calmFactor = Math.max(0, 1 - ru * 2.5);
            }

            // 1. Opaque paper fill below live 1D wave curve
            wCtx.beginPath();
            wCtx.moveTo(0, vh + 2);
            wCtx.lineTo(0, horizonY + waveH[0] * calmFactor);
            for (let i = 1; i < N; i++) {
                const x = (i / (N - 1)) * vw;
                const y = horizonY + waveH[i] * calmFactor;
                wCtx.lineTo(x, y);
            }
            wCtx.lineTo(vw, vh + 2);
            wCtx.closePath();
            wCtx.fillStyle = solidBg;
            wCtx.fill();

            // 2. Crisp 1px rippling hairline stroke along the wave curve
            if (lineHalfSpan > 0.5 && lineAlphaMul > 0.01) {
                const xMin = cx - lineHalfSpan;
                const xMax = cx + lineHalfSpan;

                let maxDisp = 0;
                for (let i = 0; i < N; i += 3) {
                    const a = Math.abs(waveH[i]);
                    if (a > maxDisp) maxDisp = a;
                }
                const energy = Math.min(1, (maxDisp * calmFactor) / 6.5);
                const expandProgress = Math.min(1, elapsedSec / expandSec);

                const baseAlpha = (0.16 + 0.06 * expandProgress + 0.14 * energy) * lineAlphaMul;
                const r = Math.round(30 + (152 - 30) * energy);
                const g = Math.round(41 + (58 - 41) * energy);
                const b = Math.round(59 + (28 - 59) * energy);

                wCtx.save();
                wCtx.beginPath();
                wCtx.rect(xMin, 0, xMax - xMin, vh);
                wCtx.clip();

                wCtx.beginPath();
                for (let i = 0; i < N; i++) {
                    const x = (i / (N - 1)) * vw;
                    const y = horizonY + waveH[i] * calmFactor + 0.5;
                    if (i === 0) wCtx.moveTo(x, y);
                    else wCtx.lineTo(x, y);
                }
                wCtx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${baseAlpha.toFixed(3)})`;
                wCtx.lineWidth = 1.0 + 0.35 * energy;
                wCtx.stroke();
                wCtx.restore();
            }

            wCtx.restore();
        };

        const startTime = performance.now();
        let lastTime = startTime;
        let leadImpactFired = false;
        let trailImpactFired = false;
        let midRippleFired = false;
        let rafId = null;
        let destroyed = false;

        drawWaveCurtain(0);

        const tick = (now) => {
            if (destroyed) return;
            const elapsedSec = (now - startTime) / 1000;
            const frameDt = Math.max(0.001, (now - lastTime) / 1000);
            lastTime = now;

            if (elapsedSec < fallSec) {
                // Beat 1: Natural off-balance gravity fall onto the dead-flat expanding hairline
                const fu = elapsedSec / fallSec;
                const curTop = startPhraseTop + 0.5 * gravityFall * elapsedSec * elapsedSec;
                const curTilt = fallLeanDeg * (fu * fu);
                const curX = leadSide * 2.5 * (fu * fu);
                phraseEl.style.transform = `translate3d(calc(-50% + ${curX.toFixed(2)}px), ${curTop.toFixed(2)}px, 0) rotate(${curTilt.toFixed(2)}deg)`;
                drawWaveCurtain(elapsedSec);
            } else {
                // Beat 2 & 3: Asymmetric Impact -> 1D Wave Ripples + Buoyant Catch & Angled Sink
                const postSec = elapsedSec - fallSec;

                if (!leadImpactFired) {
                    leadImpactFired = true;
                    // Leading end breaks the surface first -> off-center deeper dip!
                    exciteZone(cx + leadSide * halfW * 0.42, halfW * 0.72, (isMobile ? 235 : 275) * scaleFactor);
                    if (typeof onImpact === "function") onImpact();
                }
                if (!trailImpactFired && postSec >= trailDelaySec) {
                    trailImpactFired = true;
                    // Trailing end slaps into the liquid a beat later -> secondary asymmetric ripple!
                    exciteZone(cx - leadSide * halfW * 0.46, halfW * 0.68, (isMobile ? 165 : 195) * scaleFactor);
                }
                if (!midRippleFired && postSec >= 0.28) {
                    midRippleFired = true;
                    exciteZone(cx, halfW * 0.85, (isMobile ? 52 : 64) * scaleFactor);
                }

                stepWave(frameDt);

                const u = Math.min(1, postSec / sinkSec);
                const { depthFrac, tiltDeg, slipX } = evalBuoyantSink(u);
                const curTop = impactPhraseTop + sinkDist * depthFrac;
                const curX = leadSide * 2.5 + slipX;
                phraseEl.style.transform = `translate3d(calc(-50% + ${curX.toFixed(2)}px), ${curTop.toFixed(2)}px, 0) rotate(${tiltDeg.toFixed(2)}deg)`;

                if (sCtx && splashAmp > 0) {
                    sCtx.save();
                    sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
                    sCtx.clearRect(0, 0, vw, splashH);

                    const fadeStart = sinkSec * 0.72;
                    const fadeDur = Math.max(0.20, sinkSec * 0.28);
                    const dropletFade = postSec <= fadeStart
                        ? 1.0
                        : Math.max(0, 1 - (postSec - fadeStart) / fadeDur);

                    // Coupled asymmetric splash sheets: leading side surges first, trailing side follows 75ms later
                    drawLiquidSheet(saffronCrests, postSec - 0.015, 0.13, 0.30, SPLASH_PALETTE[2], 0.42);
                    drawLiquidSheet(leadCrests, postSec, 0.11, 0.32, SPLASH_PALETTE[0], 0.64);
                    drawLiquidSheet(trailCrests, postSec - trailDelaySec, 0.11, 0.30, SPLASH_PALETTE[0], 0.56);

                    for (let i = 0; i < droplets.length; i++) {
                        drawDroplet(droplets[i], postSec, dropletFade);
                    }
                    sCtx.restore();
                }

                drawWaveCurtain(elapsedSec);
            }

            if (elapsedSec < totalSec) {
                rafId = requestAnimationFrame(tick);
            } else {
                rafId = null;
                phraseEl.style.visibility = "hidden";
                if (sCtx) {
                    sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
                    sCtx.clearRect(0, 0, vw, splashH);
                }
                if (typeof onComplete === "function") onComplete();
            }
        };

        rafId = requestAnimationFrame(tick);

        return {
            destroy() {
                if (destroyed) return;
                destroyed = true;
                if (rafId) {
                    cancelAnimationFrame(rafId);
                    rafId = null;
                }
                phraseEl.style.visibility = "hidden";
                splashCanvas.remove();
                waveCanvas.remove();
            }
        };
    }

    window.KitchenPotTransition = {
        run
    };
})();
