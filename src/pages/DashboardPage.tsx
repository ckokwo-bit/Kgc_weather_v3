import { Compass, Eye, Gauge, Sun, Thermometer, Wind } from 'lucide-react';
import { useEffect, useState } from 'react';
import { WeatherGlyph } from '../components/WeatherGlyph';
import { SavedCity, WeatherResponse } from '../types/weather';
import { weatherApi } from '../utils/api';
import { formatHourLabel, formatTemp, formatTempValue, formatWindDirection, getUvLabel } from '../utils/weatherFormat';

interface DashboardPageProps {
  weather: WeatherResponse | null;
  unit: 'C' | 'F';
  favorites: SavedCity[];
  onSelectCity: (city: SavedCity) => void;
}

export function DashboardPage({ weather, unit, favorites, onSelectCity }: DashboardPageProps) {
  const [hoveredHour, setHoveredHour] = useState<number>(0);
  const [comparisons, setComparisons] = useState<Record<string, WeatherResponse>>({});

  useEffect(() => {
    let cancelled = false;
    const loadFavorites = async () => {
      const subset = favorites.slice(0, 5);
      const entries = await Promise.all(
        subset.map(async (city) => {
          try {
            const data = await weatherApi.getWeather(city.lat, city.lon, city.name);
            return [city.name, data] as const;
          } catch {
            return null;
          }
        })
      );
      if (cancelled) return;
      const map: Record<string, WeatherResponse> = {};
      for (const item of entries) {
        if (item) map[item[0]] = item[1];
      }
      setComparisons(map);
    };
    loadFavorites();
    return () => {
      cancelled = true;
    };
  }, [favorites]);

  if (!weather) {
    return (
      <div className="mx-auto max-w-[1280px] px-6 py-20 text-sm text-[#7a7670]">
        Chargement des données atmosphériques...
      </div>
    );
  }

  const { current, hourly, daily } = weather;
  const temps = hourly.temperature.slice(0, 24).map((t) => formatTempValue(t, unit));
  const probs = hourly.precipitation_prob.slice(0, 24);
  const times = hourly.time.slice(0, 24);

  const minTemp = Math.min(...temps);
  const maxTemp = Math.max(...temps);
  const span = Math.max(1, maxTemp - minTemp);

  const chartW = 760;
  const chartH = 220;
  const padX = 24;
  const padY = 28;

  const points = temps.map((val, i) => {
    const x = padX + (i / Math.max(1, temps.length - 1)) * (chartW - padX * 2);
    const y = chartH - padY - ((val - minTemp) / span) * (chartH - padY * 2);
    return { x, y, val, prob: probs[i] ?? 0, time: times[i] || '' };
  });

  const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const activePoint = points[hoveredHour] || points[0];

  const metrics = [
    {
      label: 'Indice UV',
      value: `${current.uv_index}`,
      detail: getUvLabel(current.uv_index),
      icon: Sun,
    },
    {
      label: 'Vent & Direction',
      value: `${current.wind_speed} km/h`,
      detail: `Secteur ${formatWindDirection(current.wind_direction)} (${current.wind_direction}°)`,
      icon: Wind,
    },
    {
      label: 'Pression atmosphérique',
      value: `${current.pressure} hPa`,
      detail: `Surface : ${current.surface_pressure} hPa`,
      icon: Gauge,
    },
    {
      label: 'Point de rosée',
      value: formatTemp(current.dewpoint, unit),
      detail: `Humidité relative ${current.humidity}%`,
      icon: Thermometer,
    },
    {
      label: 'Visibilité',
      value: current.visibility_km !== null ? `${current.visibility_km} km` : 'Claire',
      detail: `Couverture nuageuse ${current.cloud_cover}%`,
      icon: Eye,
    },
    {
      label: 'Durée du jour',
      value: daily.daylight_duration_h?.[0] ? `${daily.daylight_duration_h[0]} h` : '12.0 h',
      detail:
        daily.sunshine_duration_min?.[0] !== null && daily.sunshine_duration_min?.[0] !== undefined
          ? `Ensoleillement ${Math.round(daily.sunshine_duration_min[0] / 60)}h ${daily.sunshine_duration_min[0] % 60}m`
          : `Fuseau ${weather.timezone}`,
      icon: Compass,
    },
  ];

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-12 space-y-16">
      <div className="border-b border-[rgba(244,241,232,0.08)] pb-6">
        <span className="editorial-label">Télémétrie atmosphérique</span>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#f4f1e8] mt-3">
          Tableau de <em>{weather.city}</em>
        </h1>
        <p className="mt-2 text-sm text-[#7a7670]">
          Coordonnées <span className="mono">{weather.lat.toFixed(3)}, {weather.lon.toFixed(3)}</span> · Fuseau{' '}
          <span className="mono">{weather.timezone}</span>
        </p>
      </div>

      {/* Interactive 24h Temperature & Rain SVG Chart */}
      <section className="surface-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl text-[#f4f1e8]">
              Courbe thermique &amp; <em>probabilité de pluie</em>
            </h2>
            <p className="text-xs text-[#7a7670] mt-1">Survolez ou touchez un point horaire pour inspecter la prévision.</p>
          </div>
          {activePoint && (
            <div className="flex items-center gap-6 mono text-sm">
              <span className="text-[#7a7670]">{formatHourLabel(activePoint.time)}</span>
              <span className="text-[#f4f1e8] font-medium">{activePoint.val}°{unit}</span>
              <span className="text-[#c96442]">Pluie {activePoint.prob}%</span>
            </div>
          )}
        </div>

        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full min-w-[540px] h-auto" role="img" aria-label="Graphique température et pluie 24 heures">
            {/* Horizontal guidelines */}
            {[0.25, 0.5, 0.75].map((ratio) => (
              <line
                key={ratio}
                x1={padX}
                x2={chartW - padX}
                y1={padY + ratio * (chartH - padY * 2)}
                y2={padY + ratio * (chartH - padY * 2)}
                stroke="rgba(244,241,232,0.06)"
                strokeDasharray="3 4"
              />
            ))}

            {/* Rain Probability Bars */}
            {points.map((p, idx) => {
              const barH = (p.prob / 100) * (chartH - padY * 2) * 0.55;
              return (
                <rect
                  key={`bar-${idx}`}
                  x={p.x - 5}
                  y={chartH - padY - barH}
                  width={10}
                  height={Math.max(2, barH)}
                  rx={2}
                  fill={hoveredHour === idx ? '#c96442' : 'rgba(201,100,66,0.28)'}
                />
              );
            })}

            {/* Temperature Polyline */}
            <polyline
              fill="none"
              stroke="#d4a574"
              strokeWidth="2.2"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={polyline}
            />

            {/* Interactive Nodes */}
            {points.map((p, idx) => (
              <g
                key={`node-${idx}`}
                onMouseEnter={() => setHoveredHour(idx)}
                onClick={() => setHoveredHour(idx)}
                className="cursor-pointer"
              >
                <rect x={p.x - 14} y={0} width={28} height={chartH} fill="transparent" />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={hoveredHour === idx ? 5.5 : 3}
                  fill={hoveredHour === idx ? '#f4f1e8' : '#d4a574'}
                  stroke="#0a0908"
                  strokeWidth="1.5"
                />
                {idx % 3 === 0 && (
                  <text
                    x={p.x}
                    y={chartH - 6}
                    textAnchor="middle"
                    fill="#7a7670"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatHourLabel(p.time)}
                  </text>
                )}
              </g>
            ))}
          </svg>
        </div>
      </section>

      {/* 6 Atmospheric Metrics */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <div key={m.label} className="surface-card p-6 space-y-3">
              <div className="flex items-center justify-between text-xs uppercase tracking-[0.16em] text-[#7a7670]">
                <span>{m.label}</span>
                <Icon size={16} className="text-[#c96442]" aria-hidden="true" />
              </div>
              <div className="font-editorial text-4xl text-[#f4f1e8] mono">{m.value}</div>
              <p className="text-xs text-[#c8c4b8]">{m.detail}</p>
            </div>
          );
        })}
      </section>

      {/* Saved Cities Comparison Table */}
      <section className="surface-card p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between border-b border-[rgba(244,241,232,0.08)] pb-4">
          <div>
            <span className="editorial-label">Comparatif régional</span>
            <h2 className="font-editorial text-2xl text-[#f4f1e8] mt-2">
              Vos villes <em>suivies</em>
            </h2>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[rgba(244,241,232,0.08)] text-xs uppercase tracking-wider text-[#7a7670]">
                <th className="py-3 pr-4 font-normal">Ville</th>
                <th className="py-3 px-4 font-normal">Condition</th>
                <th className="py-3 px-4 font-normal">Température</th>
                <th className="py-3 px-4 font-normal">Risque pluie</th>
                <th className="py-3 pl-4 font-normal text-right">Vent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(244,241,232,0.06)]">
              {favorites.slice(0, 5).map((fav) => {
                const w = comparisons[fav.name];
                return (
                  <tr
                    key={fav.name}
                    onClick={() => onSelectCity(fav)}
                    className="hover:bg-[#181715]/60 cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 pr-4">
                      <div className="font-medium text-[#f4f1e8]">{fav.name}</div>
                      <div className="text-xs text-[#7a7670]">{fav.country}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      {w ? (
                        <div className="flex items-center gap-2 text-xs text-[#c8c4b8]">
                          <WeatherGlyph code={w.current.weather_code} isDay={w.current.is_day} size={16} />
                          <span>{w.current.description}</span>
                        </div>
                      ) : (
                        <span className="text-xs text-[#7a7670]">Chargement...</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 mono text-[#f4f1e8]">
                      {w ? formatTemp(w.current.temperature, unit) : '--'}
                    </td>
                    <td className="py-3.5 px-4 mono text-[#c96442]">
                      {w ? `${w.rain_ai.max_prob}%` : '--'}
                    </td>
                    <td className="py-3.5 pl-4 mono text-right text-[#c8c4b8]">
                      {w ? `${w.current.wind_speed} km/h` : '--'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
