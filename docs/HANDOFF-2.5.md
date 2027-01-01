# VenueVerse 2.5 · 31 December 2026

The expanded app uses PostgreSQL, MongoDB, Redis and Elasticsearch on your machine. BigQuery is an optional cloud destination for aggregated sales. The earlier account and 3D booking features are included.

## Start the expanded app

If you already have bookings in 2.3 or 2.4, [follow the upgrade steps](../README.md#upgrading-from-23-24-or-25) before starting. For a new installation, extract the ZIP and open the inner venueverse folder in VS Code. Install Node.js 24.7 or later in the 24.x series and start Docker Desktop in Linux container mode. Run the following in PowerShell.

```powershell
npm.cmd run start:data
```

Wait for the seat counts, then open [VenueVerse](https://localhost:8443). The local development certificate is self-signed. Use test data. Choose **Sign in → Create account** and use a unique passphrase. The standalone tour in the ZIP works without a server and contains no customer accounts or bookings.

## Try the changes

1. Open **Shows** in Mumbai cinema and search for **Byond Orbt**. Elasticsearch matches **Beyond Orbit**. MongoDB holds the event metadata. PostgreSQL calculates current availability.
2. Hold a seat and leave the review screen open. Sign in to the same account from another browser profile before the five-minute hold expires. Choose **My account → Resume hold**. Redis stores the latest hold reference. The booking service checks the owner and expiry again.
3. Complete a simulated payment. In a signed-out profile, use **Staff → Operator sign in → Sales report** with the PIN from .local/client.env. The last 30 days of local activity can be filtered by city.
4. Run `npm.cmd run sales:export` for a private daily sales file. The [data guide](DATA.md) explains the optional BigQuery upload and weekly query. No cloud credentials, customer records or exported data are included in the release.

![Typo search in the Mumbai cinema catalogue](results/2.5/search.jpg)

Stop the expanded profile with `npm.cmd run stop:data`. Use `npm.cmd start` for the lighter PostgreSQL and Redis setup with local event definitions and literal search.

## Verification and limits

The local tests ran Java services, two booking replicas, PostgreSQL, Redis, MongoDB, Elasticsearch and a Chromium browser. Tests also ran after stopping both discovery services and in the lighter configuration. The three Compose configurations passed validation. Docker image startup and live BigQuery loading were not tested in this environment.

- [API, browser, database and outage checks](results/2.5/verification.log)
- [JavaScript tests](results/2.5/node.log)
- [Java tests](results/2.5/junit.log)
- [Booking and payment consistency checks](results/2.5/invariants.log)
- [Account protections and deployment limitations](SECURITY.md)
- [Previous release](HANDOFF-2.4.md)

This release runs locally and uses simulated payments. Make a separate backup of custom MongoDB catalogue edits. The automated PostgreSQL archive covers accounts, orders and payment records.
