// =========================================================================
// LONDON MARATHON 3D POP-UP SKYLINE & RUNNER STRIDE ENGINE (Zero-Dependency)
// =========================================================================
// Orchestrates the custom gateway transition for "the runner" / London Marathon:
//   1. Hairline extends smoothly outward from the 44px divider like opening
//      a 3D pop-up book. As the hairline sweeps past each London landmark,
//      that landmark springs UPWARD out of the ground (clipped at horizonY)
//      while simultaneously unfolding upright in 3D (rotateX: +56deg -> 0deg)
//      with underdamped paper-pop overshoot.
//   2. Simultaneously, "the runner" falls onto the hairline, cushions its
//      landing, and holds a slight poised pause in front of the newly sprung
//      London skyline before leaning into takeoff.
//   3. Staying strictly in the foreground above the skyline, "the runner"
//      bounds away to the right with natural parabolic running strides,
//      elastic footstrike compression, subtle dust puffs, and gentle parallax.
//   4. Once "the runner" clears the right edge, the skyline springs/folds
//      back down into the ground from the outer edges inward as the hairline
//      retracts.

(function () {
    "use strict";

    const SVG_NS = "http://www.w3.org/2000/svg";
    const VIEWBOX_W = 1160;
    const VIEWBOX_H = 270;

    function clamp01(u) {
        return Math.max(0, Math.min(1, u));
    }

    function easeOutCurtain(u) {
        return 1 - Math.pow(1 - clamp01(u), 2.4);
    }

    function easeInCubic(u) {
        const x = clamp01(u);
        return x * x * x;
    }

    function easeInOutQuad(u) {
        const x = clamp01(u);
        return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    }

    // Underdamped harmonic oscillator (0 -> ~1.12 overshoot -> 1.0 settle)
    // Drives both upward spring-out-of-ground and 3D pop-up book unfold.
    function dampedSpring(tSec, omega, zeta) {
        if (tSec <= 0) return 0;
        const wd = omega * Math.sqrt(Math.max(0.01, 1 - zeta * zeta));
        const decay = Math.exp(-zeta * omega * tSec);
        return 1 - decay * (Math.cos(wd * tSec) + ((zeta * omega) / wd) * Math.sin(wd * tSec));
    }

    // -------------------------------------------------------------------------
    // High-Detail Architectural London Skyline Layers (viewBox 1160 x 270)
    // -------------------------------------------------------------------------
    // Ground baseline sits flush at y = 270 (horizonY). Each landmark renders
    // with 3-tier pen-and-ink line weights (.ls-ink, .ls-detail, .ls-hairline)
    // plus subtle cool-slate architectural washes (.ls-shade) for real depth.

    function buildLondonEyeMarkup() {
        const cx = 114;
        const cy = 162;
        const outerR = 78;
        const midR = 71;
        const innerR = 64;
        const hubR = 9.5;
        const podCount = 32;
        let spokes = "";
        let truss = "";
        let pods = "";

        for (let i = 0; i < podCount; i++) {
            const a = (i / podCount) * Math.PI * 2;
            const aNext = ((i + 0.5) / podCount) * Math.PI * 2;
            const a2 = ((i + 1) / podCount) * Math.PI * 2;
            const cos = Math.cos(a);
            const sin = Math.sin(a);

            // Alternating primary & tension spokes
            const x1 = (cx + cos * hubR).toFixed(1);
            const y1 = (cy + sin * hubR).toFixed(1);
            const x2 = (cx + cos * innerR).toFixed(1);
            const y2 = (cy + sin * innerR).toFixed(1);
            spokes += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${i % 2 === 0 ? "ls-hairline" : "ls-faint"}"/>`;

            // Triangular rim steel truss between innerR and midR
            const tx0 = (cx + cos * innerR).toFixed(1);
            const ty0 = (cy + sin * innerR).toFixed(1);
            const tx1 = (cx + Math.cos(aNext) * midR).toFixed(1);
            const ty1 = (cy + Math.sin(aNext) * midR).toFixed(1);
            const tx2 = (cx + Math.cos(a2) * innerR).toFixed(1);
            const ty2 = (cy + Math.sin(a2) * innerR).toFixed(1);
            truss += `<polyline points="${tx0},${ty0} ${tx1},${ty1} ${tx2},${ty2}" class="ls-faint"/>`;

            // Sculpted glass passenger capsule seated outside outerR
            const px = (cx + cos * (outerR + 4.3)).toFixed(1);
            const py = (cy + sin * (outerR + 4.3)).toFixed(1);
            const deg = ((a * 180) / Math.PI + 90).toFixed(1);
            pods += `<ellipse cx="${px}" cy="${py}" rx="4.0" ry="2.4" transform="rotate(${deg} ${px} ${py})" class="ls-pod"/>`;
        }

        return `
            <circle cx="${cx}" cy="${cy}" r="${outerR}" class="ls-fill-soft"/>
            <circle cx="${cx}" cy="${cy}" r="${outerR}" class="ls-ink"/>
            <circle cx="${cx}" cy="${cy}" r="${midR}" class="ls-detail"/>
            <circle cx="${cx}" cy="${cy}" r="${innerR}" class="ls-hairline"/>
            ${truss}
            ${spokes}
            ${pods}
            <!-- A-frame riverfront legs & angled backstay tension cables -->
            <line x1="${cx - 6}" y1="${cy + 5}" x2="${cx - 56}" y2="262" class="ls-hairline"/>
            <line x1="${cx + 6}" y1="${cy + 5}" x2="${cx + 56}" y2="262" class="ls-hairline"/>
            <path d="M ${cx - 5} ${cy + 7} L ${cx - 41} 262 L ${cx - 31} 262 L ${cx} ${cy + 16} L ${cx + 31} 262 L ${cx + 41} 262 L ${cx + 5} ${cy + 7} Z" class="ls-paper"/>
            <path d="M ${cx} ${cy + 16} L ${cx + 31} 262 L ${cx + 41} 262 L ${cx + 5} ${cy + 7} Z" class="ls-shade"/>
            <line x1="${cx}" y1="${cy + 16}" x2="${cx}" y2="262" class="ls-detail"/>
            <line x1="${cx - 18}" y1="214" x2="${cx + 18}" y2="214" class="ls-hairline"/>
            <line x1="${cx - 26}" y1="238" x2="${cx + 26}" y2="238" class="ls-hairline"/>
            <!-- Boarding platform & plinth -->
            <rect x="${cx - 60}" y="261" width="120" height="9" rx="1" class="ls-paper"/>
            <line x1="${cx - 56}" y1="265.5" x2="${cx + 56}" y2="265.5" class="ls-hairline"/>
            <circle cx="${cx}" cy="${cy}" r="${hubR}" class="ls-paper"/>
            <circle cx="${cx}" cy="${cy}" r="5.5" class="ls-shade-stroke"/>
            <circle cx="${cx}" cy="${cy}" r="2.2" class="ls-ink-solid"/>`;
    }

    function buildParliamentMarkup() {
        let windows = "";
        let buttresses = "";
        for (let col = 0; col < 8; col++) {
            const wx = 211 + col * 11.5;
            // Gothic pointed lancet windows across two main stories
            windows += `<path d="M ${wx} 226 L ${wx} 214 Q ${wx + 3} 209 ${wx + 6} 214 L ${wx + 6} 226 Z" class="ls-window"/>`;
            windows += `<path d="M ${wx} 248 L ${wx} 236 Q ${wx + 3} 231 ${wx + 6} 236 L ${wx + 6} 248 Z" class="ls-window"/>`;
            if (col < 7) {
                const bx = (wx + 8.7).toFixed(1);
                buttresses += `<line x1="${bx}" y1="204" x2="${bx}" y2="264" class="ls-faint"/>`;
            }
        }
        // Decorative parapet crenellations along roofline
        let crest = "";
        for (let x = 207; x <= 305; x += 6) {
            crest += `<line x1="${x}" y1="201" x2="${x}" y2="205" class="ls-hairline"/>`;
        }
        return `
            <!-- Palace of Westminster Gothic facade & central spire -->
            <path d="M 204 270 L 204 202 L 210 202 L 210 184 L 214 166 L 218 184 L 218 202 L 246 202 L 248 186 L 252 178 L 256 154 L 260 178 L 264 186 L 266 202 L 294 202 L 294 184 L 298 166 L 302 184 L 302 202 L 309 202 L 309 270 Z" class="ls-paper"/>
            <!-- Subtle shaded roof pitch & central turret depth -->
            <polygon points="204,202 256,192 309,202" class="ls-shade"/>
            <polygon points="256,154 260,178 264,186 256,186" class="ls-shade"/>
            <line x1="214" y1="166" x2="214" y2="158" class="ls-detail"/>
            <line x1="256" y1="154" x2="256" y2="144" class="ls-detail"/>
            <line x1="298" y1="166" x2="298" y2="158" class="ls-detail"/>
            <line x1="204" y1="206" x2="309" y2="206" class="ls-detail"/>
            <line x1="204" y1="230" x2="309" y2="230" class="ls-detail"/>
            <line x1="204" y1="254" x2="309" y2="254" class="ls-detail"/>
            <line x1="204" y1="264" x2="309" y2="264" class="ls-hairline"/>
            ${crest}
            ${buttresses}
            ${windows}
            <!-- Central Gothic archway & rose medallion -->
            <circle cx="256" cy="192" r="3.2" class="ls-hairline"/>
            <path d="M 248 270 L 248 256 Q 256 247 264 256 L 264 270 Z" class="ls-shade-stroke"/>
            <path d="M 251.5 270 L 251.5 258 Q 256 253 260.5 258 L 260.5 270" class="ls-hairline"/>`;
    }

    function buildBigBenMarkup() {
        // 12 crisp clock face hour ticks around (332, 130)
        const cx = 332;
        const cy = 130;
        let ticks = "";
        for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            const r1 = i % 3 === 0 ? 7.2 : 8.2;
            const r2 = 9.8;
            ticks += `<line x1="${(cx + Math.cos(a) * r1).toFixed(1)}" y1="${(cy + Math.sin(a) * r1).toFixed(1)}" x2="${(cx + Math.cos(a) * r2).toFixed(1)}" y2="${(cy + Math.sin(a) * r2).toFixed(1)}" class="ls-hairline"/>`;
        }
        // Vertical Gothic stonework fluting bays along the shaft
        let shaftFlutes = "";
        for (let x = 319; x <= 345; x += 4.3) {
            shaftFlutes += `<line x1="${x.toFixed(1)}" y1="152" x2="${x.toFixed(1)}" y2="266" class="ls-faint"/>`;
        }
        // Belfry arched louvers above clock
        let belfryArches = "";
        for (let bx = 321; bx <= 339; bx += 6) {
            belfryArches += `<path d="M ${bx} 108 L ${bx} 99 Q ${bx + 2} 96 ${bx + 4} 99 L ${bx + 4} 108" class="ls-hairline"/>`;
        }

        return `
            <!-- Elizabeth Tower (Big Ben) silhouette -->
            <path d="M 314 270 L 314 148 L 310 148 L 310 112 L 314 109 L 316 95 L 321 90 L 324 76 L 328 70 L 332 42 L 336 70 L 340 76 L 343 90 L 348 95 L 350 109 L 354 112 L 354 148 L 350 148 L 350 270 Z" class="ls-paper"/>
            <!-- Subtle right-side architectural shadow plane -->
            <path d="M 332 42 L 336 70 L 340 76 L 343 90 L 348 95 L 350 109 L 354 112 L 354 148 L 350 148 L 350 270 L 342 270 L 342 148 L 346 148 L 346 112 L 332 112 Z" class="ls-shade"/>
            <!-- Finial spire & corner Gothic pinnacles -->
            <line x1="332" y1="42" x2="332" y2="28" class="ls-ink"/>
            <circle cx="332" cy="36" r="1.4" class="ls-ink-solid"/>
            <path d="M 311 112 L 312.5 101 L 314 112" class="ls-detail"/>
            <path d="M 350 112 L 351.5 101 L 353 112" class="ls-detail"/>
            <!-- Horizontal stone cornices & lantern galleries -->
            <line x1="324" y1="76" x2="340" y2="76" class="ls-detail"/>
            <line x1="321" y1="90" x2="343" y2="90" class="ls-detail"/>
            <line x1="316" y1="95" x2="348" y2="95" class="ls-hairline"/>
            <line x1="314" y1="109" x2="350" y2="109" class="ls-detail"/>
            <line x1="310" y1="114" x2="354" y2="114" class="ls-hairline"/>
            <line x1="310" y1="146" x2="354" y2="146" class="ls-detail"/>
            <line x1="314" y1="152" x2="350" y2="152" class="ls-hairline"/>
            ${belfryArches}
            <!-- Ornate square clock frame + dial -->
            <rect x="317" y="116" width="30" height="28" rx="1" class="ls-paper"/>
            <circle cx="${cx}" cy="${cy}" r="11.2" class="ls-paper"/>
            <circle cx="${cx}" cy="${cy}" r="9.6" class="ls-hairline"/>
            ${ticks}
            <line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - 6.2}" class="ls-ink"/>
            <line x1="${cx}" y1="${cy}" x2="${cx + 4.8}" y2="${cy + 2.2}" class="ls-ink"/>
            <circle cx="${cx}" cy="${cy}" r="1.3" class="ls-ink-solid"/>
            <!-- Shaft fluting & stone band courses -->
            ${shaftFlutes}
            <line x1="314" y1="176" x2="350" y2="176" class="ls-detail"/>
            <line x1="314" y1="202" x2="350" y2="202" class="ls-detail"/>
            <line x1="314" y1="228" x2="350" y2="228" class="ls-detail"/>
            <line x1="314" y1="252" x2="350" y2="252" class="ls-detail"/>`;
    }

    function buildTowerBridgeMarkup() {
        let leftRods = "";
        let rightRods = "";
        for (let i = 1; i <= 7; i++) {
            const u = i / 8;
            const lx = 362 + u * 66;
            const ly = 242 - 48 * (u * u);
            leftRods += `<line x1="${lx.toFixed(1)}" y1="${ly.toFixed(1)}" x2="${lx.toFixed(1)}" y2="242" class="ls-hairline"/>`;

            const rx = 646 - u * 66;
            const ry = 242 - 48 * (u * u);
            rightRods += `<line x1="${rx.toFixed(1)}" y1="${ry.toFixed(1)}" x2="${rx.toFixed(1)}" y2="242" class="ls-hairline"/>`;
        }

        // High-level steel walkway lattice X-truss
        let truss = "";
        for (let tx = 468; tx < 540; tx += 9) {
            const tx2 = Math.min(540, tx + 9);
            truss += `<line x1="${tx}" y1="170" x2="${tx2}" y2="181" class="ls-faint"/>`;
            truss += `<line x1="${tx2}" y1="170" x2="${tx}" y2="181" class="ls-faint"/>`;
            truss += `<line x1="${tx}" y1="170" x2="${tx}" y2="181" class="ls-hairline"/>`;
        }

        // Roadway balustrade ticks
        let deckTicks = "";
        for (let dx = 370; dx <= 638; dx += 8) {
            deckTicks += `<line x1="${dx}" y1="242" x2="${dx}" y2="247" class="ls-faint"/>`;
        }

        const tower = (x) => `
            <!-- Victorian Gothic Bridge Tower -->
            <path d="M ${x - 2} 270 L ${x - 2} 248 L ${x} 246 L ${x} 166 L ${x + 4.5} 142 L ${x + 9} 160 L ${x + 19} 126 L ${x + 29} 160 L ${x + 33.5} 142 L ${x + 38} 166 L ${x + 38} 246 L ${x + 40} 248 L ${x + 40} 270 Z" class="ls-paper"/>
            <!-- Shaded spire & right turret depth -->
            <polygon points="${x + 19},126 ${x + 29},160 ${x + 19},160" class="ls-shade"/>
            <rect x="${x + 29}" y="166" width="9" height="80" class="ls-shade"/>
            <!-- Finials & spire crest -->
            <line x1="${x + 19}" y1="126" x2="${x + 19}" y2="115" class="ls-ink"/>
            <line x1="${x + 4.5}" y1="142" x2="${x + 4.5}" y2="136" class="ls-detail"/>
            <line x1="${x + 33.5}" y1="142" x2="${x + 33.5}" y2="136" class="ls-detail"/>
            <!-- Stone stringcourses & vertical turret pilasters -->
            <line x1="${x + 8.5}" y1="166" x2="${x + 8.5}" y2="246" class="ls-hairline"/>
            <line x1="${x + 29.5}" y1="166" x2="${x + 29.5}" y2="246" class="ls-hairline"/>
            <line x1="${x - 1}" y1="166" x2="${x + 39}" y2="166" class="ls-detail"/>
            <line x1="${x}" y1="184" x2="${x + 38}" y2="184" class="ls-detail"/>
            <line x1="${x}" y1="205" x2="${x + 38}" y2="205" class="ls-detail"/>
            <line x1="${x}" y1="226" x2="${x + 38}" y2="226" class="ls-detail"/>
            <line x1="${x - 2}" y1="248" x2="${x + 40}" y2="248" class="ls-detail"/>
            <!-- Paired Gothic lancet windows on 3 levels -->
            <path d="M ${x + 12} 182 L ${x + 12} 173 Q ${x + 14.5} 169 ${x + 17} 173 L ${x + 17} 182 Z" class="ls-window"/>
            <path d="M ${x + 21} 182 L ${x + 21} 173 Q ${x + 23.5} 169 ${x + 26} 173 L ${x + 26} 182 Z" class="ls-window"/>
            <path d="M ${x + 11.5} 202 L ${x + 11.5} 191 Q ${x + 14.5} 187 ${x + 17.5} 191 L ${x + 17.5} 202 Z" class="ls-window"/>
            <path d="M ${x + 20.5} 202 L ${x + 20.5} 191 Q ${x + 23.5} 187 ${x + 26.5} 191 L ${x + 26.5} 202 Z" class="ls-window"/>
            <path d="M ${x + 11.5} 223 L ${x + 11.5} 212 Q ${x + 14.5} 208 ${x + 17.5} 212 L ${x + 17.5} 223 Z" class="ls-window"/>
            <path d="M ${x + 20.5} 223 L ${x + 20.5} 212 Q ${x + 23.5} 208 ${x + 26.5} 212 L ${x + 26.5} 223 Z" class="ls-window"/>
            <!-- Grand roadway portal arch & stone pier base -->
            <path d="M ${x + 10} 248 L ${x + 10} 236 Q ${x + 19} 228 ${x + 28} 236 L ${x + 28} 248 Z" class="ls-shade-stroke"/>
            <path d="M ${x + 9} 270 L ${x + 9} 257 Q ${x + 19} 251 ${x + 29} 257 L ${x + 29} 270 Z" class="ls-window"/>
        `;

        return `
            <!-- Double-strand catenary suspension chains -->
            <path d="M 362 242 Q 398 236 428 194" class="ls-ink"/>
            <path d="M 362 245 Q 399 239 428 199" class="ls-hairline"/>
            <path d="M 646 242 Q 610 236 580 194" class="ls-ink"/>
            <path d="M 646 245 Q 609 239 580 199" class="ls-hairline"/>
            ${leftRods}
            ${rightRods}
            <!-- High-level twin pedestrian walkways -->
            <rect x="466" y="170" width="76" height="11" class="ls-paper"/>
            ${truss}
            <line x1="466" y1="175.5" x2="542" y2="175.5" class="ls-faint"/>
            <!-- Roadway deck & bascule span -->
            <rect x="362" y="242" width="284" height="6" class="ls-paper"/>
            ${deckTicks}
            <path d="M 466 248 Q 504 257 542 248" class="ls-detail"/>
            <path d="M 472 248 Q 504 254 536 248" class="ls-faint"/>
            ${tower(428)}
            ${tower(542)}
            <!-- Subtle River Thames water ripples -->
            <path d="M 474 261 Q 484 257 494 261 T 514 261 T 534 261" class="ls-hairline"/>
            <path d="M 484 266 Q 494 263 504 266 T 524 266" class="ls-faint"/>`;
    }

    function buildShardMarkup() {
        let floors = "";
        for (let y = 58; y <= 260; y += 10) {
            const ratio = (y - 16) / (270 - 16);
            const halfW = 2.5 + ratio * 29;
            floors += `<line x1="${(642 - halfW).toFixed(1)}" y1="${y}" x2="${(642 + halfW).toFixed(1)}" y2="${y}" class="${y % 20 === 0 ? "ls-hairline" : "ls-faint"}"/>`;
        }
        return `
            <!-- The Shard: faceted glass spire with fractured splinter crown -->
            <path d="M 608 270 L 633 44 L 636 26 L 639 48 L 642 12 L 646 42 L 649 22 L 653 50 L 676 270 Z" class="ls-paper"/>
            <!-- Shaded eastern glass facets -->
            <polygon points="642,12 646,42 649,22 653,50 676,270 650,270" class="ls-shade"/>
            <!-- Distinct overlapping glass shard ribs -->
            <line x1="636" y1="26" x2="619" y2="270" class="ls-detail"/>
            <line x1="642" y1="12" x2="634" y2="270" class="ls-detail"/>
            <line x1="646" y1="42" x2="649" y2="270" class="ls-detail"/>
            <line x1="649" y1="22" x2="663" y2="270" class="ls-detail"/>
            <!-- Crisp diagonal glass reflection glints -->
            <line x1="628" y1="118" x2="638" y2="106" class="ls-faint"/>
            <line x1="622" y1="176" x2="636" y2="160" class="ls-faint"/>
            ${floors}`;
    }

    function buildGherkinMarkup() {
        const path = "M 696 270 C 685 230 683 166 698 120 C 706 94 717 82 724 82 C 731 82 742 94 750 120 C 765 166 763 230 752 270 Z";
        let diagrid = "";
        let spiralBands = "";
        for (let i = -5; i <= 7; i++) {
            const y0 = 72 + i * 22;
            diagrid += `<line x1="680" y1="${y0}" x2="768" y2="${y0 + 82}" class="ls-detail"/>`;
            diagrid += `<line x1="768" y1="${y0}" x2="680" y2="${y0 + 82}" class="ls-detail"/>`;
            if (i % 2 === 0) {
                spiralBands += `<polygon points="680,${y0} 768,${y0 + 82} 768,${y0 + 91} 680,${y0 + 9}" class="ls-shade"/>`;
            }
        }
        // Horizontal ring courses
        let rings = "";
        for (let y = 104; y <= 258; y += 22) {
            rings += `<line x1="682" y1="${y}" x2="766" y2="${y}" class="ls-faint"/>`;
        }
        return `
            <defs>
                <clipPath id="london-gherkin-clip">
                    <path d="${path}"/>
                </clipPath>
            </defs>
            <path d="${path}" class="ls-fill-only"/>
            <g clip-path="url(#london-gherkin-clip)">
                ${spiralBands}
                ${rings}
                ${diagrid}
                <!-- Ground-level diagonal steel arcade -->
                <line x1="686" y1="252" x2="762" y2="252" class="ls-detail"/>
                <!-- Faceted crown dome cap -->
                <path d="M 708 98 Q 724 91 740 98" class="ls-detail"/>
            </g>
            <path d="${path}" class="ls-ink"/>`;
    }

    function buildCheesegraterMarkup() {
        let levels = "";
        for (let y = 98; y <= 262; y += 10) {
            const u = (y - 86) / (270 - 86);
            const rx = 786 + u * 44;
            levels += `<line x1="774" y1="${y}" x2="${rx.toFixed(1)}" y2="${y}" class="${y % 20 === 0 ? "ls-hairline" : "ls-faint"}"/>`;
        }
        // Service core louvers on left spine
        let coreLouvers = "";
        for (let y = 102; y <= 264; y += 8) {
            coreLouvers += `<line x1="767" y1="${y}" x2="774" y2="${y}" class="ls-hairline"/>`;
        }
        return `
            <!-- The Cheesegrater (Leadenhall Building): angled mega-frame -->
            <path d="M 766 270 L 766 98 L 773 98 L 773 86 L 786 86 L 830 270 Z" class="ls-paper"/>
            <rect x="766" y="98" width="8" height="172" class="ls-shade"/>
            ${coreLouvers}
            ${levels}
            <!-- Exposed structural mega-frame X-bracing -->
            <line x1="774" y1="86" x2="774" y2="270" class="ls-ink"/>
            <line x1="774" y1="104" x2="798" y2="144" class="ls-detail"/>
            <line x1="792" y1="104" x2="774" y2="144" class="ls-hairline"/>
            <line x1="798" y1="144" x2="774" y2="188" class="ls-detail"/>
            <line x1="774" y1="144" x2="810" y2="188" class="ls-hairline"/>
            <line x1="774" y1="188" x2="821" y2="232" class="ls-detail"/>
            <line x1="810" y1="188" x2="774" y2="232" class="ls-hairline"/>
            <line x1="821" y1="232" x2="774" y2="268" class="ls-detail"/>
            <line x1="774" y1="232" x2="829" y2="268" class="ls-hairline"/>
            <!-- Recessed open plaza columns at base -->
            <line x1="788" y1="252" x2="788" y2="270" class="ls-detail"/>
            <line x1="806" y1="252" x2="806" y2="270" class="ls-detail"/>`;
    }

    function buildStPaulsMarkup() {
        let drumCols = "";
        for (let cx = 875; cx <= 927; cx += 5.2) {
            drumCols += `<line x1="${cx.toFixed(1)}" y1="164" x2="${cx.toFixed(1)}" y2="184" class="ls-hairline"/>`;
        }
        let upperCols = "";
        let lowerCols = "";
        for (let fx = 876; fx <= 926; fx += 6.2) {
            upperCols += `<line x1="${fx.toFixed(1)}" y1="216" x2="${fx.toFixed(1)}" y2="236" class="ls-hairline"/>`;
            lowerCols += `<line x1="${fx.toFixed(1)}" y1="242" x2="${fx.toFixed(1)}" y2="264" class="ls-detail"/>`;
        }

        const bellTower = (bx) => `
            <!-- Baroque West Bell Tower -->
            <path d="M ${bx} 214 L ${bx} 188 L ${bx + 2} 184 L ${bx + 3} 174 L ${bx + 6} 166 L ${bx + 9} 174 L ${bx + 10} 184 L ${bx + 12} 188 L ${bx + 12} 214 Z" class="ls-paper"/>
            <line x1="${bx + 6}" y1="166" x2="${bx + 6}" y2="160" class="ls-detail"/>
            <line x1="${bx}" y1="188" x2="${bx + 12}" y2="188" class="ls-hairline"/>
            <line x1="${bx + 2}" y1="176" x2="${bx + 10}" y2="176" class="ls-hairline"/>
            <rect x="${bx + 4}" y="192" width="4" height="10" rx="2" class="ls-window"/>
        `;

        return `
            <!-- St Paul's Cathedral: twin Baroque towers, peristyle drum & grand ribbed dome -->
            <path d="M 840 270 L 840 214 L 870 214 L 870 184 L 932 184 L 932 214 L 962 214 L 962 270 Z" class="ls-paper"/>
            <!-- Drum & Peristyle colonnade -->
            <rect x="872" y="160" width="58" height="24" class="ls-paper"/>
            <rect x="908" y="160" width="22" height="24" class="ls-shade"/>
            <line x1="870" y1="164" x2="932" y2="164" class="ls-detail"/>
            <line x1="870" y1="184" x2="932" y2="184" class="ls-detail"/>
            ${drumCols}
            <!-- Grand lead dome with meridian ribs & shading -->
            <path d="M 872 160 C 872 118 887 104 901 104 C 915 104 930 118 930 160 Z" class="ls-paper"/>
            <path d="M 901 104 C 915 104 930 118 930 160 L 908 160 C 908 122 905 108 901 104 Z" class="ls-shade"/>
            <path d="M 882 160 C 882 124 890 109 901 104" class="ls-hairline"/>
            <path d="M 892 160 C 892 126 896 110 901 104" class="ls-hairline"/>
            <line x1="901" y1="104" x2="901" y2="160" class="ls-hairline"/>
            <path d="M 910 160 C 910 126 906 110 901 104" class="ls-hairline"/>
            <path d="M 920 160 C 920 124 912 109 901 104" class="ls-hairline"/>
            <line x1="874" y1="154" x2="928" y2="154" class="ls-faint"/>
            <!-- Stone lantern, golden gallery, ball & cross -->
            <rect x="895" y="88" width="12" height="16" class="ls-paper"/>
            <line x1="898.5" y1="88" x2="898.5" y2="104" class="ls-faint"/>
            <line x1="903.5" y1="88" x2="903.5" y2="104" class="ls-faint"/>
            <path d="M 895 88 Q 901 80 907 88 Z" class="ls-paper"/>
            <circle cx="901" cy="79" r="2.2" class="ls-paper"/>
            <line x1="901" y1="77" x2="901" y2="66" class="ls-ink"/>
            <line x1="897" y1="70.5" x2="905" y2="70.5" class="ls-ink"/>
            ${bellTower(850)}
            ${bellTower(940)}
            <!-- Two-tier Corinthian portico & triangular pediment -->
            <polygon points="870,214 901,194 932,214" class="ls-paper"/>
            <polygon points="877,212 901,199 925,212" class="ls-shade-stroke"/>
            <line x1="840" y1="238" x2="962" y2="238" class="ls-detail"/>
            <line x1="840" y1="264" x2="962" y2="264" class="ls-detail"/>
            <line x1="846" y1="267" x2="956" y2="267" class="ls-hairline"/>
            ${upperCols}
            ${lowerCols}
            <!-- Side wing arched niches & central doorway -->
            <path d="M 848 234 L 848 223 Q 853 218 858 223 L 858 234 Z" class="ls-window"/>
            <path d="M 944 234 L 944 223 Q 949 218 954 223 L 954 234 Z" class="ls-window"/>
            <path d="M 848 260 L 848 247 Q 853 242 858 247 L 858 260 Z" class="ls-window"/>
            <path d="M 944 260 L 944 247 Q 949 242 954 247 L 954 260 Z" class="ls-window"/>
            <path d="M 894 264 L 894 249 Q 901 243 908 249 L 908 264 Z" class="ls-shade-stroke"/>`;
    }

    function buildWalkieTalkieMarkup() {
        const path = "M 986 270 C 982 204 974 134 978 82 C 979 70 993 64 1020 64 C 1047 64 1061 70 1062 82 C 1066 134 1058 204 1054 270 Z";
        let louvers = "";
        for (let y = 96; y <= 260; y += 7.5) {
            louvers += `<path d="M 976 ${y.toFixed(1)} Q 1020 ${(y - 3.2).toFixed(1)} 1064 ${y.toFixed(1)}" class="${Math.round(y) % 15 === 0 ? "ls-hairline" : "ls-faint"}"/>`;
        }
        // Sky Garden vertical roof crown fins
        let crownFins = "";
        for (let x = 984; x <= 1056; x += 6) {
            crownFins += `<line x1="${x}" y1="65" x2="${x}" y2="92" class="ls-hairline"/>`;
        }
        return `
            <defs>
                <clipPath id="london-walkie-clip">
                    <path d="${path}"/>
                </clipPath>
            </defs>
            <path d="${path}" class="ls-fill-only"/>
            <g clip-path="url(#london-walkie-clip)">
                <!-- Subtle curved right edge shade -->
                <path d="M 1036 64 L 1066 64 L 1066 270 L 1038 270 Z" class="ls-shade"/>
                ${crownFins}
                <path d="M 976 92 Q 1020 86 1064 92" class="ls-detail"/>
                ${louvers}
                <!-- Structural chamfer ribs -->
                <path d="M 994 66 Q 992 168 996 270" class="ls-detail"/>
                <path d="M 1046 66 Q 1048 168 1044 270" class="ls-detail"/>
            </g>
            <path d="${path}" class="ls-ink"/>`;
    }

    function buildCityHallMarkup() {
        const path = "M 1062 270 C 1057 240 1069 206 1099 198 C 1122 192 1136 205 1134 233 C 1132 250 1125 261 1118 270 Z";
        let tiers = "";
        let glassMullions = "";
        for (let y = 207; y <= 264; y += 6.5) {
            tiers += `<line x1="1056" y1="${y.toFixed(1)}" x2="1138" y2="${(y - 3.6).toFixed(1)}" class="ls-hairline"/>`;
        }
        for (let x = 1072; x <= 1126; x += 11) {
            glassMullions += `<line x1="${x}" y1="196" x2="${x - 6}" y2="270" class="ls-faint"/>`;
        }
        return `
            <defs>
                <clipPath id="london-cityhall-clip">
                    <path d="${path}"/>
                </clipPath>
            </defs>
            <path d="${path}" class="ls-fill-only"/>
            <g clip-path="url(#london-cityhall-clip)">
                <path d="M 1106 196 L 1138 196 L 1138 270 L 1094 270 Z" class="ls-shade"/>
                ${glassMullions}
                ${tiers}
                <!-- Iconic diagonal glass atrium spine -->
                <path d="M 1079 270 Q 1094 236 1110 198" class="ls-detail"/>
                <path d="M 1085 270 Q 1100 236 1116 199" class="ls-hairline"/>
            </g>
            <path d="${path}" class="ls-ink"/>`;
    }

    function buildSkyAccentsMarkup() {
        return `
            <path d="M 244 74 C 244 63 256 58 264 64 C 268 56 282 57 285 67 C 292 67 296 72 294 78" class="ls-accent"/>
            <path d="M 884 56 L 942 56 M 892 52 C 894 42 906 39 914 45 C 919 39 932 41 934 51 C 940 51 944 54 944 56" class="ls-accent"/>
            <path d="M 396 84 Q 400 80 404 84 Q 408 80 412 84" class="ls-accent"/>
            <path d="M 416 92 Q 419 89 422 92 Q 425 89 428 92" class="ls-accent"/>
            <path d="M 526 112 Q 530 108 534 112 Q 538 108 542 112" class="ls-accent"/>
            <path d="M 812 64 Q 816 60 820 64 Q 824 60 828 64" class="ls-accent"/>`;
    }

    // Back-to-front visual stacking order; centerX drives curtain-sweep pop-up timing.
    const LANDMARK_SPECS = [
        { id: "london-eye",    centerX: 114,  omega: 11.4, zeta: 0.47, build: buildLondonEyeMarkup },
        { id: "parliament",    centerX: 256,  omega: 12.6, zeta: 0.50, build: buildParliamentMarkup },
        { id: "big-ben",       centerX: 332,  omega: 11.0, zeta: 0.45, build: buildBigBenMarkup },
        { id: "shard",         centerX: 642,  omega: 10.6, zeta: 0.44, build: buildShardMarkup },
        { id: "tower-bridge",  centerX: 504,  omega: 12.0, zeta: 0.48, build: buildTowerBridgeMarkup },
        { id: "gherkin",       centerX: 724,  omega: 12.2, zeta: 0.48, build: buildGherkinMarkup },
        { id: "cheesegrater",  centerX: 798,  omega: 11.8, zeta: 0.49, build: buildCheesegraterMarkup },
        { id: "st-pauls",      centerX: 901,  omega: 11.6, zeta: 0.47, build: buildStPaulsMarkup },
        { id: "walkie-talkie", centerX: 1020, omega: 11.2, zeta: 0.48, build: buildWalkieTalkieMarkup },
        { id: "city-hall",     centerX: 1098, omega: 13.2, zeta: 0.51, build: buildCityHallMarkup }
    ];

    function createPopupSvgLayer(className, dataAttrName, dataAttrValue, markup) {
        const svg = document.createElementNS(SVG_NS, "svg");
        svg.setAttribute("class", className);
        svg.setAttribute("viewBox", `0 0 ${VIEWBOX_W} ${VIEWBOX_H}`);
        svg.setAttribute("preserveAspectRatio", "xMidYMax meet");
        svg.setAttribute("aria-hidden", "true");
        if (dataAttrName) {
            svg.setAttribute(dataAttrName, dataAttrValue);
        }
        svg.innerHTML = markup;
        return svg;
    }

    // -------------------------------------------------------------------------
    // Transition Runner
    // -------------------------------------------------------------------------

    function run(options) {
        const {
            portalEl,
            phraseEl,
            horizonY,
            startPhraseTop,
            impactPhraseTop,
            visualBottomOffset = 40,
            startLineWidth = 44,
            phraseW = 240,
            phraseH = 60,
            lineExpandMs = 540,
            fallDurationMs = 300,
            catchDurationMs = 130,
            pauseDurationMs = 190,
            runDurationMs = 1250,
            retractDurationMs = 300,
            strideHeight = 32,
            strideCount = 4.5,
            skylineHeight = 185,
            skylineStaggerMs = 55,
            onImpact = null,
            onComplete = null
        } = options;

        if (!portalEl || !phraseEl) return null;

        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;
        const isMobile = vw <= 900;
        const dpr = Math.min(2, window.devicePixelRatio || 1);

        const safeStrideHeight = Math.max(8, Math.min(60, Number.isFinite(strideHeight) ? strideHeight : 32)) * (isMobile ? 0.78 : 1);
        const safeStrideCount = Math.max(2, Math.min(9, Number.isFinite(strideCount) ? strideCount : 4.5)) * (isMobile ? 0.82 : 1);
        const safeExpandMs = Math.max(180, Number.isFinite(lineExpandMs) ? lineExpandMs : 540);
        const safeStaggerScale = Number.isFinite(skylineStaggerMs) ? Math.max(0.2, Math.min(2.5, skylineStaggerMs / 55)) : 1;

        // Fit skyline height cleanly inside available headroom above horizonY
        const maxAvailableH = Math.max(96, horizonY - 22);
        const targetSkylineH = Math.min(
            maxAvailableH,
            isMobile ? Math.min(138, Math.round(vw * 0.31)) : Math.max(115, skylineHeight)
        );
        const targetSkylineW = Math.min(
            Math.round(vw * (isMobile ? 0.96 : 0.86)),
            Math.round(targetSkylineH * (VIEWBOX_W / VIEWBOX_H))
        );
        const renderedSkylineH = Math.round(targetSkylineW * (VIEWBOX_H / VIEWBOX_W));

        // Layer 1 (background): Clipped flush at horizonY so buildings physically
        // spring UPWARD out of the ground while simultaneously unfolding in 3D.
        const skylineMask = document.createElement("div");
        skylineMask.className = "gateway-london-skyline-mask";
        skylineMask.style.height = `${horizonY}px`;

        const skylineWrap = document.createElement("div");
        skylineWrap.className = "gateway-london-skyline-wrap";
        skylineWrap.style.width = `${targetSkylineW}px`;
        skylineWrap.style.height = `${renderedSkylineH}px`;

        const skyAccentsSvg = createPopupSvgLayer(
            "gateway-london-skyline-svg london-sky-accents-layer",
            "data-sky-accents",
            "true",
            buildSkyAccentsMarkup()
        );
        skyAccentsSvg.style.opacity = "0";
        skylineWrap.appendChild(skyAccentsSvg);

        // Compute the exact time each landmark's center is reached by the expanding
        // hairline curtain so buildings spring out of the ground as the curtain sweeps open.
        const landmarks = LANDMARK_SPECS.map((spec) => {
            const svg = createPopupSvgLayer(
                "gateway-london-skyline-svg london-popup-layer",
                "data-landmark",
                spec.id,
                spec.build()
            );
            svg.style.transform = `translateY(${renderedSkylineH + 10}px) rotateX(62deg) scaleY(0.86)`;
            svg.style.opacity = "0";
            skylineWrap.appendChild(svg);

            const distFromCenterPx = Math.abs((spec.centerX / VIEWBOX_W) - 0.5) * targetSkylineW;
            const halfStartW = startLineWidth * 0.5;
            const halfFullW = vw * 0.5;
            const reachFraction = clamp01((distFromCenterPx - halfStartW) / Math.max(1, halfFullW - halfStartW));
            const openU = 1 - Math.pow(Math.max(0, 1 - reachFraction), 1 / 2.4);
            const openDelayMs = Math.round(openU * safeExpandMs * 0.85 * safeStaggerScale);
            const normDist = Math.abs(spec.centerX - VIEWBOX_W * 0.5) / (VIEWBOX_W * 0.5);

            return {
                id: spec.id,
                el: svg,
                openDelayMs,
                normDist,
                omega: spec.omega,
                zeta: spec.zeta
            };
        });

        skylineMask.appendChild(skylineWrap);

        // Layer 2 (middle): Hairline curtain + subtle footstrike dust particles
        const fxCanvas = document.createElement("canvas");
        fxCanvas.className = "gateway-london-fx-canvas";
        fxCanvas.width = Math.round(vw * dpr);
        fxCanvas.height = Math.round(vh * dpr);
        fxCanvas.style.width = `${vw}px`;
        fxCanvas.style.height = `${vh}px`;
        const fxCtx = fxCanvas.getContext ? fxCanvas.getContext("2d") : null;

        // Layer 3 (foreground): Keep "the runner" strictly above the skyline & hairline
        phraseEl.classList.add("gateway-london-phrase");
        phraseEl.style.transformOrigin = `50% ${visualBottomOffset.toFixed(1)}px`;
        phraseEl.style.zIndex = "3";

        // Insert skyline & fx layers behind phraseEl inside portalEl
        portalEl.insertBefore(skylineMask, phraseEl);
        portalEl.insertBefore(fxCanvas, phraseEl);

        // Subtle stride dust particles kicked back off the hairline
        const dustParticles = [];
        function emitFootstrikeDust(worldX, count) {
            if (!fxCtx) return;
            for (let i = 0; i < count; i++) {
                dustParticles.push({
                    x: worldX + (Math.random() - 0.5) * 26,
                    y: horizonY - 1 - Math.random() * 2,
                    vx: -(0.7 + Math.random() * 1.9),
                    vy: -(0.5 + Math.random() * 1.4),
                    r: 1.4 + Math.random() * 2.2,
                    age: 0,
                    life: 240 + Math.random() * 140,
                    tinted: i === 0
                });
            }
        }

        const totalRunDist = (vw * 0.5) + (phraseW * 0.72) + 64;
        const fallEndMs = Math.max(80, fallDurationMs);
        const catchEndMs = fallEndMs + Math.max(60, catchDurationMs);
        const pauseEndMs = catchEndMs + Math.max(0, Number.isFinite(pauseDurationMs) ? pauseDurationMs : 190);
        const runEndMs = pauseEndMs + Math.max(300, runDurationMs);
        const totalEndMs = runEndMs + Math.max(140, retractDurationMs);

        let rafId = null;
        let startTime = null;
        let lastNow = null;
        let impacted = false;
        let lastStrideContact = -1;
        let destroyed = false;
        let completed = false;

        function setPhraseTransform(xPx, yPx, scaleX, scaleY, rotateDeg, skewXDeg) {
            phraseEl.style.transform =
                `translate3d(calc(-50% + ${xPx.toFixed(2)}px), ${yPx.toFixed(2)}px, 0)` +
                ` rotate(${rotateDeg.toFixed(2)}deg)` +
                ` skewX(${skewXDeg.toFixed(2)}deg)` +
                ` scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`;
        }

        function renderFxCanvas(dtMs, elapsedMs) {
            if (!fxCtx) return;
            fxCtx.save();
            fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
            fxCtx.clearRect(0, 0, vw, vh);

            // Hairline extends outward during pop-up opening, holds full width during run, retracts at end
            let lineWidth = vw;
            let lineAlpha = 0.28;
            if (elapsedMs < safeExpandMs) {
                const eu = easeOutCurtain(elapsedMs / safeExpandMs);
                lineWidth = startLineWidth + (vw - startLineWidth) * eu;
                lineAlpha = 0.16 + 0.12 * eu;
            } else if (elapsedMs > runEndMs) {
                const ru = easeInOutQuad((elapsedMs - runEndMs) / Math.max(1, retractDurationMs));
                lineWidth = vw * (1 - ru);
                lineAlpha = 0.28 * (1 - ru);
            }

            if (lineWidth > 0.5 && lineAlpha > 0.005) {
                const x0 = (vw - lineWidth) * 0.5;
                fxCtx.beginPath();
                fxCtx.moveTo(x0, horizonY + 0.5);
                fxCtx.lineTo(x0 + lineWidth, horizonY + 0.5);
                fxCtx.strokeStyle = `rgba(30, 41, 59, ${lineAlpha.toFixed(3)})`;
                fxCtx.lineWidth = 1;
                fxCtx.stroke();
            }

            // Update & draw subtle footstrike dust puffs
            const stepScale = dtMs / 16.667;
            for (let i = dustParticles.length - 1; i >= 0; i--) {
                const p = dustParticles[i];
                p.age += dtMs;
                if (p.age >= p.life) {
                    dustParticles.splice(i, 1);
                    continue;
                }
                p.x += p.vx * stepScale;
                p.y += p.vy * stepScale;
                p.vx *= Math.pow(0.95, stepScale);
                p.vy += 0.045 * stepScale;
                if (p.y > horizonY - 1) p.y = horizonY - 1;

                const lifeU = p.age / p.life;
                const alpha = (1 - lifeU) * (p.tinted ? 0.30 : 0.20);
                const radius = p.r * (1 + lifeU * 0.75);
                fxCtx.beginPath();
                fxCtx.arc(p.x, p.y, radius, 0, Math.PI * 2);
                fxCtx.fillStyle = p.tinted
                    ? `rgba(21, 128, 61, ${alpha.toFixed(3)})`
                    : `rgba(71, 85, 105, ${alpha.toFixed(3)})`;
                fxCtx.fill();
            }

            fxCtx.restore();
        }

        function updateSkyline(elapsedMs, runProgress) {
            const isRetracting = elapsedMs > runEndMs;
            const retractElapsed = isRetracting ? (elapsedMs - runEndMs) : 0;
            const hideDropPx = renderedSkylineH + 10;

            for (let i = 0; i < landmarks.length; i++) {
                const lm = landmarks[i];
                const localMs = elapsedMs - lm.openDelayMs;
                if (localMs <= 0) {
                    lm.el.style.transform = `translateY(${hideDropPx}px) rotateX(62deg) scaleY(0.86)`;
                    lm.el.style.opacity = "0";
                    continue;
                }

                // Hybrid pop-up book + ground spring:
                // Landmarks literally spring UPWARD out of the ground (clipped at horizonY)
                // while unfolding from a tilted-back 3D pop-up book angle (+62deg -> 0deg)
                // with damped overshoot and elastic stretch.
                const spring = dampedSpring(localMs / 1000, lm.omega, lm.zeta);
                let riseY = (1 - spring) * hideDropPx;
                // Keep bottom planted on the crease during overshoot while letting height stretch upward
                const overshootLift = riseY < 0 ? riseY : 0;
                const clampedRiseY = Math.max(0, riseY);
                let angleDeg = (1 - spring) * 62;
                let scaleY = (0.88 + 0.12 * Math.min(1.06, spring)) + Math.min(0.09, Math.abs(overshootLift) / Math.max(80, renderedSkylineH));
                let opacity = clamp01(spring * 4.5);

                if (isRetracting) {
                    // Fold & tuck back down into the ground from the outer edges inward
                    const closeDelay = (1 - lm.normDist) * (retractDurationMs * 0.28);
                    const closeWindow = Math.max(80, retractDurationMs - closeDelay);
                    const closeU = easeInCubic((retractElapsed - closeDelay) / closeWindow);
                    const finalY = clampedRiseY + closeU * (hideDropPx + 6);
                    angleDeg = angleDeg + closeU * 58;
                    scaleY = scaleY * (1 - closeU * 0.12);
                    opacity = opacity * (1 - clamp01((closeU - 0.65) / 0.35));
                    lm.el.style.transform = `translateY(${finalY.toFixed(2)}px) rotateX(${angleDeg.toFixed(2)}deg) scaleY(${scaleY.toFixed(3)})`;
                } else {
                    lm.el.style.transform = `translateY(${clampedRiseY.toFixed(2)}px) rotateX(${angleDeg.toFixed(2)}deg) scaleY(${scaleY.toFixed(3)})`;
                }
                lm.el.style.opacity = opacity.toFixed(3);
            }

            // Fade clouds & birds in softly once the skyline pops up, fade out on close
            const accentIn = clamp01((elapsedMs - safeExpandMs * 0.55) / 320);
            const accentOut = isRetracting ? (1 - clamp01(retractElapsed / Math.max(1, retractDurationMs * 0.55))) : 1;
            const accentAlpha = accentIn * accentOut;
            skyAccentsSvg.style.opacity = accentAlpha.toFixed(3);
            skyAccentsSvg.style.transform = `translate3d(0, ${((1 - accentIn) * 10).toFixed(1)}px, 0)`;

            // Gentle leftward parallax as "the runner" bounds to the right
            const parallaxPx = -(isMobile ? 10 : 18) * runProgress;
            skylineWrap.style.transform = `translate3d(${parallaxPx.toFixed(2)}px, 0, 0)`;
        }

        function frame(now) {
            if (destroyed) return;
            if (startTime === null) {
                startTime = now;
                lastNow = now;
            }
            const elapsedMs = Math.max(0, now - startTime);
            const dtMs = Math.min(50, Math.max(0, now - lastNow));
            lastNow = now;

            let runProgress = 0;

            if (elapsedMs < fallEndMs) {
                // Beat 1: Gravity drop onto the hairline as the skyline springs out of the ground
                const u = clamp01(elapsedMs / fallEndMs);
                const y = startPhraseTop + (impactPhraseTop - startPhraseTop) * (u * u);
                const lean = 1.6 * u * u;
                setPhraseTransform(0, y, 1, 1 + 0.02 * u, lean, 0);
            } else if (elapsedMs < catchEndMs) {
                // Beat 2a: Cushioned touchdown on the hairline
                if (!impacted) {
                    impacted = true;
                    emitFootstrikeDust(vw * 0.5, 4);
                    if (typeof onImpact === "function") onImpact();
                }
                const u = clamp01((elapsedMs - fallEndMs) / Math.max(1, catchEndMs - fallEndMs));
                const cushion = Math.sin(Math.PI * u);
                const scaleY = 1 - 0.095 * cushion;
                const scaleX = 1 + 0.055 * cushion;
                const rotateDeg = 1.6 * (1 - u);
                setPhraseTransform(0, impactPhraseTop, scaleX, scaleY, rotateDeg, 0);
            } else if (elapsedMs < pauseEndMs) {
                // Beat 2b: Slight poised pause on the hairline while the skyline finishes popping up,
                // then a subtle forward gather right before pushing off
                if (!impacted) {
                    impacted = true;
                    if (typeof onImpact === "function") onImpact();
                }
                const u = clamp01((elapsedMs - catchEndMs) / Math.max(1, pauseEndMs - catchEndMs));
                const gather = clamp01((u - 0.65) / 0.35);
                const gatherEase = gather * gather;
                const scaleY = 1 - 0.045 * gatherEase;
                const scaleX = 1 + 0.025 * gatherEase;
                const skewXDeg = -4.5 * gatherEase;
                const rotateDeg = 1.8 * gatherEase;
                const x = 6 * gatherEase;
                setPhraseTransform(x, impactPhraseTop, scaleX, scaleY, rotateDeg, skewXDeg);
            } else if (elapsedMs < runEndMs) {
                // Beat 3: Natural athletic running bounce off to the right
                if (!impacted) {
                    impacted = true;
                    if (typeof onImpact === "function") onImpact();
                }
                const u = clamp01((elapsedMs - pauseEndMs) / Math.max(1, runEndMs - pauseEndMs));
                runProgress = 0.24 * u + 0.76 * Math.pow(u, 1.42);

                const stridePos = u * safeStrideCount;
                const strideIdx = Math.floor(stridePos);
                const p = stridePos - strideIdx;

                const strideGain = strideIdx === 0
                    ? 0.76
                    : (0.98 + 0.09 * Math.sin(strideIdx * 2.15));

                const airFraction = 0.78;
                let lift = 0;
                let scaleX = 1;
                let scaleY = 1;
                let rotateDeg = 0;

                if (p < airFraction) {
                    const airU = p / airFraction;
                    lift = 4 * airU * (1 - airU) * safeStrideHeight * strideGain;
                    const takeoffPulse = Math.max(0, 1 - airU * 3.2);
                    scaleY = 1 + 0.045 * takeoffPulse;
                    scaleX = 1 - 0.025 * takeoffPulse;
                    rotateDeg = -3.2 + 7.0 * airU;
                } else {
                    const gcU = (p - airFraction) / (1 - airFraction);
                    const squash = Math.sin(Math.PI * gcU);
                    scaleY = 1 - 0.09 * squash;
                    scaleX = 1 + 0.052 * squash;
                    rotateDeg = 3.8 * (1 - gcU) - 1.2 * gcU;
                    if (strideIdx > lastStrideContact) {
                        lastStrideContact = strideIdx;
                        const contactWorldX = (vw * 0.5) + (6 + runProgress * totalRunDist) - (phraseW * 0.14);
                        emitFootstrikeDust(contactWorldX, 4);
                    }
                }

                const strideSurge = Math.sin(p * Math.PI) * 3.2;
                const x = 6 + runProgress * totalRunDist + strideSurge;
                const y = impactPhraseTop - lift;
                const skewXDeg = -(4.5 + 3.8 * Math.min(1, u * 1.6));

                setPhraseTransform(x, y, scaleX, scaleY, rotateDeg, skewXDeg);
            } else {
                // Beat 4: Runner cleared the right edge; hide cleanly while skyline folds back down
                runProgress = 1;
                phraseEl.style.visibility = "hidden";
            }

            updateSkyline(elapsedMs, runProgress);
            renderFxCanvas(dtMs, elapsedMs);

            if (elapsedMs < totalEndMs) {
                rafId = requestAnimationFrame(frame);
            } else if (!completed) {
                completed = true;
                rafId = null;
                if (typeof onComplete === "function") onComplete();
            }
        }

        // Paint initial pose immediately on frame 0
        setPhraseTransform(0, startPhraseTop, 1, 1, 0, 0);
        updateSkyline(0, 0);
        renderFxCanvas(0, 0);
        rafId = requestAnimationFrame(frame);

        return {
            destroy() {
                destroyed = true;
                if (rafId !== null) {
                    cancelAnimationFrame(rafId);
                    rafId = null;
                }
                if (skylineMask && skylineMask.remove) skylineMask.remove();
                if (fxCanvas && fxCanvas.remove) fxCanvas.remove();
            }
        };
    }

    window.LondonRunnerTransition = {
        run,
        dampedSpring
    };
})();
