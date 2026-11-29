---
paths:
  - "source/frontend/**"
---

# MiniBank UI

Use the installed `impeccable` plugin for frontend design, critique, polish and audit. Read its `reference/craft-floor.md` immediately before UI changes and `reference/operate.md` for this task-oriented banking application.

Product truth is in `PRODUCT.md` and `docs/srs.md`. The user explicitly requested a strong, contemporary banking interface comparable in craft to MB Bank. Follow the current direction in `.impeccable/surfaces/source-frontend.md` and the finished tokens in `DESIGN.md`; do not revive the superseded muted administrative design.

Keep MiniBank branding and actual functionality. Use real account numbers, balances and transaction states. Do not add decorative QR buttons, fake payment cards, unsupported products, invented security certifications, promotional claims or placeholder metrics.

Keep source, destination, amount and outcome readable. Preserve idempotency keys and pending-state polling. Financial confirmations protect focus; routine edits stay inline. All mobile routes must remain reachable, every form control labeled, dialogs keyboard accessible and status readable without color.

Before delivery, run the appropriate frontend build and verify desktop and mobile renders, errors, loading, empty content, financial confirmations and authenticated exports. Run the Impeccable detector manually if the provider hook is unavailable. An empty detector result does not replace a visual review.
