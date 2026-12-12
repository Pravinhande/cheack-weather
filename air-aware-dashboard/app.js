import {
  PRESET_CITIES,
  POLLUTANT_META,
  POLLUTION_FACTORS,
  ORGAN_IMPACTS,
  GROUP_GUIDANCE,
  QUIZ_QUESTIONS,
  computeUsAqi,
  getAqiCategory,
  buildFallbackCityData
} from "./data.js";

const state = {
  city: { ...PRESET_CITIES.Pune },
  aqi: 0,
  dominant: "PM2.5",
  current: null,
  weather: null,
  hourly: null,
  isFallback: false,
  chartMetric: "aqi",
  activeOrgan: "lungs",
  activeGroup: "general",
  quizIndex: 0,
  quizScore: 0,
  quizAnswered: false
};

// DOM Elements
const els = {
  citySearchForm: document.getElementById("citySearchForm"),
  citySearchInput: document.getElementById("citySearchInput"),
  searchSuggestions: document.getElementById("searchSuggestions"),
  geoLocateBtn: document.getElementById("geoLocateBtn"),
  quickCityChips: document.querySelectorAll(".quick-cities .chip"),
  dataSourceBanner: document.getElementById("dataSourceBanner"),
  dataSourceText: document.getElementById("dataSourceText"),
  activeCityName: document.getElementById("activeCityName"),
  activeTimestamp: document.getElementById("activeTimestamp"),
  aqiHeroCard: document.getElementById("aqiHeroCard"),
  aqiProgressArc: document.getElementById("aqiProgressArc"),
  aqiNeedle: document.getElementById("aqiNeedle"),
  aqiValue: document.getElementById("aqiValue"),
  aqiCategoryBadge: document.getElementById("aqiCategoryBadge"),
  aqiSummaryText: document.getElementById("aqiSummaryText"),
  dominantPollutant: document.getElementById("dominantPollutant"),
  whoRatio: document.getElementById("whoRatio"),
  cigEquivalent: document.getElementById("cigEquivalent"),
  weatherTemp: document.getElementById("weatherTemp"),
  weatherWind: document.getElementById("weatherWind"),
  weatherHumidity: document.getElementById("weatherHumidity"),
  dispersionStatus: document.getElementById("dispersionStatus"),
  dispersionNote: document.getElementById("dispersionNote"),
  pollutantsGrid: document.getElementById("pollutantsGrid"),
  trendChartSvg: document.getElementById("trendChartSvg"),
  chartTooltip: document.getElementById("chartTooltip"),
  chartToggles: document.querySelectorAll(".chart-toggle .toggle-btn"),
  factorsList: document.getElementById("factorsList"),
  organHotspots: document.querySelectorAll(".organ-hotspot"),
  organDetails: document.getElementById("organDetails"),
  healthCityLabel: document.getElementById("healthCityLabel"),
  healthAqiLabel: document.getElementById("healthAqiLabel"),
  groupTabs: document.querySelectorAll(".group-tab"),
  groupAdvicePanel: document.getElementById("groupAdvicePanel"),
  precautionLevelPill: document.getElementById("precautionLevelPill"),
  protectionChecklist: document.getElementById("protectionChecklist"),
  quizProgressPill: document.getElementById("quizProgressPill"),
  quizContainer: document.getElementById("quizContainer"),
  themeToggle: document.getElementById("themeToggle"),
  themeIconSun: document.getElementById("themeIconSun"),
  themeIconMoon: document.getElementById("themeIconMoon")
};

// --- Initialization ---
function init() {
  initTheme();
  renderFactors();
  renderOrganDetails(state.activeOrgan);
  renderQuiz();
  initSimulator();
  bindEvents();
  loadCityAirQuality(state.city);
}

// --- Theme Handling ---
function initTheme() {
  const saved = localStorage.getItem("airaware_theme") || "light";
  applyTheme(saved);
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("airaware_theme", theme);
  const isDark = theme === "dark";
  els.themeIconSun.classList.toggle("hidden", isDark);
  els.themeIconMoon.classList.toggle("hidden", !isDark);
}

// --- Events ---
function bindEvents() {
  els.themeToggle.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "dark" ? "light" : "dark");
  });

  // Quick city presets
  els.quickCityChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const name = chip.dataset.city;
      const preset = PRESET_CITIES[name];
      if (!preset) return;
      setActiveCityChip(name);
      loadCityAirQuality({ ...preset });
    });
  });

  // City search submit
  els.citySearchForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const query = els.citySearchInput.value.trim();
    if (!query) return;
    els.searchSuggestions.classList.add("hidden");
    const results = await searchCities(query);
    if (results.length > 0) {
      setActiveCityChip(results[0].name);
      loadCityAirQuality(results[0]);
    } else if (PRESET_CITIES[query]) {
      setActiveCityChip(query);
      loadCityAirQuality({ ...PRESET_CITIES[query] });
    } else {
      setDataBanner(true, `Could not find "${query}". Try another city name or choose a quick preset.`);
    }
  });

  // Live search autocomplete
  let searchTimer = null;
  els.citySearchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    const query = els.citySearchInput.value.trim();
    if (query.length < 2) {
      els.searchSuggestions.classList.add("hidden");
      return;
    }
    searchTimer = setTimeout(async () => {
      const results = await searchCities(query);
      renderSuggestions(results);
    }, 280);
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-input-wrap")) {
      els.searchSuggestions.classList.add("hidden");
    }
  });

  // Geolocation
  els.geoLocateBtn.addEventListener("click", () => {
    if (!navigator.geolocation) {
      setDataBanner(true, "Geolocation is not supported by this browser.");
      return;
    }
    setDataBanner(false, "Detecting your coordinates...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setActiveCityChip("");
        loadCityAirQuality({
          name: "Your Location",
          country: `${pos.coords.latitude.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°`,
          lat: pos.coords.latitude,
          lon: pos.coords.longitude
        });
      },
      () => {
        setDataBanner(true, "Location access denied or unavailable. Search a city manually.");
      },
      { timeout: 8000 }
    );
  });

  // Chart metric toggles
  els.chartToggles.forEach((btn) => {
    btn.addEventListener("click", () => {
      els.chartToggles.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.chartMetric = btn.dataset.metric;
      renderTrendChart();
    });
  });

  // Organ hotspots
  els.organHotspots.forEach((spot) => {
    const select = () => {
      els.organHotspots.forEach((s) => s.classList.remove("active"));
      spot.classList.add("active");
      state.activeOrgan = spot.dataset.organ;
      renderOrganDetails(state.activeOrgan);
    };
    spot.addEventListener("click", select);
    spot.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        select();
      }
    });
  });

  // Vulnerable group tabs
  els.groupTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      els.groupTabs.forEach((t) => {
        t.classList.remove("active");
        t.setAttribute("aria-selected", "false");
      });
      tab.classList.add("active");
      tab.setAttribute("aria-selected", "true");
      state.activeGroup = tab.dataset.group;
      renderGroupAdvice();
    });
  });
}

function setActiveCityChip(name) {
  els.quickCityChips.forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.city.toLowerCase() === name.toLowerCase());
  });
}

// --- API Integration (Open-Meteo Geocoding + Air Quality + Weather) ---
async function searchCities(query) {
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=5&language=en&format=json`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Geocoding failed");
    const data = await res.json();
    if (!data.results) return [];
    return data.results.map((r) => ({
      name: r.name,
      country: [r.admin1, r.country].filter(Boolean).join(", "),
      lat: r.latitude,
      lon: r.longitude
    }));
  } catch {
    // Fallback to matching preset cities
    return Object.values(PRESET_CITIES).filter((c) =>
      c.name.toLowerCase().includes(query.toLowerCase())
    );
  }
}

function renderSuggestions(results) {
  if (!results.length) {
    els.searchSuggestions.classList.add("hidden");
    return;
  }
  els.searchSuggestions.innerHTML = "";
  results.forEach((city) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "suggestion-item";
    btn.innerHTML = `<strong>${escapeHtml(city.name)}</strong><small>${escapeHtml(city.country)}</small>`;
    btn.addEventListener("click", () => {
      els.citySearchInput.value = city.name;
      els.searchSuggestions.classList.add("hidden");
      setActiveCityChip(city.name);
      loadCityAirQuality(city);
    });
    els.searchSuggestions.appendChild(btn);
  });
  els.searchSuggestions.classList.remove("hidden");
}

async function loadCityAirQuality(city) {
  state.city = city;
  els.activeCityName.textContent = city.country ? `${city.name}, ${city.country}` : city.name;
  setDataBanner(false, `Fetching live atmospheric readings for ${city.name}...`);

  const aqUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${city.lat}&longitude=${city.lon}` +
    `&current=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone` +
    `&hourly=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone` +
    `&past_hours=24&forecast_hours=1&timezone=auto`;

  const wxUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}` +
    `&current=temperature_2m,relative_humidity_2m,wind_speed_10m&timezone=auto`;

  try {
    const [aqRes, wxRes] = await Promise.all([fetch(aqUrl), fetch(wxUrl)]);
    if (!aqRes.ok || !wxRes.ok) throw new Error("API error");

    const [aqJson, wxJson] = await Promise.all([aqRes.json(), wxRes.json()]);
    state.current = aqJson.current;
    state.hourly = trimLast24Hours(aqJson.hourly);
    state.weather = wxJson.current;
    state.isFallback = false;

    setDataBanner(
      false,
      `Live data from Open-Meteo / Copernicus CAMS for ${city.name} (${city.lat.toFixed(2)}°, ${city.lon.toFixed(2)}°).`
    );
  } catch {
    const fallback = buildFallbackCityData(city.name);
    state.current = fallback.current;
    state.hourly = fallback.hourly;
    state.weather = fallback.weather;
    state.isFallback = true;

    setDataBanner(
      true,
      `Offline/reference mode active for ${city.name} (live API unreachable — displaying representative city profile).`
    );
  }

  const result = computeUsAqi(state.current);
  state.aqi = result.aqi;
  state.dominant = result.dominant;

  renderDashboard();
}

function trimLast24Hours(hourly) {
  const len = hourly.time.length;
  const start = Math.max(0, len - 24);
  const sliced = {};
  for (const key of Object.keys(hourly)) {
    sliced[key] = hourly[key].slice(start);
  }
  return sliced;
}

function setDataBanner(isFallback, text) {
  const dot = els.dataSourceBanner.querySelector(".status-dot");
  dot.classList.toggle("fallback", isFallback);
  els.dataSourceText.textContent = text;
}

// --- Rendering Overview ---
function renderDashboard() {
  renderAqiHero();
  renderWeatherCard();
  renderPollutantCards();
  renderTrendChart();
  renderGroupAdvice();
  renderProtectionChecklist();
}

function renderAqiHero() {
  const cat = getAqiCategory(state.aqi);
  const pm25 = Number(state.current.pm2_5 ?? 0);

  // Arc length is ~289 for radius 92 half-circle
  const ratio = Math.min(1, state.aqi / 350);
  const offset = 289 - ratio * 289;
  const angle = -90 + ratio * 180;

  els.aqiProgressArc.style.strokeDashoffset = offset.toFixed(1);
  els.aqiNeedle.setAttribute("transform", `rotate(${angle.toFixed(1)} 120 132)`);

  els.aqiValue.textContent = state.aqi;
  els.aqiCategoryBadge.textContent = cat.label;
  els.aqiCategoryBadge.style.background = cat.color;
  els.aqiHeroCard.style.borderTopColor = cat.color;
  els.aqiSummaryText.textContent = cat.summary;

  els.dominantPollutant.textContent = state.dominant;
  const whoMult = pm25 / 15;
  els.whoRatio.textContent = whoMult >= 1 ? `${whoMult.toFixed(1)}× limit` : `${Math.round(whoMult * 100)}% of limit`;

  // Berkeley Earth rule of thumb: ~22 µg/m³ PM2.5 per day ≈ 1 cigarette
  const cigs = (pm25 / 22).toFixed(1);
  els.cigEquivalent.textContent = `~${cigs} / day`;

  const ts = state.current.time ? new Date(state.current.time) : new Date();
  els.activeTimestamp.textContent = `Observed ${ts.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

  els.healthCityLabel.textContent = state.city.name;
  els.healthAqiLabel.textContent = `${state.aqi} (${cat.label})`;
}

function renderWeatherCard() {
  const temp = state.weather?.temperature_2m ?? "--";
  const wind = Number(state.weather?.wind_speed_10m ?? 0);
  const humidity = state.weather?.relative_humidity_2m ?? "--";

  els.weatherTemp.textContent = `${temp} °C`;
  els.weatherWind.textContent = `${wind} km/h`;
  els.weatherHumidity.textContent = `${humidity} %`;

  let status = "Moderate";
  let note = "Breezy conditions help dilute emissions, though busy streets can still form local hotspots.";
  if (wind < 8) {
    status = "Poor (Trapped)";
    note = "Weak winds (<8 km/h) allow traffic exhaust and dust to stagnate near breathing height.";
  } else if (wind >= 16) {
    status = "Good (Clearing)";
    note = "Stronger winds (>16 km/h) actively disperse smoke and particulate plumes away from ground level.";
  }

  els.dispersionStatus.textContent = status;
  els.dispersionNote.textContent = note;
}

function renderPollutantCards() {
  els.pollutantsGrid.innerHTML = "";
  POLLUTANT_META.forEach((meta) => {
    const raw = Number(state.current[meta.key] ?? 0);
    const val = raw >= 100 ? Math.round(raw) : Math.round(raw * 10) / 10;
    const pct = Math.min(100, Math.round((raw / meta.whoLimit) * 50)); // 100% WHO limit = 50% bar width, 2x = full
    const ratio = raw / meta.whoLimit;
    const barColor = ratio <= 0.7 ? "#10b981" : ratio <= 1.2 ? "#eab308" : ratio <= 2.5 ? "#f97316" : "#ef4444";

    const card = document.createElement("article");
    card.className = "pollutant-card";
    card.innerHTML = `
      <div class="pollutant-top">
        <div>
          <div class="pollutant-name">${meta.label}</div>
          <div class="pollutant-sub">${meta.name}</div>
        </div>
        <div class="pollutant-val">${val} <span style="font-size:0.74rem;font-weight:600;color:var(--text-muted)">${meta.unit}</span></div>
      </div>
      <div class="pollutant-bar" aria-hidden="true">
        <div class="pollutant-bar-fill" style="width:${Math.max(4, pct)}%;background:${barColor}"></div>
      </div>
      <div class="pollutant-meta">
        <span>WHO guideline: ${meta.whoLimit} ${meta.unit}</span>
        <strong>${ratio >= 1 ? `${ratio.toFixed(1)}× WHO` : "Within WHO"}</strong>
      </div>
      <p class="pollutant-desc">${meta.desc}</p>
    `;
    els.pollutantsGrid.appendChild(card);
  });
}

// --- 24-Hour Interactive SVG Chart ---
function renderTrendChart() {
  const hourly = state.hourly;
  if (!hourly || !hourly.time?.length) return;

  const points = hourly.time.map((t, idx) => {
    let val = 0;
    if (state.chartMetric === "aqi") {
      val = computeUsAqi({
        pm2_5: hourly.pm2_5[idx],
        pm10: hourly.pm10[idx],
        ozone: hourly.ozone[idx],
        nitrogen_dioxide: hourly.nitrogen_dioxide[idx],
        sulphur_dioxide: hourly.sulphur_dioxide[idx],
        carbon_monoxide: hourly.carbon_monoxide[idx]
      }).aqi;
    } else {
      val = Number(hourly[state.chartMetric][idx] ?? 0);
    }
    const label = new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return { label, val: Math.round(val * 10) / 10 };
  });

  const W = 840;
  const H = 240;
  const pad = { top: 20, right: 32, bottom: 32, left: 44 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const maxVal = Math.max(20, ...points.map((p) => p.val)) * 1.15;
  const coords = points.map((p, i) => ({
    x: pad.left + (i / Math.max(1, points.length - 1)) * plotW,
    y: pad.top + plotH - (p.val / maxVal) * plotH,
    ...p
  }));

  const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${pad.top + plotH} L${coords[0].x.toFixed(1)},${pad.top + plotH} Z`;

  // Horizontal grid lines
  const gridSteps = 4;
  let gridSvg = "";
  for (let i = 0; i <= gridSteps; i++) {
    const val = Math.round((maxVal / gridSteps) * i);
    const y = pad.top + plotH - (i / gridSteps) * plotH;
    gridSvg += `
      <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="var(--border)" stroke-dasharray="4 4"/>
      <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--text-muted)">${val}</text>
    `;
  }

  // X-axis labels every 4 hours
  let xLabelsSvg = "";
  coords.forEach((c, idx) => {
    if (idx % 4 === 0 || idx === coords.length - 1) {
      const anchor = idx === coords.length - 1 ? "end" : idx === 0 ? "start" : "middle";
      xLabelsSvg += `<text x="${c.x}" y="${H - 8}" text-anchor="${anchor}" font-size="11" fill="var(--text-muted)">${c.label}</text>`;
    }
  });

  // Interactive hover dots
  let dotsSvg = "";
  coords.forEach((c, idx) => {
    dotsSvg += `
      <circle class="chart-dot" data-idx="${idx}" cx="${c.x}" cy="${c.y}" r="4.5" fill="var(--accent)" stroke="var(--surface)" stroke-width="2" style="cursor:pointer"/>
    `;
  });

  els.trendChartSvg.innerHTML = `
    <defs>
      <linearGradient id="trendAreaGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.32"/>
        <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02"/>
      </linearGradient>
    </defs>
    ${gridSvg}
    ${xLabelsSvg}
    <path d="${areaPath}" fill="url(#trendAreaGrad)" />
    <path d="${linePath}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
    ${dotsSvg}
  `;

  els.trendChartSvg.querySelectorAll(".chart-dot").forEach((dot) => {
    dot.addEventListener("mouseenter", () => {
      const c = coords[Number(dot.dataset.idx)];
      const unit = state.chartMetric === "aqi" ? "US AQI" : "µg/m³";
      els.chartTooltip.textContent = `${c.label} — ${c.val} ${unit}`;
      els.chartTooltip.style.left = `${(c.x / W) * 100}%`;
      els.chartTooltip.style.top = `${(c.y / H) * 100}%`;
      els.chartTooltip.classList.remove("hidden");
    });
    dot.addEventListener("mouseleave", () => {
      els.chartTooltip.classList.add("hidden");
    });
  });
}

// --- Section 2: Factors & Simulator ---
function renderFactors() {
  els.factorsList.innerHTML = "";
  POLLUTION_FACTORS.forEach((f) => {
    const card = document.createElement("article");
    card.className = "factor-card";
    card.innerHTML = `
      <div class="factor-head">
        <h3>${f.title}</h3>
        <span class="factor-share">${f.share}</span>
      </div>
      <p>${f.desc}</p>
      <div class="factor-tags">
        ${f.tags.map((t) => `<span class="factor-tag">${t}</span>`).join("")}
      </div>
    `;
    els.factorsList.appendChild(card);
  });
}

function initSimulator() {
  const sliders = {
    traffic: document.getElementById("sliderTraffic"),
    industry: document.getElementById("sliderIndustry"),
    dust: document.getElementById("sliderDust"),
    burning: document.getElementById("sliderBurning"),
    wind: document.getElementById("sliderWind")
  };
  const labels = {
    traffic: document.getElementById("valTraffic"),
    industry: document.getElementById("valIndustry"),
    dust: document.getElementById("valDust"),
    burning: document.getElementById("valBurning"),
    wind: document.getElementById("valWind")
  };

  const simAqiValue = document.getElementById("simAqiValue");
  const simAqiBadge = document.getElementById("simAqiBadge");
  const simPm25 = document.getElementById("simPm25");
  const simNo2 = document.getElementById("simNo2");
  const simTopDriver = document.getElementById("simTopDriver");

  function updateSim() {
    const t = Number(sliders.traffic.value);
    const ind = Number(sliders.industry.value);
    const d = Number(sliders.dust.value);
    const b = Number(sliders.burning.value);
    const w = Number(sliders.wind.value);

    labels.traffic.textContent = `${t}%`;
    labels.industry.textContent = `${ind}%`;
    labels.dust.textContent = `${d}%`;
    labels.burning.textContent = `${b}%`;
    labels.wind.textContent = `${w}%`;

    // Dispersion factor: low wind traps pollutants (multiplier up to ~1.7x), strong wind disperses (~0.45x)
    const dispersionMult = 1.75 - (w / 100) * 1.3;

    const rawPm25 = (t * 0.28 + ind * 0.24 + d * 0.14 + b * 0.45) * dispersionMult;
    const rawPm10 = (t * 0.35 + ind * 0.25 + d * 0.95 + b * 0.5) * dispersionMult;
    const rawNo2 = (t * 0.62 + ind * 0.28 + b * 0.08) * dispersionMult;

    const { aqi } = computeUsAqi({
      pm2_5: rawPm25,
      pm10: rawPm10,
      nitrogen_dioxide: rawNo2
    });

    const cat = getAqiCategory(aqi);
    simAqiValue.textContent = aqi;
    simAqiBadge.textContent = cat.label;
    simAqiBadge.style.background = cat.color;
    simPm25.textContent = `${Math.round(rawPm25)} µg/m³`;
    simNo2.textContent = `${Math.round(rawNo2)} µg/m³`;

    const contributions = [
      { name: "Vehicular Traffic", score: t * 0.32 },
      { name: "Industry & Power", score: ind * 0.28 },
      { name: "Construction Dust", score: d * 0.22 },
      { name: "Biomass / Burning", score: b * 0.45 }
    ].sort((a, b2) => b2.score - a.score);
    simTopDriver.textContent = contributions[0].name;
  }

  Object.values(sliders).forEach((s) => s.addEventListener("input", updateSim));

  document.getElementById("resetSimulatorBtn").addEventListener("click", () => {
    sliders.traffic.value = 60;
    sliders.industry.value = 45;
    sliders.dust.value = 50;
    sliders.burning.value = 30;
    sliders.wind.value = 40;
    updateSim();
  });

  document.querySelectorAll(".sim-presets .chip-sm").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sc = btn.dataset.scenario;
      if (sc === "rush") {
        sliders.traffic.value = 92;
        sliders.industry.value = 55;
        sliders.dust.value = 65;
        sliders.burning.value = 25;
        sliders.wind.value = 30;
      } else if (sc === "inversion") {
        sliders.traffic.value = 70;
        sliders.industry.value = 65;
        sliders.dust.value = 55;
        sliders.burning.value = 80;
        sliders.wind.value = 8;
      } else if (sc === "ev") {
        sliders.traffic.value = 20;
        sliders.industry.value = 25;
        sliders.dust.value = 18;
        sliders.burning.value = 5;
        sliders.wind.value = 85;
      }
      updateSim();
    });
  });

  updateSim();
}

// --- Section 3: Health Risks ---
function renderOrganDetails(organKey) {
  const info = ORGAN_IMPACTS[organKey];
  if (!info) return;
  els.organDetails.innerHTML = `
    <h4>${info.title}</h4>
    <p>${info.summary}</p>
    <div class="risk-columns">
      <div class="risk-box">
        <strong>Short-Term Effects</strong>
        <ul>${info.shortTerm.map((item) => `<li>${item}</li>`).join("")}</ul>
      </div>
      <div class="risk-box">
        <strong>Long-Term Risks</strong>
        <ul>${info.longTerm.map((item) => `<li>${item}</li>`).join("")}</ul>
      </div>
    </div>
  `;
}

function getTierFromAqi(aqi) {
  if (aqi <= 50) return "low";
  if (aqi <= 100) return "moderate";
  if (aqi <= 150) return "elevated";
  return "high";
}

function renderGroupAdvice() {
  const group = GROUP_GUIDANCE[state.activeGroup];
  const tier = getTierFromAqi(state.aqi);
  const cat = getAqiCategory(state.aqi);
  const tips = group.advice[tier];

  els.groupAdvicePanel.innerHTML = `
    <div class="advice-level-row">
      <h4>${group.name}</h4>
      <span class="aqi-badge" style="background:${cat.color}">${cat.label} (AQI ${state.aqi})</span>
    </div>
    <p class="card-desc"><strong>Why this group is affected:</strong> ${group.reason}</p>
    <ul class="advice-list">
      ${tips.map((t) => `<li>${t}</li>`).join("")}
    </ul>
  `;
}

// --- Section 4: Protection Checklist & Quiz ---
function renderProtectionChecklist() {
  const tier = getTierFromAqi(state.aqi);
  const cat = getAqiCategory(state.aqi);
  els.precautionLevelPill.textContent = `${cat.label} Mode`;

  const checklists = {
    low: [
      "Open windows for 20–30 minutes to refresh stale indoor air.",
      "Great time for outdoor walks, cycling, and exercise.",
      "Keep checking daily AQI forecasts before planning long highway commutes."
    ],
    moderate: [
      "Prefer side streets or parks instead of congested main roads during walks.",
      "Switch car AC to recirculation mode when stuck in heavy traffic.",
      "Sensitive individuals should carry prescribed inhalers during outdoor effort."
    ],
    elevated: [
      "Wear a well-fitted N95/KN95/FFP2 respirator outdoors in traffic or hazy zones.",
      "Move vigorous cardio workouts indoors and keep windows closed during rush hours.",
      "Run a HEPA air purifier in bedrooms or living areas if available."
    ],
    high: [
      "Stay indoors as much as possible and seal window/door gaps against outdoor smoke.",
      "Wear an N95/KN95 mask for any essential outdoor trips — cloth masks do not block PM2.5.",
      "Avoid burning candles, incense, or frying without exhaust ventilation indoors."
    ]
  };

  els.protectionChecklist.innerHTML = checklists[tier]
    .map(
      (item, idx) => `
      <li>
        <span class="check-badge">${idx + 1}</span>
        <span>${item}</span>
      </li>`
    )
    .join("");
}

function renderQuiz() {
  if (state.quizIndex >= QUIZ_QUESTIONS.length) {
    els.quizProgressPill.textContent = "Completed";
    els.quizContainer.innerHTML = `
      <div class="quiz-question">You scored ${state.quizScore} out of ${QUIZ_QUESTIONS.length}!</div>
      <p class="card-desc" style="margin-bottom:1rem;">
        Understanding invisible pollutants like PM2.5, NO₂, and ozone is the first step to protecting your lungs and advocating for cleaner air.
      </p>
      <button type="button" id="restartQuizBtn" class="btn btn-primary">Retake Quiz</button>
    `;
    document.getElementById("restartQuizBtn").addEventListener("click", () => {
      state.quizIndex = 0;
      state.quizScore = 0;
      state.quizAnswered = false;
      renderQuiz();
    });
    return;
  }

  const item = QUIZ_QUESTIONS[state.quizIndex];
  els.quizProgressPill.textContent = `Question ${state.quizIndex + 1} of ${QUIZ_QUESTIONS.length}`;

  els.quizContainer.innerHTML = `
    <p class="quiz-question">${item.q}</p>
    <div class="quiz-options">
      ${item.options
        .map((opt, idx) => `<button type="button" class="quiz-option" data-idx="${idx}">${opt}</button>`)
        .join("")}
    </div>
    <div id="quizFeedback" class="quiz-feedback hidden"></div>
    <div class="quiz-footer">
      <span id="quizScoreText" style="font-size:0.8rem;color:var(--text-muted)">Score: ${state.quizScore}/${QUIZ_QUESTIONS.length}</span>
      <button type="button" id="nextQuizBtn" class="btn btn-secondary hidden">Next Question</button>
    </div>
  `;

  const options = els.quizContainer.querySelectorAll(".quiz-option");
  const feedback = document.getElementById("quizFeedback");
  const nextBtn = document.getElementById("nextQuizBtn");
  const quizScoreText = document.getElementById("quizScoreText");

  options.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.quizAnswered) return;
      state.quizAnswered = true;
      const chosen = Number(btn.dataset.idx);
      const isCorrect = chosen === item.answer;
      if (isCorrect) {
        state.quizScore += 1;
        quizScoreText.textContent = `Score: ${state.quizScore}/${QUIZ_QUESTIONS.length}`;
      }

      options.forEach((b, i) => {
        b.disabled = true;
        if (i === item.answer) b.classList.add("correct");
        else if (i === chosen && !isCorrect) b.classList.add("wrong");
      });

      feedback.textContent = `${isCorrect ? "Correct!" : "Not quite."} ${item.explain}`;
      feedback.classList.remove("hidden");
      nextBtn.classList.remove("hidden");
      if (state.quizIndex === QUIZ_QUESTIONS.length - 1) {
        nextBtn.textContent = "See Results";
      }
    });
  });

  nextBtn.addEventListener("click", () => {
    state.quizIndex += 1;
    state.quizAnswered = false;
    renderQuiz();
  });
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

init();
