# VenueVerse 2.1 · 29 December 2026

This is the full source release built on the existing 2.0 checkout at 4f7c4f8. Start with [README.md](README.md). The original cinema, cricket and concert layouts, stage exports, Three.js tours and lightweight SQLite demo are included. The new server features use the HTTPS Spring stack launched by `npm.cmd start`. All bookings, PINs, admissions and payments are demo data.

## Coverage of the 32 requests

| Item | Change or retained capability | Where to check |
| --- | --- | --- |
| 1. Redis | Versioned public maps with a deadline at the next active hold expiry or 20 seconds. PostgreSQL controls ownership. | Booking.state, resilience.log |
| 2. Debounce | 300 ms for typed queries, cancellation on changes and cleanup on close | ShowSearch.tsx, qa/search.mjs |
| 3. Lazy images | Off-screen artwork loads lazily and decodes asynchronously. The main banner remains eager. | Picker, Checkout and ShowSearch |
| 4. WebP | All five original images were already WebP. They are reused without another lossy conversion. The logo remains SVG. | public/art |
| 5. Pagination | Show and booking pages use bounded size, stable ordering and hasMore. External consumers need the updated response shape. | docs/openapi.json |
| 6. N+1 | One availability query per show page, grouped ticket codes, bulk ownership checks, live-session validation, expiry, cancellation, delivery lookup and acknowledgements | Booking, Gateway and Worker |
| 7. Brotli | The stack build precompresses JS and CSS. HTTPS negotiates br with Vary and identity fallback. | scripts/compress.mjs, qa/upgrade.mjs |
| 8. Skeletons | Show and ticket placeholders provide accessible loading status. | ShowSearch, Checkout |
| 9. Optimistic UI | A seat block or unblock is shown as saving and reverts if rejected. A sale still requires server confirmation. | qa/operator.mjs |
| 10. Layout stability | Artwork and QR dimensions, reserved result area and scroll gutter | src/live.css |
| 11. Responsive UI | Compact filters and controls with mobile-width checks | qa/search.mjs, qa/browser.mjs |
| 12. Empty states | Clear filters, retry after connection failure, step-free availability and first-ticket guidance | LiveTools, ShowSearch, Checkout |
| 13. Transitions | Seat, modal and result entry effects respect reduced motion. | src/live.css |
| 14. Argon2id | Random 16-byte salts, 19 MiB, two iterations, one lane for operator and scanner demo credentials. Buyers have guest sessions. | credentials.mjs, Staff.java |
| 15. Server secrets | Service keys and fixture secret stay outside the web assets. Local test PINs are readable only as operator fixtures outside source control. | scripts/setup.mjs, compose.yaml |
| 16. Roles | Buyer ownership, staff privileges and assigned-show scanner enforcement | Gateway and Booking |
| 17. SQL | Bound parameters, bounded pagination and fixed SQL statements for the new filters and mutations | Booking, qa/upgrade.mjs |
| 18. Quotas | Redis counters with atomic expiry limit session creation, reads, login and writes. | Gateway.throttle |
| 19. Cookies | Secure, HttpOnly, SameSite Strict host cookie, CSRF and origin checks, session replacement and socket revocation | qa/upgrade.mjs, qa/logout.mjs |
| 20. Horizontal scaling | Two booking JVMs with shared inventory and lock ordering in the scale configuration | compose.scale.yaml |
| 21. Queue | A worker processes durable charge, refund, notification and live-update jobs with batch acknowledgement and retry. | Worker, Producer |
| 22. Stateless app processes | Sessions, inventory, order state and job leases live outside the app processes. WebSockets reconnect. | docs/ARCHITECTURE.md |
| 23. Balancing | Per-service round robin and connection failover across booking replicas | Core.post |
| 24. Circuit breakers | Per-destination failure isolation with one recovery probe | CircuitTest and resilience.log |
| 25. Idempotency | Buyer-specific hold keys, checkout retry UUID and duplicate payment protection | qa/upgrade.mjs and TransactionsTest |
| 26. Backups | Startup and daily dumps, check before publishing, retention and a separate volume. Active session rows are excluded. | infra/backup.sh and qa/restore.sh |
| 27. Logs | JSON route, status, duration and request ID, with structured delivery warnings | Guard and Worker |
| 28. OpenTelemetry | HTTP propagation and optional OTLP export. Validated with a local receiver. | docs/OPERATIONS.md |
| 29. Timeouts | Bounded browser, JDBC and HTTP requests. Uncertain writes are left to reconciliation. | live.ts, Core and application.properties |
| 30. Integration tests | HTTP, PostgreSQL, Chromium, live updates, recovery, late payments and replica drills | qa and backend/src/test |
| 31. Rollbacks | `npm.cmd run upgrade` protects later default-stack image updates. It backs up first, tags prior images and restores them if probes fail. | scripts/rollout.mjs and qa/rollback.mjs |
| 32. p95 | Gateway histograms, five-minute Prometheus recording and alert rules and provisioned Grafana dashboard | infra/latency.yml, infra/dashboards |

## Measurements

[Current evidence](docs/results/2.1/) is separate from the [historical 2.0 notes](docs/HANDOFF-2.0.md). This run used native Linux processes, Node 24, OpenJDK 21, PostgreSQL 17, Redis 8, Chromium and two booking JVMs. The distribution targets Redis 7.4 in Compose. The short load profile used four virtual users for 20 seconds per run on loopback with an HTTPS gateway and synthetic activity. Setup and follow-up calls count toward attempts.

| Run | API calls | Seat read p95 | Hold p95 | Unexpected failures | Timeouts |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 95 | 243.28 ms | 612.79 ms | 0 | 0 |
| 2 | 111 | 71.03 ms | 133.64 ms | 0 | 0 |
| 3 | 105 | 158.19 ms | 164.03 ms | 0 | 0 |

All three runs met the short-profile thresholds. Small sample sizes and warm-up affect p95. These measurements precede the final bulk expiry and cancellation SQL change. The revised SQL has separate PostgreSQL tests including seat reclamation and duplicate cancellation. The 100-user, spike and soak profiles have no new measurements.

The stack build compressed 1,340,768 bytes of eligible assets to 360,657. HTTP tests decompressed an actual served bundle and compared it with the identity response. This measures the eligible static files only. A first smoke run exposed an idle upstream connection closing during a detail lookup. After changing keep-alive lifetimes and safe-read retry handling, the repeated checkout and contention tests passed.

## Verification boundaries

- 27 Node tests and 4 Java tests passed. The Java integration suite ran against a temporary native PostgreSQL database. The 20-buyer race produced a single winner.
- Native Chromium exercised two isolated buyers, reload, QR, refunds, search and staff rollback. A five-minute payment drill verified late refund handling during development. The final batch expiry logic also has a direct PostgreSQL test.
- A disposable restore matched the audited settlement and inventory totals and restored zero active sessions. Stopping a booking replica left the surviving replica able to hold and release a seat. Metrics recorded failed calls and circuit skips.
- Docker Compose 2.39.1 validated default and scale configurations. The Docker daemon, Windows desktop, Kafka, Prometheus and Grafana UIs were unavailable here. The rollback decision logic was tested with simulated commands. The workflow includes a real Docker drill for an isolated CI runner. Container health, actual timer rotation across days and external alert delivery still need operational verification.
- The app remains a local simulation with a self-signed certificate. Keep the local credentials, backups, database, logs and raw traces private. No cloud resources, GitHub pushes, public site updates or live payments were made.
