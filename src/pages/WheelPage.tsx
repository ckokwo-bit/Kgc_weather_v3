import { RotateCw } from 'lucide-react';
import { useState } from 'react';
import { AFRICAN_CITIES } from '../data/cities';
import { SavedCity, WeatherResponse } from '../types/weather';
import { formatTemp } from '../utils/weatherFormat';

interface WheelPageProps {
  onSelectCity: (city: SavedCity) => void;
  weather: WeatherResponse | null;
  unit: 'C' | 'F';
  onMissionComplete: (missionId: string, xp: number) => void;
}

const WHEEL_CITIES = AFRICAN_CITIES.slice(0, 12);

export function WheelPage({ onSelectCity, weather, unit, onMissionComplete }: WheelPageProps) {
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [landedCity, setLandedCity] = useState<(typeof WHEEL_CITIES)[number] | null>(null);

  const sliceAngle = 360 / WHEEL_CITIES.length;

  const spinWheel = () => {
    if (spinning) return;
    setSpinning(true);
    const chosenIndex = Math.floor(Math.random() * WHEEL_CITIES.length);
    const extraTurns = 360 * 5;
    // Align chosen slice with top pointer (0 deg)
    const targetAngle = extraTurns + (360 - chosenIndex * sliceAngle - sliceAngle / 2);
    const nextRotation = rotation - (rotation % 360) + targetAngle;
    setRotation(nextRotation);

    window.setTimeout(() => {
      const picked = WHEEL_CITIES[chosenIndex];
      setLandedCity(picked);
      onSelectCity({
        name: picked.name,
        country: picked.country,
        lat: picked.lat,
        lon: picked.lon,
      });
      onMissionComplete('wheel_spin', 25);
      setSpinning(false);
    }, 3200);
  };

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-12 space-y-12">
      <div className="border-b border-[rgba(244,241,232,0.08)] pb-6">
        <span className="editorial-label">Hasard géographique</span>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#f4f1e8] mt-3">
          La Roue <em>Climatique</em>
        </h1>
        <p className="mt-2 text-sm text-[#c8c4b8] max-w-xl">
          Tournez la roue pour découvrir une métropole africaine, consulter sa météo en direct et gagner 25 points d’exploration.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 flex flex-col items-center">
          <div className="relative w-[320px] h-[320px] sm:w-[380px] sm:h-[380px]">
            {/* Top Pointer */}
            <div
              className="absolute left-1/2 -top-3 z-20 -translate-x-1/2 w-0 h-0 border-l-[10px] border-r-[10px] border-t-[18px] border-l-transparent border-r-transparent border-t-[#c96442]"
              aria-hidden="true"
            />

            <svg
              viewBox="0 0 300 300"
              className="w-full h-full drop-shadow-2xl"
              style={{
                transform: `rotate(${rotation}deg)`,
                transition: spinning ? 'transform 3.1s cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
              }}
            >
              {WHEEL_CITIES.map((city, i) => {
                const startDeg = i * sliceAngle - 90;
                const endDeg = startDeg + sliceAngle;
                const startRad = (startDeg * Math.PI) / 180;
                const endRad = (endDeg * Math.PI) / 180;
                const x1 = 150 + 142 * Math.cos(startRad);
                const y1 = 150 + 142 * Math.sin(startRad);
                const x2 = 150 + 142 * Math.cos(endRad);
                const y2 = 150 + 142 * Math.sin(endRad);
                const midDeg = startDeg + sliceAngle / 2;
                const fill = i % 2 === 0 ? '#181715' : '#111010';

                return (
                  <g key={city.name}>
                    <path
                      d={`M 150 150 L ${x1} ${y1} A 142 142 0 0 1 ${x2} ${y2} Z`}
                      fill={fill}
                      stroke="rgba(244,241,232,0.14)"
                      strokeWidth="1"
                    />
                    <text
                      x="150"
                      y="150"
                      fill="#f4f1e8"
                      fontSize="9.5"
                      fontFamily="Inter, sans-serif"
                      textAnchor="end"
                      transform={`rotate(${midDeg}, 150, 150) translate(128, 3)`}
                    >
                      {city.name}
                    </text>
                  </g>
                );
              })}
              <circle cx="150" cy="150" r="24" fill="#c96442" stroke="#0a0908" strokeWidth="3" />
            </svg>
          </div>

          <button
            type="button"
            onClick={spinWheel}
            disabled={spinning}
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#f4f1e8] px-7 py-3.5 text-xs font-medium text-[#0a0908] hover:bg-[#c96442] hover:text-[#f4f1e8] disabled:opacity-50 transition-colors"
          >
            <RotateCw size={15} className={spinning ? 'animate-spin' : ''} aria-hidden="true" />
            <span>{spinning ? 'Rotation en cours...' : 'Lancer la roue'}</span>
          </button>
        </div>

        <div className="lg:col-span-6 surface-card p-8 space-y-6">
          <span className="editorial-label">Escale sélectionnée</span>
          {landedCity ? (
            <>
              <div>
                <h2 className="font-editorial text-4xl text-[#f4f1e8]">
                  {landedCity.name}, <em>{landedCity.country}</em>
                </h2>
                <p className="mt-2 text-xs uppercase tracking-widest text-[#d4a574]">
                  {landedCity.region} · Altitude <span className="mono">{landedCity.elevation} m</span>
                </p>
              </div>
              <p className="text-sm text-[#c8c4b8] leading-relaxed">{landedCity.climateNote}.</p>
              {weather && weather.city === landedCity.name && (
                <div className="grid grid-cols-3 gap-4 border-t border-[rgba(244,241,232,0.08)] pt-5">
                  <div>
                    <div className="text-xs text-[#7a7670] uppercase">Température</div>
                    <div className="font-editorial text-3xl text-[#f4f1e8] mono mt-1">
                      {formatTemp(weather.current.temperature, unit)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#7a7670] uppercase">Ciel</div>
                    <div className="text-sm text-[#f4f1e8] mt-2">{weather.current.description}</div>
                  </div>
                  <div>
                    <div className="text-xs text-[#7a7670] uppercase">Pluie 12h</div>
                    <div className="mono text-xl text-[#c96442] mt-1">{weather.rain_ai.max_prob}%</div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-[#7a7670] leading-relaxed">
              Appuyez sur « Lancer la roue » pour tirer au sort une destination africaine et charger immédiatement son bulletin météorologique.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
