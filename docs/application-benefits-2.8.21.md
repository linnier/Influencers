# 2.8.21 — Confirmed application benefits by scheme

The application review's 已确认合作 tab adds confirmed creator count, agreed voucher total, agreed cash totals and scheme category count. Scheme rows show creator count, vouchers and cash subtotal; clicking one filters the creator details while the overall totals remain unchanged. Explicit personal allocations, adjusted agreements and individually changed fixed fees/voucher quantities share one 单独权益 category. Final quotations accepted under a quote scheme remain in that scheme.

Categories resolve from the original invitation/application source; later allocation changes cannot replace an explicit original source. Scheme identity uses its ID, with current name or a stored historical name. Historical rows without scheme identity use their stored scheme name, then saved allocation if available; otherwise they fall under 单独权益. Current scheme prices never replace agreed recipient amounts. No historical records are migrated or rewritten.

Totals use confirmed application rewards, not estimates, internal benefit costs, Post expenses, actual payments or voucher issue records. Creators are deduplicated by confirmed person (legacy invited-person fallback), choosing the latest agreement version/date; missing/invalid values remain marked, zero is valid and currencies are separate. The summary is scoped to the same project's confirmed applications; manual cooperation records outside the application list are not silently added.

The existing workflow read derives a small category descriptor from records it already loads; no extra Lark read is required. Read-only users receive category labels and financial fields with the existing contact/mail redaction preserved. Other review statuses and batch approval are unchanged. New static script is served by the normal asset map and works under /creators/.

Validation: financial/classification unit checks, actual workflow + DOM integration, prior status-category/invitation UI, owner/viewer permissions, mounted-path assets, syntax checks and desktop/mobile layout. Tests never send mail or change production records. No migration or dependency installation required.
