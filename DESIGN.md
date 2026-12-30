---
name: Bilal Abbasi
description: Quiet Ramsian editorial typography paired with hand-inked Urdu qalam calligraphy and multiply-blended watercolor sketches across two isolated personal worlds.
colors:
  roasted-saffron: "#b55300"
  clove-umber: "#693501"
  curry-leaf: "#35592e"
  terracotta-vermilion: "#b83b14"
  qalam-oxblood: "#721817"
  amber-bleed: "#fa9f42"
  scientist-blue: "#3d68a8"
  paper-white: "#ffffff"
  warm-paper: "#fafaf9"
  charcoal-ink: "#18181b"
  warm-charcoal: "#211e1b"
  slate-body: "#4b5563"
  warm-stone: "#4c4842"
  stone-muted: "#6b7280"
  hairline-rule: "#e5e7eb"
  pewter-track: "#94a3b8"
typography:
  display:
    fontFamily: "Lora, Georgia, 'Noto Nastaliq Urdu', 'Geeza Pro', serif"
    fontSize: "4rem"
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "-1.5px"
  gateway-display:
    fontFamily: "Lora, Georgia, 'Noto Nastaliq Urdu', 'Geeza Pro', serif"
    fontSize: "3.5rem"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "-1.2px"
  headline:
    fontFamily: "Lora, Georgia, 'Noto Nastaliq Urdu', 'Geeza Pro', serif"
    fontSize: "3rem"
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "-1px"
  subtitle:
    fontFamily: "Lora, Georgia, 'Noto Nastaliq Urdu', 'Geeza Pro', serif"
    fontSize: "2.75rem"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "-0.5px"
  title:
    fontFamily: "Lora, Georgia, 'Noto Nastaliq Urdu', 'Geeza Pro', serif"
    fontSize: "1.6rem"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "-0.5px"
  urdu-display:
    fontFamily: "'Noto Nastaliq Urdu', 'Urdu Typesetting', 'Jameel Noori Nastaleeq', 'Geeza Pro', Tahoma, serif"
    fontSize: "2.65rem"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "0em"
  body:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.05rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0em"
  body-small:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.9rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.85rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "1.5px"
  nav:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.9rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "0.01em"
  badge:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.7rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.04em"
rounded:
  xs: "4px"
  sm: "6px"
  md: "8px"
  lg: "12px"
  full: "9999px"
spacing:
  xs: "8px"
  sm: "16px"
  md: "24px"
  lg: "32px"
  xl: "40px"
  2xl: "48px"
  3xl: "60px"
  4xl: "80px"
components:
  nav-bar:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.slate-body}"
    typography: "{typography.nav}"
    height: "60px"
  nav-link:
    textColor: "{colors.slate-body}"
    typography: "{typography.nav}"
    padding: "0 0 3px 0"
  nav-link-kitchen-active:
    textColor: "{colors.roasted-saffron}"
    typography: "{typography.nav}"
    padding: "0 0 3px 0"
  external-link:
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.body-small}"
    padding: "0 0 2px 0"
  external-link-kitchen:
    textColor: "{colors.roasted-saffron}"
    typography: "{typography.body}"
    padding: "0 0 3px 0"
  step-card:
    backgroundColor: "{colors.warm-paper}"
    textColor: "{colors.slate-body}"
    rounded: "{rounded.lg}"
    padding: "24px"
  scroll-down-btn:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.roasted-saffron}"
    rounded: "{rounded.full}"
    width: "44px"
    height: "44px"
  pop-badge:
    backgroundColor: "{colors.curry-leaf}"
    textColor: "{colors.paper-white}"
    typography: "{typography.badge}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
  qalam-tooltip:
    backgroundColor: "{colors.warm-paper}"
    textColor: "{colors.roasted-saffron}"
    rounded: "{rounded.sm}"
    padding: "5px 11px"
---

# Design System: Bilal Abbasi

<!-- impeccable:design-map -->
Name: Bilal Abbasi
Colors: primary: roasted-saffron #b55300; secondary: curry-leaf #35592e; tertiary: scientist-blue #3d68a8; neutral: paper-white #ffffff; primary: clove-umber #693501 (+11 more in the sidecar)
Fonts: Lora (display, gateway-display, headline, subtitle, title); Noto Nastaliq Urdu (urdu-display); Inter (body, body-small, label, nav, badge)
Type sizes: display 4rem, gateway-display 3.5rem, headline 3rem, subtitle 2.75rem, title 1.6rem, urdu-display 2.65rem, body 1.05rem, body-small 0.9rem, label 0.85rem, nav 0.9rem, badge 0.7rem
Spacing: xs 8px, sm 16px, md 24px, lg 32px, xl 40px, 2xl 48px, 3xl 60px, 4xl 80px
Radius: xs 4px, sm 6px, md 8px, lg 12px, full 9999px
North Star: "The Monograph & The Kitchen Notebook"
Rules:
- The Theme Isolation Rule. Culinary pigments (`#b55300`, `#693501`, `#35592e`), Kitchen warm ink overrides (`#211e1b`, `#4c4842`), and any `theme.canvas` override are injected strictly on Kitchen and recipe routes and must never bleed into `/office/`.
- The Ink-Over-Fill Rule. Color belongs in type, Urdu calligraphy, Qalam brush strokes, and compact pill tags—never in heavy colored background panels, saturated buttons, or full-bleed tinted sections.
- The Dual-Register Casing Rule. Office headings and prose use standard title and sentence case; the Gateway, Kitchen headings, menu categories, and step headings use lowercase to establish an intimate, unhurried voice.
- (+3 more)
Elevation:
- Step Card Hover Lift: 0 6px 16px rgba(0, 0, 0, 0.04)
- Floating Circular Control: 0 4px 12px rgba(0, 0, 0, 0.08)
- Archival Photograph Frame: 0 4px 24px rgba(0, 0, 0, 0.08)
- Qalam Milestone Tooltip: 0 4px 14px rgba(124, 45, 18, 0.08), 0 1px 3px rgba(0, 0, 0, 0.04)
- Mobile Watercolor Menu Banner: filter: drop-shadow(0 4px 14px rgba(124, 45, 18, 0.22))
Don't:
- Don't introduce dark-mode glows, heavy box shadows, gradient buttons, or card-wall grids that fight the flat paper aesthetic.
- Don't add food-blog conventions (ad slots, newsletter popups, star ratings, comment boxes, or stock photography) to The Kitchen.
- Don't use `align-items: center` or `margin-top: auto` on `.main-content`, which breaks cross-page title alignment when bio lengths vary.
- Don't place bright background fills behind Kitchen navigation items or recipe links—keep color in ink, typography, and Qalam strokes.
- Don't use `@import` across local stylesheets or append `?v=` cache-busting query strings that break local `file:///` rendering.
Components (5): Navigation, Office External Link, Recipe Step Card, Category Pop Badge, Qalam Milestone Tooltip
Map: config.js
Full: .impeccable/design-full.md (read a section when you need its detail)
