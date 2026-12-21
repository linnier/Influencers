# 2.8.27 — Preserve differing notes when consolidating coupon-only duplicates

Grouped consolidation previously treated any different nonempty source note as an identity-field conflict and blocked the user's otherwise valid accountless-profile merge. Notes are now handled as preservable context: keep the primary's complete original note, then append distinct source notes with source name/ID headings. Exact duplicate note values are not appended again. Source records and the durable merge journal retain their original notes.

The read-only merge preview shows primary notes, every source's notes and the complete proposed result with line breaks. The combined result is displayed directly rather than as a misleading disabled primary/source selector. The same-person checkbox and all ownership, pinned primary, platform, collaboration, financial and in-flight blockers still apply. Other conflicting identity fields remain blocked and use Chinese labels in errors. No notes are cleared to bypass validation.

The durable plan freezes the merged note text, accepts only the original or planned primary note on resume, and rejects unrelated note edits. Interrupted state/workflow writes resume without appending the source text twice. Existing pre-patch journals remain readable.

Validation: grouped merge unit and actual DOM tests include two distinct source notes, primary-note preservation, complete preview, duplicate-note suppression, source archives and interrupted-save idempotency. Existing pairwise merge, direct-add rights and review-feedback regressions plus syntax/diff checks pass. This patch itself does not run a production merge or change live records.
