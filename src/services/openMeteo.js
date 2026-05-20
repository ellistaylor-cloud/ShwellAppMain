import { getFallbackForecast } from '../data/forecast.js';

const MARINE_URL = 'https://marine-api.open-meteo.com/v1/marine';
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';

const MARINE_FIELDS = [
  'wave_height',
  'wave_direction',
  'wave_period',
  'swell_wave_height',
  'swell_wave_direction',
  'swell_wave_period',
];

const WEATHER_FIELDS = [
  'wind_speed_10m',
  'wind_direction_10m',
  'temperature_2m',
];

function buildUrl(baseUrl, spot, hourlyFields, extraParams = {}) {
  const params = new URLSearchParams({
    latitude: String(spot.latitude),
    longitude: String(spot.longitude),
    hourly: hourlyFields.join(','),
    forecast_days: '3',
    timezone: 'auto',
    ...extraParams,
  });

  return `${baseUrl}?${params.toString()}`;
}

async function fetchJson(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Open-Meteo request failed: ${response.status}`);
  }

  return response.json();
}

function firstValidIndex(hourly, fields) {
  const times = hourly?.time ?? [];

  return times.findIndex((_, index) =>
    fields.some((field) => Number.isFinite(hourly?.[field]?.[index])),
  );
}

function valueAt(hourly, field, index) {
  const value = hourly?.[field]?.[index];
  return Number.isFinite(value) ? value : null;
}

function timeAt(marineHourly, weatherHourly, index) {
  return marineHourly?.time?.[index] ?? weatherHourly?.time?.[index] ?? null;
}

function averageConfidence(values) {
  const present = values.filter((value) => value !== null && value !== undefined).length;
  return Math.max(0.35, present / values.length);
}

function normalizeHour(marineHourly, weatherHourly, index) {
  return {
    time: timeAt(marineHourly, weatherHourly, index),
    waveHeight: valueAt(marineHourly, 'wave_height', index),
    waveDirection: valueAt(marineHourly, 'wave_direction', index),
    wavePeriod: valueAt(marineHourly, 'wave_period', index),
    swellHeight: valueAt(marineHourly, 'swell_wave_height', index),
    swellDirection: valueAt(marineHourly, 'swell_wave_direction', index),
    swellPeriod: valueAt(marineHourly, 'swell_wave_period', index),
    windSpeed: valueAt(weatherHourly, 'wind_speed_10m', index),
    windDirection: valueAt(weatherHourly, 'wind_direction_10m', index),
    temperature: valueAt(weatherHourly, 'temperature_2m', index),
  };
}

export function normalizeForecast({ marine, weather }) {
  const marineIndex = Math.max(0, firstValidIndex(marine?.hourly, MARINE_FIELDS));
  const weatherIndex = Math.max(0, firstValidIndex(weather?.hourly, WEATHER_FIELDS));
  const marineHourly = marine?.hourly;
  const weatherHourly = weather?.hourly;
  const hourCount = Math.max(marineHourly?.time?.length ?? 0, weatherHourly?.time?.length ?? 0);
  const sessions = Array.from({ length: hourCount }, (_, index) =>
    normalizeHour(marineHourly, weatherHourly, index),
  ).filter((session) => session.time);

  const forecast = {
    source: 'open-meteo',
    updatedAt: new Date().toISOString(),
    validTime: timeAt(marineHourly, weatherHourly, Math.min(marineIndex, weatherIndex)),
    sessions,
    ...normalizeHour(marineHourly, weatherHourly, Math.min(marineIndex, weatherIndex)),
  };

  forecast.confidence = averageConfidence([
    forecast.waveHeight,
    forecast.waveDirection,
    forecast.wavePeriod,
    forecast.swellHeight,
    forecast.swellDirection,
    forecast.swellPeriod,
    forecast.windSpeed,
    forecast.windDirection,
  ]);

  return forecast;
}

export async function fetchSpotForecast(spot) {
  try {
    const [marine, weather] = await Promise.all([
      fetchJson(buildUrl(MARINE_URL, spot, MARINE_FIELDS)),
      fetchJson(buildUrl(WEATHER_URL, spot, WEATHER_FIELDS, { wind_speed_unit: 'kmh' })),
    ]);

    return normalizeForecast({ marine, weather });
  } catch (error) {
    console.warn(`Using fallback forecast for ${spot.name}`, error);
    return getFallbackForecast(spot);
  }
}

export async function fetchForecastsForSpots(spots) {
  const entries = await Promise.all(
    spots.map(async (spot) => [spot.id, await fetchSpotForecast(spot)]),
  );

  return Object.fromEntries(entries);
}
