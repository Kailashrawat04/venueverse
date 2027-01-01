# VenueVerse 2.6 account and database controls

The full HTTPS app runs locally with five services, Redis and one PostgreSQL database. The tour, Vite sandbox and static demo cannot use these accounts. Use test addresses and unique passphrases. Local payments are simulated. See [hosted controls](DEPLOYMENT.md) for the optional Stripe adapter and email delivery.

## Sign-in flow

1. The browser requests `GET /api/session` to obtain a guest cookie, CSRF token and short-lived admission pass. Guests can browse shows and inspect availability. A seat selection stays local until the service accepts a hold.
2. `POST /api/auth/signup` and `POST /api/auth/login` accept only email and password. The gateway normalizes the address, preserves tags, encrypts it with Spring Security and enforces uniqueness with a separate keyed HMAC lookup. It issues a random customer UUID. A successful request consumes the guest session, replaces the cookie and rotates the CSRF and admission tokens. Customers cannot choose a role or owner ID.
3. The gateway and booking service both verify the customer role. Order queries match the order identifier and the signed-in customer. The history query uses that same identifier. A different customer gets 404 for a private ticket. Replaying a hold idempotency key is scoped to the customer.
4. `DELETE /api/session` revokes one session. `POST /api/auth/password` requires the current password and a different new password. It updates the verifier and deletes all customer sessions in a single transaction. All devices must authenticate again. Open tabs in the same browser receive a sign-out notification without credentials. Live sockets recheck the session. Each private API request checks the database.
5. Local staff access uses `POST /api/session` from a guest session and a separately generated operator or scanner PIN. A scanner can admit tickets only for its selected show. Staff cannot make purchases. Create distinct browser profiles to test each role.

The [OpenAPI contract](openapi.json) includes account, WebAuthn and booking control endpoints. All writes require the configured Origin and a matching X-CSRF token. The hold endpoint also requires X-Admission.

## What is stored

- The gateway uses Spring Security and Bouncy Castle for salted Argon2id password hashes with 19 MiB, two iterations, one lane, 16 salt bytes and a 32-byte output. Passphrases are NFC normalized, retain spaces and use 15–128 Unicode code points. A small local list rejects common examples. Unknown addresses still trigger password verification and the same incorrect-credentials response.
- Sessions expire after 45 minutes. The 32-byte random cookie value is sent with Secure, HttpOnly, SameSite=Strict, Path=/ and the __Host- prefix. PostgreSQL and Redis use its SHA-256 fingerprint. Redis holds the active CSRF secret with a 45-minute expiry. PostgreSQL stores a fingerprint of the secret and checks the account, role, assignment, revocation and expiry. Both stores must agree. A Redis reset requires signing in again. See [the data guide](DATA.md) for held seats and reporting. The browser holds the CSRF token in memory. Tab storage holds the last order reference and optional checkout retry details. Signing out clears them.
- Redis limits sign-up, login and password changes to eight requests per address per operation over 60 seconds. The combined customer limit is 40 requests per network address over 60 seconds. Two concurrent password operations are allowed per gateway instance. The gateway refuses protected actions if Redis is unavailable.
- Audit entries record opaque actors, actions, status codes and trace IDs. Customer passwords, cookies and request bodies are excluded from application request logs. Do not enable verbose HTTP or SQL parameter logging with private data.

## Five schema boundaries

| Schema | Runtime privileges |
| --- | --- |
| gateway | Read and create customer records, manage verification, password hashes, avatars, passkey counters, sessions and lockdown, read staff assignments and append audit entries |
| catalog | Read and create shows, set readiness and append audit entries |
| booking | Read and create booking records, change specific status, seat, ticket and outbox fields, append audit entries |
| payment | Record payment attempts, receipts and refunds, change attempt status and outbox dispatch state, read aggregated sales |
| worker | Read and create delivery records, mark notifications sent |

The PostgreSQL initialization script creates five runtime logins. A separate one-shot migration applies the SQL in one transaction with separate non-login schema owners. The Spring services run without automatic DDL. They cannot create schemas, tables or temporary tables, truncate the data, change order ownership, edit order amounts or access another service's tables. No schema administrator password goes to an application service.

Backups use a separate read-only identity. Sessions are excluded. The archive includes encrypted email addresses, password hashes and ticket codes, so protect it like the original data. Use [the recovery instructions](OPERATIONS.md#backups-and-upgrades). The migration for the prior release keeps existing orders and removes old anonymous sessions. Old tickets cannot be assigned safely to newly registered users.

## Limits before public use

- Hosted holds and checkout require verified email. Hosted staff sign-in requires a password and a specifically assigned, user-verified WebAuthn credential. Local PIN access works only in development. Registration can still reveal whether an address is registered. Recovery requests use a uniform response. Treat the development inbox as sensitive.
- Email notifications run in a bounded in-process executor. A delivery error increments a metric. A restart can drop queued notifications. The current limits apply by account or network address and cannot identify one person using multiple identities.
- The schemas share an administrative and failure boundary. A database administrator, host compromise or leaked backup can expose multiple schemas. Each service can read its own operational records. Customer isolation is enforced by the application. A valid ticket code can still be copied.
- The localhost certificate is self-signed. Before hosting, use trusted TLS, private service networking, authenticated Redis, encrypted internal transport, protected backups, managed secrets, rotation and independent review. Configure the exact public origin and test network limits behind any proxy. Re-run load tests with authenticated users before making capacity claims.
- The checks in this package cover the local design. They do not certify security against every threat.

## Verification

Run the API tests only on a disposable local stack. They create test accounts and paid demo tickets. Run the browser suite after installing Playwright. Avoid running multiple login-heavy suites at the same time from the same address.

```powershell
node qa/auth.mjs
node qa/account-browser.mjs
npm.cmd run test:security
Get-Content qa/isolation.sql | docker compose exec -T db psql -X -U bootstrap -d venueverse
Get-Content qa/invariants.sql | docker compose exec -T db psql -X -U bootstrap -d venueverse
```

The isolation check inspects all 20 directed pairs of different service roles and schemas, table owners, sensitive column grants, audit permissions, verifier formats, session references and backup access. The API and browser tests exercise positive and negative access decisions with generated test identities.

## Technical references

- [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [OWASP authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [PostgreSQL 17 schemas](https://www.postgresql.org/docs/17/ddl-schemas.html)
