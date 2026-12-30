# VenueVerse 2.2

The existing VenueVerse booking project now has three real-world cricket ground studies. Cinema, concert stages and the local PostgreSQL booking workflow are included. All seat IDs, matches, prices and payments are for demonstration.

## See the 3D models first

Extract the release ZIP and open **VenueVerse-Stadiums.html** in Chrome, Edge or Brave with graphics acceleration enabled. This file runs offline without a server, Docker or an account. Switch between Mumbai, Delhi and Ahmedabad. Select a stand and click a mint seat to see its view, then drag to look around. **Export GLB** saves the active stadium for a 3D editor.

- **Mumbai** — Wankhede Stadium, with the open Gavaskar side and a partial canopy.
- **Delhi** — Arun Jaitley Stadium, with separate stands and a stepped pavilion.
- **Ahmedabad** — Narendra Modi Stadium, with a roof ring and two continuous tiers.

These are reference-based 3D approximations. Stand heights, railings and actual ticket positions need operator data for real-world use. See [references, controls and limitations](docs/STADIUMS.md).

![Wankhede overview](docs/results/2.2/Mumbai.jpg)

## Open the full app

Choose **Cricket** in the navigation, or open one of these paths after starting the app. The paths work on both the Docker and Vite versions.

| Ground | Path |
| --- | --- |
| Wankhede | /?stadium=Mumbai |
| Arun Jaitley | /?stadium=Delhi |
| Narendra Modi | /?stadium=Ahmedabad |

The release ZIP includes the offline HTML. From a source-only checkout run `npm.cmd ci` and `npm.cmd run tour` to generate it in `dist/tour`. You can also export the three models individually from that file. No additional asset pack or older project ZIP is required.

## Windows quick start

Use Node.js 24.7 or newer in the 24.x line, Docker Desktop running Linux containers with Compose v2 and a recent browser. Extract the ZIP first. In VS Code open the inner **venueverse** folder with package.json and compose.yaml. In a PowerShell terminal run the following.

```powershell
node -v
docker compose version
npm.cmd start
```

Open **https://localhost:8443/?stadium=Mumbai** after the seed prints seat counts. The gateway creates a self-signed localhost certificate on startup. A browser warning is expected on this local address. For real hosting configure trusted TLS. The first build downloads Docker images, Node packages and Java dependencies. No card details, cloud keys, paid provider or separate PostgreSQL install are needed. This stack is intended for local development on a 16 GB laptop. Start with the default profile.

**If you just want to see the lightweight demo**, use the original commands below. This starts the Vite and SQLite version with its original checkout at the printed localhost address. The separate database does not sync with the Java stack or the published site.

```powershell
npm.cmd ci
npm.cmd run dev
```

## Booking features carried over from 2.1

Open **Shows** to search the current city, date and category. Try “Golden” in Mumbai cinema. The list shows available seats without downloading each seat map. **My tickets** now has pages. The staff console previews seat changes while saving and reverts a rejected change.

The live booking stack now includes versioned seat caching, Argon2id staff verification, automated PostgreSQL dumps, tracing support and a tested replica failure path. See [the 32-item checklist](docs/HANDOFF-2.1.md) for coverage, measurements and limitations.

**Upgrading from 2.1** — Back up your demo database and keep the existing private configuration in the same working directory. With the 2.1 default stack running, copy the new project source into the checkout without replacing your local .env or .local files. Run `npm.cmd run upgrade` to rebuild the services. The database schema is unchanged. Keep your previous checkout as a fallback.

**Upgrading from 2.0** — Stop the old default stack with `npm.cmd stop` and keep its data volumes. Back up your existing demo database first. Copy your original private `.env` into the extracted folder before starting if you want to keep the same local Docker database. The setup imports previous PINs. The `venueverse` Compose project name is shared across both folders. A new ZIP does not reset a Docker database. External API clients should switch to the paginated `items` responses for shows and bookings.

## Try the two-buyer demo

1. Open the cinema home page at **https://localhost:8443/** in a regular window and a private window. Use the same city, title, cinema, date, and start time in both.
2. Select A7 in each. In the first window press **Continue**. The server creates the five-minute hold at this point. The second window should offer alternative seats. Select one explicitly to accept it.
3. On the first screen choose **Delay 12 seconds** and confirm. Reload while waiting. A confirmed ticket should return with its own QR per seat. The pending attempt survives reloads of the same tab.
4. Open **My tickets** for history, printing, reissue and cancellation. Cancelling a future unscanned booking more than 30 minutes before the show releases its seats and queues a simulated refund.
5. To see the late payment case, hold another seat and choose **Approve after expiry**. The availability changes after five minutes. Check the receipt under My tickets again to see the refund.
6. Switch to **Cricket** or **Concerts**. Choose an arena block to see its rows. In Concerts, try Arena, Halo and Festival. **GLB** saves the current stage model. See [the original controls](docs/ORIGINAL.md) for the 3D tour, camera, keyboard and recliner instructions.

![Two buyers selecting the same seat](docs/results/2.1/conflict.png)

## Staff demo

Use a separate browser profile for each staff member. Signing in rotates the session, so using the buyer's profile would end access to that guest's tickets. Guest sessions last 45 minutes. The first setup creates random demo PINs in `.local/client.env`. Keep this file and `.env` private.

| Profile | Steps |
| --- | --- |
| Operator | Select **Staff**, enter STAFF_PIN and use **Operator sign in**. Block or unblock an unheld seat, read the report or create a time with custom prices. A published layout is immutable. A show cancellation applies the refund-all policy. |
| Gate staff | Select the event and time first. Open **Staff**, enter GATE_PIN and select **Gate sign in**. Paste the code displayed under the buyer's QR or use a keyboard scanner. A second scan is rejected. This interface requires a server response. |
| Buyer | Each fresh browser profile gets an independent guest. Signed-in staff can return to a new guest. Use test data only. |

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
node qa/search.mjs
node --env-file=.local/client.env qa/operator.mjs
node qa/logout.mjs
mvn -f backend/pom.xml test
Get-Content qa/invariants.sql | docker compose exec -T db psql -U bootstrap -d venueverse
```

When changing seat layouts, regenerate the catalog using `node scripts/venue-data.mjs`. Commit the resulting venues.json with the layout changes. Existing show snapshots stay frozen. To stop and keep the database, run `npm.cmd stop`. Keep the generated .env and .local folder when reusing a database. For a subsequent default-stack upgrade, run `npm.cmd run upgrade` with the 2.1 services already running. See [recovery and monitoring](docs/OPERATIONS.md#backups-and-upgrades).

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
