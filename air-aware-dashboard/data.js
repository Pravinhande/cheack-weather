// Scientific reference data, US EPA AQI calculator, pollution factors,
// organ-system health impacts, vulnerable group guidance, and offline fallback profiles.

export const PRESET_CITIES = {
  Pune: { name: "Pune", country: "India", lat: 18.5204, lon: 73.8567 },
  Delhi: { name: "Delhi", country: "India", lat: 28.6139, lon: 77.209 },
  Mumbai: { name: "Mumbai", country: "India", lat: 19.076, lon: 72.8777 },
  London: { name: "London", country: "United Kingdom", lat: 51.5072, lon: -0.1276 },
  Tokyo: { name: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503 },
  "New York": { name: "New York", country: "United States", lat: 40.7128, lon: -74.006 },
  Beijing: { name: "Beijing", country: "China", lat: 39.9042, lon: 116.4074 }
};

export const AQI_CATEGORIES = [
  {
    max: 50,
    label: "Good",
    color: "#10b981",
    summary: "Air quality is satisfactory, and air pollution poses little or no risk for most people."
  },
  {
    max: 100,
    label: "Moderate",
    color: "#eab308",
    summary: "Air quality is acceptable, though unusually sensitive people may experience mild respiratory irritation."
  },
  {
    max: 150,
    label: "Unhealthy for Sensitive Groups",
    color: "#f97316",
    summary: "Children, older adults, and people with asthma or heart disease may experience breathing discomfort."
  },
  {
    max: 200,
    label: "Unhealthy",
    color: "#ef4444",
    summary: "Everyone may begin to experience health effects; sensitive groups face more serious symptoms."
  },
  {
    max: 300,
    label: "Very Unhealthy",
    color: "#9333ea",
    summary: "Health alert: risk of respiratory and cardiovascular distress increases across the entire population."
  },
  {
    max: 500,
    label: "Hazardous",
    color: "#881337",
    summary: "Emergency conditions: everyone is likely to be affected even during brief outdoor exposure."
  }
];

export function getAqiCategory(aqi) {
  return AQI_CATEGORIES.find((c) => aqi <= c.max) || AQI_CATEGORIES[AQI_CATEGORIES.length - 1];
}

// Linear interpolation across EPA breakpoints
function calcSubIndex(conc, breakpoints) {
  if (conc == null || Number.isNaN(conc)) return 0;
  const val = Math.max(0, conc);
  for (const [cLow, cHigh, iLow, iHigh] of breakpoints) {
    if (val <= cHigh) {
      return Math.round(((iHigh - iLow) / (cHigh - cLow)) * (val - cLow) + iLow);
    }
  }
  return 500;
}

// Updated US EPA PM2.5 (2024) and standard gaseous pollutant breakpoints
const PM25_BP = [
  [0, 9.0, 0, 50],
  [9.1, 35.4, 51, 100],
  [35.5, 55.4, 101, 150],
  [55.5, 125.4, 151, 200],
  [125.5, 225.4, 201, 300],
  [225.5, 500.4, 301, 500]
];

const PM10_BP = [
  [0, 54, 0, 50],
  [55, 154, 51, 100],
  [155, 254, 101, 150],
  [255, 354, 151, 200],
  [355, 424, 201, 300],
  [425, 604, 301, 500]
];

// O3 in ppb (1 ppb O3 ≈ 1.96 µg/m³)
const O3_PPB_BP = [
  [0, 54, 0, 50],
  [55, 70, 51, 100],
  [71, 85, 101, 150],
  [86, 105, 151, 200],
  [106, 200, 201, 300]
];

// NO2 in ppb (1 ppb NO2 ≈ 1.88 µg/m³)
const NO2_PPB_BP = [
  [0, 53, 0, 50],
  [54, 100, 51, 100],
  [101, 360, 101, 150],
  [361, 649, 151, 200],
  [650, 1249, 201, 300],
  [1250, 2049, 301, 500]
];

// SO2 in ppb (1 ppb SO2 ≈ 2.62 µg/m³)
const SO2_PPB_BP = [
  [0, 35, 0, 50],
  [36, 75, 51, 100],
  [76, 185, 101, 150],
  [186, 304, 151, 200],
  [305, 604, 201, 300]
];

// CO in ppm (1 ppm CO ≈ 1145 µg/m³)
const CO_PPM_BP = [
  [0, 4.4, 0, 50],
  [4.5, 9.4, 51, 100],
  [9.5, 12.4, 101, 150],
  [12.5, 15.4, 151, 200],
  [15.5, 30.4, 201, 300],
  [30.5, 50.4, 301, 500]
];

export function computeUsAqi(reading) {
  const pm25 = Number(reading.pm2_5 ?? 0);
  const pm10 = Number(reading.pm10 ?? 0);
  const o3Ppb = Number(reading.ozone ?? 0) / 1.96;
  const no2Ppb = Number(reading.nitrogen_dioxide ?? 0) / 1.88;
  const so2Ppb = Number(reading.sulphur_dioxide ?? 0) / 2.62;
  const coPpm = Number(reading.carbon_monoxide ?? 0) / 1145;

  const subIndices = [
    { key: "PM2.5", val: calcSubIndex(Math.round(pm25 * 10) / 10, PM25_BP) },
    { key: "PM10", val: calcSubIndex(Math.round(pm10), PM10_BP) },
    { key: "O₃", val: calcSubIndex(Math.round(o3Ppb), O3_PPB_BP) },
    { key: "NO₂", val: calcSubIndex(Math.round(no2Ppb), NO2_PPB_BP) },
    { key: "SO₂", val: calcSubIndex(Math.round(so2Ppb), SO2_PPB_BP) },
    { key: "CO", val: calcSubIndex(Math.round(coPpm * 10) / 10, CO_PPM_BP) }
  ];

  subIndices.sort((a, b) => b.val - a.val);
  return {
    aqi: subIndices[0].val,
    dominant: subIndices[0].key
  };
}

export const POLLUTANT_META = [
  {
    key: "pm2_5",
    label: "PM2.5",
    name: "Fine Particulate Matter",
    unit: "µg/m³",
    whoLimit: 15, // WHO 2021 24-hour guideline
    desc: "Microscopic particles (<2.5 µm) from exhaust, smoke & industry that cross from lungs into the bloodstream."
  },
  {
    key: "pm10",
    label: "PM10",
    name: "Coarse Particulate Matter",
    unit: "µg/m³",
    whoLimit: 45, // WHO 2021 24-hour guideline
    desc: "Inhalable dust, pollen & construction grit (<10 µm) that irritate nasal passages, throat, and bronchi."
  },
  {
    key: "nitrogen_dioxide",
    label: "NO₂",
    name: "Nitrogen Dioxide",
    unit: "µg/m³",
    whoLimit: 25, // WHO 2021 24-hour guideline
    desc: "Traffic & fossil-fuel combustion gas that inflames airways and lowers resistance to respiratory infections."
  },
  {
    key: "ozone",
    label: "O₃",
    name: "Ground-Level Ozone",
    unit: "µg/m³",
    whoLimit: 100, // WHO 8-hour guideline
    desc: "Formed when sunlight reacts with vehicle & industrial fumes; triggers chest tightness and asthma attacks."
  },
  {
    key: "sulphur_dioxide",
    label: "SO₂",
    name: "Sulfur Dioxide",
    unit: "µg/m³",
    whoLimit: 40, // WHO 2021 24-hour guideline
    desc: "Emitted by coal power plants, refineries & ships; causes rapid airway constriction and acid haze."
  },
  {
    key: "carbon_monoxide",
    label: "CO",
    name: "Carbon Monoxide",
    unit: "µg/m³",
    whoLimit: 4000, // WHO 24-hour guideline (4 mg/m³)
    desc: "Colorless gas from incomplete fuel combustion that reduces oxygen delivery to heart and brain tissue."
  }
];

export const POLLUTION_FACTORS = [
  {
    title: "Vehicular Traffic & Diesel Exhaust",
    share: "25–40% Urban Share",
    desc: "Tailpipe emissions, idling congestion, brake dust, and tire wear release concentrated NO₂, CO, and ultrafine soot directly at street breathing height.",
    tags: ["PM2.5", "NO₂", "CO"]
  },
  {
    title: "Industry, Power Plants & Generators",
    share: "20–30% Share",
    desc: "Coal combustion, brick kilns, manufacturing boilers, and diesel backup generators emit sulfur dioxide, heavy metals, and secondary sulfate particles.",
    tags: ["SO₂", "PM2.5", "NO₂"]
  },
  {
    title: "Construction & Unpaved Road Dust",
    share: "15–25% Share",
    desc: "Demolition, cement mixing, earthmoving, and vehicle-resuspended road silt spike coarse PM10 levels, especially in dry windy conditions.",
    tags: ["PM10", "PM2.5"]
  },
  {
    title: "Crop Residue & Open Waste Burning",
    share: "Seasonal Spike",
    desc: "Agricultural stubble burning, open trash fires, and solid-fuel cooking emit dense smoke plumes rich in black carbon and toxic organics.",
    tags: ["PM2.5", "CO", "Black Carbon"]
  },
  {
    title: "Sunlight & Photochemical Smog",
    share: "Afternoon Peak",
    desc: "Intense UV sunlight cooks nitrogen oxides and volatile solvents into ground-level ozone (O₃), making clear sunny afternoons deceptive.",
    tags: ["O₃", "VOCs"]
  },
  {
    title: "Weather Traps & Temperature Inversions",
    share: "Multiplier",
    desc: "Calm winds and cool winter nights create a warm air lid above cities, trapping daily emissions near the ground instead of dispersing them.",
    tags: ["Low Wind", "Inversion"]
  }
];

export const ORGAN_IMPACTS = {
  lungs: {
    title: "Lungs & Lower Airways",
    summary: "Fine PM2.5 particles bypass nasal hairs and lodge deep inside alveoli, while ozone and NO₂ chemically irritate bronchial linings.",
    shortTerm: ["Coughing & wheezing", "Shortness of breath", "Asthma flare-ups"],
    longTerm: ["Chronic bronchitis / COPD", "Reduced lung growth in kids", "Elevated lung cancer risk"]
  },
  heart: {
    title: "Heart & Circulatory System",
    summary: "Ultrafine particles cross lung membranes into the bloodstream, triggering systemic inflammation, vessel stiffness, and clotting risk.",
    shortTerm: ["Blood pressure spikes", "Irregular heart rhythm", "Reduced oxygen supply"],
    longTerm: ["Coronary artery disease", "Higher heart attack risk", "Elevated stroke risk"]
  },
  brain: {
    title: "Brain & Nervous System",
    summary: "Nanoparticles travel via the bloodstream and olfactory nerve, driving neuro-inflammation and oxidative stress.",
    shortTerm: ["Headaches & fatigue", "Reduced concentration", "Sleep disturbance"],
    longTerm: ["Accelerated cognitive decline", "Higher dementia risk", "Developmental delays in children"]
  },
  eyes: {
    title: "Eyes, Nose & Throat",
    summary: "Coarse dust (PM10), acid gases (SO₂), and ground-level ozone directly contact sensitive mucosal membranes.",
    shortTerm: ["Burning or watery eyes", "Sore throat & nasal congestion", "Sinus inflammation"],
    longTerm: ["Chronic allergic rhinitis", "Persistent dry-eye syndrome", "Weakened mucosal immunity"]
  }
};

export const GROUP_GUIDANCE = {
  general: {
    name: "General Public",
    reason: "Even healthy adults experience silent airway inflammation when PM2.5 exceeds WHO limits.",
    advice: {
      low: ["Great conditions for outdoor exercise, walking, and opening windows for fresh ventilation."],
      moderate: ["Outdoor activity is fine; consider shifting heavy runs away from busy highway corridors."],
      elevated: ["Shorten intense outdoor workouts, keep car ventilation on recirculate in traffic, and monitor symptoms."],
      high: ["Move exercise indoors, wear a well-fitted N95/KN95 mask outdoors, and close street-facing windows."]
    }
  },
  children: {
    name: "Children & Infants",
    reason: "Kids breathe faster per kilogram of body weight and their lungs and immune systems are still developing.",
    advice: {
      low: ["Ideal conditions for outdoor play and school sports."],
      moderate: ["Normal outdoor play is safe; hydrate well and avoid idling school-bus drop-off zones."],
      elevated: ["Limit prolonged vigorous outdoor play; watch for coughing or unusual fatigue."],
      high: ["Keep play and sports indoors with filtered air; use pediatric-sized respirator masks if travel is unavoidable."]
    }
  },
  elderly: {
    name: "Older Adults (65+)",
    reason: "Age-related declines in lung elasticity and cardiovascular reserve heighten sensitivity to particulate surges.",
    advice: {
      low: ["Safe for morning walks and outdoor socializing."],
      moderate: ["Enjoy light outdoor walks during mid-morning when traffic and inversions ease."],
      elevated: ["Avoid outdoor exertion during morning/evening rush hours; keep prescribed inhalers or cardiac meds handy."],
      high: ["Stay indoors in a clean-air room, run a HEPA purifier if available, and seek care if chest discomfort occurs."]
    }
  },
  respiratory: {
    name: "People with Asthma / COPD",
    reason: "NO₂, O₃, and PM2.5 directly trigger bronchospasm and mucus overproduction in hyper-reactive airways.",
    advice: {
      low: ["Low environmental trigger load; continue routine controller medications."],
      moderate: ["Carry your quick-relief inhaler outdoors and prefer parks over busy roads."],
      elevated: ["High trigger risk: reduce outdoor exposure, keep rescue inhaler accessible, and wear an N95 outdoors."],
      high: ["Stay indoors with windows sealed and HEPA filtration; follow your asthma/COPD action plan closely."]
    }
  },
  heart: {
    name: "Cardiovascular Conditions",
    reason: "Fine particles raise blood pressure and vascular inflammation within hours of exposure.",
    advice: {
      low: ["Favorable air for prescribed daily walking routines."],
      moderate: ["Avoid heavy exertion near diesel traffic; monitor blood pressure normally."],
      elevated: ["Switch strenuous activity indoors and avoid smoky or congested areas."],
      high: ["Remain indoors with filtered air; report chest tightness, palpitations, or dizziness promptly."]
    }
  },
  outdoor: {
    name: "Outdoor Workers & Athletes",
    reason: "Deep, rapid breathing during physical effort draws 5–10× more pollutants deep into the lungs.",
    advice: {
      low: ["Peak training and outdoor work conditions."],
      moderate: ["Schedule high-intensity intervals during lower-traffic hours and away from dusty sites."],
      elevated: ["Take frequent indoor breaks, reduce workout intensity, and wear a valved/breathable N95/FFP2 in dust/traffic."],
      high: ["Postpone outdoor races or heavy labor; use certified N95/FFP2 respiratory protection if outdoor work is essential."]
    }
  }
};

export const QUIZ_QUESTIONS = [
  {
    q: "Which pollutant is small enough to pass through lung alveoli directly into your bloodstream?",
    options: ["PM10 (Coarse dust)", "PM2.5 (Fine particulate matter)", "Nitrogen gas (N₂)", "Water vapor"],
    answer: 1,
    explain: "PM2.5 particles are smaller than 2.5 micrometers — about 30× thinner than a human hair — allowing them to enter the bloodstream and affect the heart and brain."
  },
  {
    q: "True or False: If the sky looks bright blue and clear, the air is guaranteed to be healthy.",
    options: ["True — polluted air is always smoky", "False — invisible gases like O₃, NO₂, and CO can still be high"],
    answer: 1,
    explain: "Ground-level ozone (O₃) peaks on sunny afternoons, and toxic gases like CO and NO₂ are invisible or faint even at harmful levels."
  },
  {
    q: "Why does air pollution often worsen on calm, cold winter mornings?",
    options: [
      "Temperature inversions trap cool, polluted air beneath a warm air lid",
      "Trees emit more CO₂ in winter",
      "Sunlight destroys oxygen at low temperatures"
    ],
    answer: 0,
    explain: "During a temperature inversion with low wind, vertical air mixing stops — trapping morning traffic and heating smoke close to the ground."
  },
  {
    q: "Which mask type effectively filters fine PM2.5 particles?",
    options: ["Single-layer cloth mask", "Loose surgical mask", "Well-fitted N95 / KN95 / FFP2 respirator"],
    answer: 2,
    explain: "Certified N95/KN95/FFP2 respirators use electrostatic filter media and a tight facial seal to block 95%+ of microscopic PM2.5 particles."
  },
  {
    q: "What is the WHO 2021 24-hour guideline limit for PM2.5?",
    options: ["15 µg/m³", "100 µg/m³", "250 µg/m³"],
    answer: 0,
    explain: "The World Health Organization sets 15 µg/m³ as the 24-hour guideline limit for PM2.5 (and 5 µg/m³ annual average) based on health evidence."
  }
];

// Built-in fallback profiles used only if live Open-Meteo network requests are unreachable
export function buildFallbackCityData(cityName) {
  const profiles = {
    Pune: { pm2_5: 38.4, pm10: 76.0, no2: 34.0, o3: 68.0, so2: 14.0, co: 720, temp: 26.5, wind: 9.2, humidity: 54 },
    Delhi: { pm2_5: 112.0, pm10: 218.0, no2: 68.0, o3: 58.0, so2: 24.0, co: 1650, temp: 18.2, wind: 4.1, humidity: 68 },
    Mumbai: { pm2_5: 44.0, pm10: 94.0, no2: 41.0, o3: 62.0, so2: 18.0, co: 890, temp: 29.1, wind: 14.5, humidity: 71 },
    London: { pm2_5: 11.2, pm10: 21.0, no2: 26.0, o3: 54.0, so2: 5.0, co: 310, temp: 11.4, wind: 18.6, humidity: 76 },
    Tokyo: { pm2_5: 14.8, pm10: 26.5, no2: 28.0, o3: 64.0, so2: 6.2, co: 340, temp: 15.0, wind: 13.4, humidity: 58 },
    "New York": { pm2_5: 12.6, pm10: 24.0, no2: 29.0, o3: 61.0, so2: 4.5, co: 360, temp: 13.2, wind: 16.0, humidity: 60 },
    Beijing: { pm2_5: 62.5, pm10: 118.0, no2: 49.0, o3: 52.0, so2: 19.0, co: 1120, temp: 9.5, wind: 6.8, humidity: 48 }
  };

  const base = profiles[cityName] || profiles.Pune;
  const now = new Date();
  const hourly = {
    time: [],
    pm2_5: [],
    pm10: [],
    nitrogen_dioxide: [],
    ozone: [],
    sulphur_dioxide: [],
    carbon_monoxide: []
  };

  for (let i = 23; i >= 0; i--) {
    const t = new Date(now.getTime() - i * 3600 * 1000);
    const hr = t.getHours();
    const rushFactor = (hr >= 8 && hr <= 10) || (hr >= 18 && hr <= 21) ? 1.24 : hr >= 13 && hr <= 16 ? 0.86 : 0.96;
    const ozoneFactor = hr >= 12 && hr <= 16 ? 1.32 : 0.78;
    const wave = 1 + Math.sin(i * 0.5) * 0.08;

    hourly.time.push(t.toISOString());
    hourly.pm2_5.push(Math.round(base.pm2_5 * rushFactor * wave * 10) / 10);
    hourly.pm10.push(Math.round(base.pm10 * rushFactor * wave * 10) / 10);
    hourly.nitrogen_dioxide.push(Math.round(base.no2 * rushFactor * 10) / 10);
    hourly.ozone.push(Math.round(base.o3 * ozoneFactor * 10) / 10);
    hourly.sulphur_dioxide.push(Math.round(base.so2 * wave * 10) / 10);
    hourly.carbon_monoxide.push(Math.round(base.co * rushFactor));
  }

  return {
    isFallback: true,
    current: {
      pm2_5: base.pm2_5,
      pm10: base.pm10,
      nitrogen_dioxide: base.no2,
      ozone: base.o3,
      sulphur_dioxide: base.so2,
      carbon_monoxide: base.co,
      time: now.toISOString()
    },
    weather: {
      temperature_2m: base.temp,
      wind_speed_10m: base.wind,
      relative_humidity_2m: base.humidity
    },
    hourly
  };
}
