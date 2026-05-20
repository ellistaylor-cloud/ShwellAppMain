export const MOCK_FORECASTS = {
  huntington: {
    source: 'mock',
    confidence: 0.72,
    waveHeight: 1.2,
    waveDirection: 220,
    wavePeriod: 10,
    swellHeight: 1,
    swellDirection: 215,
    swellPeriod: 12,
    windSpeed: 10,
    windDirection: 60,
    temperature: 19,
  },
  'steamer-lane': {
    source: 'mock',
    confidence: 0.74,
    waveHeight: 1.6,
    waveDirection: 285,
    wavePeriod: 12,
    swellHeight: 1.4,
    swellDirection: 290,
    swellPeriod: 14,
    windSpeed: 8,
    windDirection: 45,
    temperature: 14,
  },
  pipeline: {
    source: 'mock',
    confidence: 0.7,
    waveHeight: 2.2,
    waveDirection: 320,
    wavePeriod: 15,
    swellHeight: 2,
    swellDirection: 315,
    swellPeriod: 16,
    windSpeed: 13,
    windDirection: 120,
    temperature: 25,
  },
  waikiki: {
    source: 'mock',
    confidence: 0.75,
    waveHeight: 0.9,
    waveDirection: 190,
    wavePeriod: 11,
    swellHeight: 0.8,
    swellDirection: 185,
    swellPeriod: 13,
    windSpeed: 9,
    windDirection: 40,
    temperature: 26,
  },
  montauk: {
    source: 'mock',
    confidence: 0.68,
    waveHeight: 1.1,
    waveDirection: 145,
    wavePeriod: 9,
    swellHeight: 0.9,
    swellDirection: 150,
    swellPeriod: 10,
    windSpeed: 12,
    windDirection: 300,
    temperature: 16,
  },
};

export function getFallbackForecast(spot) {
  const fallback = {
    ...(MOCK_FORECASTS[spot.id] ?? MOCK_FORECASTS.huntington),
    source: 'mock',
    updatedAt: new Date().toISOString(),
  };

  fallback.sessions = [6, 9, 12, 15, 18, 21].map((hour) => ({
    time: todayAtHour(hour),
    waveHeight: fallback.waveHeight,
    waveDirection: fallback.waveDirection,
    wavePeriod: fallback.wavePeriod,
    swellHeight: fallback.swellHeight,
    swellDirection: fallback.swellDirection,
    swellPeriod: fallback.swellPeriod,
    windSpeed: fallback.windSpeed + Math.max(0, hour - 12) * 0.7,
    windDirection: fallback.windDirection,
    temperature: fallback.temperature,
  }));

  return fallback;
}

function todayAtHour(hour) {
  const date = new Date();
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}
