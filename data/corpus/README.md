# Element corpus (Phase 8)

Real public pages used to measure, and later train, two decisions BarrierLens makes with rules today:

- **Interactivity:** does this element do something when clicked? The current rule is "has a click
  listener or an interactive role" (`engines/keyboard-sweep.ts`).
- **Name quality:** does this control's accessible name say what it does? The current rules are
  "the name is empty" and the icon-keyword check (`engines/icon-name-check.ts`).

## Files

| File | Committed | Contents |
|---|---|---|
| `sites.json` | yes | The pages, with the kind of site and its UI kit |
| `splits.json` | yes | The split of each site group, frozen before any page was captured |
| `elements.jsonl` | yes | One line per sampled element: page, selector, extracted features |
| `labels.jsonl` | yes | One line per answer: element, question, yes/no/unsure, labeller, time |
| `captures.json` | yes | Per page: capture time, HTTP status, SHA-256 of the HTML, or why it was skipped |
| `snapshots/` | **no** | HTML and screenshots of each page, kept locally (gitignored) |

Snapshots are not committed because they are other sites' content. `captures.json` keeps the hash of
each page as captured, so a later capture shows whether the page has changed.

## Collection rules

- Each site's `robots.txt` is read first (RFC 9309 matching, `lib/barrierlens/corpus/robots.ts`). A
  disallowed page is skipped and recorded as skipped.
- One page at a time, with at least 5 seconds between requests to the same site, or the site's
  `Crawl-delay` if longer.
- A page that answers with a bot challenge or an error is recorded as skipped. Nothing is retried
  around a block.

## Splits

Pages are split by site, not by element: pages from one site share templates, so a random split would
put near-duplicates on both sides. The site is the registrable domain. Where two domains share one
design system (GOV.UK, USWDS), `group` in `sites.json` keeps them together. Groups are ordered by a
hash and cut 60 / 20 / 20 into `train`, `test` and `holdout`. `holdout` is scored once, for the
reported numbers.

## Limits

- One labeller (the project author). Inter-rater agreement cannot be reported.
- 50 pages from 37 sites, chosen by hand to cover common UI kits. It is not a random sample of the web.
