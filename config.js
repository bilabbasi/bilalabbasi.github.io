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

    // Faded flat reel (descriptor stack) positioned beneath "hi, i'm bilal,".
    // - In resting state: all options are visible in faded grey, with the midline
    //   between "the cook" and "the scientist" centered on the second line.
    // - Hovering/clicking "kitchen": smoothly rolls "the cook" into alignment (terracotta).
    // - Hovering/clicking "office": smoothly rolls "the scientist" into alignment (scientist blue).
    // - Scrolling (mouse wheel, drag, or touch swipe): lets visitors explore all other descriptors (easter egg).
    reel: {
        // Auto-advance barrel rotation:
        // - introRoll: Roll the wheel on arrival and settle cleanly onto a random descriptor (non-blocking)
        // - introSpinItems: How many descriptor slots the wheel coasts through on entry
        // - introDuration: Duration (ms) of the entry roll-and-settle
        // - introExclude: Descriptor IDs excluded from random arrival landing (still appear in the reel)
        // - autoplayInterval: Time (ms) between automatic turns to the next "the ___" (0 to disable)
        // - turnDuration: Duration (ms) of each cylindrical turn
        // - bounce: Mechanical detent overshoot on landing (0 = no bounce, 1.35 = subtle bounce, 2.2 = bouncier)
        introRoll: true,
        introSpinItems: 5,
        introDuration: 1550,
        introExclude: ["husband", "son", "brother"],
        autoplayInterval: 2500,
        turnDuration: 680,
        bounce: 1.35,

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
            { id: "runner", label: "the runner", atmospheric: true },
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
        enabled: true,                  // Master on/off switch (false = simple fade transition)
        mode: "curtain",                // "curtain" (Hairline Curtain) | "pot" (Pot-Rim Wave Sink)
        kitchenMode: "pot",             // Per-target override for "kitchen" ("pot" | "curtain")
        targets: ["office", "kitchen"], // Link targets using this transition
        mobileDurationScale: 1.2,       // Duration multiplier on mobile (<= 900px); 1.2 = 20% slower

        // --- Beat 1: Lock & Isolate ---
        lockRollDuration: 380,          // ms: reel roll speed if the clicked phrase isn't centered yet
        lockHold: 80,                   // ms: pause after locking before surrounding elements fade
        isolateDuration: 280,           // ms: fade-out duration for surrounding gateway elements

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
        curtainDropDuration: 420,       // ms: phrase tuck-behind-hairline duration
        curtainRetractDuration: 280,    // ms: hairline retract duration after phrase tucks away

        // --- Kitchen Pot-Rim Wave Sink & Splash (kitchenMode: "pot") ---
        potFallDuration: 300,           // ms: off-balance gravity fall onto the hairline (pot rim)
        potSinkDuration: 1150,          // ms: buoyant tilt & slow viscous sink behind the rippling hairline
        potHoldAfterSink: 80,           // ms: brief beat after fully submerged before hairline retracts
        potWaveAmplitude: 1.0,          // multiplier: wave ripple height on impact (0 = flat, 0.5 = subtle, 1.0 = default, 2.0 = big waves)
        potWaveDamping: 2.75,           // wave viscosity/decay (1.2 = very bouncy/sloshy, 2.75 = default, 5.0 = thick/quick settle)
        potSplashIntensity: 1.0,        // multiplier: splash crest height & droplet energy (0 = no splash, 0.5 = subtle, 1.0 = default, 1.8 = dramatic)
        potSplashDroplets: 1.0,         // multiplier: droplet count (0 = liquid crests only, 1.0 = default, 2.0 = dense spray)

        // --- Destination Arrival ---
        enterDuration: 520              // ms: destination page arrival duration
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
    this is a space to share some of my favourite recipes growing up in an Indian immigrant household
    there is urdu (اردو) scattered about, reflecting a humble attempt to showcase the beauty of the language I spoke growing up
    food and language are among the primary cultural constituents of the tapestry of the diaspora; this is just a single thread in its weave
    
    all credit goes to ammi
    only the mistakes are mine`,

    // Navigation bar tabs (used by nav.js to auto-render headers across all kitchen pages)
    nav: [
        { id: "kitchen", label: "the kitchen", alternateLabel: "the menu", alternateHash: "#menu", urdu: "باورچی خانہ", path: "kitchen/", focal: true, dividerAfter: true },
        { id: "customs", label: "customs", urdu: "رسم و رواج", path: "kitchen/customs/" },
        { id: "ammi", label: "ammi", urdu: "امی", path: "kitchen/ammi/" },
        { id: "abu", label: "abu", urdu: "ابو", isText: true },
        { id: "bhaiya", label: "bhaiya", urdu: "بھیا", isText: true, dividerAfter: true },
        { id: "bilal", label: "bilal", desktopLabel: "بلال", urdu: "بلال", path: "", isHome: true }
    ],

    // Illustration credit rendered in the Kitchen & recipe colophon footers (never on /office/ or /)
    credits: {
        label: "illustrations by",
        name: "Elisa Piñeros-Rodriguez",
        url: "https://www.instagram.com/elisapr/"
    },

    // -------------------------------------------------------------------------
    // Spaces Configuration (customs, ammi, etc.)
    // -------------------------------------------------------------------------
    // Configures the split header on sub-pages (e.g. kitchen/customs/ and kitchen/ammi/).
    // - title: English title displayed on the left in large serif font.
    // - urdu: Urdu calligraphy displayed on the right.
    // - urduColor: Optional color override for the Urdu text on this specific page.
    //              (Defaults to theme.urdu below if omitted).
    spaces: {
        kitchen: { title: "the kitchen", urdu: "باورچی خانہ" },
        customs: { title: "customs", urdu: "رسم و رواج" },
        ammi: { title: "ammi", urdu: "امی" },
        abu: { title: "abu", urdu: "ابو" },
        bhaiya: { title: "bhaiya", urdu: "بھیا" },
        bilal: { title: "bilal", urdu: "بلال" }
    },

    // -------------------------------------------------------------------------
    // Theme Colors for Kitchen & Recipes (60-30-10 Editorial Ruleset)
    // -------------------------------------------------------------------------
    // Changing these values propagates automatically across /kitchen/, essays
    // (/kitchen/customs/, /kitchen/ammi/), and all recipe pages via js/theme.js
    // without touching CSS—while /office/ and / remain strictly isolated.
    //
    // COLOR ROLE RULESET (WHEN TO USE EACH COLOR):
    //   1. Ground (60%) — `canvas`
    //      Full-bleed paper background & sticky bar backdrop (default Paper White
    //      "#ffffff"; try "#fbf9f5" for a subtle warm rag paper tint).
    //   2. Structure (30%) — `ink` (--text-title) & `body` (--text-body)
    //      Warm charcoal & warm stone scoped strictly to Kitchen (/office/ keeps
    //      its cool zinc neutrals in index.css). `ink` owns primary display titles
    //      (the kitchen, the menu, recipe titles); `body` owns prose and secondary
    //      English column headers (chicken, meat, veg, dessert, ingredients, steps)
    //      so category labels never out-shout clickable recipes or Urdu headers.
    //   3. Interactive (~6-7%) — `anchor` (resting) -> `distinct` (hover/active)
    //      RULE: If it is clickable, active, or tracks interactive state/progress,
    //      use `anchor` -> `distinct`. Covers recipe & essay links, active nav tab,
    //      Qalam brush underlines & cross-off strikes, mode toggles & hover captions,
    //      floating scroll controls, step-card hover borders, Qalam progress track,
    //      footnote buttons, floating ingredient quantities, and focus rings.
    //   4. Heritage & Editorial (~3-4%) — `accent` (and `urdu`)
    //      RULE: If it carries bilingual/cultural voice, editorial framing, or
    //      non-interactive structural landmarks, use `accent`. Covers hero subtitles
    //      ("recipes from my childhood"), Nastaliq Urdu headers/labels/subtitles,
    //      recipe section eyebrows (e.g. TARKA, FOR THE DAAL), step counters & list
    //      markers (STEP 1), and archival photo dates.
    //      Keep `urdu` synced with `accent` (or omit/null `urdu` to inherit `accent`),
    //      or set a separate hex (e.g. "#b83b14") to decouple Urdu calligraphy.
    //   5. Utility Badges — `pop`
    //      Compact pill tags (.pop-tag / .badge-pop, e.g. dev badges). Inherits
    //      `accent` if omitted.
    theme: {
        canvas: "#ffffff",    // 60% Ground: Paper White (try "#fbf9f5" for warm rag paper)
        ink: "#211e1b",       // 30% Structure: Warm Charcoal (display titles & strong emphasis)
        body: "#4c4842",      //     Structure secondary: Warm Stone (prose & column headers)
        anchor: "#b55300",    // ~7% Interactive: Roasted Saffron (links, active nav, Qalam ink, progress)
        distinct: "#693501",  //     Interactive hover/press: Clove Umber
        accent: "#35592e",    // ~3% Heritage & Editorial: Curry Leaf (subtitles, eyebrows, step nums, dates)
        urdu: "#35592e",      //     Urdu Calligraphy: defaults to `accent` (override to decouple Urdu)
        pop: "#35592e",       //     Utility pill badges (.pop-tag / .badge-pop; defaults to `accent`)
        // Centralized Urdu calligraphy font for all kitchen & recipe pages (loaded automatically by js/theme.js).
        // Examples:
        //   { family: "Gulzar", googleFonts: "Gulzar" }
        //   { family: "Noto Nastaliq Urdu", googleFonts: "Noto+Nastaliq+Urdu:wght@400..700" }
        //   { family: "Aref Ruqaa", googleFonts: "Aref+Ruqaa:wght@400;700" }
        urduFont: {
            family: "Noto Nastaliq Urdu",
            googleFonts: "Noto+Nastaliq+Urdu:wght@400..700"
        }
    },

    // -------------------------------------------------------------------------
    // Tactile Ink Brush Indicator Parameters (Sumi-e / Nastaliq Qalam Dynamics)
    // -------------------------------------------------------------------------
    // Controls the fluid brush stroke underline that follows your cursor on tabs and links.
    inkNav: {
        strokeColor: "#721817",       // Primary qalam oxblood ink pigment
        bleedColor: "#fa9f42",        // Translucent amber capillary edge bleed wash
        strokeOpacity: 0.92,          // Resting ink pigment translucency (0.0 - 1.0)
        bleedOpacity: 0.38,           // Edge bleed halo translucency (0.0 - 1.0)
        ghostOpacity: 0.24,           // Hover trail brush ghost translucency (0.0 - 1.0)
        transitionDuration: 420,      // Reed pen travel duration in ms
        bloomDuration: 150,           // Wet pigment absorption bloom on landing in ms
        easing: "cubic-bezier(0.22, 1, 0.36, 1)", // Human motor deceleration curve
        inkBleedIntensity: 1.6,       // SVG feDisplacementMap capillary scale
        paperTextureOpacity: 0.22,    // Microscopic paper-fiber tooth intensity
        anisotropicStretch: 1.0,      // Horizontal tension stretch factor during travel
        pressScaleY: 0.85             // Vertical nib compression on press/click
    },

    // -------------------------------------------------------------------------
    // Layered Watercolor Stack Physics (kitchen/layer-stack.js + Matter.js)
    // -------------------------------------------------------------------------
    // Newtonian rigid-body upward launch & ceiling-bounce choreography shared
    // by /kitchen/ and any opt-in recipe page using KitchenLayerStack.
    layerStack: {
        enabled: true,             // Master switch (false = static resting diagram)
        oncePerSession: true,      // Play once per session per route; settled on SPA tab returns
        directDelayMs: 0,          // Beat before launch on direct page load (0 = immediate on ready)
        afterPortalDelayMs: 0,     // Extra delay after portal curtain settles
        portalLaunchRatio: 0.50,   // Fraction of portal-curtain-enter duration to launch (0.50 = right as ease-out visually settles)
        staggerMs: 120,            // Stagger between each layer launching out of the vessel
        riseDurationMs: 280,       // Calibrated launch time from vessel to first ceiling impact
        settleDurationMs: 920,     // Total physics window per layer (rise + multi-bounce settle)
        bouncePx: 22,              // Base first ceiling rebound drop in px (0 = no bounce, 22 = crisp, 34 = bouncier)
        bounceTiltDeg: 3.4,        // Base rotational rock on ceiling impact in deg (0 = flat)
        bounceVariance: 0.22,      // +/- fraction randomized per layer/toss on bounce height
        tiltVariance: 0.30,        // +/- fraction randomized per layer/toss on impact tilt
        hoverBounce: true,         // Physics ceiling-bounce when hovering individual ingredients
        hoverBouncePx: 15,         // Initial hover dip distance in px before rebounding into ceiling
        hoverTiltDeg: 2.2,         // Subtle rotational rock on hover ceiling impact in deg
        clickToggle: true          // Easter egg: click/tap the anchor vessel to drop/launch layers
    },

    // -------------------------------------------------------------------------
    // Recipe View Modes ("short" = compact overview, "long" = guided walkthrough)
    // -------------------------------------------------------------------------
    // Edit labels and hover captions here; propagates automatically to the
    // recipe cover and the scroll-revealed sticky navbar switcher.
    recipeModes: {
        short: {
            label: "tl;dr",
            caption: "everything, everywhere, all at once"
        },
        long: {
            label: "the journey",
            caption: "the scenic, less cluttered, and less distracted route"
        }
    },

    // -------------------------------------------------------------------------
    // FLOATING INGREDIENT LENS & STEP TRANSITIONS
    // -------------------------------------------------------------------------
    // Controls the Apple Watch-style hover lens on desktop, layout spacing,
    // and mobile tap-to-focus / vertical swipe transitions.
    // -------------------------------------------------------------------------
    floatingLens: {
        // Desktop hover lens
        maxScale: 1.75,               // Peak magnification directly under cursor (e.g. 1.5 - 2.0)
        baseScale: 0.96,              // Resting scale for items outside the hover radius
        radiusPx: 58,                 // Gaussian falloff radius in px (smaller = more isolated)
        neighborPushPx: 26,           // Subtle outward nudge of nearby items (0 to disable)
        maxBlurPx: 3.5,               // Smooth background blur on unfocused items (0 to disable)
        minOpacity: 0.55,             // Subtle fade on unfocused background items (1.0 to disable)
        focusThreshold: 0.45,         // Focus falloff (0-1) before background blur & text fade start
        spring: 0.10,                 // 60fps zoom/blur smoothing (0.06 = slow/silky, 0.25 = snappy)

        // Stage sizing & spacing
        heroBaseSizePx: 74,           // Base icon size on the recipe landing page
        heroPaddingPx: 18,            // Minimum gap between items on the landing page
        stepPaddingPx: 28,            // Minimum gap between active items in desktop step-by-step

        // Mobile tap-to-focus & vertical swipe
        mobileFocusScale: 1.42,       // Scale of tapped/focused ingredient on mobile
        mobileBgBlurPx: 3.5,          // Background blur when an ingredient is tapped on mobile
        mobileBgOpacity: 0.38,        // Background opacity when an ingredient is tapped on mobile
        mobileFocusDurationMs: 280,   // Duration (ms) of mobile tap-to-focus & unblur transition
        mobileSwipeFadeFactor: 1.15,  // Cross-fade speed during mobile vertical step swipe

        // Ambient Urdu reveal on recipe cover stage
        ambientUrduEnabled: true,     // Periodically flips a random ingredient label to Urdu at rest
        ambientInitialDelayMs: 1500,  // Delay before first ambient Urdu flip
        ambientHoldMs: 2600,          // How long each item stays in Urdu before flipping back
        ambientMinGapMs: 1800,        // Minimum pause between flips
        ambientMaxGapMs: 3000         // Maximum pause between flips
    },

    // -------------------------------------------------------------------------
    // RECIPES LIST & MENU DIRECTORY
    // -------------------------------------------------------------------------
    // Powers the recipe menu grid on the kitchen home page.
    //
    // HOW TO ADD A NEW RECIPE:
    // 1. Run: node kitchen/recipes/new.js <slug> [path/to/recipe.yaml]
    // 2. Edit kitchen/recipes/<slug>/recipe.js (if you didn't pass a .yaml file).
    // 3. Add an entry to the "recipes" array below.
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
            category: "veg",
            categoryUrdu: "سبزی",
            name: "test tarka aloo",
            url: "recipes/test_recipe/",
            description: "4-step stress-test recipe using real ingredient PNGs.",
            isTest: true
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
            categoryUrdu: "گوشت",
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
