# Maintenance Notes

Last updated: March 12, 2026

## Updating Barcode Cards

1. Edit `src/data/barcodeReferences.ts`.
2. Keep each `id` unique and stable (used for keys and saved modified order).
3. Ensure `ean13` values are valid 13-digit EAN-13 numbers.
4. Fill dimensions when available; use `null` placeholders when unknown.

## Validation Checklist

After changes:

1. Run `npm run lint`.
2. Run `npm run build`.
3. Verify in UI:
   - scan readability on narrow layout
   - sorting modes still work
   - modify mode keyboard controls:
     - mobile: `W`/`S`
     - desktop: `W`/`A`/`S`/`D`
   - modified order still saves and restores
   - Always On Top PiP opens/closes correctly
   - PiP header still shows:
     - left: 3D wordmark scene
     - right: close button
   - PDF export dialog works:
     - single-label export
     - multiple-label export
     - quantity + padding options
     - preview updates and renders correctly
     - exported PDF opens and pages are A6 landscape

## Release Checklist

Before pushing a release tag:

1. Run `npm run lint`.
2. Run `npm run build`.
3. Spot-check deployment base path:
   - build with `VITE_BASE_PATH=/bpp-helper/`
   - confirm `dist/index.html` asset paths start with `/bpp-helper/`
4. Verify key UX flows in production build:
   - main page card scanning layout
   - modified sorting + keyboard reordering
   - Always On Top PiP open/close
   - export modal close methods:
     - `Esc`
     - click outside modal
     - right-click outside modal
   - PDF export:
     - single-label
     - multiple-label
     - A6 landscape pages
5. Commit all intended files.
6. Create and push a semver tag (for example `v1.0.0`).
7. Confirm GitHub Actions:
   - build succeeds
   - Pages deploy succeeds

## Local Storage Keys

- `bpp:sort-mode`
- `bpp:modified-order`

## PiP 3D Scene Tuning

- PiP scene controls are centralized in:
  - `src/components/PipLogoScene.tsx`
  - constant: `PIP_SCENE_EDITOR`
- Adjust these groups only (avoid ad-hoc constants):
  - `camera`
  - `fit`
  - `mark`
  - `text`
  - `motion`
- Keep changes isolated to `PipLogoScene.tsx` to avoid affecting the main banner scene.

## PDF Export Notes

- Export implementation:
  - `src/utils/exportBarcodePdf.ts`
  - dynamic import from `src/App.tsx` (keeps heavy PDF/capture libs out of initial bundle)
- Dependencies used by export:
  - `jspdf`
  - `html-to-image`
- If output sizing changes, validate against A6 (`105mm x 148mm`) and safe padding presets.
