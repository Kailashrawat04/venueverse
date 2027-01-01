# Deployment and recovery

## Local development

The [quick start](../README.md) generates private credentials with Node.js. Keep the entire `.env` and `.local` directory private. Store a protected copy of the new settings alongside your recovery plan. Local startup creates five PostgreSQL schemas with separate application roles, authenticated Redis and the one-time **seal** service. The latter migrates old addresses and verifies existing encrypted records before the gateway starts. The runtime account cannot change the address or write staff grants. Protect the database and backup host with encrypted volumes. Field encryption currently covers customer email only.

For local rotation, stop the current stack, then run `npm.cmd run rotate -- --offline` and restart it with the same start command. The command replaces seven application, cache and monitoring secrets, leaving persistent database credentials, PINs, the email encryption key and its lookup key untouched. Securely remove the previous private settings after verifying the restart. Redis-backed sign-ins are lost on restart. To rotate database passwords, coordinate PostgreSQL role changes with the service configuration during maintenance. Changing only the file breaks existing database access. **Never regenerate CONTACT_KEY or LOOKUP_KEY for an existing volume.** Moving to new contact keys requires a separate authenticated data re-encryption migration.

## Testing and production

Use separate deployments, hosts or VMs, storage, provider accounts and credentials for development, testing and production. Each hosted project binds the local reverse proxy port 8443. The hosted overlay uses the core PostgreSQL and Redis configuration. Extra discovery databases require their own isolated volumes, authentication and backup plan.

1. Have your infrastructure administrator create separate encrypted Docker volumes for PostgreSQL and backups with names starting with `vv-testing-` or `vv-production-`. Restrict host access and keep audit, telemetry, database and Redis ports private. The overlay only checks the volume names. Encryption must be enabled on the storage provider or host.
2. Start a fresh secret set from [the names in the template](../.env.example) in a dedicated secret manager. For a new installation use independent 24-byte random hex strings for the base credentials. Preserve existing keys when restoring. Export them to a private `.env.testing` or `.env.production` file in the project root with access restricted to the deployment owner. Never reuse local demo keys. Additional fields are listed below.
3. Run `node scripts/hosted.mjs testing` for a configuration check. After reviewing the provider settings and storage, `node scripts/hosted.mjs testing --start` starts the separate testing project. The production command uses the word `production` in place of `testing`. Configure the gateway behind HTTPS ingress with a valid certificate and an exact preserved Origin header. Disable public access to the raw origin. Keep your reverse proxy and gateway on a trusted private path. Do not trust client-supplied forwarding headers. Test rate limits for users sharing a proxy.
4. Exercise signup, verification, device revocation, staff enrollment, holds, checkout, refund approval, provider outages and restore on the testing hostname. Before taking money, arrange independent review, a real venue inventory and a reconciliation process. This package includes demonstration shows and simulated venue geometry. It has no ticketing agreements or live inventory feeds.

| Setting | Hosted value |
| --- | --- |
| VV_ENV, VV_ORIGIN | testing or production, and the exact public HTTPS origin without a trailing slash |
| VV_PG_VOLUME, VV_BACKUP_VOLUME | Separate pre-provisioned encrypted volumes for that environment |
| VV_TLS_PATH, TLS_PASSWORD | Read-only absolute path to a trusted PKCS#12 keystore readable by UID 10001 and its password |
| RESEND_API_KEY, MAIL_FROM | Server email credential and verified sender |
| SECURITY_ALERT_EMAIL | Operations inbox for lockdown changes and account throttling |
| TURNSTILE_SITE_KEY, TURNSTILE_SECRET | Site and secret keys for the correct hostname. The gateway checks the hostname and account action on registration, password login and recovery requests. |
| VV_PAYMENT, STRIPE_SECRET_KEY | stripe and the matching Stripe test or live secret. The payment service alone receives the Stripe key. |
| VV_QUEUE_CAPACITY | Default 120 active turns per show. A turn lasts 15 seconds. A waiting entry goes stale after 20 seconds without a poll. |
| VV_REFUND_REVIEW_PAISE | Default 500000, equal to ₹5,000. Lower values send more requests to staff. |

The gateway requires verified email before hosted reservations. Login notices go to verified accounts. Reset codes expire in ten minutes. Recovery ends all sessions and disables passkeys, including previously approved staff keys. Security alerts use best-effort email with a one-minute deduplication interval. The local inbox is a short-lived test tool accessible to whoever controls Docker on the machine.

The payment service creates a hosted Checkout session with a stable idempotency key. Server-side reconciliation checks the Stripe environment, booking ID, payment mode, amount, currency and payment state. The redirect alone issues no ticket. The service attempts to expire unused checkout sessions after a hold lapses. A successful late charge goes to the refund path. Refunds post only after provider confirmation. This adapter polls Stripe in batches and does not expose a public webhook. Monitor the backlog, delays, pending refunds and reconciliation errors before increasing traffic. Lockdown stops new reservations, checkout, ticket changes, scans and operator writes. Sign-in, reads, hold release, unlocking, background payment settlement and already-issued provider links may still operate. For a payment incident also use the provider dashboard.

## Named staff access

Use a dedicated account for each employee. Verify the email and register a passkey on the intended host. Have the administrator verify the employee identity and full passkey device ID independently. A prefix or email address alone is insufficient. The ID is shown under **Security & devices → Passkeys**. The following commands use a private administrative PostgreSQL connection and run from the project root. Never grant the gateway administrator credentials.

```sh
psql -X -v device="$DEVICE_ID" -v privilege=operator -v assignment= -f infra/staff.sql
psql -X -v device="$OTHER_DEVICE_ID" -v privilege=scanner -v assignment="$EXACT_SHOW_ID" -f infra/staff.sql
psql -X -v actor="$REVOKED_ACCOUNT_UUID" -f infra/unassign.sql
```

Provisioning or revocation invalidates current sessions. Use **Staff → Verify staff passkey** with the staff password and approved authenticator. On recovery or loss of a staff passkey, revoke access and repeat identity checks before assigning a replacement. Local PIN sign-in is disabled outside development.

## Perimeter and monitoring

Use a proxied DNS record and provider-managed DDoS protection. Configure verified TLS to the origin and restrict access to a private tunnel or trusted ingress. Enable plan-appropriate managed WAF and rate-limit rules. Set VV_ORIGIN in the shell, then preview the hostname-specific custom rule with `node scripts/edge.mjs`. After review an administrator can provide CF_ZONE_ID and a restricted CF_API_TOKEN and run `node scripts/edge.mjs --apply`. This appends the custom rule or creates the phase entry point if absent. It does not change DNS or enable a paid service. Confirm the active rule in the dashboard and test normal API and WebSocket requests. Keep the edge token out of application containers.

The GitHub workflow runs tests, dependency, secret, configuration and image checks on pushes, pull requests, a weekly schedule and manual runs. Inspect its reports after pushing to your own repository. The optional scale stack includes Prometheus rules in [latency.yml](../infra/latency.yml). Connect a notification receiver and verify that slow requests, mail errors, failed settlements and security events reach the on-call team. Review the insert-only audit tables through a separate administrative identity. Back up audit history off the host. Services use internal HTTP on a single private host. Add authenticated encrypted transport for a multi-host deployment.

## Disaster recovery

The default automated PostgreSQL dump runs daily and excludes sessions. Local snapshots expire after seven days. Restrict access to the backup volume. The optional script [offsite.sh](../infra/offsite.sh) creates a separate encrypted PostgreSQL snapshot. Use Bash, OpenSSL 3, Docker Compose and the AWS CLI. Generate an RSA backup certificate and private key offline, keep the private key in independent escrow, and mount only the approved public certificate on the backup runner. Set VV_BACKUP_CERT to that path. Use a versioned private bucket in another account or region, a retention policy, a least-privilege upload role and a KMS key. Set VV_S3_BUCKET and VV_KMS_KEY. Set COMPOSE_PROJECT_NAME, COMPOSE_FILE and COMPOSE_ENV_FILES to match the deployed project when running from a scheduled task. For a separate backup runner supply a validated custom-format dump via VV_SNAPSHOT_FILE. Set VV_BACKUP_DIR to a protected location with its own retention policy.

Schedule `bash infra/offsite.sh --upload` on the deployment runner. Run it without the upload flag to test local encryption. Monitor the job exit status and backup age. The upload verifies object size. Periodically download and decrypt a copy to validate recovery. The script currently buffers the CMS operation, so size the backup runner for the snapshot. It does not back up custom MongoDB changes, managed credentials or external reports.

1. Restore into an isolated cluster with outgoing email, payments and background workers disabled. Obtain the matching email keys from escrow. Download the encrypted snapshot to a protected temporary directory.
2. Decrypt with `openssl cms -decrypt -binary -inform DER -in snapshot.dump.cms -recip recipient.crt -inkey offline.key -out snapshot.dump`. Stop if OpenSSL returns an error. Inspect the archive with `pg_restore --list snapshot.dump`.
3. Create the same service roles and schema owners on a clean cluster. Follow [the restore guide](OPERATIONS.md#backups-and-upgrades) including the migration and isolation checks. Keep Redis empty. Recheck sales totals, ticket ownership, outstanding events and payment provider state. A stale snapshot can contain unprocessed payment work. Reconcile it before resuming workers.
4. Record actual recovery time and data loss, obtain operational approval and switch traffic. Keep the previous database isolated until acceptance. The app-image rollback script does not undo schema or data migrations.

## Provider references

[Cloudflare custom rules](https://developers.cloudflare.com/waf/custom-rules/create-api/) · [Turnstile verification](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) · [Stripe Checkout](https://docs.stripe.com/api/checkout/sessions/create) · [Stripe refunds](https://docs.stripe.com/api/refunds/create) · [Resend](https://resend.com/docs/api-reference/emails/send-email) · [AWS CLI](https://docs.aws.amazon.com/cli/latest/reference/s3/cp.html) · [WebAuthn](https://github.com/Yubico/java-webauthn-server) · [OWASP account recovery](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)
