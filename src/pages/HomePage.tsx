import { ArrowRight, Droplets, MapPin, RefreshCw, Star, Umbrella, Wind } from 'lucide-react';
import { useState } from 'react';
import { WeatherGlyph } from '../components/WeatherGlyph';
import { AFRICAN_CITIES } from '../data/cities';
import { PageRoute, PersonaKey, SavedCity, WeatherResponse } from '../types/weather';
import {
  formatDayShort,
  formatHourLabel,
  formatTemp,
  formatWindDirection,
  getWeatherCodeLabel,
} from '../utils/weatherFormat';

interface HomePageProps {
  weather: WeatherResponse | null;
  loading: boolean;
  error: string | null;
  unit: 'C' | 'F';
  persona: PersonaKey;
  onChangePersona: (p: PersonaKey) => void;
  onToggleUnit: () => void;
  onOpenSearch: () => void;
  onSelectCity: (city: SavedCity) => void;
  onRefresh: () => void;
  onNavigate: (route: PageRoute) => void;
  isFavorite: boolean;
  onToggleFavorite: () => void;
}

const PERSONA_TABS: Array<{ key: PersonaKey; label: string }> = [
  { key: 'student', label: 'Élèves' },
  { key: 'merchant', label: 'Commerçants' },
  { key: 'household', label: 'Maison' },
  { key: 'rider', label: 'Motards' },
];

export function HomePage({
  weather,
  loading,
  error,
  unit,
  persona,
  onChangePersona,
  onToggleUnit,
  onOpenSearch,
  onSelectCity,
  onRefresh,
  onNavigate,
  isFavorite,
  onToggleFavorite,
}: HomePageProps) {
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);

  if (loading && !weather) {
    return (
      <section className="mx-auto max-w-[1280px] px-6 py-24">
        <div className="space-y-6">
          <div className="h-4 w-48 rounded bg-[#181715] animate-pulse" />
          <div className="h-28 w-72 rounded bg-[#181715] animate-pulse" />
          <div className="h-6 w-96 rounded bg-[#181715] animate-pulse" />
        </div>
      </section>
    );
  }

  if (error && !weather) {
    return (
      <section className="mx-auto max-w-[1280px] px-6 py-24">
        <div className="surface-card p-8 max-w-xl">
          <p className="editorial-kicker">Interruption temporaire</p>
          <h1 className="font-editorial text-4xl mt-3 text-[#f4f1e8]">
            Bulletin <em>indisponible</em>
          </h1>
          <p className="mt-4 text-sm text-[#c8c4b8]">{error}</p>
          <button
            type="button"
            onClick={onRefresh}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#f4f1e8] px-5 py-2.5 text-xs font-medium text-[#0a0908] hover:bg-[#c96442] hover:text-[#f4f1e8] transition-colors"
          >
            <RefreshCw size={14} />
            <span>Réessayer</span>
          </button>
        </div>
      </section>
    );
  }

  if (!weather) return null;

  const { current, hourly, daily, rain_ai, clothing, activities, contextual_advice, alerts } = weather;
  const cityMeta = AFRICAN_CITIES.find((c) => c.name.toLowerCase() === weather.city.toLowerCase());
  const riskLabel =
    rain_ai.risk_level === 'high'
      ? 'Risque élevé'
      : rain_ai.risk_level === 'medium'
        ? 'Risque modéré'
        : rain_ai.risk_level === 'low'
          ? 'Risque faible'
          : rain_ai.risk_level === 'very_low'
            ? 'Risque très faible'
            : 'Temps sec';

  const selectedDay = {
    date: daily.time?.[selectedDayIdx] || '',
    code: daily.weather_code?.[selectedDayIdx] ?? 0,
    max: daily.temperature_2m_max?.[selectedDayIdx] ?? current.temperature,
    min: daily.temperature_2m_min?.[selectedDayIdx] ?? current.temperature,
    precipSum: daily.precipitation_sum?.[selectedDayIdx] ?? 0,
    precipProb: daily.precipitation_probability_max?.[selectedDayIdx] ?? 0,
    windMax: daily.wind_speed_10m_max?.[selectedDayIdx] ?? 0,
    uvMax: daily.uv_index_max?.[selectedDayIdx] ?? 0,
    sunrise: daily.sunrise?.[selectedDayIdx]?.split('T')[1]?.slice(0, 5) || '--:--',
    sunset: daily.sunset?.[selectedDayIdx]?.split('T')[1]?.slice(0, 5) || '--:--',
    sunshineMin: daily.sunshine_duration_min?.[selectedDayIdx] ?? null,
  };

  return (
    <div className="mx-auto max-w-[1280px] px-6 pb-20 pt-10 sm:pt-14 space-y-20">
      {/* HERO SECTION */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-end">
        <div className="lg:col-span-7 space-y-6 animate-fade-up">
          <div className="flex flex-wrap items-center gap-3 text-xs tracking-[0.16em] uppercase text-[#c8c4b8]">
            <span className="editorial-kicker">Bulletin en direct</span>
            <span aria-hidden="true">·</span>
            <span>{weather.city}</span>
            {cityMeta && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#7a7670]">{cityMeta.country}</span>
              </>
            )}
          </div>

          <div className="flex items-start gap-6">
            <div className="temp-display text-[#f4f1e8]">{formatTemp(current.temperature, unit)}</div>
            <div className="pt-3 flex flex-col gap-3">
              <WeatherGlyph code={current.weather_code} isDay={current.is_day} size={36} />
              <button
                type="button"
                onClick={onToggleUnit}
                className="mono text-xs text-[#7a7670] hover:text-[#f4f1e8] border border-[rgba(244,241,232,0.16)] rounded px-2 py-1 w-fit transition-colors"
                aria-label="Changer l'unité de température"
              >
                °{unit}
              </button>
            </div>
          </div>

          <h1 className="font-editorial text-4xl sm:text-5xl text-[#f4f1e8] leading-[1.05]">
            {current.description} sur <em>{weather.city}</em>
          </h1>

          <p className="text-sm sm:text-base text-[#c8c4b8] max-w-xl leading-relaxed">
            {cityMeta?.climateNote
              ? `${cityMeta.climateNote}. `
              : ''}
            Ressenti {formatTemp(current.feels_like, unit)} · Humidité <span className="mono">{current.humidity}%</span> · Vent{' '}
            <span className="mono">{current.wind_speed} km/h {formatWindDirection(current.wind_direction)}</span> · Pression{' '}
            <span className="mono">{current.pressure} hPa</span>
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-2 rounded-full bg-[#f4f1e8] px-6 py-3 text-xs font-medium text-[#0a0908] hover:bg-[#c96442] hover:text-[#f4f1e8] transition-colors whitespace-nowrap"
            >
              <span>Tableau atmosphérique</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex items-center gap-2 rounded-full border border-[rgba(244,241,232,0.22)] px-5 py-3 text-xs font-medium text-[#f4f1e8] hover:border-[#c96442] transition-colors whitespace-nowrap"
            >
              <MapPin size={14} className="text-[#c96442]" aria-hidden="true" />
              <span>Explorer 50 villes</span>
            </button>

            <button
              type="button"
              onClick={onToggleFavorite}
              className="inline-flex items-center gap-2 rounded-full border border-[rgba(244,241,232,0.14)] px-4 py-3 text-xs text-[#c8c4b8] hover:border-[#d4a574] hover:text-[#d4a574] transition-colors whitespace-nowrap"
            >
              <Star size={14} fill={isFavorite ? '#d4a574' : 'none'} className={isFavorite ? 'text-[#d4a574]' : ''} />
              <span>{isFavorite ? 'Suivie' : 'Suivre'}</span>
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-full border border-[rgba(244,241,232,0.14)] px-4 py-3 text-xs text-[#7a7670] hover:text-[#f4f1e8] transition-colors whitespace-nowrap"
              aria-label="Actualiser les données météo"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {/* Right Hero Column: Rain Intelligence Briefing */}
        <div className="lg:col-span-5">
          <div className="surface-card p-7 space-y-5">
            <div className="flex items-center justify-between border-b border-[rgba(244,241,232,0.08)] pb-4">
              <span className="editorial-label">Analyse Précipitations · 12h</span>
              <span className="mono text-xs text-[#d4a574]">Confiance {rain_ai.confidence}%</span>
            </div>

            <div className="flex items-baseline justify-between gap-4">
              <div>
                <div className="font-editorial text-3xl text-[#f4f1e8]">{riskLabel}</div>
                <p className="mt-2 text-sm text-[#c8c4b8] leading-relaxed">{rain_ai.message}</p>
              </div>
              <div className="mono text-3xl font-light text-[#c96442] shrink-0">
                {rain_ai.max_prob}%
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-[rgba(244,241,232,0.08)] pt-4 text-xs">
              <div>
                <div className="text-[#7a7670] uppercase tracking-wider">Parapluie</div>
                <div className="mt-1 flex items-center gap-1.5 text-[#f4f1e8] font-medium">
                  <Umbrella size={14} className={rain_ai.umbrella_needed ? 'text-[#c96442]' : 'text-[#7a7670]'} />
                  <span>{rain_ai.umbrella_needed ? 'Recommandé' : 'Optionnel'}</span>
                </div>
              </div>
              <div>
                <div className="text-[#7a7670] uppercase tracking-wider">Cumul max</div>
                <div className="mt-1 mono text-[#f4f1e8]">{rain_ai.max_mm.toFixed(1)} mm/h</div>
              </div>
              <div>
                <div className="text-[#7a7670] uppercase tracking-wider">Point rosée</div>
                <div className="mt-1 mono text-[#f4f1e8]">{formatTemp(current.dewpoint, unit)}</div>
              </div>
            </div>

            {alerts.length > 0 && (
              <div className="border-t border-[rgba(244,241,232,0.08)] pt-4 space-y-2">
                <div className="text-xs uppercase tracking-widest text-[#c96442]">Points de vigilance</div>
                {alerts.map((al, i) => (
                  <p key={i} className="text-xs text-[#f4f1e8] leading-relaxed">
                    {al}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 24-HOUR HORIZONTAL RHYTHM */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4 border-b border-[rgba(244,241,232,0.08)] pb-4">
          <div>
            <span className="editorial-label">Rythme horaire</span>
            <h2 className="font-editorial text-3xl text-[#f4f1e8] mt-2">
              Les prochaines <em>24 heures</em>
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="editorial-link text-xs uppercase tracking-[0.16em] text-[#c8c4b8] hover:text-[#f4f1e8] whitespace-nowrap"
          >
            Courbe détaillée
          </button>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-3">
          {hourly.time.slice(0, 18).map((t, idx) => (
            <div
              key={t}
              className="surface-card min-w-[92px] flex-1 px-4 py-4 flex flex-col items-center gap-3 text-center"
            >
              <span className="mono text-xs text-[#7a7670]">{idx === 0 ? 'Maint.' : formatHourLabel(t)}</span>
              <WeatherGlyph code={hourly.weather_code[idx] ?? 0} isDay={current.is_day} size={22} />
              <span className="font-editorial text-xl text-[#f4f1e8] mono">
                {formatTemp(hourly.temperature[idx] ?? current.temperature, unit)}
              </span>
              <span className="mono text-[11px] text-[#c96442] flex items-center gap-1">
                <Droplets size={11} aria-hidden="true" />
                {hourly.precipitation_prob[idx] ?? 0}%
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* CONTEXTUAL LIFE ADVICE + CLOTHING */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 surface-card p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[rgba(244,241,232,0.08)] pb-4">
            <div>
              <span className="editorial-label">Conseils du quotidien</span>
              <h2 className="font-editorial text-3xl text-[#f4f1e8] mt-2">
                Selon votre <em>journée</em>
              </h2>
            </div>

            <div className="flex flex-wrap gap-1 rounded-lg bg-[#181715] p-1 border border-[rgba(244,241,232,0.08)]">
              {PERSONA_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onChangePersona(tab.key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    persona === tab.key
                      ? 'bg-[#c96442] text-[#f4f1e8]'
                      : 'text-[#7a7670] hover:text-[#f4f1e8]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <p className="font-editorial text-2xl font-light leading-snug text-[#f4f1e8]">
            “{contextual_advice[persona]}”
          </p>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[rgba(244,241,232,0.08)] text-xs text-[#7a7670]">
            <span>Période : {current.period.replace('_', '-')} · Indice UV {current.uv_index}</span>
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="editorial-link text-[#d4a574] uppercase tracking-widest"
            >
              Planifier une sortie
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 surface-card p-7 space-y-5">
          <span className="editorial-label">Tenue conseillée</span>
          <h3 className="font-editorial text-2xl text-[#f4f1e8]">
            Comment <em>s’habiller</em>
          </h3>
          <p className="text-sm text-[#c8c4b8] leading-relaxed">{clothing.text}</p>

          <div className="border-t border-[rgba(244,241,232,0.08)] pt-4 space-y-2">
            <div className="text-xs uppercase tracking-widest text-[#7a7670]">Pièces recommandées</div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-[#f4f1e8]">
              {clothing.layers.map((layer, i) => (
                <span key={i} className="inline-flex items-center gap-2">
                  <span className="text-[#c96442]">—</span>
                  <span>{layer}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ACTIVITIES + 7-DAY FORECAST */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Activities */}
        <div className="lg:col-span-5 surface-card p-7 space-y-5">
          <span className="editorial-label">Indice d’activités</span>
          <h2 className="font-editorial text-3xl text-[#f4f1e8]">
            Sortir <em>aujourd’hui</em>
          </h2>
          <div className="divide-y divide-[rgba(244,241,232,0.08)]">
            {activities.map((act) => (
              <div key={act.key} className="py-4 space-y-2">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-medium text-[#f4f1e8]">{act.name}</span>
                  <span className="mono text-xs text-[#d4a574]">{act.score}/10</span>
                </div>
                <div className="h-1 w-full rounded-full bg-[#181715] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${act.score * 10}%`,
                      backgroundColor:
                        act.status === 'recommandee'
                          ? '#d4a574'
                          : act.status === 'possible'
                            ? '#c96442'
                            : '#4a4844',
                    }}
                  />
                </div>
                <p className="text-xs text-[#7a7670]">{act.reason}</p>
              </div>
            ))}
          </div>
        </div>

        {/* 7-day forecast */}
        <div className="lg:col-span-7 surface-card p-7 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <span className="editorial-label">Semaine à venir</span>
              <h2 className="font-editorial text-3xl text-[#f4f1e8] mt-2">
                Tendance <em>7 jours</em>
              </h2>
            </div>
          </div>

          <div className="divide-y divide-[rgba(244,241,232,0.08)]">
            {(daily.time || []).slice(0, 7).map((dateStr, idx) => {
              const active = selectedDayIdx === idx;
              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDayIdx(idx)}
                  className={`w-full py-3.5 px-3 flex items-center justify-between gap-4 text-left transition-colors rounded-lg ${
                    active ? 'bg-[#181715]' : 'hover:bg-[#181715]/50'
                  }`}
                >
                  <div className="w-36 text-sm text-[#f4f1e8] capitalize">{formatDayShort(dateStr, idx)}</div>
                  <div className="flex items-center gap-2 text-xs text-[#7a7670] flex-1">
                    <WeatherGlyph code={daily.weather_code?.[idx] ?? 0} size={18} />
                    <span className="hidden sm:inline">{getWeatherCodeLabel(daily.weather_code?.[idx] ?? 0)}</span>
                  </div>
                  <div className="mono text-xs text-[#c96442] w-14 text-right">
                    {daily.precipitation_probability_max?.[idx] ?? 0}%
                  </div>
                  <div className="mono text-sm text-[#f4f1e8] w-24 text-right">
                    <span>{formatTemp(daily.temperature_2m_max?.[idx] ?? 0, unit)}</span>
                    <span className="text-[#7a7670] mx-1">/</span>
                    <span className="text-[#7a7670]">{formatTemp(daily.temperature_2m_min?.[idx] ?? 0, unit)}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected day details */}
          {selectedDay.date && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-[rgba(244,241,232,0.08)] pt-4 text-xs">
              <div>
                <div className="text-[#7a7670] uppercase tracking-wider">Lever / Coucher</div>
                <div className="mono text-[#f4f1e8] mt-1">
                  {selectedDay.sunrise} — {selectedDay.sunset}
                </div>
              </div>
              <div>
                <div className="text-[#7a7670] uppercase tracking-wider">Vent max</div>
                <div className="mono text-[#f4f1e8] mt-1 flex items-center gap-1">
                  <Wind size={12} className="text-[#c96442]" />
                  {Math.round(selectedDay.windMax)} km/h
                </div>
              </div>
              <div>
                <div className="text-[#7a7670] uppercase tracking-wider">Cumul pluie</div>
                <div className="mono text-[#f4f1e8] mt-1">{selectedDay.precipSum.toFixed(1)} mm</div>
              </div>
              <div>
                <div className="text-[#7a7670] uppercase tracking-wider">UV / Soleil</div>
                <div className="mono text-[#f4f1e8] mt-1">
                  UV {selectedDay.uvMax.toFixed(1)}
                  {selectedDay.sunshineMin !== null ? ` · ${Math.round(selectedDay.sunshineMin / 60)}h` : ''}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* AFRICAN CITIES ATLAS QUICK STRIP */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[rgba(244,241,232,0.08)] pb-4">
          <div>
            <span className="editorial-label">Correspondances africaines</span>
            <h2 className="font-editorial text-3xl text-[#f4f1e8] mt-2">
              Escales <em>du continent</em>
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('wheel')}
            className="editorial-link text-xs uppercase tracking-[0.16em] text-[#d4a574]"
          >
            Lancer la Roue Climatique
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {AFRICAN_CITIES.slice(0, 8).map((city) => {
            const active = city.name.toLowerCase() === weather.city.toLowerCase();
            return (
              <button
                key={city.name}
                type="button"
                onClick={() =>
                  onSelectCity({ name: city.name, country: city.country, lat: city.lat, lon: city.lon })
                }
                className={`surface-card p-5 text-left transition-colors ${
                  active ? 'border-[#c96442]' : 'hover:border-[rgba(244,241,232,0.24)]'
                }`}
              >
                <div className="flex items-center justify-between text-xs text-[#7a7670]">
                  <span>{city.region}</span>
                  <span className="mono">{city.elevation} m</span>
                </div>
                <div className="font-editorial text-2xl text-[#f4f1e8] mt-2">{city.name}</div>
                <div className="text-xs text-[#c96442] mt-0.5">{city.country}</div>
                <p className="text-xs text-[#7a7670] mt-3 line-clamp-2">{city.climateNote}</p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
