# Printing PDF Plan

Last updated: March 12, 2026

## Status

- v1 implemented:
  - A6 full-card PDF export
  - single-label + multiple-label modes
  - quantity
  - safe padding presets
  - include/exclude dimensions and notes
- Remaining future work is listed below.

## Goal

Export full barcode cards as A6 PDF labels for sticker printing, with safe padding so real-world printer drift does not clip barcodes.

## Output Spec (v1)

- Page size: A6 landscape (`148mm x 105mm`)
- One card per page
- Safe padding presets:
  - Tight: `3mm`
  - Safe: `5mm` (default)
  - Extra-safe: `7mm`
- Card scales proportionally to fit inside safe area
- Never crop card/barcode

## UX Plan

- Add `Export PDF` action on each card
- Add batch flow for selected cards
- Options:
  - quantity
  - padding preset
  - include/exclude note + dimensions

## Technical Plan (PDF-first)

1. Build a hidden print-template component for card rendering.
2. Render template in deterministic A6 layout.
3. Convert template to high-resolution image (raster v1).
4. Place image onto A6 PDF page with exact mm-based bounds using `jspdf`.
5. Download/save PDF for consistent print output.

## Why This Approach

- Includes entire card, not just barcode.
- More reliable than direct browser print scaling.
- Faster to ship than printer-language integrations.

## Validation Checklist

1. Export each category card and verify layout.
2. Print test labels on target A6 sticker printer.
3. Confirm scanner readability from printed labels.
4. Confirm no clipping at edges with `Safe` padding preset.
5. Test with Chrome and Edge.

## Risks / Notes

- Driver settings can still rescale output; use `Actual size` / `100%` where possible.
- Printable area may be smaller than nominal A6 on some printers.
- Add optional calibration label if needed in later pass.
