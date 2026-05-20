import { useEffect, useMemo, useState } from 'react';
import Header from './components/Header.jsx';
import Controls from './components/Controls.jsx';
import SpotCard from './components/SpotCard.jsx';
import { SPOTS, WAVE_SIZES } from './data/spots.js';
import { getFallbackForecast } from './data/forecast.js';
import { fetchForecastsForSpots } from './services/openMeteo.js';
import { rankSpots } from './utils/scoring.js';
import './App.css';

const DEFAULT_PREFS = {
  region: 'all',
  skill: 'intermediate',
  waveSizeId: 'medium',
  period: 'today',
};

export default function App() {
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [forecasts, setForecasts] = useState(() =>
    Object.fromEntries(SPOTS.map((spot) => [spot.id, getFallbackForecast(spot)])),
  );
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function loadForecasts() {
      setIsLoading(true);
      const nextForecasts = await fetchForecastsForSpots(SPOTS);

      if (isMounted) {
        setForecasts(nextForecasts);
        setIsLoading(false);
      }
    }

    loadForecasts();

    return () => {
      isMounted = false;
    };
  }, []);

  const results = useMemo(() => {
    const waveSize = WAVE_SIZES.find((w) => w.id === prefs.waveSizeId);
    return rankSpots(SPOTS, { ...prefs, waveSize }, forecasts).slice(0, 3);
  }, [forecasts, prefs]);

  return (
    <div className="app">
      <Header />
      <Controls prefs={prefs} onChange={setPrefs} />

      <section>
        <div className="section-heading">
          <h2 className="section-label">Top 3 Recommendations</h2>
          {isLoading ? <span className="loading">Updating forecast...</span> : null}
        </div>
        {results.length > 0 ? (
          <div className="spot-list">
            {results.map((r, i) => (
              <SpotCard key={r.spot.id} rank={i + 1} result={r} />
            ))}
          </div>
        ) : (
          <div className="empty">
            No spots match this region. Try widening your location.
          </div>
        )}
      </section>

      <footer className="footer">
        {isLoading ? 'Using fallback data while forecasts load' : 'Open-Meteo forecast - fallback ready'}
      </footer>
    </div>
  );
}
