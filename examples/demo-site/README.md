# BarrierLens demo site

A one-page bookshop with three keyboard barriers, and a workflow that runs the BarrierLens GitHub Action on it.
Copy this folder into a new repository to see the check fail on a pull request, then pass once the page is fixed.

| Barrier | Where | What a keyboard user experiences |
|---|---|---|
| Click-only `<div>` | `#add-to-cart` | Tab never reaches "Add to cart", so the book cannot be bought. |
| Icon button with no name | `#wishlist` | A screen reader announces only "button". |
| Dialog that holds focus and ignores Escape | `#newsletter` | After opening the newsletter dialog, Tab and Shift+Tab cycle between its two controls and Escape does nothing. The rest of the page can no longer be reached. |

`fixed/index.html` is the same page with the three fixes: a real `<button>`, an `aria-label`, and a dialog that
closes on Escape or with a Close button and returns focus to the opener.

## What the check reports

Measured locally by running `scripts/barrierlens-ci.ts` on both pages, with the default `fail-on: high`:

| Page | Result | Findings | Blocking | Exported Playwright tests |
|---|---|---|---|---|
| `site/index.html` | fails | 4 | 3 (unreachable control, unnamed button, dialog trap) | 3, all fail on this page |
| `fixed/index.html` | passes | 0 | 0 | the same 3 tests pass |

For the dialog trap, the job summary and pull request comment show:

- the keys from page load into the trap (`Tab ×4, Enter`), shortened by delta debugging from the 6 keys the walk used;
- that the trap was replayed 3 times in a fresh browser and reproduced each time;
- a focus-path diagram (Mermaid, rendered by GitHub) of the cycle inside the dialog.

The `barrierlens-report` artifact holds `report.json`, `junit.xml`, `summary.md` and
`regression-tests/page-1.spec.ts`. Add that file to your own Playwright suite to keep the barriers from coming back.

## Try it

1. Create a new repository and copy in `site/`, `fixed/` and `.github/`.
2. Push to `main`. The **Keyboard accessibility** workflow fails.
3. Open a pull request that replaces `site/index.html` with `fixed/index.html`. The check passes, and the comment
   is updated in place.

The workflow serves `site/` with `python3 -m http.server` and audits `http://localhost:8080/`. Pin
`AadityaUniyal/BarrierLens@main` to a commit SHA or release tag before relying on it.
