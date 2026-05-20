function normalizeAngleDifference(a, b) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return null;
  }

  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

function clamp(value, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function directionScore(actual, ideal) {
  const diff = normalizeAngleDifference(actual, ideal);
  return diff === null ? 0.45 : clamp(1 - diff / 180);
}

function waveHeightScore(height, preferredSize) {
  if (!Number.isFinite(height) || !preferredSize) {
    return 0.45;
  }

  if (height >= preferredSize.min && height <= preferredSize.max) {
    return 1;
  }

  const target = height < preferredSize.min ? preferredSize.min : preferredSize.max;
  const distance = Math.abs(height - target);
  return clamp(1 - distance / 2);
}

function periodScore(period) {
  if (!Number.isFinite(period)) {
    return 0.45;
  }

  return clamp((period - 6) / 10);
}

function windScore(speed, direction, idealDirection) {
  const speedScore = Number.isFinite(speed) ? clamp(1 - speed / 30) : 0.45;
  const dirScore = directionScore(direction, idealDirection);
  return speedScore * 0.55 + dirScore * 0.45;
}

function skillScore(spot, skill) {
  return spot.skill.includes(skill) ? 1 : 0.38;
}

function parseClockHour(rawHour, meridiem) {
  const hour = Number.parseInt(rawHour, 10);

  if (!Number.isFinite(hour)) {
    return null;
  }

  if (!meridiem) {
    return hour >= 0 && hour <= 23 ? hour : null;
  }

  const normalized = meridiem.toLowerCase();

  if (normalized === 'am') {
    return hour === 12 ? 0 : hour;
  }

  return hour === 12 ? 12 : hour + 12;
}

function normalizeWindow(startHour, endHour) {
  if (!Number.isFinite(startHour) || !Number.isFinite(endHour)) {
    return null;
  }

  return {
    startHour,
    endHour,
    label:
      startHour === endHour
        ? `around ${formatHour(startHour)}`
        : `${formatHour(startHour)}-${formatHour(endHour)}`,
  };
}

function inferWindowFromText(text) {
  const query = String(text ?? '').toLowerCase();

  if (!query || query === 'today') {
    return null;
  }

  const rangeMatch = query.match(/(\d{1,2})(?::\d{2})?\s*(am|pm)?\s*(?:-|to|until|through)\s*(\d{1,2})(?::\d{2})?\s*(am|pm)?/);

  if (rangeMatch) {
    const [, startRaw, startMeridiem, endRaw, endMeridiem] = rangeMatch;
    const sharedMeridiem = endMeridiem ?? startMeridiem;
    return normalizeWindow(
      parseClockHour(startRaw, startMeridiem ?? sharedMeridiem),
      parseClockHour(endRaw, endMeridiem ?? sharedMeridiem),
    );
  }

  const singleMatch = query.match(/\b(?:at|around|near|by|after|before)?\s*(\d{1,2})(?::\d{2})?\s*(am|pm)\b/);

  if (singleMatch) {
    const hour = parseClockHour(singleMatch[1], singleMatch[2]);
    return normalizeWindow(Math.max(0, hour - 1), Math.min(23, hour + 1));
  }

  if (query.includes('dawn') || query.includes('sunrise') || query.includes('early morning')) {
    return normalizeWindow(5, 8);
  }

  if (query.includes('morning')) {
    return normalizeWindow(6, 10);
  }

  if (query.includes('afternoon')) {
    return normalizeWindow(12, 16);
  }

  if (query.includes('evening') || query.includes('sunset')) {
    return normalizeWindow(17, 20);
  }

  return null;
}

function requestedWindowFromPrefs(prefs) {
  return (
    inferWindowFromText(prefs.query) ??
    inferWindowFromText(prefs.userQuery) ??
    inferWindowFromText(prefs.prompt) ??
    inferWindowFromText(prefs.period)
  );
}

function sessionHour(session) {
  const date = new Date(session.time);
  return Number.isNaN(date.getTime()) ? null : date.getHours();
}

function hourInWindow(hour, window) {
  if (!window || !Number.isFinite(hour)) {
    return false;
  }

  if (window.startHour <= window.endHour) {
    return hour >= window.startHour && hour <= window.endHour;
  }

  return hour >= window.startHour || hour <= window.endHour;
}

function distanceToWindow(hour, window) {
  if (!window || !Number.isFinite(hour) || hourInWindow(hour, window)) {
    return 0;
  }

  const distances = [window.startHour, window.endHour].map((edge) => {
    const diff = Math.abs(hour - edge) % 24;
    return Math.min(diff, 24 - diff);
  });

  return Math.min(...distances);
}

function formatHour(hour) {
  const normalized = ((Math.round(hour) % 24) + 24) % 24;
  const suffix = normalized >= 12 ? 'pm' : 'am';
  const display = normalized % 12 === 0 ? 12 : normalized % 12;
  return `${display}${suffix}`;
}

function formatSessionTime(session) {
  const hour = sessionHour(session);
  return Number.isFinite(hour) ? formatHour(hour) : 'the closest window';
}

function formatNumber(value, unit = '') {
  return Number.isFinite(value) ? `${value.toFixed(1)}${unit}` : 'unknown';
}

function baseSessionScore(spot, prefs, session) {
  const primaryHeight = session.swellHeight ?? session.waveHeight;
  const primaryDirection = session.swellDirection ?? session.waveDirection;
  const primaryPeriod = session.swellPeriod ?? session.wavePeriod;

  return {
    primaryHeight,
    primaryDirection,
    primaryPeriod,
    score:
      waveHeightScore(primaryHeight, prefs.waveSize) * 32 +
      directionScore(primaryDirection, spot.idealSwellDirection) * 22 +
      periodScore(primaryPeriod) * 18 +
      windScore(session.windSpeed, session.windDirection, spot.idealWindDirection) * 18 +
      skillScore(spot, prefs.skill) * 10,
  };
}

function confidenceCap({
  forecast,
  heightFit,
  windDirectionFit,
  periodFit,
  sessionResult,
  missingCount,
}) {
  let cap = 0.92;

  if (heightFit > 0.95 && windDirectionFit > 0.9 && periodFit > 0.85 && sessionResult.timing !== 'outside') {
    cap = 0.97;
  }

  if (sessionResult.timing === 'requested' && sessionResult.timingMultiplier < 1) {
    cap = Math.min(cap, 0.84);
  }

  if (sessionResult.timing === 'weak-requested') {
    cap = Math.min(cap, 0.74);
  }

  if (sessionResult.timing === 'outside') {
    cap = Math.min(cap, 0.62);
  }

  if (windDirectionFit < 0.68) {
    cap = Math.min(cap, 0.82);
  }

  if (windDirectionFit < 0.48) {
    cap = Math.min(cap, 0.72);
  }

  if (heightFit < 0.7) {
    cap = Math.min(cap, 0.78);
  }

  if (missingCount > 0) {
    cap = Math.min(cap, 0.84 - missingCount * 0.04);
  }

  if (forecast.source !== 'open-meteo') {
    cap = Math.min(cap, 0.76);
  }

  return clamp(cap, 0.35, 0.98);
}

function recommendationConfidence(spot, prefs, forecast, selectedSession, sessionResult) {
  const requiredValues = [
    selectedSession.primaryHeight,
    selectedSession.primaryDirection,
    selectedSession.primaryPeriod,
    selectedSession.windSpeed,
    selectedSession.windDirection,
  ];
  const missingCount = requiredValues.filter((value) => !Number.isFinite(value)).length;
  const dataCompleteness = (requiredValues.length - missingCount) / requiredValues.length;
  const sourceConfidence = clamp(forecast.confidence ?? 0.45);
  const heightFit = waveHeightScore(selectedSession.primaryHeight, prefs.waveSize);
  const periodFit = periodScore(selectedSession.primaryPeriod);
  const windDirectionFit = directionScore(selectedSession.windDirection, spot.idealWindDirection);
  const windFit = windScore(
    selectedSession.windSpeed,
    selectedSession.windDirection,
    spot.idealWindDirection,
  );
  const timingFit =
    {
      open: 0.9,
      requested: sessionResult.timingMultiplier >= 1 ? 0.98 : 0.8,
      'weak-requested': 0.62,
      outside: 0.38,
    }[sessionResult.timing] ?? 0.75;
  const sourceFit = forecast.source === 'open-meteo' ? 1 : 0.62;
  const cap = confidenceCap({
    forecast,
    heightFit,
    windDirectionFit,
    periodFit,
    sessionResult,
    missingCount,
  });
  let confidence =
    0.12 +
    sourceConfidence * 0.12 +
    dataCompleteness * 0.16 +
    heightFit * 0.16 +
    windFit * 0.18 +
    periodFit * 0.1 +
    timingFit * 0.18 +
    sourceFit * 0.08;

  if (windDirectionFit < 0.68) {
    confidence -= (0.68 - windDirectionFit) * 0.18;
  }

  if (heightFit < 0.75) {
    confidence -= (0.75 - heightFit) * 0.16;
  }

  if (sessionResult.timing === 'outside') {
    confidence -= 0.12;
  }

  if (sessionResult.timing === 'weak-requested') {
    confidence -= 0.07;
  }

  if (sessionResult.timing === 'requested' && sessionResult.timingMultiplier < 1) {
    confidence -= 0.06;
  }

  if (forecast.source !== 'open-meteo') {
    confidence -= 0.08;
  }

  confidence -= missingCount * 0.045;

  return clamp(confidence, 0.28, cap);
}

function scoreSessions(spot, prefs, forecast, requestedWindow) {
  const sessions = forecast.sessions?.length ? forecast.sessions : [forecast];
  const scoredSessions = sessions.map((session) => ({
    ...session,
    ...baseSessionScore(spot, prefs, session),
  }));
  const sorted = [...scoredSessions].sort((a, b) => b.score - a.score);
  const bestOverall = sorted[0] ?? scoredSessions[0] ?? forecast;

  if (!requestedWindow) {
    return {
      selected: bestOverall,
      bestOverall,
      timing: 'open',
      timingMultiplier: 1,
    };
  }

  const overlapping = scoredSessions.filter((session) =>
    hourInWindow(sessionHour(session), requestedWindow),
  );

  if (overlapping.length > 0) {
    const bestInWindow = [...overlapping].sort((a, b) => b.score - a.score)[0];
    const bestHour = sessionHour(bestOverall);
    const timingMultiplier = hourInWindow(bestHour, requestedWindow) ? 1.04 : 0.78;

    return {
      selected: bestInWindow,
      bestOverall,
      timing: bestInWindow.score >= 62 ? 'requested' : 'weak-requested',
      timingMultiplier,
    };
  }

  const closest = [...scoredSessions].sort(
    (a, b) =>
      distanceToWindow(sessionHour(a), requestedWindow) -
      distanceToWindow(sessionHour(b), requestedWindow),
  )[0];
  const distance = distanceToWindow(sessionHour(closest), requestedWindow);

  return {
    selected: closest ?? bestOverall,
    bestOverall,
    timing: 'outside',
    timingMultiplier: distance <= 2 ? 0.62 : 0.48,
  };
}

function recommendationFor(score, forecast, timing, requestedWindow, selectedSession) {
  if (timing === 'outside') {
    return `No solid match in your ${requestedWindow.label} window. Closest acceptable option is around ${formatSessionTime(selectedSession)}.`;
  }

  if (timing === 'weak-requested') {
    return `It does overlap your ${requestedWindow.label} window, but the surf looks marginal then. This is the honest closest call.`;
  }

  if (timing === 'requested') {
    return `Best fit for your ${requestedWindow.label} window: conditions line up closest around ${formatSessionTime(selectedSession)}.`;
  }

  if (forecast.confidence < 0.55) {
    return 'Forecast is patchy, but this is still one of the better calls from the available data.';
  }

  if (score >= 82) {
    return 'Best window on the board: clean enough, enough period, and a friendly size match.';
  }

  if (score >= 66) {
    return 'Worth a look if you want a practical session without overthinking it.';
  }

  return 'A workable backup. Keep expectations relaxed and check the beach before committing.';
}

export function scoreSpot(spot, prefs, forecast) {
  const requestedWindow = requestedWindowFromPrefs(prefs);
  const sessionResult = scoreSessions(spot, prefs, forecast, requestedWindow);
  const selectedSession = sessionResult.selected;
  const confidence = recommendationConfidence(
    spot,
    prefs,
    forecast,
    selectedSession,
    sessionResult,
  );
  const confidenceMultiplier = 0.72 + confidence * 0.28;
  const adjustedScore = Math.round(
    selectedSession.score * confidenceMultiplier * sessionResult.timingMultiplier,
  );

  return {
    spot,
    forecast: {
      ...forecast,
      ...selectedSession,
      confidence,
    },
    score: adjustedScore,
    confidence,
    timing: sessionResult.timing,
    requestedWindow,
    summary: recommendationFor(
      adjustedScore,
      forecast,
      sessionResult.timing,
      requestedWindow,
      selectedSession,
    ),
    details: [
      `${formatNumber(selectedSession.primaryHeight, 'm')} swell`,
      `${formatNumber(selectedSession.primaryPeriod, 's')} period`,
      `${formatNumber(selectedSession.windSpeed, ' km/h')} wind`,
    ],
  };
}

export function rankSpots(spots, prefs, forecasts = {}) {
  return spots
    .filter((spot) => prefs.region === 'all' || spot.region === prefs.region)
    .map((spot) => scoreSpot(spot, prefs, forecasts[spot.id] ?? {}))
    .sort((a, b) => b.score - a.score);
}
