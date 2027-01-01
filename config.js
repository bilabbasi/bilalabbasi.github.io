// =========================================================================
// WEBSITE CONFIGURATION FILE
// =========================================================================
// Change the text strings below to customize your website content.
// You do not need to touch the index.html or index.css files to change text.

// -------------------------------------------------------------------------
// 0. GATEWAY (COVER PAGE) CONFIGURATION
// -------------------------------------------------------------------------
const GATEWAY_CONFIG = {
    name: "i'm bilal",
    greetingPrefix: "hi, i'm bilal, the",
    // Navigation links shown at the bottom of the gateway
    links: [
        {
            label: "office",        // Display text for the link
            url: "office/",         // Destination URL
            target: "office"        // Associates link with "the scientist" reel state
        },
        {
            label: "kitchen",       // Display text for the link
            url: "kitchen/",        // Destination URL
            target: "kitchen"       // Associates link with "the cook" reel state
        }
    ],

    // Secondary link(s) displayed beneath the primary office | kitchen row
    secondaryLinks: [
        {
            label: "London Marathon 2027",
            url: "https://2027tcslondonmarathon.enthuse.com/pf/bilal-abbasi",
            target: "runner"        // Associates link with "the runner" reel state
        }
    ],

    // Faded flat reel (descriptor stack) positioned beneath "hi, i'm bilal,".
    // - In resting state: all options are visible in faded grey, with the midline
    //   between "the cook" and "the scientist" centered on the second line.
    // - Hovering/clicking "kitchen": smoothly rolls "the cook" into alignment (terracotta).
    // - Hovering/clicking "office": smoothly rolls "the scientist" into alignment (scientist blue).
    // - Scrolling (mouse wheel, drag, or touch swipe): lets visitors explore all other descriptors (easter egg).
    reel: {
        // Descriptor transition style:
        // - "smoke"  : Nightcrawler ("Bamf") smoke poof dissolve & materialization
        // - "barrel" : Vertical cylindrical barrel roll
        transitionMode: "barrel",

        // Auto-advance rotation:
        // - introRoll: Roll the wheel on arrival and settle cleanly onto a random descriptor (non-blocking)
        // - introSpinItems: How many descriptor slots the wheel coasts through on entry
        // - introDuration: Duration (ms) of the entry roll-and-settle
        // - autoplayInterval: Time (ms) between automatic turns to the next "the ___" (0 to disable)
        // - turnDuration: Duration (ms) of each cylindrical turn (barrel mode)
        // - bounce: Mechanical detent overshoot on landing (barrel mode)
        introRoll: true,
        introSpinItems: 5,
        introDuration: 1550,
        autoplayInterval: 2000,
        turnDuration: 680,
        bounce: 1.35,

        // Nightcrawler smoke poof parameters (transitionMode: "smoke"):
        smoke: {
            poofDuration: 320,         // ms: text implosion -> swap -> materialization duration (actual value previously clamped from 5)
            puffCount: 50,             // number of soft smoke wisps per Bamf burst
            displacementScale: 0,      // SVG turbulence shred intensity (0 = blur/fade only, 42 = crisp vaporize)
            colors: [                  // Resting smoke palette blending the site's charcoal, slate, scientist blue & terracotta
                // "#1e293b",
                "#4b5563",
                // "#3d68a8",
                // "#b83b14"
            ],
            stateColors: {             // Optional per-door smoke palettes on office / kitchen / runner hover
                office: ["#18181b", "#1e293b", "#3d68a8", "#4b5563"],
                kitchen: ["#292524", "#721817", "#b83b14", "#c55c00"],
                runner: ["#18181b", "#1e293b", "#15803d", "#4b5563"]
            },
            // Surrounding text vanish on office / kitchen click:
            exitSmoke: true,           // true = surrounding text poofs into smoke on click; false = clean fade
            exitFadeDuration: 1,      // ms: surrounding text blur/vanish duration (1 frame at 60Hz, previously 0.1)
            exitPuffScale: 1.0,        // multiplier for surrounding-text smoke density (actual value previously defaulted from 0)
            exitFooterSmoke: false     // true = copyright footer also poofs into smoke; false = footer fades quietly
        },

        // Descriptors in the circular reel. You can add, edit, or reorder items freely here.
        // - id: unique slug for DOM classes and query parameters (?item=<id>)
        // - label: visible text rendered on the reel
        // - target: optional ("kitchen" | "office"); associates item with a navigation link
        // - color: hex color used when this item is active/locked
        // - atmospheric: true = easter egg descriptor (renders in dark charcoal #1e293b when centered)
        items: [
            { id: "scientist", label: "the scientist", target: "office", color: "#3d68a8" },
            { id: "reader", label: "the reader", atmospheric: true },
            { id: "son", label: "the son", atmospheric: true },
            { id: "husband", label: "the husband", atmospheric: true },
            { id: "cook", label: "the cook", target: "kitchen", color: "#b83b14" },
            { id: "cyclist", label: "the cyclist", atmospheric: true },
            { id: "gamer", label: "the gamer", atmospheric: true },
            { id: "friend", label: "the friend", atmospheric: true },
            { id: "runner", label: "the runner", target: "runner", color: "#15803d" },
            { id: "brother", label: "the brother", atmospheric: true },
            { id: "foodie", label: "the foodie", atmospheric: true }
        ],
        // Scroll physics for desktop wheel & trackpad:
        // - wheelSensitivity: How far the reel moves per wheel tick.
        //   * 0.15 = slower, heavier, more deliberate (good for trackpad precision)
        //   * 0.35 = balanced default
        //   * 0.60 = fast, spins freely through items
        wheelSensitivity: 0.15,

        // - friction: Momentum glide deceleration after releasing a flick.
        //   * 0.85 = brisk stop (little momentum)
        //   * 0.92 = smooth natural decay (default)
        //   * 0.96 = long glide before magnetic settling
        friction: 0.92
    },

    // How long (in milliseconds) the highlighted title stays on screen before transitioning pages.
    // e.g. 900 = balanced hold; 1400 = longer hold so visitors clearly read the title; 500 = fast
    navigationDelay: 1100,

    // Gateway -> Page transition (set enabled: false to fall back to the simple fade)
    portalTransition: {
        // --- General ---
        enabled: true,                            // Master on/off switch (false = simple fade transition)
        mode: "curtain",                          // "curtain" (Hairline Curtain) | "pot" (Pot-Rim Wave Sink) | "london" (London Skyline Run)
        kitchenMode: "pot",                       // Per-target override for "kitchen" ("pot" | "curtain")
        runnerMode: "london",                     // Per-target override for "runner" ("london" | "curtain")
        targets: ["office", "kitchen", "runner"], // Link targets using this transition
        mobileDurationScale: 1.2,                 // Duration multiplier on mobile (<= 900px); 1.2 = 20% slower

        // --- Beat 1: Lock & Isolate ---
        lockRollDuration: 380,                    // ms: reel roll speed if the clicked phrase isn't centered yet
        lockHold: 80,                             // ms: pause after locking before surrounding elements fade
        isolateDuration: 280,                     // ms: fade-out duration for surrounding gateway elements

        // --- Beat 2: Newtonian Fall & Settle (Matter.js) ---
        centerGlideDuration: 960,          // ms: total gravity fall + multi-bounce + settle duration onto the hairline
        curtainBounce: 20,                 // px: base first rebound height (0 = off, 4 = subtle, 12 = crisp, 20 = bouncier)
        curtainBounceTilt: 2.2,            // deg: base rotational inertia peak on impact (0 = flat, 2.2 = lively rock; sign sets default side)
        curtainBounceVariance: 0.25,       // +/- fraction randomized per click on bounce height (0 = fixed, 0.25 = +/-25%)
        curtainTiltVariance: 0.35,         // +/- fraction randomized per click on tilt magnitude (0 = fixed, 0.35 = +/-35%)
        curtainRandomTiltDirection: true,  // true = random 50/50 left/right tilt each click; false = always use curtainBounceTilt sign
        curtainInertiaVariance: 0.30,      // +/- fraction randomized per click on Matter.js rotational inertia (0 = fixed)
        isolateHold: 100,                  // ms: brief resting poise on the line before slipping behind the curtain

        // --- Beat 3: Curtain Exit (mode: "curtain") ---
        curtainDropDuration: 420,                 // ms: phrase tuck-behind-hairline duration
        curtainRetractDuration: 280,              // ms: hairline retract duration after phrase tucks away

        // --- Kitchen Pot-Rim Wave Sink & Splash (kitchenMode: "pot") ---
        potFallDuration: 300,                     // ms: off-balance gravity fall onto the hairline (pot rim)
        potSinkDuration: 1150,                    // ms: buoyant tilt & slow viscous sink behind the rippling hairline
        potHoldAfterSink: 80,                     // ms: brief beat after fully submerged before hairline retracts
        potWaveAmplitude: 1.0,                    // multiplier: wave ripple height on impact (0 = flat, 0.5 = subtle, 1.0 = default, 2.0 = big waves)
        potWaveDamping: 2.75,                     // wave viscosity/decay (1.2 = very bouncy/sloshy, 2.75 = default, 5.0 = thick/quick settle)
        potSplashIntensity: 1.0,                  // multiplier: splash crest height & droplet energy (0 = no splash, 0.5 = subtle, 1.0 = default, 1.8 = dramatic)
        potSplashDroplets: 1.0,                   // multiplier: droplet count (0 = liquid crests only, 1.0 = default, 2.0 = dense spray)

        // --- London Marathon 3D Pop-Up Skyline & Runner Stride (runnerMode: "london") ---
        londonFallDuration: 300,                  // ms: gravity fall onto the hairline
        londonCatchDuration: 130,                 // ms: cushioned landing absorption on the hairline
        londonPauseDuration: 190,                 // ms: slight poised pause on the ground before sprinting off
        londonRunDuration: 1250,                  // ms: running stride duration across & off the right edge
        londonStrideHeight: 32,                   // px: peak vertical bounce per running stride
        londonStrideCount: 4.5,                   // number of running strides across the viewport
        londonSkylineHeight: 185,                 // px: max London skyline height on desktop
        londonSkylineStagger: 55,                 // ms: curtain-sweep pop-up pacing factor for landmarks

        // --- Destination Arrival ---
        enterDuration: 520                        // ms: destination page arrival duration
    }
};

// -------------------------------------------------------------------------
// 1. OFFICE CONFIGURATION
// -------------------------------------------------------------------------
const OFFICE_CONFIG = {
    // Your name as you want it displayed (e.g. "Bilal Abbasi")
    name: "Bilal Abbasi",

    // Your office subtitle (appears under your name)
    subtitle: "Research Scientist, PhD",

    // Biography Markdown file (relative to office/index.html)
    bioFile: "bio.md",

    // Contact trigger & obfuscated recipient (XOR-encoded char codes decoded only on form submit)
    contact: {
        label: "Let's get to work.",
        codes: [43, 32, 37, 40, 37, 103, 40, 43, 43, 40, 58, 32, 103, 43, 40, 9, 46, 36, 40, 32, 37, 103, 42, 38, 36],
        key: 73
    },

    // Tab title
    tab: "office",

    // Icon size (in px) for the LinkedIn / Google Scholar / GitHub icons below the bio
    iconSize: 30,

    // Sequential Manifold Illustration Choreography (office/manifold-stage.js)
    // Opens on the large, borderless watercolor raccoon freely on the paper;
    // in one continuous glide it settles into 3D isometric perspective as x
    // while the hand-drawn 7x7 coordinate grid emerges naturally around it,
    // then draws each mapping arrow and unfolds the watercolor manifolds
    // (f_1, f_2, f_n). Clicking reverses cleanly all the way back to borderless.
    manifoldAnimation: {
        enabled: true,              // Master switch (false = static resting diagram)
        oncePerSession: false,      // Play on each visit to /office/ (true = once per session)
        directDelayMs: 280,         // Calm beat showing borderless raccoon before transition begins
        afterPortalDelayMs: 120,    // Brief breath after gateway curtain settles
        portalLaunchRatio: 0.55,    // Fraction of portal-curtain-enter duration to launch
        introDropMs: 820,           // Single fluid glide: borderless raccoon -> grid emergence + 3D fold into x
        introOverlapMs: 90,         // Overlap between end of 3D drop and Arrow 1 launch
        stageStaggerMs: 400,        // Cadence between sequential f_1, f_2, f_n beats
        dashedExtraPauseMs: 60,     // Subtle musical breath before the dashed ... -> f_n leap
        arrowDurationMs: 340,       // Upward draw duration for solid mapping arrows
        dashedArrowDurationMs: 440, // Slightly unhurried glide so each ellipsis dash ticks in cleanly
        manifoldOverlapRatio: 0.58, // Arrow progress when the target manifold begins blooming
        manifoldWashMs: 520,        // Upward feathered watercolor wash duration per manifold
        labelDelayMs: 140,          // Delay after manifold bloom starts before formula writes in
        labelDurationMs: 360,       // Left-to-right ink glide duration for each math label
        hoverHighlight: true,       // Upstream composition path focus & gentle lift on desktop hover
        clickToggle: true           // Click/tap raccoon to reverse all the way to borderless & replay
    },

    // Links to your profiles (LinkedIn, Google Scholar, GitHub, etc.)
    links: [
        {
            label: "LinkedIn",
            url: "https://linkedin.com/in/bilabbasi"
        },
        {
            label: "Google Scholar",
            url: "https://scholar.google.com/citations?user=jlcrVoIAAAAJ&hl=en"
        },
        {
            label: "GitHub",
            url: "https://github.com/bilabbasi"
        }
    ]
};

// -------------------------------------------------------------------------
// 2. KITCHEN ME CONFIGURATION (The Kitchen Page)
// -------------------------------------------------------------------------
const KITCHEN_CONFIG = {
    // Page title/header name
    name: "the kitchen",

    // Culinary subtitle
    subtitle: "recipes from my childhood",

    // Biography for your kitchen profile
    bio: `
    a space to share some of my favourite recipes growing up in an Indian immigrant household.
    there is urdu (اردو) scattered about, reflecting a humble attempt to give a glimpse of the beauty of the language I spoke growing up.
    food and language are among the primary pillars of the cultural inheritance of the diaspora; this is just my drop in the ocean.
    
    all credit goes to my mom.
    only the mistakes are mine.`,

    // Tab title
    tab: "kitchen me",

    // Navigation bar tabs (used by nav.js to auto-render headers across all kitchen pages)
    nav: [
        { id: "kitchen", label: "the kitchen", path: "kitchen/", focal: true, dividerAfter: true },
        { id: "culture", label: "customs", path: "kitchen/culture/" },
        { id: "ammi", label: "ammi", path: "kitchen/me/" }
    ],

    // -------------------------------------------------------------------------
    // Spaces Configuration (customs, ammi, etc.)
    // -------------------------------------------------------------------------
    // Configures the split header on sub-pages (e.g. kitchen/culture/ and kitchen/me/).
    // - title: English title displayed on the left in large serif font.
    // - urdu: Urdu calligraphy displayed on the right.
    // - urduColor: Optional color override for the Urdu text on this specific page.
    //              (Defaults to theme.urdu below if omitted).
    spaces: {
        culture: {
            title: "customs",
            urdu: "رسم و رواج",
            urduColor: "#b83b14"
        },
        ammi: {
            title: "ammi",
            urdu: "امی",
            urduColor: "#b83b14"
        }
    },

    // -------------------------------------------------------------------------
    // Theme Colors for Kitchen & Recipes
    // -------------------------------------------------------------------------
    // Changing these colors will automatically propagate across all kitchen
    // and recipe pages without touching any CSS files.
    theme: {
        anchor: "#c55c00ff",    // Primary warm amber/terracotta: links, subtitles, resting ink
        distinct: "#693501ff",  // Electric tangerine: hover states & active underline
        pop: "#2b4162",       // Accent slate: badges, category tags, focal highlights
        urdu: "#b83b14"       // Rich terracotta pigment: Urdu calligraphy subtitle in space headers
    },

    // -------------------------------------------------------------------------
    // Tactile Ink Brush Indicator Parameters (Sumi-e / Nastaliq Qalam Dynamics)
    // -------------------------------------------------------------------------
    // Controls the fluid brush stroke underline that follows your cursor on tabs and links.
    inkNav: {
        strokeColor: "#721817",       // Primary qalam pigment (matches theme.anchor)
        bleedColor: "#fa9f42",        // Capillary edge bleed wash (matches theme.distinct)
        strokeOpacity: 0.92,          // Resting ink pigment translucency (0.0 - 1.0)
        bleedOpacity: 0.38,           // Edge bleed halo translucency (0.0 - 1.0)
        ghostOpacity: 0.24,           // Hover trail brush ghost translucency (0.0 - 1.0)
        transitionDuration: 420,      // Reed pen travel duration in ms
        bloomDuration: 150,           // Wet pigment absorption bloom on landing in ms
        easing: "cubic-bezier(0.22, 1, 0.36, 1)", // Human motor deceleration curve
        inkBleedIntensity: 2.4,       // SVG feDisplacementMap capillary scale
        paperTextureOpacity: 0.22,    // Microscopic paper-fiber tooth intensity
        anisotropicStretch: 1.0,      // Horizontal tension stretch factor during travel
        pressScaleY: 0.85             // Vertical nib compression on press/click
    },

    // -------------------------------------------------------------------------
    // SCATTERED INGREDIENT HALO TIMING (WIP /kitchen/ page)
    // -------------------------------------------------------------------------
    // Increase fadeDurationMs or waveStepMs (or lower itemsPerWave) to slow
    // down how the ingredients populate around the centered text.
    heroShowcase: {
        fadeDurationMs: 1550,        // Fade-in duration (ms) for each ingredient
        waveStepMs: 200,            // Delay (ms) between each wave of ingredients
        itemsPerWave: 2,            // Number of ingredients revealed per wave (1 = one-by-one)
        includeTools: true          // Include kitchen tools (karahi, tadka pan, kafgir, etc.)
    },

    // -------------------------------------------------------------------------
    // RECIPES LIST & MENU DIRECTORY
    // -------------------------------------------------------------------------
    // This list powers the recipe menu grid on the kitchen home page.
    //
    // HOW TO ADD A NEW RECIPE IN 3 SIMPLE STEPS:
    // -------------------------------------------------------------------------
    // Step 1: Create a new folder under "kitchen/recipes/<dish-name>/"
    //         (e.g., "kitchen/recipes/biryani/").
    //
    // Step 2: Add two files in that folder:
    //         a) "index.html" -> Copy directly from "kitchen/recipes/yellowdaal/index.html"
    //            and change the <title> tag to your dish name.
    //         b) "recipe.js"  -> Copy from yellowdaal/recipe.js and customize your
    //            ingredients, quantities, steps, and optional sketch images.
    //
    // Step 3: Add an entry to the "recipes" list below:
    //         {
    //             category: "chicken" | "meat" | "veg" | "dessert",
    //             categoryUrdu: "مرغ" | "گوشت" | "سبزی" | "میٹھی",
    //             name: "my dish name",
    //             url: "recipes/<dish-name>/",
    //             description: "A short, mouth-watering one-liner about this dish."
    //         }
    // -------------------------------------------------------------------------
    recipes: [
        {
            category: "veg",
            categoryUrdu: "سبزی",
            name: "yellow daal",
            url: "recipes/yellowdaal/",
            description: "Quintessential tarka."
        },
        {
            category: "veg",
            categoryUrdu: "سبزی",
            name: "dahi ka bhagar",
            url: "recipes/dahi_bhagar/",
            description: "Yogurt, rice, daal. What else?"
        },
        {
            category: "meat",
            categoryUrdu: "گوشت",
            name: "keema",
            url: "recipes/keema/",
            description: "One pot, super easy mattar keema dish."
        },
        {
            category: "meat",
            categoryUrdu: "کاری",
            name: "cari",
            url: "recipes/cari/",
            description: "A coconut and anees dish unlike anything you've tried before. I promise."
        }
    ]
};

// -------------------------------------------------------------------------
// Navigation Configuration Registry
// -------------------------------------------------------------------------
const NAVIGATION_CONFIG = {
    kitchen: KITCHEN_CONFIG.nav
};

// -------------------------------------------------------------------------
// 3. AUTOMATIC KITCHEN THEME APPLICATOR
// -------------------------------------------------------------------------
// Applies KITCHEN_CONFIG.theme to CSS variables across kitchen and recipe pages.
// Only applies if the current page is within the kitchen/ or recipes/ section,
// ensuring the office page remains strictly untouched.
(function applyKitchenTheme() {
    if (typeof KITCHEN_CONFIG !== "undefined" && KITCHEN_CONFIG.theme) {
        const isKitchenPage = () => {
            if (typeof window === "undefined" || !window.location) return true; // Default to true in node/testing
            const path = window.location.pathname || "";

            // Explicit exclusion for office profile and root gateway pages
            if (path.includes("/office/") || path.endsWith("/office") || path.endsWith("/office/index.html")) {
                return false;
            }

            // Check for presence of kitchen or recipe stylesheets in document
            if (typeof document !== "undefined" && document.querySelector) {
                if (document.querySelector('link[href*="kitchen.css"], link[href*="recipe.css"]')) {
                    return true;
                }
            }

            // Fallback: match kitchen/ or recipes/ as the immediate page/directory segment
            return /\/(kitchen|recipes)(\/|$)/.test(path);
        };

        const apply = () => {
            if (!isKitchenPage()) return;
            if (typeof document !== "undefined" && document.documentElement) {
                const root = document.documentElement;
                if (KITCHEN_CONFIG.theme.anchor) {
                    root.style.setProperty("--text-subtitle", KITCHEN_CONFIG.theme.anchor);
                    root.style.setProperty("--link-color", KITCHEN_CONFIG.theme.anchor);
                }
                if (KITCHEN_CONFIG.theme.distinct) {
                    root.style.setProperty("--link-hover", KITCHEN_CONFIG.theme.distinct);
                }
                if (KITCHEN_CONFIG.theme.pop) {
                    root.style.setProperty("--color-pop", KITCHEN_CONFIG.theme.pop);
                }
                if (KITCHEN_CONFIG.theme.urdu) {
                    root.style.setProperty("--color-urdu", KITCHEN_CONFIG.theme.urdu);
                }
            }
        };

        // Expose applyTheme for programmatic/dynamic updates
        KITCHEN_CONFIG.applyTheme = apply;

        if (typeof document !== "undefined" && document.documentElement) {
            apply();
        }
        if (typeof document !== "undefined" && document.addEventListener) {
            document.addEventListener("DOMContentLoaded", apply);
        }
    }
})();
