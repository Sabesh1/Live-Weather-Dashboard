# SkyCast — Live Weather Dashboard

Real-time weather dashboard built with semantic HTML, modern CSS, and asynchronous JavaScript (`fetch` / `async-await`) powered by the Open-Meteo Geocoding and Forecast APIs.

## Features

- **Real-Time City Weather**: Searches any city worldwide and displays current temperature, feels-like temperature, humidity, wind speed, and custom SVG weather icons.
- **5-Day Forecast**: Daily high/low temperatures, weather condition icons, and precipitation probabilities.
- **Input Validation & Error States**: Validates city input before fetching, handles empty/unknown city results cleanly, and cancels overlapping requests with `AbortController`.
- **Unit Toggle & Persistence**: Switch instantly between `°C` and `°F` and remember the last searched city in `localStorage`.

## Usage

Open `index.html` directly in any browser, or serve locally:

```bash
python -m http.server 8000
```
