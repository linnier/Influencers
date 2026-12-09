# 2.8.11 — Optional current-project shortlist exclusion

The direct invitation filters include an unchecked-by-default “排除本项目已预选达人” checkbox. When enabled, it removes only current-project selections whose status is 预选. Removed selections and other-project shortlists do not exclude a creator. Existing platform, fan, tag, email, participation and recent-cooperation conditions still combine with the new filter. Counts, select-all and preview preparation use the same candidate pool.

If the current project's shortlist metadata has not loaded, candidates wait and select-all is disabled until the metadata is available. Switching the option clears stale checked creators and preserves the currently edited invitation amounts, dates, subject and body. Select-all also preserves this draft rather than resetting it. Explicitly preparing selected people from the shortlist turns this exclusion off so those selected people can appear for invitation.

Mounted UI regressions cover default-off behavior, delayed shortlist data, project scoping, removed selections, counts/select-all, draft preservation, combined filters and shortlist-to-invitation preparation. Existing invitation, offer, recent-cooperation, duplicate-email and feedback tests plus syntax/diff checks pass. Tests send no real mail and do not change creator or shortlist records.
