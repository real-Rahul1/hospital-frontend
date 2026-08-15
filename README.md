# AmbuTrack — Hospital Dashboard (Frontend)

Plain HTML/CSS/JS dispatch console for hospitals: sign in, register
ambulances, watch live positions on a map, and set destinations.

## Setup

1. Make sure the [backend](../ambulance-tracker-backend) is running.
2. Edit `js/config.js` and point `API_BASE_URL` / `SOCKET_URL` at your
   backend (defaults to `http://localhost:5000`).
3. Serve the folder with any static server, e.g.:
   ```bash
   npx serve .
   # or
   python3 -m http.server 3000
   ```
4. Open `index.html` in the browser.

No build step, no framework — just static files. Uses Leaflet (map),
Socket.io client, and Google Fonts, all loaded from CDN.

## Pages

- **`index.html`** — hospital login / registration (tabs). On success,
  stores the JWT + hospital info in `localStorage` and redirects to
  `dashboard.html`.
- **`dashboard.html`** — the console itself:
  - **Top bar**: hospital name, sign out.
  - **Sidebar (Fleet)**: live roster of ambulances with a status dot
    (amber = idle, red pulsing = en route, green = arrived, grey =
    offline), plus a "+ Register ambulance" button that calls
    `POST /api/hospitals/drivers` and shows the shareable driver link.
  - **Map**: every ambulance with a known location gets a marker,
    colored by status, updated live over Socket.io.
  - **Detail panel** (opens when you click an ambulance, on the roster
    or the map): shows a live speed readout with an EKG-style trace,
    contact info, and a destination picker — click anywhere on the map
    to drop a destination pin, then "Confirm destination" to request
    the fastest route from the backend (OSRM) and push it to the
    driver in real time.

## How the pieces fit together

- `js/config.js` — the only file you need to edit per environment.
- `js/api.js` — fetch wrapper that attaches the JWT and throws on
  non-2xx responses.
- `js/auth.js` — login/register form handling for `index.html`.
- `js/dashboard.js` — everything else: map, roster rendering, socket
  event handling, destination flow, add-ambulance modal.

Socket flow: on connect, the dashboard emits `hospital:join` with its
hospital ID, then listens for `ambulance:update` events (one per
driver location tick) to move markers and refresh the roster without
polling.

## Design notes

Dark operations-console palette (status colors borrowed from vehicle
telemetry: amber/red/green), Space Grotesk for headings, Inter for UI
text, JetBrains Mono for all live data (speed, coordinates, vehicle
numbers). The EKG trace in the detail panel is the one deliberately
expressive element — it animates only while an ambulance is actively
moving, echoing a hospital monitor.

## Known simplifications (hackathon scope)

- Destinations are set by clicking a point on the map rather than
  searching a hospital directory — swap in a places-search input if
  you want named destinations.
- No pagination on the roster; fine for a handful of ambulances.
- No reconnect/backoff tuning on the Socket.io client beyond its
  defaults.
