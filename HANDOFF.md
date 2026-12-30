# VenueVerse 2.2 · 30 December 2026

This release continues the existing VenueVerse 2.1 codebase. All three cricket models use the same inventory and booking interfaces used by the rest of the app. The cinema and concert experiences stay available from the main navigation. For the previous release's 32-item engineering checklist, see [2.1 handoff](docs/HANDOFF-2.1.md).

## Opening the project

- The extracted release includes **VenueVerse-Stadiums.html**. Double-click it for a local tour with a five-minute demo hold. Choose a city, a section and a mint seat. A hold here is local to the page.
- The full booking project starts with the commands in [README](README.md). Choose Cricket or open the query path for the city. The existing entry point still opens the cinema. Other cities retain the original general cricket view.
- The ground models are generated from editable Three.js code. No extra pack is required. **Export GLB** saves an individual stadium, and the optional VenueVerse-Stadium-Models.zip contains ready-made exports for compatible 3D editors.
- Read [the model notes](docs/STADIUMS.md) for sources, assumptions, controls and model coordinates. All seat IDs, venue dimensions beyond the published references, prices and availability are illustrative. No official venue survey or ticketing feed was available.

## Visual checks

| Ground | Overview | Seat view |
| --- | --- | --- |
| Wankhede Stadium | [Mumbai](docs/results/2.2/Mumbai.jpg) | [Lower tier](docs/results/2.2/Mumbai-eye.jpg) |
| Arun Jaitley Stadium | [Delhi](docs/results/2.2/Delhi.jpg) | [Lower tier](docs/results/2.2/Delhi-eye.jpg) |
| Narendra Modi Stadium | [Ahmedabad](docs/results/2.2/Ahmedabad.jpg) | [Upper tier](docs/results/2.2/Ahmedabad-eye.jpg) |

Also see [the chair picker](docs/results/2.2/Mumbai-block.jpg) and [390 px mobile view](docs/results/2.2/mobile.jpg). These are browser captures.

## Verification

The [test evidence](docs/results/2.2/) includes the Node tests and Java tests, the three-city booking API checks, Chromium navigation, camera controls, WebGL fallback and independent GLB import checks. Tests use local data. They do not verify real stadium locations, seat numbers, obstructions or ticket prices.

To repeat the local checks after installing the project dependencies, use the following commands.

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run stack
npm.cmd run tour
npx.cmd playwright install chromium
npm.cmd run stadiums
node qa/stadium-controls.mjs
node qa/stadium-models.mjs
```

The last three commands run on the offline build. The import test uses the files saved by the stadium browser test. The following checks require a running, disposable local booking stack with seats available. They create and release test holds.

```powershell
node qa/grounds-api.mjs
node qa/stadium-booking.mjs
```

For this release, the Java services, two booking replicas, PostgreSQL, Redis and HTTPS gateway ran as native processes. Both Docker Compose configurations passed validation. The test environment lacked a Docker daemon, so container startup and external hosting were not tested. The prior release's performance measurements remain historical. No production deployment, GitHub push or payment processing was performed.
