# Local operations, security and remaining risks

## Access rules

Visitors can browse as guests. Customers use a local email and password for bookings. Staff and scanners have separate generated PINs in .local/client.env. Only the gateway receives their salted Argon2id verifiers. Use separate browser profiles. See [the 2.4 security model](SECURITY.md) for account controls, migration and limits. Keep configuration, backup archives and staff fixtures private.

| Capability | Buyer | Operator | Scanner |
| --- | --- | --- | --- |
| View availability | Yes | Yes | Yes |
| Hold, release, checkout | Own | No | No |
| Reissue or cancel | Own, subject to policy | Whole-show refund plan only | No |
| Publish a local schedule, block a seat, read totals | No | Yes | No |
| Admit a valid ticket once | No | No | Assigned show only |

## Threat model

| Asset and boundary | Owner | Control | Check and residual risk |
| --- | --- | --- | --- |
| Session at the browser | Gateway | Secure HttpOnly SameSite cookie, exact origin, CSRF, short admission, role rotation | Smoke rejects bad tokens and cross-user actions. Session revocation closes the socket. PIN staff and a single tenant remain local fixtures. |
| Inventory across replicas | Booking | Ordered locks, actor advisory lock, database time, unique seat and active ticket keys, retries | Synchronized race, overlapping group and expiry. A wider fault campaign is outstanding. |
| Settlement between services | Payment | Stripe SDK signature verification over fixture bytes, amount, reference, currency and owner checks, unique receipt IDs | JUnit replays a success 20 times, reverses event order and changes the raw body. No live processor, key or external reconciliation. |
| Gate entry | Booking | Opaque per-seat ID, event restriction and an atomic update | Concurrent duplicates yield only one admission. Printed codes are bearer tokens. No offline acceptance. |
| Privileged actions | Gateway and booking | Role checks, individual audit tables, actor and trace references | Basic operator test. External append-only logs, MFA, separate approvers and retention controls remain open. |
| Excess traffic | Gateway | Redis counters and admission pass, maximum eight held seats per buyer, 64 KiB request cap | Local rejection tests only. An edge firewall, real waiting room and distributed abuse controls are outstanding. |
| Imported model | Operator | Local GLB intake outside the webroot, file limits and ClamAV process | Harmless fixtures exercise the verdict routing. Real scanner and definitions were unavailable. No web upload route or automatic publication exists. |
| Code and dependency supply chain | Maintainer | Lockfile, versioned Maven parent, pinned Docker image digests and CI checks | Review workflow before enabling. No CI build, artifact signing or antivirus certification occurred here. |
| Shared data host | Operator | Separate schemas, named roles, protected metrics, no direct database ports | A shared PostgreSQL instance and service credentials remain a single failure boundary. Internal requests are plain HTTP in the private Docker network. |

## Operational checks

```powershell
docker compose ps
docker compose stats --no-stream
docker compose logs --tail 80 worker
Get-Content qa/invariants.sql | docker compose exec -T db psql -U bootstrap -d venueverse
```

Inspect pending events in each service's outbox. A due event with 12 attempts needs operator investigation. Use the trace ID and reference to check payment, inventory, receipt and scan history. Never manually create a second payment or assume a timeout was a decline. Reconcile before making any change. Verify sales, used codes, refunds and outstanding events after recovery.

```sql
select kind, trace, tries, now()-created as age
from booking.outbox where not sent order by created limit 25;
select kind, trace, tries, now()-created as age
from payment.outbox where not sent order by created limit 25;
```

If a component fails, pause affected writes, preserve sanitized evidence and restore the last known-good build. Isolate suspect workloads and rotate exposed credentials. Record the observed issue, trace, time window, responsible owner and repeatable regression. Increasing log verbosity must not expose cookies, payment details or codes.

| Drill | Expected behavior | Evidence |
| --- | --- | --- |
| Stop one booking replica | New connection attempts can fall back to a healthy replica. A timed-out in-flight request must be reconciled. | Tested after shutdown. A mid-commit kill remains open. |
| Redis or live stream interruption | A browser refreshes inventory periodically. Missing Redis blocks admission and protected changes. Recovery may require session renewal. | Admission failure paths exist. Full outage drill pending. |
| Test payment delay | Pending checkout is recoverable. After expiry an eventual success must take the refund path. | Browser reload and five-minute expiry checks. |
| Lost broker or worker | Keep durable events until acknowledgement. Inspect backlog before replay. | Recovery design only for Kafka. The local worker uses database leases. |
| Lost database | Stop writes. Restore a single healthy writer and verify booking, payment and ticket counts before accepting traffic. | Isolated logical restore tested locally. No failover trial. |

## Larger profiles

The default stack exposes only localhost port 8443. The scale overlay adds booking2, a Kafka metadata mirror, Prometheus, Grafana on localhost port 3000 and an optional k6 runner. Use this only with disposable data and spare capacity. The default scale script selects synthetic shows. It logs results locally and returns a failure if thresholds fail. Normal aims at 100 users for 10 minutes. Spike reaches 500 for 60 seconds. Soak holds 50 for 30 minutes. The short run uses four for 20 seconds.

```powershell
node scripts/setup.mjs
docker compose -f compose.yaml -f compose.scale.yaml up -d --build --wait --wait-timeout 420
.\\qa\\scale.ps1 -Profile short
.\\qa\\scale.ps1 -Profile normal
.\\qa\\scale.ps1 -Profile spike
.\\qa\\scale.ps1 -Profile soak
docker compose -f compose.yaml -f compose.scale.yaml down
```

For the optional larger race use admitted synthetic sessions, explicitly check your capacity and adjust the isolated gateway's network limits. Do not point the load generator at a real site. Normal, spike and soak use approximate action probabilities of 80% read, 15% hold and release, and 5% checkout. Setup, polling and cleanup add requests. The configured thresholds are p95 reads below 300 ms, holds below 750 ms and unexpected failures below 1%. A database invariant failure invalidates a run regardless of latency.

## Media and release policy

For local intake, run `node scripts/media.mjs sample.glb` on an approved plain, image-free static model. This conservative subset intentionally excludes the textured GLBs exported by the viewer. Quarantine is under .local. A zero scanner exit moves a file to manual review. Errors stay quarantined. A positive verdict or disallowed structure is rejected. The intake only performs preliminary validation. Do not execute or host files from any of these folders.

CI is configured to type-check, run tests, inspect dependencies and secrets, build images, generate SBOMs and invoke antivirus and image checks. Treat missing signatures, unknown scanner status, integrity failures and critical findings as release blockers. scripts/verify-promotion.sh requires a trusted public key, a digest and signed evidence. It performs checks only. No deployment job or external signing credentials are included. Lower-risk exceptions should carry an owner and expiry. Record tool and database versions on the release runner.

## Hosted design still to implement

Use managed PostgreSQL with failover across zones, private service networking, distinct service identities and encrypted transport. Put verified DNS, trusted HTTPS, limits and a firewall at the edge. Store secrets in a managed vault. Move logs to an access-controlled sink. Use encrypted backups, continuous WAL archiving and a separate recovery account. Test restore into isolation, record the last recovered commit and verify the ledger before returning traffic. The hosted targets of five minutes of data loss and one hour to recover are unproven. Budget separately for domains, traffic, database, storage, telemetry, identity and backups. No paid service has been provisioned.


## Backups and upgrades

The default backup service runs on startup after gateway health passes, then every 24 hours. It writes a PostgreSQL custom archive into the separate backups volume, checks its table of contents, renames the completed file and removes old archives after seven full days. Active gateway session rows are excluded. Failures retry after five minutes. The health check looks for a success in the last 25 hours. The backup process uses the read-only vv_backup account. The archive contains emails, password hashes and ticket codes. Restrict access to the Docker daemon and use encrypted private storage for backups.

From the root in PowerShell, create an extra dump and copy the archives to a private directory outside the project.

```powershell
docker compose exec -T backup sh /backup.sh once
docker compose exec -T backup ls -lh /var/lib/postgresql/data
New-Item -ItemType Directory -Force ../private-vv-backups
docker compose cp backup:/var/lib/postgresql/data/. ../private-vv-backups
```

Use an isolated PostgreSQL 17 database with the same runtime and owner roles for recovery. Restore with pg_restore --exit-on-error. As the database administrator, run infra/migrate.sql with psql -X -f and the private BACKUP_PASSWORD environment variable to recreate the empty sessions table and reapply privileges. Run qa/isolation.sql and qa/invariants.sql before making any traffic changes. The script qa/restore.sh performs a disposable drill against a loopback test cluster. Stop writers before comparing source and restored totals. Restoring does not reauthenticate buyers. A local volume cannot protect against disk loss.

For application-only updates to a running 2.5 default stack with unchanged migrations and Compose settings, use `npm.cmd run upgrade`. It checks the current API, takes a backup, tags all five running app images and builds the new ones. On a failed startup or API probe it restores those image tags, recreates the services and probes again. A failed build preserves running containers. A failed rollback reports the saved tag suffix. Keep backward-compatible schema changes and unchanged Compose settings for this workflow. There can be downtime. Automatic rollback covers app images only. It leaves database rows, migrations, Redis, backup files, configurations and the checkout untouched. Restore the earlier source revision before the next rebuild if the new release fails. Plain `npm.cmd start` is for initial startup. The scale profile requires its own coordinated release.

## Metrics and trace export

With the scale overlay running, open Grafana at [http://localhost:3000](http://localhost:3000). The username is admin. The generated GRAFANA_ADMIN value is in `.local/client.env`. Open **VenueVerse · API health**. Prometheus scrapes the authenticated gateway and internal app endpoints every 10 seconds. The dashboard uses a five-minute histogram p95 by route. Alerts track sustained seat-map latency above 300 ms, hold latency above 750 ms and gateway scrape failure. External alert routing is unconfigured. Local self-signed gateway certificate validation is disabled only in the internal demo scrape and loopback QA.

Spring emits structured JSON logs. Match X-Trace-Id to request_id. The gateway logs a fixed route label, status and duration. Avoid publishing logs, raw traces and internal headers. HTTP client spans carry W3C context between services. Asynchronous jobs carry the originating request reference for correlation. External export is off by default. To send spans to an authorized private OTLP/HTTP receiver, set EXPORT_TRACES=true, OTEL_EXPORTER_OTLP_TRACES_ENDPOINT to its container-reachable /v1/traces endpoint, and TRACE_SAMPLE to a fraction from 0 to 1 before starting Compose. The default sampling fraction is 0.1. No collector is bundled.
