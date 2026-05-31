Smart City Analytics Dashboard (Demo)
===================================

This is a self-contained front-end demo that visualizes simulated traffic, flood, crime and population data.

How to run
----------
Open `JavaScript/s/dashboard/index.html` in a modern browser. No server is required, but for best results serve it via a local static server (e.g., `npx http-server` or `python -m http.server`).

What is included
-----------------
- `index.html` – main UI using CDNs for Chart.js and Leaflet
- `styles.css` – dark themed layout
- `config.js` – API provider configuration for weather, traffic, and population
- `mock-data.js` – simulated datasets for charts and map
- `app.js` – app wiring: charts, map, heatmap, marker clusters, live simulation, and real-time API updates

New data sources (mocked and pluggable):

- Flood sensors
- Rainfall
- Reports
- Emergency calls

New visualizations:

- Risk maps — a computed risk heat overlay combining flood sensor levels, recent rainfall, incident density and population to highlight high-risk areas.

API setup
---------
- Weather uses Open-Meteo and works without an API key.
- Traffic can use TomTom Traffic; put your key in `config.js` under `DashboardConfig.traffic.tomtomApiKey`.
- Population estimation uses GeoNames; set `DashboardConfig.population.geonamesUsername` if you want more requests than the demo account allows.

Next steps
----------
- Replace mock-data with real web-socket or REST data sources
- Add filtering & time-range selectors
- Persist incident history and provide drill-down views

Sidebar ideas
-------------
- `Reports` — scheduled and ad-hoc report generation
- `Analytics` — segmentation, anomaly detection, trend analysis
- `Map View` — advanced GIS controls and layer pickers
- `Alerts` — active alert feed with acknowledgements
- `Settings` — data sources, API keys, refresh intervals

Note: per the latest change, detailed Flood Levels were removed from the main dashboard card; Floods are still available as a sidebar section and the map can be focused to show flood-related sensors when selected.
