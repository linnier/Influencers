# 2.8.20 — Application review status categories

The project application-review page adds four counted categories: 待审核, 已确认合作, 不合作 and 全部. Each project defaults to pending and remembers its own selected category during the session. Pending includes both new applications and interrupted review saves; interrupted rows offer individual continuation and cannot enter batch approval. Unknown future statuses remain visible in All.

Changing categories or refreshing drops stale checkbox selection. Select-all and batch confirmation use only visible rows whose current status is 待审核; the button shows the selected count and is disabled when nothing is selected. Confirmed and rejected categories omit batch actions. Person-specific review shortcuts open the pending category so the target application remains visible. Counts and rows update from the existing refresh/polling flow. No approval, cooperation, email or voucher record is changed by grouping.

Validation: actual production app DOM tests cover category counts, defaults, interrupted saves, completed/rejected/all views, visible-only selection, stale-selection clearing, dynamic status/count changes, project isolation, category memory and person-review shortcuts without writes or mail. Existing invitation, offer, pending-rights and lost-response UI regressions and syntax/diff checks pass. No migration or dependency change is required.
