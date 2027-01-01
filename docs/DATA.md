# VenueVerse 2.5 data services

The expanded profile uses four local stores. The fifth connection is an optional export to BigQuery. A cloud account is unnecessary for local booking or sales reports.

| Job | System | Data and behavior |
| --- | --- | --- |
| Orders and payments | PostgreSQL | Transactional holds, seat locks, orders, payment attempts, refunds and ticket codes. Accounts and the session revocation registry also stay here. The five service schemas and restricted roles remain in place. |
| Event catalogue | MongoDB | Five initial event documents contain titles, categories, showtimes and optional fields such as ratings, tour formats, aliases and genres. The catalogue reads the documents into a validated snapshot. Published prices and seat maps stay frozen in PostgreSQL. |
| Login and cart | Redis | Expiring session secrets, admission passes, request limits and the signed-in customer’s latest hold reference. PostgreSQL checks identity, permissions, current hold state, ownership and expiry. |
| Event search | Elasticsearch | A rebuildable index of public event metadata. Searches support spelling errors and aliases. Live availability and pagination come from PostgreSQL. |
| Historical reports | BigQuery | The local exporter creates a daily aggregate per event, city and currency. The optional upload appends a snapshot to the configured dataset. No card numbers, customer IDs, emails, order references or access codes are exported. |

## Start on Windows

Install Node 24.7 or newer in the Node 24 series and Docker Desktop using Linux containers. Open PowerShell in the extracted venueverse directory. It contains package.json and compose.yaml. For an existing 2.3 or 2.4 installation, [back up and keep your configuration](../README.md#upgrading-from-23-or-24) first.

```powershell
npm.cmd run start:data
```

When setup prints the seat counts, open [VenueVerse](https://localhost:8443). The certificate is self-signed for local development. Use test data. To stop this profile, run `npm.cmd run stop:data`. To use fewer resources, stop it and run `npm.cmd start`. Both modes share the PostgreSQL volume. Keep your .env and .local files private and retain them when upgrading. Redis restarts clear sessions and cart references. A customer can sign back in to retrieve confirmed tickets.

## Try the features

1. Select Mumbai cinema, open **Shows** and enter **Byond Orbt**. The expanded profile can find **Beyond Orbit**. Only shows already opened for the selected city, date and category appear. Changing a title in MongoDB updates the discovery result. The bundled 3D models, static hero artwork and supported event IDs remain versioned with the app.
2. Sign in and hold a seat. Keep the review screen open. Within the five-minute hold, sign in on a second browser profile and choose **My account → Resume hold**. Closing the review releases the seats. The latest hold can be resumed across devices. It cannot override a checkout, an expiry or a different customer's hold.
3. Use a signed-out profile to open **Staff**. Enter your local operator PIN from .local/client.env. Choose **Operator sign in → Sales report**. Filter by city to see the last 30 calendar days in India. The dashboard reads the local sales view, so it also works offline from Google Cloud.

![Misspelled title search](results/2.5/search.jpg)

## Sales exports

```powershell
npm.cmd run sales:export
```

This writes a full history snapshot to .local/analytics/sales.ndjson. Only settled PAID and REFUNDED events contribute. Each refund counts on its own settlement date. Daily net revenue can be negative. Amounts are integer paise. A rejected, duplicate, empty or malformed batch leaves the previous file intact. The local command reads payment.sales_daily using the payment role inside the database container. For a separately configured local PostgreSQL installation, use `node scripts/sales.mjs --native` with psql and the correct local database environment.

### Optional BigQuery connection

Choose a private dataset in your Google Cloud project, install and authenticate the Google Cloud CLI including bq, and grant only the access needed for the load job and destination table. Use an account authorized for the project and its billing. The commands below send aggregated demo sales to that project. Cloud storage and queries can incur charges. Replace the example values before running.

```powershell
$env:BQ_PROJECT = "your-project-id"
$env:BQ_DATASET = "venueverse"
npm.cmd run sales:publish
```

The command generates a new snapshot and runs a BigQuery batch load into **venueverse_daily_snapshots** using the [explicit schema](../analytics/schema.json). It appends a snapshot each time. Use [weekly-sales.sql](../analytics/weekly-sales.sql) with the chosen dataset as the default. The query selects only the latest timestamp and deduplicates identical rows before summing. Summing every snapshot together would overstate sales. Only one installation should write to this table. The CLI is meant for a local demo and limits export output to 64 MiB. For larger deployments switch to incremental partitioned loads and a managed pipeline.

No cloud account, service key, automatic upload or live billing connection ships with the project. A live load was not run.

## Operations and test coverage

- Use `docker compose -f compose.yaml -f compose.data.yaml ps -a` to check the services. The migrate and search-init jobs should exit successfully. Search and MongoDB are on an internal network with no published ports. App connections use scoped identities. Local transport inside this network is unencrypted. Configure TLS, secret management, production patching and independent service reviews before hosting.
- The catalogue seeds missing baseline documents on startup and refreshes its snapshot approximately every 30 seconds. Edit supported event documents in the **venueverse.events** collection. Use the **aliases** string array for additional search terms. If MongoDB drops out, the service retains the last valid snapshot. Elasticsearch failures leave literal search available. These fallbacks work after startup. The expanded Compose profile waits for healthy databases during startup. Use the lighter profile if either cannot start.
- Redis loss invalidates active logins. A stale reference cannot establish seat ownership. PostgreSQL remains the source for booking state, accounting, session revocation and the 30-day report. Paid orders survive discovery outages.
- The existing nightly backup covers PostgreSQL. The MongoDB volume persists across restarts, but custom document edits require their own private MongoDB backup. Elasticsearch can rebuild from MongoDB. A volume on the same laptop is not an off-device backup. Do not run Compose with the volume removal flag on data you need.
- On a disposable expanded stack, run `npm.cmd run test:data`. For browser checks run `npm.cmd ci`, `npx.cmd playwright install chromium --only-shell`, then `node --env-file=.local/client.env qa/data-browser.mjs`. These create test accounts and bookings. Leave a minute between login-heavy test batches from the same network address. The authentication quotas also apply to test clients.

## References

- [MongoDB Java driver upserts](https://www.mongodb.com/docs/drivers/java/sync/current/crud/update-documents/upsert/)
- [Elasticsearch multi-match search](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/query-dsl-multi-match-query.html)
- [Redis key expiration](https://redis.io/docs/latest/commands/set/)
- [BigQuery batch loading](https://docs.cloud.google.com/bigquery/docs/batch-loading-data)
