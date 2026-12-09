# 2.8.6 — Effective dates and PDF upload feedback

The invitation form now displays the selected scheme's effective registration and posting cutoffs beside the schedule. Explicit scheme dates take precedence over the current default fields; blank dates inherit them. The scheme editor displays effective dates and sources while editing. Validation names the scheme or creator and includes the requested end date and actual cutoff. No agreed dates are silently changed. Public and legacy invitations preserve and validate supplied posting cutoffs rather than dropping them.

PDF limits remain 10 MiB per message. The picker checks a selected PDF together with the existing companion attachment before reading/uploading it. Public-attachment and scheme/individual-offer saves repeat the project-owned pair check on the server. Errors show the total, component sizes and affected scheme. Failed selection/save retains the old attachment and version. Optional files, historical snapshots, benefits, requirements and personalized filenames remain supported. Authenticated selection metadata includes PDF descriptors for the same check.

Includes 2.8.5's settings-save feedback: local field/backend errors, busy/success status, duplicate-submit protection, retained edits and corrected disclosure boundary. Expired registration dates do not prevent saving voucher templates.

Validated with syntax/diff checks; PDF storage/MIME, HTTP and UI tests including exact-size boundary, both save orders, before-upload rejection and old-version preservation; live scheme-date UI and contextual range rejection with no invitation write; invitation schedule/public form, workflow, offer permissions, lifecycle and custom-benefits regressions. Actual Chromium checks cover uploads, pre-upload rejection with no request, persistence, original mail styling and settings errors/success. No real mail sent.

Production deployment is a separate step; a GitHub commit alone does not update the running container. Earlier SSH connection attempts were refused by the production host.
