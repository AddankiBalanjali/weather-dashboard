/**
 * api.js
 * Handles all communication with the OpenWeatherMap REST API.
 *
 * Get a free API key at: https://home.openweathermap.org/users/sign_up
 * Paste it below. Never commit real API keys to a public repo in production
 * apps — for a learning project this is fine, but consider environment
 * variables / a backend proxy for anything real.
 */

const API_KEY = "115c770cac41cff6ccd8ff831c0e42a5"; // <-- put your OpenWeatherMap API key here
const BASE_URL = "https://api.openweathermap.org/data/2.5";
const GEO_URL = "https://api.openweathermap.org/geo/1.0";

/**
 * Custom error so the UI layer can distinguish API errors from bugs.
 */
class WeatherApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "WeatherApiError";
    this.status = status;
  }
}

function assertApiKey() {
  if (!API_KEY || API_KEY === "YOUR_API_KEY_HERE") {
    throw new WeatherApiError(
      "Missing API key. Open js/api.js and add your OpenWeatherMap API key.",
    );
  }
}

/**
 * Fetch current weather for a city name.
 * @param {string} city
 * @param {string} units - 'metric' or 'imperial'
 */
async function fetchWeatherData(city, units = "metric") {
  assertApiKey();
  try {
    const url = `${BASE_URL}/weather?q=${encodeURIComponent(
      city,
    )}&appid=${API_KEY}&units=${units}`;
    const response = await fetch(url);

    if (!response.ok) {
      if (response.status === 404) {
        throw new WeatherApiError(
          "City not found. Check the spelling and try again.",
          404,
        );
      }
      if (response.status === 401) {
        throw new WeatherApiError("Invalid API key. Check js/api.js.", 401);
      }
      throw new WeatherApiError(
        `Weather service error (${response.status}).`,
        response.status,
      );
    }

    const data = await response.json();
    return normalizeCurrentWeather(data);
  } catch (error) {
    if (error instanceof WeatherApiError) throw error;
    // Network failure, offline, CORS, etc.
    throw new WeatherApiError("Network error. Check your internet connection.");
  }
}

/**
 * Fetch current weather by geographic coordinates (used for geolocation).
 */
async function fetchWeatherByCoords(lat, lon, units = "metric") {
  assertApiKey();
  try {
    const url = `${BASE_URL}/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=${units}`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new WeatherApiError(
        `Weather service error (${response.status}).`,
        response.status,
      );
    }

    const data = await response.json();
    return normalizeCurrentWeather(data);
  } catch (error) {
    if (error instanceof WeatherApiError) throw error;
    throw new WeatherApiError("Network error. Check your internet connection.");
  }
}

/**
 * Fetch a 5-day forecast (3-hour steps) and collapse it into one entry per day.
 * @param {string} city
 * @param {string} units
 */
async function fetchForecastData(city, units = "metric") {
  assertApiKey();
  try {
    const url = `${BASE_URL}/forecast?q=${encodeURIComponent(
      city,
    )}&appid=${API_KEY}&units=${units}`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new WeatherApiError(
        `Forecast service error (${response.status}).`,
        response.status,
      );
    }

    const data = await response.json();
    return normalizeForecast(data);
  } catch (error) {
    if (error instanceof WeatherApiError) throw error;
    throw new WeatherApiError("Network error. Check your internet connection.");
  }
}

/**
 * Fetch city name suggestions for the search-as-you-type box (geocoding API).
 * @param {string} query
 * @returns {Array<{name, country, state, lat, lon}>}
 */
async function fetchCitySuggestions(query) {
  assertApiKey();
  if (!query || query.trim().length < 2) return [];

  try {
    const url = `${GEO_URL}/direct?q=${encodeURIComponent(query)}&limit=5&appid=${API_KEY}`;
    const response = await fetch(url);
    if (!response.ok) return [];
    const data = await response.json();
    return data.map((place) => ({
      name: place.name,
      country: place.country,
      state: place.state || "",
      lat: place.lat,
      lon: place.lon,
    }));
  } catch (error) {
    // Suggestions are non-critical; fail silently rather than blocking the UI
    console.warn("Could not fetch city suggestions:", error);
    return [];
  }
}

/* ----------------------------------------------------------------
   Data normalization helpers — keep the "API shape" out of the UI
   ---------------------------------------------------------------- */

function normalizeCurrentWeather(data) {
  return {
    city: data.name,
    country: data.sys?.country || "",
    temperature: Math.round(data.main.temp),
    feelsLike: Math.round(data.main.feels_like),
    description: data.weather[0].description,
    icon: data.weather[0].icon,
    humidity: data.main.humidity,
    windSpeed: data.wind.speed,
    pressure: data.main.pressure,
    dt: data.dt,
    timezone: data.timezone,
    lat: data.coord?.lat,
    lon: data.coord?.lon,
  };
}

function normalizeForecast(data) {
  // The free /forecast endpoint returns data in 3-hour steps.
  // Group by calendar day, then pick the entry closest to midday
  // (best representation of that day's weather), plus track min/max.
  const days = {};

  data.list.forEach((entry) => {
    const date = entry.dt_txt.split(" ")[0]; // "YYYY-MM-DD"
    if (!days[date]) {
      days[date] = { entries: [], min: Infinity, max: -Infinity };
    }
    days[date].entries.push(entry);
    days[date].min = Math.min(days[date].min, entry.main.temp_min);
    days[date].max = Math.max(days[date].max, entry.main.temp_max);
  });

  const result = Object.keys(days)
    .slice(0, 5)
    .map((date) => {
      const dayData = days[date];
      // Prefer the reading closest to 12:00 for icon/description
      const midday =
        dayData.entries.find((e) => e.dt_txt.includes("12:00:00")) ||
        dayData.entries[Math.floor(dayData.entries.length / 2)];

      return {
        date,
        min: Math.round(dayData.min),
        max: Math.round(dayData.max),
        description: midday.weather[0].description,
        icon: midday.weather[0].icon,
      };
    });

  return result;
}
