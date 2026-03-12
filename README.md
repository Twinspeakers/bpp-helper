# Bench Barcode Helper

Internal barcode reference page for packing benches.

## Stack

- React + Vite + TypeScript
- Tailwind CSS
- Babylon.js (`@babylonjs/core`) for the placeholder 3D logo scene
- JsBarcode for EAN-13 rendering

## Run

```bash
npm install
npm run dev
```

Build + checks:

```bash
npm run lint
npm run build
```

## Deploy (GitHub Pages)

This repo is configured for GitHub Pages via GitHub Actions.

- Workflow file: `.github/workflows/deploy.yml`
- Static Pages artifact: `dist`
- Jekyll bypass file: `dist/.nojekyll` (created in workflow before upload)

### One-time GitHub settings

1. In GitHub, open `Settings -> Pages`.
2. Set `Source` to `GitHub Actions`.
3. Push to `main` (or run the workflow manually from the Actions tab).

### Base path

- The workflow builds with `VITE_BASE_PATH=/bpp-helper/` for `https://twinspeakers.github.io/bpp-helper/`.
- Local development remains at `/` by default.

## Edit Barcode Cards

Update barcode definitions in:

- `src/data/barcodeReferences.ts`

Each card supports:

- `label` (`D`, `E`, `Plain D`, etc.)
- `category` (`green`, `plain`, `misc`)
- `ean13` (must be valid 13-digit EAN-13)
- `dimensions` (`L`, `H`, `W` in mm; use `null` as placeholder)
- `note` (optional)

## Reordering

- Reordering is enabled only when:
  - Sort mode is `Modified`
  - Modify mode button is enabled
- Keyboard movement:
  - Mobile / single-column: `W` up, `S` down
  - Desktop grid: `W` up, `A` left, `S` down, `D` right
- Modified order persists in local storage.

## Always On Top (PiP)

- Uses Document Picture-in-Picture (`window.documentPictureInPicture`) in Chrome/Edge.
- PiP window has a sticky header with:
  - left: compact Babylon 3D wordmark scene (`BUDGET / PET PRODUCTS`)
  - right: close button
- PiP header intentionally omits the "Always On Top" label and active reference counter.

## A6 PDF Export

- `Export PDF` opens an A6 label export dialog.
- Supports:
  - single-card export
  - selected-cards batch export
  - quantity per selected card
  - safe padding presets (`3mm`, `5mm`, `7mm`)
  - include/exclude dimensions and notes
- Output is generated as one full card per A6 page (portrait), intended for sticker printer workflows.

## Main UI Files

- `src/App.tsx` page composition and layout
- `src/components/BarcodeCard.tsx` card UI
- `src/components/BarcodeSvg.tsx` barcode generation + EAN-13 validation
- `src/components/LogoScene.tsx` 3D placeholder scene
- `src/components/PipLogoScene.tsx` PiP-specific 3D wordmark scene
- `src/index.css` global design surface + typography imports
- `tailwind.config.js` theme tokens (colors, fonts, animations)

## Project Docs

- `docs/CONTEXT_INDEX.md`
- `docs/COLOR_SCHEME.md`
- `docs/PROJECT_CONTEXT.md`
- `docs/MAINTENANCE_NOTES.md`
- `docs/PRINTING_PDF_PLAN.md`
