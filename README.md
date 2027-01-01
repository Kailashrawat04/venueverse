# VenueVerse 2.6

See [the security release notes](HANDOFF.md) and [hosted setup](docs/DEPLOYMENT.md). No cloud credentials are needed for the local demo.

**For all local data services**, use Node.js 24.7+ in the 24.x line, Docker Desktop with Linux containers and a terminal in this folder. For an existing installation, read the [upgrade steps](#upgrading-from-23-24-or-25) first.

```powershell
npm.cmd run start:data
```

Open [VenueVerse](https://localhost:8443) after startup. The local certificate is self-signed. Choose **Shows** and try “Byond Orbt” in Mumbai cinema. The expanded stack starts PostgreSQL, MongoDB, Redis and Elasticsearch. The BigQuery integration is opt-in. Use `npm.cmd run sales:export` for a private local report and `npm.cmd run stop:data` to stop the expanded stack.

See the [data setup, reports and troubleshooting guide](docs/DATA.md). The lighter `npm.cmd start` mode keeps PostgreSQL, Redis, account sign-in and sales reports, with bundled event details and literal search.

**Create an account in either mode.** At [VenueVerse](https://localhost:8443), choose **Sign in → Create account**. Use a test address and a unique 15–128 character passphrase. The profile icon opens the same menu on smaller screens. Open **My account → Security & devices** to verify your email and add a passkey. For local verification and password recovery codes, run `npm.cmd run inbox` in a second terminal. Local mode keeps messages inside the gateway container.

Browse venues freely. Sign in to hold a seat, buy a demo ticket or open **My tickets**. After signing in, you return to your selection. Prices and availability are checked again when you request the hold. **My account** lets you sign out or change your password. Password changes sign out all devices. See [account and database controls](docs/SECURITY.md).

![Sign in before a hold](docs/results/2.4/login.jpg)

## Offline 3D tour

Open **VenueVerse-Tour.html** from the extracted ZIP to try all nine venue setups. It works offline in a WebGL 2 browser, without Docker or a server. Use the tabs for Cinema, Concerts or Cricket, then select a city. The offline tour has no customer sign-in or server data. The offline tour and the full app share the same 3D viewer. The full app also includes checkout, booking history, staff tools and the other demo halls.

| City | Cinema | Concerts | Cricket |
| --- | --- | --- | --- |
| Mumbai | Liberty Cinema | NMACC Grand Theatre | Wankhede Stadium |
| Delhi | PVR Priya IMAX | Jawaharlal Nehru Stadium | Arun Jaitley Stadium |
| Ahmedabad | Science City IMAX | Narendra Modi Stadium in concert mode | Narendra Modi Stadium |

Select a chair directly in the cinema or choose a block and then a chair at a concert or cricket match. Drag to look around, compare other places using the back button and choose **Export GLB** to save the model. The three stage options are Arena, Halo and Festival. All ticket IDs, dates, shows, prices and holds are for demonstration. This release needs no earlier ZIP or extra 3D download.

![Liberty Cinema](docs/results/2.3/cinema-Mumbai.jpg)

![Delhi concert](docs/results/2.3/concert-Delhi-eye.jpg)

Read [the cinema and concert reference notes](docs/CINEMA-CONCERTS.md) and [the stadium notes](docs/STADIUMS.md) for sources and accuracy limits. The models are independent reconstructions with estimated geometry.

With the full app running, use the header tabs or open a direct link such as `/?cinema=Mumbai`, `/?concert=Delhi` or `/?stadium=Ahmedabad`. The same query options work on the standalone file. From a clean source checkout, `npm.cmd ci` and `npm.cmd run tour` rebuild the standalone file in `dist/tour`.

## Windows quick start for the lighter setup

Use Node.js 24.7 or newer in the 24.x line, Docker Desktop running Linux containers with Compose v2 and a recent browser. Extract the ZIP first. In VS Code open the inner **venueverse** folder with package.json and compose.yaml. In a PowerShell terminal run the following.

```powershell
node -v
docker compose version
npm.cmd start
```

Open **https://localhost:8443/?cinema=Mumbai** after the seed prints seat counts. The gateway creates a self-signed localhost certificate on startup. A browser warning is expected on this local address. For real hosting configure trusted TLS. The first build downloads Docker images, Node packages and Java dependencies. No card details, cloud keys, paid provider or separate PostgreSQL install are needed. This stack is intended for local development on a 16 GB laptop. Start with the default profile.

**If you just want to see the lightweight demo**, use the original commands below. This starts the Vite and SQLite version with its original checkout at the printed localhost address. This anonymous sandbox uses its own SQLite database and has no customer authentication. Keep it local and use test data.

```powershell
npm.cmd ci
npm.cmd run dev
```

## Booking features carried over from 2.1

Open **Shows** to search the current city, date and category. Try “Golden” in Mumbai cinema. The list shows available seats without downloading each seat map. **My tickets** now has pages. The staff console previews seat changes while saving and reverts a rejected change.

The live booking stack now includes versioned seat caching, Argon2id staff verification, automated PostgreSQL dumps, tracing support and a tested replica failure path. See [the 32-item checklist](docs/HANDOFF-2.1.md) for coverage, measurements and limitations.

## Upgrading from 2.3, 2.4 or 2.5

1. From the **old** checkout, follow the [backup steps](docs/OPERATIONS.md#backups-and-upgrades) and copy the dump to private storage. Keep the old checkout for recovery. Stop its stack with `npm.cmd stop` or `npm.cmd run stop:data` and keep the volumes.
2. Extract this release to a fresh folder. Copy your existing private `.env` and `.local/client.env` into the matching locations. Create the new `.local` folder if needed. Do not publish those files. Docker reuses the existing volume for the same Compose project on the same machine.
3. Run `npm.cmd run start:data` for the expanded services or `npm.cmd start` for the lighter stack. Setup adds the missing credentials. A one-time container applies the migration before services start. Run `docker compose logs migrate` to inspect any migration error. The app-only rollback command cannot reverse this schema transition.
4. After setup, back up the upgraded `.env` privately. The new `CONTACT_KEY` and `LOOKUP_KEY` are needed to recover encrypted email records. Sign in again to your 2.4 or 2.5 account or create a customer account if you used 2.3. The session change ends existing browser sessions. Bookings tied to your existing account stay available after sign-in. Older anonymous 2.3 orders remain in the database without a verified account owner. They are never assigned to a new customer. Existing held seats expire normally. Use a separate restored copy and the old checkout if you need the previous release.

## Try the two-buyer demo

1. Open the cinema home page at **https://localhost:8443/** in a regular window and a private window. Create two separate test accounts. Use the same city, title, cinema, date, and start time in both.
2. Select A7 in each. In the first window press **Continue**. The server creates the five-minute hold at this point. The second window should offer alternative seats. Select one explicitly to accept it.
3. On the first screen choose **Delay 12 seconds** and confirm. Reload while waiting. A confirmed ticket should return with its own QR per seat. The pending attempt survives reloads of the same tab.
4. Open **My tickets** for history, printing, reissue and cancellation. Cancelling a future unscanned booking more than 30 minutes before the show releases its seats and queues a simulated refund.
5. To see the late payment case, hold another seat and choose **Approve after expiry**. The availability changes after five minutes. Check the receipt under My tickets again to see the refund.
6. Switch to **Cricket** or **Concerts**. Choose an arena block to see its rows. In Concerts, try Arena, Halo and Festival. **GLB** saves the current stage model. See [the original controls](docs/ORIGINAL.md) for the 3D tour, camera, keyboard and recliner instructions.

![Two buyers selecting the same seat](docs/results/2.1/conflict.png)

## Staff demo

Use a separate browser profile for each staff member. Staff entry is available to signed-out visitors. Sign out of your customer account first if you share a device. Sessions last 45 minutes. The first setup creates random demo PINs in `.local/client.env`. Keep this file and `.env` private.

| Profile | Steps |
| --- | --- |
| Operator | Select **Staff**, enter STAFF_PIN and use **Operator sign in**. Block or unblock an unheld seat, read the report or create a time with custom prices. A published layout is immutable. A show cancellation applies the refund-all policy. |
| Gate staff | Select the event and time first. Open **Staff**, enter GATE_PIN and select **Gate sign in**. Paste the code displayed under the buyer's QR or use a keyboard scanner. A second scan is rejected. This interface requires a server response. |
| Buyer | Choose **Sign in → Create account** from a guest session. Reopen your tickets by signing in with the same account. |

## Development and verification

Run from the same folder with the local stack up. The smoke test creates real rows in the disposable local database and consumes a test admission. Use a fresh demo for reproducible results.

```powershell
npm.cmd run smoke
npm.cmd run integration
npm.cmd run seed
npm.cmd run expiry
docker compose ps
docker compose logs --tail 80 gateway booking payment worker
```

For source checks and Playwright, install the locked packages first. Maven tests need a Java 21 JDK, Maven 3.9 and a running Docker engine for Testcontainers unless a separate disposable PostgreSQL test database is provided. The local launch via Docker builds Java inside the images.

```powershell
npm.cmd ci
npm.cmd run check
npm.cmd test
npm.cmd run stack
npx.cmd playwright install chromium --only-shell
npm.cmd run e2e
npm.cmd run test:auth
Get-Content qa/isolation.sql | docker compose exec -T db psql -X -U bootstrap -d venueverse
node qa/search.mjs
node --env-file=.local/client.env qa/operator.mjs
node qa/logout.mjs
mvn -f backend/pom.xml test
Get-Content qa/invariants.sql | docker compose exec -T db psql -U bootstrap -d venueverse
```

When changing seat layouts, regenerate the catalog using `node scripts/venue-data.mjs`. Commit the resulting venues.json with the layout changes. Existing show snapshots stay frozen. To stop and keep the database, run `npm.cmd stop`. Keep the generated .env and .local folder when reusing a database. Use `npm.cmd run upgrade` only for subsequent app-only changes with the same database schema and Compose configuration. See [recovery and monitoring](docs/OPERATIONS.md#backups-and-upgrades).

**Reset only a disposable demo** with the following command. This deletes the PostgreSQL data, the local backup volume and all local reservations. Back up anything needed first.

```powershell
docker compose -f compose.yaml -f compose.scale.yaml down --volumes --remove-orphans
npm.cmd start
```

## More detail

- [Test evidence, limits and next steps](HANDOFF.md)
- [Architecture, workflows and data model](docs/ARCHITECTURE.md)
- [Security, operations and failure drills](docs/OPERATIONS.md)
- [API contract](docs/openapi.json) and [event envelope](docs/event.schema.json)
- [Concert stage](docs/results/2.1/concert.png) and [mobile layout](docs/results/2.1/mobile.png)

This ZIP is for a local demo. Preserve your original checkout and review changes on a new branch before merging. No hosted app settings or GitHub repository settings were changed.
