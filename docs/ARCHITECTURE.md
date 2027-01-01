# Who owns the booking?

The [2.5 data guide](DATA.md) describes the optional MongoDB catalogue, Elasticsearch index, Redis session and cart keys, and daily BigQuery snapshots.

The existing JavaScript renderer supplies the camera geometry. React uses TypeScript for the live transport, suggested seats and staff interface. scripts/venue-data.mjs exports the original IDs, bands, paise and demo accessibility flags from the same layout definitions. The server looks up prices in that inventory. A buyer cannot set a price.

## Process boundaries

```mermaid
flowchart TD
  A[React and 3D views] --> B[HTTPS gateway]
  B --> C[Catalog]
  B --> D[Booking replicas]
  C -->|Freeze inventory| D
  D --> E[(Booking schema)]
  D -->|Versioned maps| I
  F[Events worker] -->|Lease and acknowledge| D
  F -->|Intent or refund| G[Payment simulator]
  G --> H[(Payment schema)]
  F -->|Show versions| I[Redis]
  I --> B
  F -. Optional .-> J[Kafka]
```

The migration job applies schema changes as a separate database administrator. Five non-login owners retain table ownership. Runtime roles have restricted data privileges. See [database permissions](SECURITY.md).

The Java build produces one JAR. UNIT selects a separate Spring process and schema. This keeps dependencies consistent across five deployable images. In the small profile they share one PostgreSQL server. Each login owns only its schema. Schema startup scripts are repeatable initial DDL, not an automated upgrade system. Start the first booking process before scaling. Gateway sessions and the two replicas share durable state. Redis holds admission passes, quotas, show version hints and short-lived public inventory. The UI refetches snapshots after a version message or reconnect and polls every seven seconds while the map is active.

| Unit | Owns | Reason for separating it |
| --- | --- | --- |
| Gateway | Customer accounts, Argon2id, session cookie, CSRF, quotas, trace IDs, role changes, WebSocket | Keeps external traffic away from service ports. |
| Catalog | Allowed venue schedule, snapshots and pricing by show | The first valid request materializes the inventory. Only prepared shows appear in the active list. |
| Booking | Inventory, orders, QR codes, scans, inbox, outbox | One database transaction decides ownership for a group. |
| Payment | Simulated attempts, Stripe-format receipts, refunds | Retries can run without locking a seat or collecting card details. |
| Worker | Delivery IDs, notification sink, optional Kafka mirror | Reads leased events over internal HTTP so services retain control of their own tables. |

## Core records

```mermaid
erDiagram
 SHOW ||--o{ INVENTORY : contains
 SHOW ||--o{ ORDERS : receives
 ORDERS o|--|{ INVENTORY : claims
 ORDERS ||--o{ TICKETS : issues
 INVENTORY ||--o{ TICKETS : retains
 ORDERS ||--o| ATTEMPTS : references
 ATTEMPTS ||--o{ RECEIPTS : verifies
 ATTEMPTS ||--o| REFUNDS : reverses
```

The payment reference is the booking ID. It is a logical cross-service relationship. A Seat is unique by (show_id, seat). A partial unique index on active tickets enforces one admission right per show-seat. Historical cancelled rows remain. When an expired order is cleaned up, only rows still pointing to that order are cleared.

## Successful transaction

```mermaid
sequenceDiagram
 participant U as Browser
 participant B as Booking
 participant D as PostgreSQL
 participant W as Worker
 participant P as Payment
 U->>B: Hold A7 via gateway
 B->>D: Lock inventory in seat order
 B->>D: Check database clock, commit hold and event
 B-->>U: Quote and expiry
 U->>B: Checkout with retry key
 B->>D: Save attempt and charge event
 B-->>U: 202 pending
 W->>P: Deliver committed charge
 P->>P: Verify fixture and deduplicate
 W->>B: Deliver paid outcome
 B->>D: Lock and check owner, issue tickets
 U->>B: Retrieve same booking after reload
 B-->>U: One active QR per seat
```

The actor and retry key are unique together. The checkout also checks the exact hold ID, accepted amount, currency and simulator mode. Changed inputs return a conflict. The original order remains the durable attempt. The browser may see a newer state on replay. Duplicate provider IDs are discarded. A second business-level outcome is guarded by the current payment and booking states. Staff admission uses one conditional update on the code, assigned event, revocation and usage timestamp.

## Expiry and recovery

```mermaid
sequenceDiagram
 participant A as Buyer A
 participant B as Buyer B
 participant R as Booking
 participant P as Payment
 A->>R: Hold and start slow checkout
 B->>R: Request after expiry
 R-->>B: New hold
 P-->>R: Former buyer paid late
 R->>R: Preserve new owner and queue one refund
 R->>P: Refund by original order reference
 P-->>R: Refund result
 R-->>A: Refunded receipt
```

An outbox lease lasts 15 seconds. Delivery IDs are recorded after the destination accepts the operation. A crash before acknowledgement can cause a duplicate delivery. The destination must accept repeat deliveries safely. Backoff caps at 120 seconds and leasing stops after 12 tries. Inspect failed events before any manual replay. The worker sends monotonically increasing public versions to Redis. Kafka mirrors show metadata in scale mode. This is not a full ordered Kafka replay system.

## Capacity and interview notes

A cache update cannot guarantee ownership if two clients both read the same old version. The lock, database clock, atomic group operation and active-sale index determine the outcome. Examine qa/invariants.sql and docs/results/two-replicas.log together.

For late payment inspect Payment.callback, Booking.outcome, Booking.refund and the unique reference in payment.refunds. Compare the expiry run and JUnit replay checks. Matching references and ownership checks prevent a former buyer's result from reclaiming a newly held seat.

The short load sample showed a slower end-to-end read path than the measured inventory lock operation. The next step is to measure gateway, JSON processing and SQL execution separately under a stable CPU allocation. A full inventory response is especially large for cricket. A conditional snapshot endpoint keyed by show version and next expiry could reduce work. The current measurements do not isolate one bottleneck. Adding replicas will not repair incorrect transaction logic.


## 2.1 read and delivery paths

The booking service checks the show version, current database clock and start time before using a cached map. The Redis key includes the full show and its version. A miss aggregates inventory and the earliest active expiry in a single statement. The stored deadline prevents a slow fill from extending a hold. Entries live at most 20 seconds. No identity, receipt, ticket code or session data is cached with the map. A Redis cache failure falls back to PostgreSQL inside booking. If gateway quotas or admission cannot run, the gateway fails closed.

The upcoming show list joins inventory and orders to calculate availability. The current buyer’s page of orders is joined to grouped ticket codes. Each endpoint returns items, page, size and hasMore. Pages start at one, size defaults to 20 and is capped at 50. The search matches titles and literal parts of show IDs, including times. Filters apply before pagination. The active WebSocket set uses bulk session validation and a Redis multi-get per tick.

For a hold, an optional UUID in Idempotency-Key is scoped by the buyer. Reusing it with the same sorted seat selection returns the existing order state. A different selection returns HTTP 409. The browser retains the key during an uncertain retry. Checkout separately persists its retry UUID through a reload. Only the booking transaction commits inventory. The operator preview and browser seat choices are reversible.

Bulk show cancellation queues individual refunds in one SQL statement. Expiry batches take row locks with skip locked, clear inventory only if the old reference still owns it and publish one version per affected show. Each consumer batch checks delivered IDs together. Batches acknowledge up to 32 results at once. A worker restart can replay a leased event, so the downstream ledger still deduplicates by reference.

Each calling process rotates through its configured replicas per destination. Three consecutive failures isolate a replica for 10 seconds. A single test request can reopen traffic. Read operations can retry within a shared six-second deadline. Writes only fail over automatically on connection establishment failure. The browser timeout is 10 seconds, the connection timeout is two seconds and the JDBC query timeout is five seconds. Sockets, rate-independent local circuit state and connection pools are transient. Sessions, checkout attempts, jobs and ticket ownership survive replacement of an app process.
