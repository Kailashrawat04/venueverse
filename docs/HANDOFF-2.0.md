# Archive of VenueVerse 2.0 · 27 December 2026

This historical record describes the earlier release. See [the 2.1 handoff](../HANDOFF.md) for current results.

## Resume here

Application revision **26c6b11**, based on Kailashrawat04/venueverse **ca512f9**. The original tracked app files matched the private Site source **9b38e60** after excluding hosting metadata. This release is a standalone local upgrade. It does not change the live Site, audience or GitHub branch. A separate commit adds this note and verification results.

Use `npm.cmd start` from the directory containing compose.yaml after Docker Desktop and Node 24 are available. Read README.md for the Windows flow and the reset boundary. The old `npm.cmd run dev` starts the SQLite demo only. Preserve .env if retaining local Docker data. Never commit .env, .local, database volumes or private certificates.

## Review and status

| Area | Status | What to inspect |
| --- | --- | --- |
| Existing venue app | Implemented | React, original 3D tours and 2D maps, original assets and stage GLB export, TypeScript live client and staff tools. The renderer remains JavaScript. |
| Booking | Implemented locally | One PostgreSQL database, five role schemas, ordered inventory locks, expiry, server pricing, saved retry ID, event leases, unique active tickets and conditional scans. |
| Buyer | Implemented locally | Guest session, explicit alternatives, step-free demo flags, live show versions, polling, stored pending attempt, QR per seat, reissue, receipts, refund history and cancellation. |
| Operator and scanner | Local fixtures | PIN entry, assigned show, paste/keyboard scanner, immutable schedules, price bands, blocks, full-show cancellation and totals. No camera scanner. |
| Payment and delivery | Simulated | Stripe Java verification over generated offline fixtures, no card data. Pending, decline, success and late success. Refund ledger and simulated notification sink. |
| Security | Partial | Cookie, CSRF, origin check, actor/role checks, quotas, Redis admission, audit records and local model quarantine. The GLB checker is a separate operator command. No online media upload or promotion. |
| Packaging | Configured | Dockerfiles, Compose, scale overlay, pinned base image digests, package-lock, Maven parent and CI workflow. Maven has no separate resolved transitive dependency lock. |
| Monitoring | Partial | Health endpoints, Micrometer, Prometheus metrics, trace references and scale service configuration. No end-to-end OpenTelemetry, alert delivery or validated dashboards. |

## Reproducible evidence

The local test host was the isolated Linux x86-64 workspace running Debian 13, Node 24.24, OpenJDK 21, Maven 3.9.9, PostgreSQL 17.12, Redis 8.0.2 and k6 1.1.0. The Compose file targets Redis 7.4. Native services were started on loopback with the HTTPS gateway on 18443, PostgreSQL on 55432 and two booking processes on 18081 and 18085. In Compose the HTTPS gateway uses 8443. Measurements use synthetic customers and money. This machine and its CPU allocation differ from a Windows laptop.

| Command from the project root | Expected and observed | File under docs/results |
| --- | --- | --- |
| npm run check | All 4,032 seat IDs, bands and prices agree. TypeScript passes. | release.log |
| npm test | 19 passing including geometry, original booking and model intake fixtures | node.log |
| mvn -f backend/pom.xml test | Two JUnit tests passed against a fresh native PostgreSQL. One tests the synchronized 20-buyer race. One submits 20 signed duplicates, an out-of-order receipt and a tampered body. | junit.log |
| npm run smoke | One hold, 19 conflicts, no partial allocation, independent second show, no unauthorized access, one valid scan, decline and refund | single.log, two-replicas.log |
| npm run expiry | Actual five-minute wait, new holder preserved, late refund | expiry.log |
| npm run e2e | Two isolated Chromium contexts, A7 suggestions, reload during hold and payment, QR, refund, cricket, concert and narrow screen | browser.log and four PNG files |
| node qa/logout.mjs | Revoked live feed closed with status 1008 | logout.log |
| node qa/drill.mjs then npm run smoke | With one replica stopped, hold and release succeeded, then the smoke assertions passed | failover.log, degraded-smoke.log |
| sh qa/restore.sh | Logical backup restored into a second database in seven seconds with equal audited totals. The snapshot was taken without concurrent writes. | restore.log |
| docker compose config -q | Both Compose files parsed with Compose 2.39.1. No Docker daemon was available. | release.log |

The default JUnit path creates a Testcontainers database. The run here used the alternate environment settings VV_TEST_JDBC, VV_TEST_USER and VV_TEST_PASSWORD for isolated loopback PostgreSQL. The tests create and drop uniquely named test schemas. Do not use a live database.

## Performance results

Three short k6 repetitions used four virtual users for 20 seconds each, with setup, polling and cleanup included in request counts. The local command was `LOCAL=1 K6_NO_USAGE_REPORT=true k6 run --summary-export=reports/k6-1.json qa/load.js`. Use qa/scale.ps1 on the Docker scale profile. The SQL assertions are in qa/invariants.sql.

| Run | Successful / attempted | Timeouts | Read p50 / p95 / p99, ms | Hold p50 / p95 / p99, ms |
| --- | --- | --- | --- | --- |
| 1 | 65 / 65 | 0 | 294.9 / 883.4 / 1465.6 | 388.0 / 791.6 / 808.3 |
| 2 | 85 / 85 | 0 | 178.9 / 367.7 / 485.2 | 298.1 / 411.4 / 427.9 |
| 3 | 95 / 95 | 0 | 113.5 / 340.7 / 355.9 | 233.0 / 403.2 / 433.8 |

Inspect k6-1 through k6-3 in JSON and log form, sql-1 through sql-3 and locks-end.log. All three samples missed the 300 ms read p95 goal. The first missed 750 ms for holds. No unexpected request errors, duplicate sales or missing refunds were observed in these three runs. Final sampled maximum lock operation times were about 29 and 34 ms with zero pending booking events. These measurements cannot establish large-sale capacity. An earlier attempt during an in-place rebuild was invalidated by a class-loading error. All three recorded samples used a fixed JAR copy.

## Next failing check and remaining milestones

1. Reproduce the p95 read failure with the short test. Measure gateway time, PostgreSQL execution and JSON serialization independently. Repeat on a quiet host and keep the unoptimized numbers for comparison. Verify expiry before adding response caching.
2. Start the default and scale configurations on a Docker engine. Verify startup, Windows PowerShell, Testcontainers, container limits, monitoring, Kafka replay and graceful shutdown. Run the 100-user normal, 500-user spike and 50-user soak profiles three times each, then the optional 1,000-buyer race on suitable hardware. Those tests have no passing result here.
3. Before any public pilot add OAuth/OIDC with PKCE and MFA for staff, revocable accounts, tenant isolation, independent permissions, key management, encrypted internal transport and storage, external audit retention, real queueing, tested provider reconciliation and a hardened media service. The current PIN, scanner and payment fixtures are local only.
4. Run CI and review security evidence. Antivirus, dependency and image scans, signature verification, hosted backup recovery, broker outage, full database failure and mid-transaction kill drills remain unverified. No production or malware-free guarantee is made.
