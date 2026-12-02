(() => {
  const STORAGE_KEY = "skycast.lastCity.v1";
  const GEO_ENDPOINT = "https://geocoding-api.open-meteo.com/v1/search";
  const FORECAST_ENDPOINT = "https://api.open-meteo.com/v1/forecast";

  const searchForm = document.getElementById("search-form");
  const cityInput = document.getElementById("city-input");
  const searchBtn = document.getElementById("search-btn");
  const statusBanner = document.getElementById("status-banner");
  const currentSection = document.getElementById("current-section");
  const forecastSection = document.getElementById("forecast-section");
  const forecastGrid = document.getElementById("forecast-grid");
  const forecastTimezone = document.getElementById("forecast-timezone");
  const unitCBtn = document.getElementById("unit-c");
  const unitFBtn = document.getElementById("unit-f");
  const quickCityButtons = document.querySelectorAll(".city-chip");

  let unit = "C";
  let lastPayload = null;
  let activeController = null;

  const WMO_CONDITIONS = {
    0: { label: "Clear sky", kind: "clear" },
    1: { label: "Mainly clear", kind: "partly" },
    2: { label: "Partly cloudy", kind: "partly" },
    3: { label: "Overcast", kind: "cloudy" },
    45: { label: "Foggy", kind: "fog" },
    48: { label: "Rime fog", kind: "fog" },
    51: { label: "Light drizzle", kind: "rain" },
    53: { label: "Moderate drizzle", kind: "rain" },
    55: { label: "Dense drizzle", kind: "rain" },
    61: { label: "Light rain", kind: "rain" },
    63: { label: "Moderate rain", kind: "rain" },
    65: { label: "Heavy rain", kind: "rain" },
    71: { label: "Light snow", kind: "snow" },
    73: { label: "Moderate snow", kind: "snow" },
    75: { label: "Heavy snow", kind: "snow" },
    80: { label: "Rain showers", kind: "rain" },
    81: { label: "Heavy showers", kind: "rain" },
    82: { label: "Violent showers", kind: "rain" },
    95: { label: "Thunderstorm", kind: "storm" },
    96: { label: "Thunderstorm & hail", kind: "storm" },
    99: { label: "Severe thunderstorm", kind: "storm" },
  };

  function describeWeather(code, isDay = 1) {
    const entry = WMO_CONDITIONS[code] || { label: "Variable conditions", kind: "cloudy" };
    return {
      label: entry.label,
      kind: entry.kind === "clear" && !isDay ? "night" : entry.kind,
    };
  }

  function formatTemp(celsius) {
    const value = unit === "F" ? (celsius * 9) / 5 + 32 : celsius;
    return `${Math.round(value)}°${unit}`;
  }

  function formatWind(kmh) {
    if (unit === "F") {
      return `${Math.round(kmh * 0.621371)} mph`;
    }
    return `${Math.round(kmh)} km/h`;
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, val] of Object.entries(attrs)) {
      el.setAttribute(key, String(val));
    }
    return el;
  }

  function buildWeatherIcon(kind, className) {
    const svg = svgEl("svg", {
      viewBox: "0 0 64 64",
      class: className,
      "aria-hidden": "true",
    });

    if (kind === "clear") {
      svg.appendChild(svgEl("circle", { cx: 32, cy: 32, r: 13, fill: "#f59e0b" }));
      const rays = [
        [32, 6, 32, 13],
        [32, 51, 32, 58],
        [6, 32, 13, 32],
        [51, 32, 58, 32],
        [14, 14, 19, 19],
        [45, 45, 50, 50],
        [50, 14, 45, 19],
        [19, 45, 14, 50],
      ];
      for (const [x1, y1, x2, y2] of rays) {
        svg.appendChild(
          svgEl("line", {
            x1,
            y1,
            x2,
            y2,
            stroke: "#f59e0b",
            "stroke-width": 4,
            "stroke-linecap": "round",
          })
        );
      }
      return svg;
    }

    if (kind === "night") {
      svg.appendChild(
        svgEl("path", {
          d: "M39 14a18 18 0 1 0 11 32 15 15 0 0 1-11-32Z",
          fill: "#fbbf24",
        })
      );
      return svg;
    }

    if (kind === "partly") {
      svg.appendChild(svgEl("circle", { cx: 24, cy: 23, r: 10, fill: "#f59e0b" }));
    }

    svg.appendChild(
      svgEl("path", {
        d: "M20 46h26a10 10 0 0 0 1-19.95A13 13 0 0 0 21.5 23 11 11 0 0 0 20 46Z",
        fill: "#94a3b8",
      })
    );

    if (kind === "rain") {
      for (const x of [24, 33, 42]) {
        svg.appendChild(
          svgEl("line", {
            x1: x,
            y1: 50,
            x2: x - 3,
            y2: 58,
            stroke: "#0284c7",
            "stroke-width": 3.5,
            "stroke-linecap": "round",
          })
        );
      }
    } else if (kind === "snow") {
      for (const cx of [23, 33, 43]) {
        svg.appendChild(svgEl("circle", { cx, cy: 54, r: 2.8, fill: "#38bdf8" }));
      }
    } else if (kind === "storm") {
      svg.appendChild(
        svgEl("polygon", {
          points: "33,45 26,55 32,55 29,62 40,51 34,51",
          fill: "#f59e0b",
        })
      );
    } else if (kind === "fog") {
      for (const y of [51, 57]) {
        svg.appendChild(
          svgEl("line", {
            x1: 18,
            y1: y,
            x2: 46,
            y2: y,
            stroke: "#94a3b8",
            "stroke-width": 3,
            "stroke-linecap": "round",
          })
        );
      }
    }

    return svg;
  }

  function showStatus(message, kind) {
    statusBanner.textContent = message;
    statusBanner.className = `status-banner is-${kind}`;
    statusBanner.hidden = false;
  }

  function hideStatus() {
    statusBanner.hidden = true;
    statusBanner.textContent = "";
  }

  function renderCurrentWeather(location, weather) {
    const current = weather.current;
    const cond = describeWeather(current.weather_code, current.is_day);

    const leftCol = document.createElement("div");
    leftCol.className = "current-location";

    const placeHeading = document.createElement("h2");
    const regionPart = location.admin1 ? `${location.admin1}, ` : "";
    placeHeading.textContent = `${location.name}, ${regionPart}${location.country}`;

    const observed = document.createElement("p");
    observed.className = "current-sub";
    observed.textContent = `Updated ${current.time.replace("T", " ")} (${weather.timezone_abbreviation || "local"})`;

    const mainRow = document.createElement("div");
    mainRow.className = "current-main";
    mainRow.appendChild(buildWeatherIcon(cond.kind, "weather-icon"));

    const tempWrap = document.createElement("div");
    const tempValue = document.createElement("p");
    tempValue.className = "current-temp";
    tempValue.textContent = formatTemp(current.temperature_2m);

    const condLabel = document.createElement("p");
    condLabel.className = "current-condition";
    condLabel.textContent = cond.label;

    tempWrap.append(tempValue, condLabel);
    mainRow.appendChild(tempWrap);
    leftCol.append(placeHeading, observed, mainRow);

    const metricsList = document.createElement("dl");
    metricsList.className = "current-metrics";

    const metrics = [
      ["Feels Like", formatTemp(current.apparent_temperature)],
      ["Humidity", `${current.relative_humidity_2m}%`],
      ["Wind", formatWind(current.wind_speed_10m)],
      [
        "Today Range",
        `${formatTemp(weather.daily.temperature_2m_min[0])} / ${formatTemp(
          weather.daily.temperature_2m_max[0]
        )}`,
      ],
    ];

    for (const [label, value] of metrics) {
      const tile = document.createElement("div");
      tile.className = "metric-tile";
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = value;
      tile.append(dt, dd);
      metricsList.appendChild(tile);
    }

    currentSection.replaceChildren(leftCol, metricsList);
    currentSection.hidden = false;
  }

  function renderForecast(weather) {
    const daily = weather.daily;
    const fragment = document.createDocumentFragment();

    for (let i = 0; i < daily.time.length; i += 1) {
      const dateStr = daily.time[i];
      const dateObj = new Date(`${dateStr}T12:00:00`);
      const dayName =
        i === 0
          ? "Today"
          : dateObj.toLocaleDateString(undefined, { weekday: "short" });
      const shortDate = dateObj.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      });

      const cond = describeWeather(daily.weather_code[i], 1);
      const rainChance = daily.precipitation_probability_max?.[i] ?? 0;

      const card = document.createElement("article");
      card.className = "forecast-card";

      const dayEl = document.createElement("p");
      dayEl.className = "forecast-day";
      dayEl.textContent = dayName;

      const dateEl = document.createElement("p");
      dateEl.className = "forecast-date";
      dateEl.textContent = shortDate;

      const icon = buildWeatherIcon(cond.kind, "forecast-icon");

      const labelEl = document.createElement("p");
      labelEl.className = "forecast-label";
      labelEl.textContent = cond.label;

      const temps = document.createElement("p");
      temps.className = "forecast-temps";

      const high = document.createElement("span");
      high.className = "temp-high";
      high.textContent = formatTemp(daily.temperature_2m_max[i]);

      const low = document.createElement("span");
      low.className = "temp-low";
      low.textContent = formatTemp(daily.temperature_2m_min[i]);

      temps.append(high, low);

      const rainEl = document.createElement("p");
      rainEl.className = "forecast-rain";
      rainEl.textContent = `${rainChance}% precip`;

      card.append(dayEl, dateEl, icon, labelEl, temps, rainEl);
      fragment.appendChild(card);
    }

    forecastTimezone.textContent = `Timezone: ${weather.timezone}`;
    forecastGrid.replaceChildren(fragment);
    forecastSection.hidden = false;
  }

  function renderAll() {
    if (!lastPayload) return;
    renderCurrentWeather(lastPayload.location, lastPayload.weather);
    renderForecast(lastPayload.weather);
  }

  function validateCityInput(rawCity) {
    const trimmed = rawCity.trim();
    if (trimmed.length < 2) {
      return { valid: false, error: "Please enter at least 2 characters for a city name." };
    }
    if (!/^[\p{L}\s.'-]+$/u.test(trimmed)) {
      return {
        valid: false,
        error: "City names can only include letters, spaces, periods, hyphens, or apostrophes.",
      };
    }
    return { valid: true, value: trimmed };
  }

  async function fetchCityWeather(rawCity) {
    const validation = validateCityInput(rawCity);
    if (!validation.valid) {
      showStatus(validation.error, "error");
      cityInput.focus();
      return;
    }

    if (activeController) {
      activeController.abort();
    }
    activeController = new AbortController();
    const { signal } = activeController;

    searchBtn.disabled = true;
    showStatus(`Fetching live weather for "${validation.value}"...`, "loading");

    try {
      const geoUrl = `${GEO_ENDPOINT}?name=${encodeURIComponent(
        validation.value
      )}&count=1&language=en&format=json`;
      const geoResponse = await fetch(geoUrl, { signal });
      if (!geoResponse.ok) {
        throw new Error(`Geocoding service returned HTTP ${geoResponse.status}.`);
      }

      const geoData = await geoResponse.json();
      if (!geoData.results || geoData.results.length === 0) {
        throw new Error(`No matching city found for "${validation.value}". Try another spelling.`);
      }

      const location = geoData.results[0];
      const wxUrl = `${FORECAST_ENDPOINT}?latitude=${location.latitude}&longitude=${location.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=5&timezone=auto`;

      const wxResponse = await fetch(wxUrl, { signal });
      if (!wxResponse.ok) {
        throw new Error(`Weather API returned HTTP ${wxResponse.status}.`);
      }

      const weather = await wxResponse.json();
      lastPayload = { location, weather };
      try {
        window.localStorage.setItem(STORAGE_KEY, location.name);
      } catch {
        // Ignore storage errors in private browsing.
      }

      hideStatus();
      renderAll();
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      currentSection.hidden = true;
      forecastSection.hidden = true;
      showStatus(
        err instanceof Error
          ? err.message
          : "Unable to fetch weather data right now. Please check your connection.",
        "error"
      );
    } finally {
      searchBtn.disabled = false;
    }
  }

  function setUnit(nextUnit) {
    if (unit === nextUnit) return;
    unit = nextUnit;
    unitCBtn.classList.toggle("is-active", unit === "C");
    unitFBtn.classList.toggle("is-active", unit === "F");
    unitCBtn.setAttribute("aria-pressed", String(unit === "C"));
    unitFBtn.setAttribute("aria-pressed", String(unit === "F"));
    renderAll();
  }

  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    fetchCityWeather(cityInput.value);
  });

  for (const button of quickCityButtons) {
    button.addEventListener("click", () => {
      const city = button.dataset.city || "";
      cityInput.value = city;
      fetchCityWeather(city);
    });
  }

  unitCBtn.addEventListener("click", () => setUnit("C"));
  unitFBtn.addEventListener("click", () => setUnit("F"));

  let initialCity = "London";
  try {
    initialCity = window.localStorage.getItem(STORAGE_KEY) || "London";
  } catch {
    initialCity = "London";
  }
  cityInput.value = initialCity;
  fetchCityWeather(initialCity);
})();
