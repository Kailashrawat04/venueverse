# VenueVerse 2.3 · 30 December 2026

The main app and the standalone **VenueVerse-Tour.html** now include Cinema, Concerts and Cricket for Mumbai, Delhi and Ahmedabad. The project runs independently of the optional GLBs.

![Six added venue setups](results/2.3/preview.jpg)

## What changed

- The first cinema screen in each supported city now opens the location-specific auditorium. Other cinemas remain available in the screen picker. Select a chair or a numbered seat to view the projected screen. The measured distances displayed in the viewer are calculated from the model.
- Concerts have 22 selectable sections, seat-level views and three switchable stages. Use Stage studio in the full app for the separate stage builder. The stage choice affects the preview. Holds still use the selected date, show, city, time and existing seat ID.
- The viewer uses WebGL 2 with a map and a seat list for browsers without WebGL. It honours reduced motion and supports mouse, touch and keyboard controls. Use the full stack for shared booking state. The offline hold lasts five minutes in the current page.
- The viewer, artwork and geometry are included locally. Open the [reference notes](CINEMA-CONCERTS.md) and [cricket notes](STADIUMS.md) for the assumptions and original sources. A seat view is an approximation. This software does not sell real tickets.

## Verification

The release check used Node 24, Java 21, PostgreSQL, Redis and two local booking processes behind the HTTPS gateway. It ran the production frontend and Java services directly. No Docker daemon was available here. The project was not published, pushed to GitHub or tested on physical mobile devices.

- [41 Node tests](results/2.3/node.log) and [four Java tests](results/2.3/junit.log)
- [Browser tests, six GLB exports and re-imports](results/2.3/offline.log)
- [Clicks in 3D and WebGL-disabled fallback](results/2.3/controls.log)
- [Live inventory, holds and releases](results/2.3/booking.log)

For a new checkout, install dependencies and run the following from the project root.

```powershell
npm.cmd ci
npm.cmd run check
npm.cmd test
npm.cmd run stack
npm.cmd run tour
npx.cmd playwright install chromium
node qa/halls.mjs
node qa/hall-models.mjs
node qa/hall-controls.mjs
```

The model import check uses the exports created by the preceding test. With a fresh local booking stack running, use `node qa/hall-booking.mjs` to test cinema and concert holds. The previous reports are preserved in [2.2](HANDOFF-2.2.md) and [2.1](HANDOFF-2.1.md).
