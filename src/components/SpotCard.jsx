function sourceLabel(source) {
  return source === 'open-meteo' ? 'Open-Meteo' : 'Fallback';
}

export default function SpotCard({ rank, result }) {
  const { spot, forecast, score, confidence, summary, details } = result;

  return (
    <article className="spot-card">
      <div className="rank">{rank}</div>
      <div>
        <div className="spot-card__topline">
          <h3>{spot.name}</h3>
          <span>{score}</span>
        </div>
        <p className="spot-card__summary">{summary}</p>
        <div className="spot-card__details">
          {details.map((detail) => (
            <code key={detail}>{detail}</code>
          ))}
        </div>
        <p className="spot-card__meta">
          {sourceLabel(forecast.source)} - {Math.round(confidence * 100)}% confidence
        </p>
      </div>
    </article>
  );
}
