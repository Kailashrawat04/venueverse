# VenueVerse

A cinema-first seat booking demo built with React, Vite, Three.js and React Three Fiber. It includes two stadium layouts, a shared reservation API, demo tickets and a local SQLite database. All artwork, venues, events, rates, availability and sight lines are illustrative. The app takes no money and issues no valid admissions.

## Start in VS Code

1. Install Node.js 24 and open the extracted venueverse folder in VS Code.
2. Open Terminal → New Terminal. Run the following commands inside the folder that contains package.json.

```sh
npm ci
npm run dev
```

3. Follow the local URL Vite prints. The server creates venueverse.sqlite on first run. No online accounts, API keys or external database are needed for local development.
4. Open the film menu beside Beyond Orbit, select a cinema and a time, then choose seats. Expand the preview and switch between selected seats. Use 3D View to rotate the venue.
5. Continue places a five-minute hold. Review and confirm to generate a demo ticket. Use My tickets in the same browser to print it, save it as a PDF or cancel a future booking.

## Try the cinema tour

1. Click the **3D tour** preview beside the map, or tap **Seat view** on mobile. The camera moves to the chosen seat. You can drag in any direction, dim the auditorium, zoom, reset or expand the view.
2. Choose **Recliner**, then **Seat model** and **Recline**. Drag to inspect the headrest, footrest and armrests. Return to **Seat view** to check the sight line while leaning back.
3. Use the row and seat menus to compare any of the 144 positions. Rows A–C are Classic, D–G are Premium, and H–I are Recliners. You can preview a sold seat but cannot add it.
4. Use **Select** or **Remove** to edit your group of up to eight. The selected seat buttons let you compare those views without editing the group. You can also click available seats directly in **3D View** or use the keyboard-accessible **2D Map**.
5. Focus the tour canvas and use arrow keys to look around, plus or minus to zoom, and Home to recenter. On touchscreens use one finger to rotate and two to pinch. Escape exits full view or closes the tour. The camera respects the system setting for reduced motion.

## Explore the stage models

Open **Concerts** to rotate a live 3D stage. Pick **Arena** for a T-shaped runway, **Halo** for a circular thrust, or **Festival** for twin angled catwalks. Drag to orbit, pinch or use the zoom controls, and toggle the lightbulb to switch the beams off. Use the expand button for a larger view.

Choose **2D Map** or **3D View** and pick a seating block. Select a seat, expand its preview and switch designs to compare its sight line. Stage design is a visual preference and does not change the show, prices or reservations. The viewer uses the same seat IDs for all three options. The cinema tour also includes a curved raised stage, side steps and folded curtains below and beside the screen.

**GLB** downloads the active concert model for a 3D editor. The file uses metres with Y up and the origin at the front centre of the main deck. It contains seven named meshes with unlit vertex colours and two embedded LED screen textures. Beam animation, the crowd and stadium seating remain in the interactive app. These are original, illustrative designs. The dimensions are for visual comparison only.

## How the app fits together

| File                                     | Responsibility                                                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| src/App.jsx                              | Stores the active show, selected seats, hold and dialog state.                                              |
| src/data/catalog.js                      | Lists the fictional programme, cinema screens, cities, Indian times and show identifiers.                   |
| src/data/layout.js                       | Creates each seat once with an ID, price, row and 3D position. Seeds a reproducible audience for each show. |
| src/venues/SeatMap.jsx                   | Draws the accessible map and lets visitors open a stadium block.                                            |
| src/venues/cinema/space.js               | Defines the auditorium dimensions, row pitch, eye positions and camera transitions.                         |
| src/venues/cinema/geometry.js            | Builds the tiered room and three chair meshes with fixed mechanical pivots for the moving parts.            |
| src/venues/cinema/finishes.js            | Draws reusable materials for the screen, walls, ceiling and carpets.                                        |
| src/venues/cinema/render.js              | Projects the scene with a Three.js camera, draws WebGL 2 frames and matches pointer rays to seat IDs.       |
| src/venues/cinema/software.js            | Rasterizes the same meshes with a depth buffer for the miniature preview and browsers without WebGL 2.      |
| src/venues/cinema/CinemaScene.jsx        | Handles camera motion, reduced motion, zoom, gestures and 3D seat picking.                                  |
| src/venues/cinema/Experience.jsx         | Connects the tour and seat inspector to the booking selection.                                              |
| src/venues/stage/rig.js and mesh.js      | Build the three stage designs, instrument setups, line arrays, cinema apron and drapes.                     |
| src/venues/stage/designs.js and arena.js | Define the layouts, LED artwork, concert cameras and block picking.                                         |
| src/venues/stage/Stage.jsx and beams.js  | Control the concert tour and project moving beams from the rig.                                             |
| src/venues/stage/export.js               | Exports the stage to a standalone binary glTF file on the user's device.                                    |
| src/venues/Explorer.jsx and View.jsx     | Render the cricket stadium overview and views from its seats.                                               |
| src/booking/client.js                    | Calls the booking endpoint and keeps a random visitor ID in local storage.                                  |
| src/components/Checkout.jsx              | Presents the price breakdown, timer, ticket history and QR codes.                                           |
| server/api.js                            | Checks availability, atomically holds a group, confirms bookings, lists tickets and releases seats.         |
| server/local.js                          | Connects the API to Node SQLite for Vite development and preview.                                           |
| server/worker.js                         | Serves the built app and API with a hosted D1 binding named DB.                                             |

## First experiments

- Change the Premium price in the bands array in src/data/layout.js. Select F8 and F9 and check the total.
- Change rowPosition in src/venues/cinema/space.js to adjust the seat spacing and step height. Check that open recliners stay within the row boundaries. The camera, seat map and platform meshes all use these same coordinates.
- Add a city and three localities in src/data/catalog.js. The first two are cinema locations and the third is the stadium location.
- Run npm test after edits. The tests cover all seat centres at three aspect ratios, camera transitions, recliner clearance, software rendering and booking rules. Booking tests use an in-memory database and leave your demo bookings untouched.

## Build and verify

```sh
npm test
npm run build
npm run preview
```

The build writes the client and a ZIP of the editable project to dist/client, and bundles a worker in dist/server. Run the included server to use the API. The schema is defined in db/schema.ts. After a schema edit run npm run db:generate and keep all existing SQL migrations. The local server applies pending migrations on startup.

## Demo boundaries

Seat availability is shared within one database. The deployed app and each local installation have separate data. A random browser identifier links demo tickets to that browser. Clearing site data removes access to that history. There are no user accounts, payment processing, live venue integrations or ticket validation services. The QR code encodes only the demo reference, show and seat IDs. This project needs authenticated accounts and production safeguards before handling real inventory or payments.
