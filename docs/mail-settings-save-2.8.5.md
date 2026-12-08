# Mail settings save feedback (2.8.5)

The settings form previously relied on browser validation before its submit callback, and displayed server errors only in a page-top status area. Clicking save near the bottom could appear to do nothing when an unrelated required input was invalid or the server rejected a template. The legacy image disclosure also lacked its closing tag, unintentionally enclosing the remaining settings.

The image disclosure now contains only image controls. The save action explicitly validates controls and names the invalid field, opens any enclosing disclosure and focuses the field, then shows a local status beside the save button. Saving disables duplicate submissions. Success, errors and uncertain outcomes persist across page redraws; uncertain outcomes require a refresh before resubmission. All previous server validations remain. Missing required template variables now identify the specific invitation/confirmation/issuance/reminder template.

The complete settings save remains atomic: it does not send mail or register vouchers. Existing settings and draft input remain in place after a rejected save. An expired but valid registration date is not itself grounds to reject a voucher-template edit.

Validated: real Chromium owner session against a temporary SQLite server; blank required input, exact missing issued-template variable, error visible beside save, unchanged edited text after failure, saving/busy state, duplicate-click suppression, successful POST, reloaded edited voucher template, and past registration deadline. Updated entry-short UI regression passes; lifecycle and custom-benefits suites pass; syntax and whitespace checks pass. No real mail or production writes were performed by tests.

Known pre-existing test limitation: mail-template-tests.mjs expects project-level content requirements to be inserted into new mail; this fails on the unchanged prior checkout as well. The current content-ownership behavior is covered by custom-benefits-tests.mjs. This release does not revert that earlier behavior.

Deployment remains separate from source publication. The previous SSH connection to root@43.106.95.29:22 was refused; Windows CMD must use ssh to execute the Linux deployment command remotely.
