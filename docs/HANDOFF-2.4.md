# VenueVerse 2.4 · 31 December 2026

This release adds customer accounts to the existing cinema, concert and cricket booking app. The archive includes the full project and the offline 3D tour.

## Run the account-enabled app

For an existing 2.3 installation, follow the [upgrade instructions](../README.md#upgrading-from-23-or-24) first. For a new Windows installation, extract the archive, open the inner venueverse folder, start Docker Desktop in Linux container mode and use Node.js 24.7 or later in the Node 24 series.

```powershell
npm.cmd start
```

Once the seat counts appear, open [the local app](https://localhost:8443) and choose **Sign in → Create account**. The local certificate is self-signed. Use test data only. The offline HTML viewer has no backend and cannot authenticate customers.

## Account changes

- An email address identifies a customer. Sign in on another device to retrieve the same tickets. New customers cannot claim anonymous orders from earlier releases.
- Guests can explore seat views. When they start a booking, signing in or creating an account resumes the selected seats. A hold starts only after the server accepts it.
- **My account** supports sign-out and password changes. A password change revokes all sessions. Staff entry remains separate.
- The five application schemas have separate owners and limited runtime grants. The backup service uses a dedicated read-only account and excludes sessions. See [security notes and limits](SECURITY.md) and the [API contract](openapi.json).

![Desktop sign-in](results/2.4/login.jpg)

![Mobile registration](results/2.4/signup.jpg)

## Verification environment

The test deployment used Node 24, Java 21, native PostgreSQL 17, Redis, two booking replicas, the other four services and the compiled browser frontend over local HTTPS. Both Compose configurations passed validation. Container build and startup were not run here because no Docker daemon was available.

- [Account, booking and database checks](results/2.4/verification.log)
- [Node regression suite](results/2.4/node.log)
- [Java test summary](results/2.4/junit.log)
- [Database integrity checks](results/2.4/invariants.log)
- [Previous 3D release](HANDOFF-2.3.md)

The local installation has simulated payments and unverified email identifiers. It lacks email recovery, MFA and individual staff identities. Review [the deployment limits](SECURITY.md#limits-before-public-use) before considering public use.
