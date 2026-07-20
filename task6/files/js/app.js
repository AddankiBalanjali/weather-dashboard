/**
 * app.js
 * UI orchestration for the Weather Dashboard.
 * Wires together api.js (network) and storage.js (persistence).
 */

// ---- DOM references ----
const els = {
  themeToggle: document.getElementById('themeToggle'),
  searchForm: document.getElementById('searchForm'),
  citySearch: document.getElementById('citySearch'),
  geoBtn: document.getElementById('geoBtn'),
  suggestions: document.getElementById('suggestions'),
  unitC: document.getElementById('unitC'),
  unitF: document.getElementById('unitF'),
  favBtn: document.getElementById('favBtn'),
  loading: document.getElementById('loading'),
  errorBox: document.getElementById('errorBox'),
  errorMessage: document.getElementById('errorMessage'),
  retryBtn: document.getElementById('retryBtn'),
  currentWeather: document.getElementById('currentWeather'),
  cityName: document.getElementById('cityName'),
  dateTime: document.getElementById('dateTime'),
  description: document.getElementById('description'),
  weatherIcon: document.getElementById('weatherIcon'),
  temperature: document.getElementById('temperature'),
  feelsLike: document.getElementById('feelsLike'),
  humidity: document.getElementById('humidity'),
  windSpeed: document.getElementById('windSpeed'),
  pressure: document.getElementById('pressure'),
  forecastSection: document.getElementById('forecastSection'),
  forecastList: document.getElementById('forecastList'),
  favoritesList: document.getElementById('favoritesList'),
  noFavorites: document.getElementById('noFavorites'),
};

// ---- App state ----
let state = {
  prefs: loadUserPreferences(),
  currentCity: null,
  currentCountry: null,
  lastQuery: null,
};

/* =========================================================
   Init
   ========================================================= */
function init() {
  applyTheme(state.prefs.theme);
  applyUnits(state.prefs.units);
  renderFavorites();

  els.citySearch.value = state.prefs.defaultCity || '';
  loadWeatherFor(state.prefs.defaultCity || 'London');

  bindEvents();
}

function bindEvents() {
  els.themeToggle.addEventListener('click', toggleTheme);

  els.searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const city = els.citySearch.value.trim();
    if (city) {
      hideSuggestions();
      loadWeatherFor(city);
    }
  });

  els.citySearch.addEventListener('input', debounce(onSearchInput, 350));
  els.citySearch.addEventListener('keydown', onSuggestionKeydown);
  document.addEventListener('click', (e) => {
    if (!els.suggestions.contains(e.target) && e.target !== els.citySearch) {
      hideSuggestions();
    }
  });

  els.geoBtn.addEventListener('click', useMyLocation);

  els.unitC.addEventListener('click', () => switchUnits('metric'));
  els.unitF.addEventListener('click', () => switchUnits('imperial'));

  els.favBtn.addEventListener('click', toggleFavoriteCurrentCity);
  els.retryBtn.addEventListener('click', () => {
    if (state.lastQuery) retryLastAction();
  });
}

/* =========================================================
   Theme
   ========================================================= */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  els.themeToggle.textContent = theme === 'dark' ? '☀️' : '🌙';
}

function toggleTheme() {
  const next = state.prefs.theme === 'dark' ? 'light' : 'dark';
  state.prefs = saveUserPreferences({ theme: next });
  applyTheme(next);
}

/* =========================================================
   Units
   ========================================================= */
function applyUnits(units) {
  els.unitC.classList.toggle('active', units === 'metric');
  els.unitF.classList.toggle('active', units === 'imperial');
}

function switchUnits(units) {
  if (units === state.prefs.units) return;
  state.prefs = saveUserPreferences({ units });
  applyUnits(units);
  // Re-fetch with new units for currently displayed city
  if (state.currentCity) {
    loadWeatherFor(state.currentCity);
  }
}

/* =========================================================
   Core: fetch + render current weather & forecast
   ========================================================= */
async function loadWeatherFor(city) {
  state.lastQuery = { type: 'city', value: city };
  showLoading();
  try {
    const [current, forecast] = await Promise.all([
      fetchWeatherData(city, state.prefs.units),
      fetchForecastData(city, state.prefs.units),
    ]);

    renderCurrentWeather(current);
    renderForecast(forecast);
    updateFavoriteButton(current.city, current.country);

    state.currentCity = current.city;
    state.currentCountry = current.country;

    // Remember the last successfully viewed city as the new default
    state.prefs = saveUserPreferences({ defaultCity: current.city });

    hideLoading();
    hideError();
  } catch (error) {
    hideLoading();
    showError(error.message || 'Something went wrong. Please try again.');
  }
}

async function loadWeatherByCoords(lat, lon) {
  state.lastQuery = { type: 'coords', value: { lat, lon } };
  showLoading();
  try {
    const current = await fetchWeatherByCoords(lat, lon, state.prefs.units);
    const forecast = await fetchForecastData(current.city, state.prefs.units);

    renderCurrentWeather(current);
    renderForecast(forecast);
    updateFavoriteButton(current.city, current.country);

    state.currentCity = current.city;
    state.currentCountry = current.country;
    state.prefs = saveUserPreferences({ defaultCity: current.city });
    els.citySearch.value = current.city;

    hideLoading();
    hideError();
  } catch (error) {
    hideLoading();
    showError(error.message || 'Could not get weather for your location.');
  }
}

function retryLastAction() {
  if (!state.lastQuery) return;
  if (state.lastQuery.type === 'city') {
    loadWeatherFor(state.lastQuery.value);
  } else {
    loadWeatherByCoords(state.lastQuery.value.lat, state.lastQuery.value.lon);
  }
}

/* =========================================================
   Rendering
   ========================================================= */
function renderCurrentWeather(w) {
  els.cityName.textContent = `${w.city}${w.country ? ', ' + w.country : ''}`;
  els.dateTime.textContent = formatDateTime(w.dt, w.timezone);
  els.description.textContent = w.description;
  els.weatherIcon.src = `https://openweathermap.org/img/wn/${w.icon}@2x.png`;
  els.weatherIcon.alt = w.description;

  const unitSymbol = state.prefs.units === 'metric' ? '°C' : '°F';
  els.temperature.textContent = `${w.temperature}${unitSymbol}`;
  els.feelsLike.textContent = `${w.feelsLike}${unitSymbol}`;
  els.humidity.textContent = `${w.humidity}%`;
  els.windSpeed.textContent = `${w.windSpeed} ${state.prefs.units === 'metric' ? 'm/s' : 'mph'}`;
  els.pressure.textContent = `${w.pressure} hPa`;

  els.currentWeather.hidden = false;
}

function renderForecast(days) {
  els.forecastList.innerHTML = '';
  const unitSymbol = state.prefs.units === 'metric' ? '°' : '°';

  days.forEach((day) => {
    const dayEl = document.createElement('div');
    dayEl.className = 'forecast-day';
    dayEl.innerHTML = `
      <div class="day-name">${formatDayName(day.date)}</div>
      <img src="https://openweathermap.org/img/wn/${day.icon}.png" alt="${day.description}" width="44" height="44" />
      <div class="temps">
        <span class="hi">${day.max}${unitSymbol}</span> /
        <span class="lo">${day.min}${unitSymbol}</span>
      </div>
    `;
    els.forecastList.appendChild(dayEl);
  });

  els.forecastSection.hidden = days.length === 0;
}

function renderFavorites() {
  const favorites = loadFavorites();
  els.favoritesList.innerHTML = '';

  if (favorites.length === 0) {
    els.noFavorites.hidden = false;
    return;
  }
  els.noFavorites.hidden = true;

  favorites.forEach((fav) => {
    const chip = document.createElement('div');
    chip.className = 'favorite-chip';
    chip.innerHTML = `
      <span>${fav.name}, ${fav.country}</span>
      <button type="button" aria-label="Remove ${fav.name} from favorites">✕</button>
    `;
    chip.querySelector('span').addEventListener('click', () => {
      els.citySearch.value = fav.name;
      loadWeatherFor(fav.name);
    });
    chip.querySelector('button').addEventListener('click', (e) => {
      e.stopPropagation();
      removeFavorite(fav.name, fav.country);
      renderFavorites();
      if (state.currentCity === fav.name) {
        updateFavoriteButton(state.currentCity, state.currentCountry);
      }
    });
    els.favoritesList.appendChild(chip);
  });
}

function updateFavoriteButton(name, country) {
  const active = isFavorite(name, country);
  els.favBtn.setAttribute('aria-pressed', String(active));
  els.favBtn.textContent = active ? '★ Favorited' : '☆ Save as favorite';
}

function toggleFavoriteCurrentCity() {
  if (!state.currentCity) return;
  const active = isFavorite(state.currentCity, state.currentCountry);
  if (active) {
    removeFavorite(state.currentCity, state.currentCountry);
  } else {
    addFavorite({ name: state.currentCity, country: state.currentCountry });
  }
  updateFavoriteButton(state.currentCity, state.currentCountry);
  renderFavorites();
}

/* =========================================================
   Search-as-you-type with debouncing
   ========================================================= */
async function onSearchInput(e) {
  const query = e.target.value.trim();
  if (query.length < 2) {
    hideSuggestions();
    return;
  }
  const results = await fetchCitySuggestions(query);
  renderSuggestions(results);
}

function renderSuggestions(results) {
  els.suggestions.innerHTML = '';
  if (!results.length) {
    hideSuggestions();
    return;
  }
  results.forEach((place) => {
    const li = document.createElement('li');
    li.setAttribute('role', 'option');
    li.textContent = `${place.name}${place.state ? ', ' + place.state : ''}, ${place.country}`;
    li.addEventListener('click', () => {
      els.citySearch.value = place.name;
      hideSuggestions();
      loadWeatherFor(place.name);
    });
    els.suggestions.appendChild(li);
  });
  els.suggestions.hidden = false;
}

function hideSuggestions() {
  els.suggestions.hidden = true;
  els.suggestions.innerHTML = '';
}

function onSuggestionKeydown(e) {
  if (els.suggestions.hidden) return;
  const items = Array.from(els.suggestions.children);
  if (!items.length) return;

  let activeIndex = items.findIndex((li) => li.classList.contains('active'));

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    activeIndex = (activeIndex + 1) % items.length;
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    activeIndex = (activeIndex - 1 + items.length) % items.length;
  } else if (e.key === 'Enter' && activeIndex >= 0) {
    e.preventDefault();
    items[activeIndex].click();
    return;
  } else if (e.key === 'Escape') {
    hideSuggestions();
    return;
  } else {
    return;
  }

  items.forEach((li) => li.classList.remove('active'));
  items[activeIndex].classList.add('active');
}

/* =========================================================
   Geolocation
   ========================================================= */
function useMyLocation() {
  if (!navigator.geolocation) {
    showError('Geolocation is not supported by your browser.');
    return;
  }
  showLoading();
  navigator.geolocation.getCurrentPosition(
    (position) => {
      const { latitude, longitude } = position.coords;
      loadWeatherByCoords(latitude, longitude);
    },
    (err) => {
      hideLoading();
      showError('Could not access your location. Please allow location access or search manually.');
    },
    { timeout: 10000 }
  );
}

/* =========================================================
   Loading / Error UI states
   ========================================================= */
function showLoading() {
  els.loading.hidden = false;
  hideError();
}
function hideLoading() {
  els.loading.hidden = true;
}
function showError(message) {
  els.errorMessage.textContent = message;
  els.errorBox.hidden = false;
}
function hideError() {
  els.errorBox.hidden = true;
}

/* =========================================================
   Utilities
   ========================================================= */
function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

function formatDateTime(unixSeconds, timezoneOffsetSeconds) {
  const date = new Date((unixSeconds + (timezoneOffsetSeconds || 0)) * 1000);
  return date.toLocaleString('en-US', {
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });
}

function formatDayName(dateStr) {
  const date = new Date(dateStr + 'T00:00:00');
  return date.toLocaleDateString('en-US', { weekday: 'short' });
}

// ---- Boot the app ----
document.addEventListener('DOMContentLoaded', init);
