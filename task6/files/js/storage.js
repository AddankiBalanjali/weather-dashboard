function loadUserPreferences() {
  const prefs = localStorage.getItem("weatherPreferences");

  if (prefs) {
    return JSON.parse(prefs);
  }

  return {
    defaultCity: "London",
    units: "metric",
    theme: "light",
  };
}

function saveUserPreferences(newPrefs) {
  const prefs = {
    ...loadUserPreferences(),
    ...newPrefs,
  };

  localStorage.setItem("weatherPreferences", JSON.stringify(prefs));

  return prefs;
}

function loadFavorites() {
  const fav = localStorage.getItem("favorites");
  return fav ? JSON.parse(fav) : [];
}

function addFavorite(city) {
  const fav = loadFavorites();

  if (!fav.find((f) => f.name === city.name && f.country === city.country)) {
    fav.push(city);
    localStorage.setItem("favorites", JSON.stringify(fav));
  }
}

function removeFavorite(name, country) {
  const fav = loadFavorites().filter(
    (f) => !(f.name === name && f.country === country),
  );

  localStorage.setItem("favorites", JSON.stringify(fav));
}

function isFavorite(name, country) {
  return loadFavorites().some((f) => f.name === name && f.country === country);
}
