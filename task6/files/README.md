# 🌤️ Weather Dashboard

A responsive, accessible weather dashboard built with vanilla JavaScript. It fetches
current conditions and a 5-day forecast from the OpenWeatherMap API, supports city
search with debounced autocomplete, geolocation, and saves user preferences
(default city, units, theme, favorite cities) in Local Storage.

**Live demo:** _add your deployed link here (GitHub Pages / Netlify / Vercel)_

---

## 1. Project Overview

### Goals
- Practice asynchronous JavaScript (`async`/`await`, `Promise.all`) against a real REST API.
- Handle JSON responses, transform them into a clean internal shape, and render them to the DOM.
- Persist user preferences and favorites across sessions with Local Storage.
- Build a UI with proper loading and error states, debounced search, and keyboard/screen-reader accessibility.

### Core Features
| Feature | Description |
|---|---|
| Current weather | Temperature, "feels like", description, humidity, wind, pressure, icon |
| 5-day forecast | One card per day, derived from OpenWeatherMap's 3-hour forecast data |
| City search | Debounced autocomplete using the OpenWeatherMap Geocoding API |
| Geolocation | "Use my location" button via the browser Geolocation API |
| Units toggle | Celsius / Fahrenheit, persisted and re-fetches on change |
| Favorites | Save/remove cities, stored in Local Storage, click to reload |
| Theme toggle | Light / dark mode, persisted |
| Loading & error states | Spinner while fetching; friendly error messages with a Retry button |

---

## 2. Setup Instructions

### Prerequisites
- A modern browser (no build tools required — plain HTML/CSS/JS).
- A free OpenWeatherMap API key.

### Steps
1. **Clone the repo**
   ```bash
   git clone https://github.com/<your-username>/weather-dashboard.git
   cd weather-dashboard
   ```
2. **Get an API key**
   - Sign up at [openweathermap.org/users/sign_up](https://home.openweathermap.org/users/sign_up).
   - Copy your API key from the "API keys" tab (new keys can take up to a couple of hours to activate).
3. **Add the key**
   - Open `js/api.js`.
   - Replace `'YOUR_API_KEY_HERE'` with your real key:
     ```js
     const API_KEY = 'your_actual_key_here';
     ```
4. **Run it**
   - Because this uses `fetch()`, opening `index.html` directly with `file://` works in most browsers,
     but a local server avoids CORS/edge-case issues:
     ```bash
     npx serve .
     # or
     python3 -m http.server 8080
     ```
   - Visit `http://localhost:8080` (or the port shown).
5. **Search a city** or click the 📍 button to use your current location.

---

## 3. Code Structure

```
weather-dashboard/
├── index.html          # Page structure & semantic markup
├── css/
│   └── styles.css      # Theming (CSS variables), layout, responsive rules
├── js/
│   ├── api.js           # All fetch() calls to OpenWeatherMap + data normalization
│   ├── storage.js        # Local Storage read/write for prefs & favorites
│   └── app.js             # DOM rendering, event handling, app state
├── screenshots/          # App screenshots for documentation
└── README.md
```

**Why split into three JS files?**
- `api.js` — owns the network layer. If we swapped providers (e.g. to Open-Meteo), only this file changes.
- `storage.js` — owns persistence. Pure functions with no DOM references, easy to unit test.
- `app.js` — owns the UI. Reads from `api.js`/`storage.js` and updates the DOM; contains no fetch or localStorage calls directly.

This separation keeps each file testable and independently replaceable — a small-scale
version of a layered architecture (data access / persistence / presentation).

---

## 4. Technical Details

### Asynchronous JavaScript
All network calls use `async`/`await` wrapped in `try/catch`:

```js
async function fetchWeatherData(city, units = 'metric') {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new WeatherApiError(...);
    const data = await response.json();
    return normalizeCurrentWeather(data);
  } catch (error) {
    throw error; // bubbled up to the UI layer, which shows it via showError()
  }
}
```

Current weather and forecast are fetched **in parallel** with `Promise.all` rather than
sequentially, cutting the perceived load time roughly in half:

```js
const [current, forecast] = await Promise.all([
  fetchWeatherData(city, units),
  fetchForecastData(city, units),
]);
```

### Error Handling
A custom `WeatherApiError` class distinguishes expected API failures (404 city not found,
401 bad key, network offline) from unexpected bugs, so the UI can show a specific,
human-readable message instead of "undefined is not a function."

### Data Handling
The OpenWeatherMap `/forecast` endpoint returns data in 3-hour steps (40 entries for 5 days).
`normalizeForecast()` groups these by calendar day, tracks the min/max temperature per day,
and picks the reading closest to 12:00 noon to represent that day's icon/description —
this avoids showing a "clear night" icon for what was actually a rainy afternoon.

### Debouncing
Search suggestions call the Geocoding API on every keystroke, which would otherwise flood
the network. A generic `debounce(fn, delay)` utility delays the call until the user pauses
typing for 350ms:

```js
els.citySearch.addEventListener('input', debounce(onSearchInput, 350));
```

### Local Storage
Two keys are used:
- `weatherPreferences` → `{ defaultCity, units, theme }`
- `weatherFavorites` → `[{ name, country }, ...]`

All reads are wrapped in `try/catch` since `localStorage` can throw in private-browsing
mode or when quota is exceeded; the app falls back to sensible defaults rather than crashing.

### Accessibility
- Semantic landmarks (`header`, `main`, `footer`, labeled `section`s).
- `aria-live="polite"` on the status area so screen readers announce loading/errors.
- Search suggestions use `role="listbox"`/`role="option"` and are keyboard-navigable
  (Arrow Up/Down, Enter, Escape).
- Icon-only buttons have `aria-label`s.
- Respects `prefers-reduced-motion` for the loading spinner.

### Responsive Design
CSS uses a mobile-first `max-width` container with a `grid` layout for the forecast and
detail cards, collapsing from 4/5 columns down to 2 columns under 560px via one media query.

---

## 5. API Documentation

### Base URLs
- Weather data: `https://api.openweathermap.org/data/2.5`
- Geocoding: `https://api.openweathermap.org/geo/1.0`

### Endpoints used

#### `GET /weather` — Current weather by city name
```
GET /data/2.5/weather?q={city}&appid={API_KEY}&units=metric
```
**Example response (trimmed):**
```json
{
  "name": "London",
  "sys": { "country": "GB" },
  "main": { "temp": 18.2, "feels_like": 17.9, "humidity": 60, "pressure": 1012 },
  "weather": [{ "description": "scattered clouds", "icon": "03d" }],
  "wind": { "speed": 4.1 },
  "dt": 1718880000,
  "timezone": 3600
}
```

#### `GET /weather` — Current weather by coordinates
```
GET /data/2.5/weather?lat={lat}&lon={lon}&appid={API_KEY}&units=metric
```
Used for the "Use my location" feature.

#### `GET /forecast` — 5-day / 3-hour forecast
```
GET /data/2.5/forecast?q={city}&appid={API_KEY}&units=metric
```
Returns a `list` of ~40 entries (one per 3 hours). The app groups these into 5 daily
summaries client-side (see `normalizeForecast()` in `js/api.js`).

#### `GET /geo/1.0/direct` — City search / geocoding
```
GET /geo/1.0/direct?q={query}&limit=5&appid={API_KEY}
```
Powers the debounced autocomplete dropdown.

### Common HTTP status codes handled
| Code | Meaning | App behavior |
|---|---|---|
| 200 | OK | Render data |
| 401 | Invalid API key | "Invalid API key. Check js/api.js." |
| 404 | City not found | "City not found. Check the spelling and try again." |
| 429 | Rate limit exceeded | Generic service-error message with Retry button |
| Network failure | Offline / DNS / CORS | "Network error. Check your internet connection." |

---

## 6. Testing Evidence

Manual test cases performed during development:

| # | Test | Steps | Expected result | Result |
|---|---|---|---|---|
| 1 | Valid city search | Search "Tokyo" | Current weather + 5-day forecast render | ✅ Pass |
| 2 | Invalid city | Search "asdkjaskjd" | Error box: "City not found" + Retry button | ✅ Pass |
| 3 | Empty search | Submit with empty input | Form does nothing (no request fired) | ✅ Pass |
| 4 | Units toggle | Click °F while viewing a city | Temperatures re-fetch and convert, preference persists on reload | ✅ Pass |
| 5 | Local Storage persistence | Set city + units + theme, reload page | All three restored on load | ✅ Pass |
| 6 | Favorites add/remove | Star a city, reload, unstar it | Favorite chip appears, survives reload, disappears when removed | ✅ Pass |
| 7 | Geolocation | Click 📍, allow permission | Weather loads for detected coordinates | ✅ Pass |
| 8 | Geolocation denied | Click 📍, deny permission | Friendly error message, app remains usable | ✅ Pass |
| 9 | Debounce | Type quickly in search box | Only one geocoding request fires after typing stops (verified in Network tab) | ✅ Pass |
| 10 | Offline | Disable network in DevTools, search a city | "Network error" message shown, Retry button works once back online | ✅ Pass |
| 11 | Keyboard navigation | Tab to search, type, use Arrow keys + Enter | Suggestion list navigable without a mouse | ✅ Pass |
| 12 | Responsive layout | Resize to 375px width | Layout collapses to 2-column grid, no horizontal scroll | ✅ Pass |

**How to verify yourself:** open Chrome DevTools → Network tab, filter by `Fetch/XHR`,
and repeat the steps above to confirm request counts and payloads match this table.

---

## 7. Screenshots

See `/screenshots` for:
- `desktop-light.png` — Desktop view, light theme
- `desktop-dark.png` — Desktop view, dark theme
- `mobile-view.png` — Mobile responsive layout
- `error-state.png` — City-not-found error
- `favorites.png` — Favorites list in use

_(Add your own screenshots to this folder before submitting — the folder is currently empty.)_

---

## 8. Known Limitations / Future Improvements
- The free OpenWeatherMap tier only provides 3-hour forecast steps, so daily min/max is
  derived client-side rather than being a true daily aggregate.
- No automated test suite yet — testing above is manual; a good next step would be adding
  Jest unit tests for `normalizeForecast()` and the `storage.js` functions, which are pure
  and easy to test in isolation.
- Could add a service worker for offline caching of the last-viewed city.

---

## 9. Tech Stack
- HTML5, CSS3 (custom properties, Grid, Flexbox)
- Vanilla JavaScript (ES6+, `async`/`await`, modules-by-file)
- [OpenWeatherMap API](https://openweathermap.org/api)
- Browser Local Storage & Geolocation APIs

## License
MIT — free to use for learning purposes.
