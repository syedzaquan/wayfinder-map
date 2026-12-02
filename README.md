# Wayfinder Kiosk (2-Floor Office Directory)

A lightweight, OS-agnostic interactive wayfinding kiosk built with **plain static HTML, CSS, and Vanilla JS**. No build step or framework required—runs in any modern browser or kiosk shell (Windows, Linux, Raspberry Pi, Android, iPadOS).

## Project Structure

- `index.html` — Kiosk layout (search sidebar, lot details, SVG floor plan)
- `css/style.css` — Touch-friendly responsive styles (landscape & portrait)
- `js/app.js` — Search, floor switching, SVG lot rendering, animated waypoint paths, and 60s idle reset
- `data/lots.json` — Building info, floor definitions, lot details, and per-floor waypoint coordinates
- `assets/images/` — Single image per lot (optional; omitted in UI if empty)

## Running Locally

Because the app fetches `data/lots.json`, serve it over HTTP rather than opening `index.html` via `file://`:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

## Customizing Lots & Waypoints

Edit `data/lots.json`:

- `lotNumber`, `name`, `floor`, `category` — Shown in search and directory list
- `hours`, `phone`, `description` — Optional details shown when selected
- `image` — Path to a single image (leave `""` if the lot has no image)
- `mapRect` — `{ x, y, width, height }` inside the `800×520` SVG `viewBox`
- `waypoints` — Object keyed by floor (`"1"`, `"2"`) with `[x, y]` coordinate arrays from the entrance (and via stairs/lift for Level 1 lots)

## Launching in Kiosk Mode

- **Windows / Linux / Raspberry Pi (Chrome or Chromium):**
  ```bash
  chromium --kiosk http://localhost:8080
  ```
- **Android:** Use **Fully Kiosk Browser** or Chrome "Add to Home Screen"
- **iPadOS:** Safari "Add to Home Screen" + Guided Access
