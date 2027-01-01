# VenueVerse 2.6 · 1 January 2027

This ZIP contains the full project, including the nine 3D tours, customer accounts, bookings and the optional data services. Local mode uses test payments and a private development inbox.

## Start here on Windows

For an existing installation, [back up and preserve the old settings first](README.md#upgrading-from-23-24-or-25). For a fresh installation, extract the ZIP and open the inner **venueverse** folder in PowerShell. Start Docker Desktop with Linux containers and use Node.js 24.7 or newer in the 24.x series.

```powershell
npm.cmd run start:data
```

Open [VenueVerse](https://localhost:8443). The local certificate is self-signed. The lighter command `npm.cmd start` runs the same security features without MongoDB or Elasticsearch. The offline tour and the Vite demo do not connect to these accounts.

## Try the account controls

1. Create a customer account with a test email and a unique passphrase of 15–128 characters.
2. Open **My account → Security & devices → Send verification code**. In another terminal in the same folder run `npm.cmd run inbox`. Enter the latest code within ten minutes in the same browser. Local mode sends nothing to an external mailbox.
3. Enter the current password and select **Add passkey**. Follow the browser prompt. After signing out, try **Sign in with a passkey**. A recent browser, a compatible authenticator and a trusted secure context are needed. If the browser blocks passkeys on your local certificate, use password login and configure a trusted development certificate.
4. Sign in to the same account in a second browser. Check the device list and revoke that session. **Forgot password?** uses the same inbox. Recovery disables old passkeys and signs out existing sessions.

![Account security at mobile width using a disposable test account](docs/results/2.6/security.png)

## Try a protected booking

- A waiting room appears when an event exceeds capacity. Seats are held only after admission. A buyer can hold at most eight seats at once and have at most eight active or confirmed tickets per show. The service also caps new holds at twelve per five minutes.
- Choose eight available ₹650 recliners in the cinema. The server calculates ₹5,200. Confirm the demo booking and request cancellation. The ticket remains active while the request awaits review.
- In a separate signed-out profile choose **Staff**, enter the local operator PIN from `.local/client.env` and sign in. Review the pending request. The default threshold is ₹5,000. Only an independent operator can approve. The unused ticket and the 30-minute cutoff are checked again at approval. Operations can also be paused and resumed here.
- Open **My tickets** to see the final status. A confirmed ticket uses a temporary QR reference. Keep the ticket open for automatic refresh. A scanner checks the assigned show, revocation and prior use. A screenshot can still work briefly before its code expires.

## Evidence and limits

[Local verification results](docs/results/2.6/verification.log) cover the Java and JavaScript suites, PostgreSQL and Redis, two booking replicas, browser flows, a simulated WebAuthn authenticator, a local Stripe API fixture and backup restoration. [API contract](docs/openapi.json) · [Account protections](docs/SECURITY.md) · [Hosted configuration](docs/DEPLOYMENT.md) · [Data services](docs/DATA.md) · [Earlier release](docs/HANDOFF-2.5.md)

Docker Compose files were validated. Services were exercised directly in the test environment. The Docker images, external providers, hosted site and an actual cloud restore still need provider-side verification. No domain, public site, email delivery or live payments were activated.
