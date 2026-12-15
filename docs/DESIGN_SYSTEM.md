# BarrierLens design system

The live reference is `/design` (public). This document records the decisions behind it.

## Identity

One idea runs through the interface: a **keyboard focus path** moving through controls. A broken path that loops back is a barrier, and a complete path shows a working journey. The `FocusPath` motif, the aperture logo and the amber signal colour all come from this idea. The motif is always decorative; text states the meaning beside it.

## Tokens (`app/styles/tokens.css`)

- Semantic roles, not raw colours: `bg`, `surface`, `surface-raised`, `surface-sunken`, `surface-hover`, `border`, `border-strong`, `fg`, `fg-muted`, `fg-subtle`, `accent`, `accent-text`, `accent-soft`, `focus`, and `info/success/warning/danger` with `-text`, `-soft` and `-border` variants.
- Light (warm paper) and dark (ink) themes. `<html data-theme>` is set before first paint by `components/ui/theme-script.ts`; the default follows the operating-system setting.
- Tailwind v4 maps the tokens to utilities in `app/globals.css` (`bg-surface`, `text-fg-muted`, `border-border-strong`, …).
- **Contrast is enforced, not assumed.** `npm run test:tokens` checks 69 pairings per theme: 4.5:1 for text and 3:1 for control borders and focus rings.

## Components (`components/ui`)

| Component | Accessibility behaviour |
| --- | --- |
| `Button`, `ButtonLink` | Real `<button>` vs `<a>`; ≥36px targets (44px default); `loading` sets `aria-busy` and keeps the label |
| `Field` + `Input`/`Select`/`Textarea` | Visible label; hint and error wired with `aria-describedby`; error sets `aria-invalid` |
| `Badge`, `Alert` | Meaning in text, colour only reinforces it; danger alerts use `role="alert"`, the others `role="status"` |
| `Dialog` | Native modal `<dialog>`: inert background and Escape to close, with explicit focus return to the opener |
| `Tabs` | Roving tabindex; arrow keys, Home and End; panels labelled by their tab |
| `ThemeToggle` | Native radio group inside a `fieldset` with a legend |
| `Card`, `EmptyState`, `Kbd`, `Spinner`, `Skeleton` | Structural; skeletons are hidden from assistive technology |

## Gates

- `npm run test:tokens`: contrast of every token pairing in both themes.
- `npm run test:a11y` against a running build: axe with the WCAG 2.0–2.2 A/AA rule sets, **zero violations allowed** on `/`, `/login` and `/design` in both themes; keyboard checks of the dialog and tabs; reflow at 360px. Both run in `.github/workflows/accessibility.yml`.

## No legacy stylesheet

Every screen is built from `components/ui` and Tailwind utilities on the semantic tokens. The pre-rebuild `legacy.css` was deleted in Phase 3; `app/globals.css` holds only the token mapping and a small base layer (focus ring, reduced motion, typography defaults). Class names such as `journey-steps` and `progress-feed` remain only as test hooks and carry no styles.
