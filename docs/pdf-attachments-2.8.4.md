# Optional PDF Brief attachments (2.8.4)

Project public Brief accepts an optional PDF. Collaboration offers accept an optional scheme PDF alongside the existing benefits, content requirements and deadlines. No-file projects and schemes can still save and send invitations. Uploads and downloads require a current administrator or assigned project owner (including co-owners); files are immutable and project-scoped.

New PDF-mode invitations use a short normal email body with the original branded renderer. Uploaded PDFs are ordinary MIME attachments, not remote links or generated page images. Public files are named `<project>－Event Information.pdf`; scheme files are named `<project>－<creator>－Brief.pdf`. IDs and generated names are snapshotted in invitations, copied to applications, and retained for confirmation notices after later project/scheme edits. Voucher/reminder notices remain short and receive no PDFs. Existing rich Brief records and already-created legacy mail snapshots remain supported.

The CTA uses explicit white 15px Chinese / 12px English label styles, and the footer contact uses 13px. These styles also survive a generic black/28px link CSS reset. Preview and actual HTML use the same renderer.

PDFs are stored under the configured data directory and included in encrypted, verified backups. Each file and a mail's combined PDFs are capped at 10 MiB; invalid payloads, foreign-project IDs, duplicate IDs and excessive totals are rejected. This is not a PDF conversion or PDF splitting service. Existing source PDFs larger than this limit must be compressed or separated before upload.

Validation completed locally: PDF storage/ownership and optional composition; Python MIME parsing of two byte-exact PDFs with personalized Unicode RFC2231 filenames, HTML/plain alternatives and inline logo; real HTTP owner/viewer/foreign-project checks; invitation/application/confirmation snapshot persistence; restart/file download; no-file invitation copy; encrypted backup round trips; offer/UI/HTTP and existing mail/Brief tests; backup suite; syntax checks; real Chromium public/scheme upload-save-reload-remove, automatic filename/download, CTA/contact computed styles, generic link reset and mobile overflow. All provider calls in tests are mocked; no real email was sent.

Production deployment is pending. The requested SSH connection to root@43.106.95.29:22 was refused. The preview Site is separate from the production application.
