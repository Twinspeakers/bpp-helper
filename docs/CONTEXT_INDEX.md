# Context Index

Last updated: March 12, 2026

Use this folder as the quick memory layer for the project.

## Core Docs

- `COLOR_SCHEME.md`: canonical palette names and hex values.
- `PROJECT_CONTEXT.md`: product intent, stack, and interaction behavior.
- `MAINTENANCE_NOTES.md`: how to update barcodes and what to validate after changes.
- `PRINTING_PDF_PLAN.md`: planned A6 full-card PDF export approach.

## High-Churn Areas

- PiP header + PiP 3D scene settings (`src/App.tsx`, `src/components/PipLogoScene.tsx`).
- Modified-order keyboard behavior across breakpoints.

## Update Rule

When a meaningful product or UX decision is made, update at least one file in `docs/`.
Also refresh docs proactively around long sessions (roughly when context feels ~70% utilized) to avoid losing implementation history.
