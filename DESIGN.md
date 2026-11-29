---
name: MiniBank
description: A bright Vietnamese banking workspace with clear financial states.
colors:
  brand-50: "#eef1ff"
  brand-600: "#3048d9"
  brand-700: "#2539ae"
  surface: "#fafbfe"
  white: "#ffffff"
  ink: "#22324b"
  credit: "#1d6a49"
  debit: "#ac342f"
  warning: "#865b12"
  flow: "#eefaf8"
  gray-50: "#f7f9fd"
  gray-100: "#eef2fa"
  gray-200: "#e1e7f2"
  gray-300: "#bdc9dc"
  gray-500: "#62718c"
  gray-600: "#4b5d79"
  gray-700: "#354968"
typography:
  amount:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.333333
rounded:
  badge: "4px"
  lg: "10px"
  card: "14px"
  xl: "18px"
  pill: "9999px"
spacing:
  1: "4px"
  2: "8px"
  3: "12px"
  4: "16px"
  5: "20px"
  6: "24px"
  7: "28px"
  8: "32px"
  9: "36px"
components:
  button-primary:
    backgroundColor: "{colors.brand-600}"
    textColor: "{colors.white}"
    rounded: "{rounded.lg}"
    padding: "10px 20px"
  button-primary-hover:
    backgroundColor: "{colors.brand-700}"
  button-secondary:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "10px 20px"
  button-danger:
    backgroundColor: "{colors.debit}"
    textColor: "{colors.white}"
    rounded: "{rounded.lg}"
    padding: "10px 20px"
  button-ghost:
    textColor: "{colors.brand-600}"
    rounded: "{rounded.lg}"
    padding: "10px 20px"
  text-field:
    backgroundColor: "{colors.gray-50}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "0 14px"
    height: "48px"
  navigation:
    textColor: "{colors.gray-600}"
    rounded: "{rounded.lg}"
    padding: "12px 14px"
  badge-neutral:
    backgroundColor: "{colors.gray-100}"
    textColor: "{colors.gray-700}"
    rounded: "{rounded.badge}"
    padding: "4px 8px"
  workspace-section:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.card}"
    padding: "24px"
---

# Design System: MiniBank

## Overview

**Creative North Star: "Money and its next useful action"**

MiniBank is a bright, friendly Vietnamese banking workspace. Soft white surfaces, charcoal-blue text and measured ultramarine accents keep financial information readable. Its personality comes from precise type, compact controls and gentle corners rather than decoration.

The user rejected a dark navy rail and an oversized solid-blue balance block. The implemented system uses a light navigation rail and small tinted financial surfaces. MB Bank informed the desired friendliness and task clarity; MiniBank retains its own name and the actual capabilities of this educational simulator.

**Key Characteristics:**

- Light surfaces and restrained tonal separation.
- Vietnamese typography with clear amount and status hierarchy.
- Functional icons, compact actions and explicit financial outcomes.
- Responsive registers, forms and accessible native confirmations.

## Colors

Cool white neutrals support a clear ultramarine action color; green, red and amber communicate financial states alongside words.

### Primary

- **Ultramarine** (`brand-600`) identifies primary buttons, links, focus and the MiniBank wordmark accent. **Deep ultramarine** (`brand-700`) serves hover and selected text.
- **Periwinkle wash** (`brand-50`) marks selected navigation and compact account surfaces without competing with the balance.

### Secondary

- **Airy aqua** (`flow`) separates supporting monthly cash flow from transaction activity.
- **Credit green**, **debit red** and **warning amber** identify success, settled outgoing money and pending conditions respectively. A status label supplies the meaning; hue alone is insufficient.

### Neutral

- **Soft white** (`surface`) is the application canvas; `white` is the rail, header, form and content surface.
- **Charcoal blue** (`ink`) is the primary reading color. `gray-500` and `gray-600` support metadata and secondary labels; `gray-700` supports neutral badges.
- `gray-50` and `gray-100` distinguish fields, hover and disabled states. `gray-200` divides content; `gray-300` outlines editable controls.

**The Financial Meaning Rule.** Failed and pending amounts remain neutral attempted amounts. Directional credit/debit treatment belongs to completed transactions.

## Typography

**Display and body font:** Be Vietnam Pro, with system-ui and sans-serif fallbacks. The implementation intentionally uses one locally bundled Vietnamese family, with weights 400, 500, 600 and 700; no second display face is present.

The amount role is the strongest financial text. Page headlines are compact, with a smaller mobile size (1.375rem); section headings use the title role, with supporting headings also using 1rem. Body text is left aligned. Repeated utility text uses 14px/20px and metadata uses 12px/16px; these utility line heights override the body default where applied.

Tables and financial identifiers use tabular numerals. A balance uses tight tracking, while labels remain in sentence case. The wordmark alone uses a heavier brand treatment, observed at 23–25px on desktop and auth surfaces.

**The Readable State Rule.** State, amount and financial identity retain separate hierarchy; a colored amount never substitutes for a written outcome.

## Layout

The desktop workspace is capped at 1440px with 28px top, 36px side and 48px bottom padding. A 216px white rail stretches with the document, while its inner navigation stays within the viewport and scrolls independently. A 64px minimum header separates navigation from content.

Below 768px, the rail gives way to a fixed bottom bar and a complete navigation dialog. Workspace padding becomes 20px top, 16px sides and 96px bottom, reserving room for navigation. Safe-area padding is retained at the bottom edge. Form grids expand at 640px and 1024px where their content requires it.

Spacing follows the observed 4px rhythm. Content containers use 24px padding, reduced to 20px on mobile; nested containers remove duplicate padding. Registers use separators and row spacing rather than individual cards. Account lists switch from four columns to two, with identity and actions spanning the mobile row. Auth content is centered within a 400px outer width; receipts cap at 640px.

## Elevation & Depth

The workspace is flat at rest: white, periwinkle and aqua surfaces establish grouping without ambient card shadows. Quiet borders separate editable fields, rows and the rail. Native modal dialogs alone use the built-in large diffuse shadow, with a charcoal-blue backdrop at 40% opacity. The dialog shadow is a contextual overlay treatment, not a rule for content containers.

## Shapes

Controls and navigation use gently curved corners (`lg`); content and forms use `card`; the account field uses `xl`. Compact status badges use the smaller `badge` radius. Circular initials identify people or providers, while the dashboard's transfer and bill actions use pill silhouettes. Ordinary buttons retain their control shape rather than inheriting the pill shape globally.

## Components

### Buttons

Confident, compact actions use a 44px minimum height, semibold 14px text and the shared control radius. Primary actions use ultramarine with a darker hover. Secondary actions use white with a neutral stroke; ghost actions use brand text with a pale hover; danger actions use debit red. Disabled buttons retain readable neutral text and a visible border. Loading buttons remain disabled and retain their label.

Buttons, links and fields use 160ms state feedback. Active buttons dim slightly. Keyboard focus uses a brand outline (2px, 3px offset). Reduced-motion preference removes animation and transitions.

### Status badges

Badges are compact inline labels, with 4px vertical and 8px horizontal padding, 12px medium text and a small radius. Success, danger and warning use pale green, red and amber backgrounds with the corresponding semantic foreground. Neutral badges use the neutral tokens. These are labels rather than interactive filter chips.

### Cards / Containers

White sections have the content radius and responsive padding described in Layout, without a default border or shadow. Form sheets and receipts add a quiet border. The account field is a pale financial grouping; monthly flow uses aqua. Registers remain open rows inside the page rather than a stack of separate cards.

### Inputs / Fields

Text fields use a pale fill, neutral outline, 48px height and 14px horizontal padding. Focus changes the fill to white, the border to ultramarine and adds a thin brand ring. Errors use a debit border and an associated written message; disabled fields use a neutral fill and muted text. Every field has a visible label, with hint or error linked through accessible descriptions.

### Navigation

Desktop links have a 46px minimum height, 18px functional icons and medium text. Hover and current-page states use periwinkle; current-page text uses deep ultramarine. Mobile items have a 64px minimum height with 20px icons and 11px labels. The complete menu keeps every route reachable. A skip link appears on keyboard focus.

### Financial confirmation and receipt

Confirmations use a native modal dialog with a named heading, close control, scrollable height and focus restored to the opener. Receipts put status and amount before parties and reference. Print styling removes navigation and dialog controls, clears decorative borders and expands the receipt to the page width.

## Do's and Don'ts

### Do:

- **Do** preserve the light canvas, white navigation and measured ultramarine action hierarchy.
- **Do** pair every financial status with words and show attempted amounts neutrally until completion.
- **Do** preserve visible labels, keyboard focus, reduced motion and space for mobile navigation.
- **Do** use functional SVG icons from the existing Lucide system and real identity initials.

### Don't:

- **Don't** restore the rejected dark rail or oversized solid-blue balance block.
- **Don't** invent payment cards, QR actions, promotions, certifications or financial data.
- **Don't** apply dialog shadows or dashboard pill silhouettes to every content container and button.

Source evidence: `source/frontend/src/styles.css`, shared Button/TextField/Badge/Card/Modal components, AppShell/AuthLayout, AccountCards, report components and transaction presentation. No raster artwork ships in this system. This document records the implementation; it does not certify unmeasured accessibility or responsive behavior. The 9px chart date captions are a local compactness compromise, not a reusable type role.
