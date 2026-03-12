# Project Context

Last updated: March 12, 2026

## Product Goal

Bench Barcode Helper is an internal tool that displays reusable carton barcodes so workers can scan from screen instead of paper cutouts.

## Tech Stack

- React + Vite + TypeScript
- Tailwind CSS
- JsBarcode for EAN-13 rendering
- Babylon.js core for the placeholder 3D logo scene

## Current UX Behavior

- Barcode cards are data-driven from `src/data/barcodeReferences.ts`.
- Sort menu supports `Alphabetical`, `Category`, and `Modified`.
- `Modified` mode supports:
  - drag-and-drop reorder with drop cues
  - click-to-activate card
  - keyboard reorder:
    - mobile/single-column: `W` (up), `S` (down)
    - desktop grid: `W` (up), `A` (left), `S` (down), `D` (right)
  - persisted order in local storage
- The 3D logo scene includes an overlaid lime paw-print SVG animation.
- An Always On Top PiP window is available in supported browsers:
  - sticky header (semantic `<header>`)
  - compact PiP-only Babylon wordmark scene on the left
  - close button on the right
  - no "Always On Top" text label in the header
  - no active reference counter in the PiP header
- A6 full-card PDF export is available from the main controls:
  - single-card or selected-cards export
  - quantity per card
  - safe padding presets
  - include/exclude dimensions and notes

## Planned (Next)

- Optional print calibration flow and/or printer-specific profiles.
- See `docs/PRINTING_PDF_PLAN.md`.

## Important File Map

- `src/App.tsx`: page layout, sorting logic, reorder behavior.
- `src/components/BarcodeCard.tsx`: card visuals and reorder cues.
- `src/components/BarcodeSvg.tsx`: barcode generation and EAN-13 validation.
- `src/components/LogoScene.tsx`: branded 3D placeholder.
- `src/components/PipLogoScene.tsx`: PiP-only Babylon scene for header wordmark.
- `src/data/barcodeReferences.ts`: barcode content source.

## Known Constraints

- The lazy-loaded 3D scene chunk is still relatively large. This does not block core barcode usage.
