# Mail transport diagnostic

`itea-creator-hub/tools/diagnose-mail.mjs` runs separately from the live application. It reads the stored mailbox authorization without displaying tokens or refreshing authorization. Default mode only checks authorization and reads the profile. It does not modify invitations or notifications.

`--probe-draft` explicitly enables at most two unsent draft creations, both addressed to collab@itea.sg: a tiny plain draft, followed by the latest unsent invitation's existing PDF snapshot. It never invokes send, never uses a creator as the recipient, and does not retry. The network adapter rejects send endpoints and recipients other than the shared mailbox. Test drafts are deliberately left unsent in the shared mailbox's draft folder.

Output contains HTTP status, elapsed time, serialized request byte size, and allowlisted underlying network error codes. It excludes authorization/header/body/PDF content and recipient names. Token expiry is reported rather than refreshed. Current production modules are used; no application deploy or restart is required when the script is piped to `docker exec -i ... node --input-type=module - --probe-draft`.

Small unauthenticated requests returning Missing access token demonstrate connectivity, not failure of the saved mailbox authorization. A successful diagnostic draft creation also does not demonstrate delivery; no real email is sent by this diagnostic.

Validation: `node itea-creator-hub/mail-diagnostic-tests.mjs` from the repository root, or `node mail-diagnostic-tests.mjs` from the application directory. Tests use only injected mock services and exercise opt-in behavior, send/recipient blocking, non-disclosure and no workflow writes.

## Transport comparison

`--transport-probe` is diagnostic-only and does not change the running app. It uses the same Lark HTTPS endpoint and normal certificate validation, with a new connection, explicit content length, 1KiB TLS fragments and paced 1KiB writes. Progress reports bytes written locally; it does not claim the provider has accepted them. A larger plain-text draft is also tested with the default fetch transport and a 20-second budget. This mode creates at most three self-addressed unsent drafts, with no send call or invitation-state changes. Explicit environment-proxy mode is refused rather than bypassed. The alternative transport has injected-request tests for host restriction, certificate settings, complete body preservation, safe logging and cancellation. This comparison has not yet been verified on the production network.
