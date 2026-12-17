import { Calendar, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { PlannedOuting, WeatherResponse } from '../types/weather';
import { getPlannedOutings, savePlannedOutings } from '../utils/storage';
import { formatDayShort, formatTemp } from '../utils/weatherFormat';

interface PlannerPageProps {
  weather: WeatherResponse | null;
  unit: 'C' | 'F';
  onMissionComplete: (missionId: string, xp: number) => void;
}

const WINDOWS: PlannedOuting['window'][] = ['Matin', 'Midi', 'Après-midi', 'Soir'];
const ACTIVITIES = [
  'Trajet Moto / Vélo',
  'Lessive & Séchage',
  'Marché / Stand extérieur',
  'Randonnée / Sport',
  'Réception / Événement plein air',
];

export function PlannerPage({ weather, unit, onMissionComplete }: PlannerPageProps) {
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [windowSlot, setWindowSlot] = useState<PlannedOuting['window']>('Matin');
  const [activity, setActivity] = useState(ACTIVITIES[0]);
  const [outings, setOutings] = useState<PlannedOuting[]>(() => getPlannedOutings());

  if (!weather) {
    return (
      <div className="mx-auto max-w-[1280px] px-6 py-20 text-sm text-[#7a7670]">
        Chargement des prévisions du planificateur...
      </div>
    );
  }

  const daily = weather.daily;
  const dateStr = daily.time?.[selectedDayIdx] || new Date().toISOString().slice(0, 10);
  const maxT = daily.temperature_2m_max?.[selectedDayIdx] ?? weather.current.temperature;
  const minT = daily.temperature_2m_min?.[selectedDayIdx] ?? weather.current.temperature;
  const rainProb = daily.precipitation_probability_max?.[selectedDayIdx] ?? 0;
  const precipSum = daily.precipitation_sum?.[selectedDayIdx] ?? 0;
  const windMax = daily.wind_speed_10m_max?.[selectedDayIdx] ?? 0;
  const uvMax = daily.uv_index_max?.[selectedDayIdx] ?? 0;

  const evaluate = (): {
    verdict: PlannedOuting['verdict'];
    summary: string;
    checklist: string[];
  } => {
    const checklist: string[] = [];
    let penalty = 0;

    if (rainProb >= 65 || precipSum >= 4) {
      penalty += 2;
      checklist.push('Imperméable ou parapluie indispensable');
    } else if (rainProb >= 35 || precipSum >= 1) {
      penalty += 1;
      checklist.push('Protection pluie légère conseillée');
    }

    if (windMax >= 35 && (activity.includes('Moto') || activity.includes('Marché'))) {
      penalty += 2;
      checklist.push('Sangles / coupe-vent contre les rafales');
    }

    if (uvMax >= 7 && (windowSlot === 'Midi' || windowSlot === 'Après-midi')) {
      checklist.push('Protection solaire & eau fraîche');
      if (activity.includes('Sport')) penalty += 1;
    }

    if (activity.includes('Lessive') && rainProb >= 40) {
      penalty += 2;
      checklist.push('Prévoir un étendoir abrité');
    }

    if (checklist.length === 0) checklist.push('Tenue confortable adaptée à la saison');

    if (penalty >= 2) {
      return {
        verdict: 'Déconseillé',
        summary: `Conditions exigeantes (${rainProb}% pluie, vent ${Math.round(windMax)} km/h) pour ${activity.toLowerCase()}.`,
        checklist,
      };
    }
    if (penalty === 1) {
      return {
        verdict: 'Prudence',
        summary: `Sortie possible avec quelques ajustements (${rainProb}% risque de pluie).`,
        checklist,
      };
    }
    return {
      verdict: 'Favorable',
      summary: `Créneau idéal sur ${weather.city} : températures ${formatTemp(minT, unit)} à ${formatTemp(maxT, unit)}.`,
      checklist,
    };
  };

  const assessment = evaluate();

  const handleSaveOuting = () => {
    const newItem: PlannedOuting = {
      id: `out_${Date.now()}`,
      city: weather.city,
      date: dateStr,
      window: windowSlot,
      activity,
      verdict: assessment.verdict,
      note: assessment.summary,
      createdAt: new Date().toISOString(),
    };
    const next = [newItem, ...outings];
    setOutings(next);
    savePlannedOutings(next);
    onMissionComplete('planner_create', 20);
  };

  const handleDelete = (id: string) => {
    const next = outings.filter((o) => o.id !== id);
    setOutings(next);
    savePlannedOutings(next);
  };

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-12 space-y-14">
      <div className="border-b border-[rgba(244,241,232,0.08)] pb-6">
        <span className="editorial-label">Organisation hebdomadaire</span>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#f4f1e8] mt-3">
          Planificateur de <em>sorties</em>
        </h1>
        <p className="mt-2 text-sm text-[#c8c4b8] max-w-2xl">
          Évaluez la faisabilité météorologique d’une activité sur {weather.city} au cours des 7 prochains jours.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Form */}
        <div className="lg:col-span-6 surface-card p-7 space-y-6">
          <div>
            <label className="block text-xs uppercase tracking-[0.16em] text-[#7a7670] mb-3">
              1. Choisir le jour
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(daily.time || []).slice(0, 7).map((d, idx) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDayIdx(idx)}
                  className={`rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                    selectedDayIdx === idx
                      ? 'border-[#c96442] bg-[#c96442]/15 text-[#f4f1e8]'
                      : 'border-[rgba(244,241,232,0.1)] bg-[#181715] text-[#c8c4b8] hover:border-[rgba(244,241,232,0.24)]'
                  }`}
                >
                  <div className="capitalize font-medium">{formatDayShort(d, idx)}</div>
                  <div className="mono text-[11px] text-[#7a7670] mt-1">
                    {formatTemp(daily.temperature_2m_max?.[idx] ?? 22, unit)} · {daily.precipitation_probability_max?.[idx] ?? 0}%
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs uppercase tracking-[0.16em] text-[#7a7670] mb-3">
              2. Moment de la journée
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {WINDOWS.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setWindowSlot(slot)}
                  className={`rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors ${
                    windowSlot === slot
                      ? 'border-[#d4a574] bg-[#d4a574]/15 text-[#f4f1e8]'
                      : 'border-[rgba(244,241,232,0.1)] bg-[#181715] text-[#c8c4b8]'
                  }`}
                >
                  {slot}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="activity-select" className="block text-xs uppercase tracking-[0.16em] text-[#7a7670] mb-3">
              3. Type d’activité
            </label>
            <select
              id="activity-select"
              value={activity}
              onChange={(e) => setActivity(e.target.value)}
              className="w-full rounded-lg border border-[rgba(244,241,232,0.14)] bg-[#181715] px-4 py-3 text-sm text-[#f4f1e8] focus:border-[#c96442] focus:outline-none"
            >
              {ACTIVITIES.map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSaveOuting}
            className="inline-flex items-center gap-2 rounded-full bg-[#f4f1e8] px-6 py-3 text-xs font-medium text-[#0a0908] hover:bg-[#c96442] hover:text-[#f4f1e8] transition-colors"
          >
            <Plus size={15} aria-hidden="true" />
            <span>Enregistrer ce créneau</span>
          </button>
        </div>

        {/* Live Verdict */}
        <div className="lg:col-span-6 surface-card p-7 space-y-6">
          <div className="flex items-center justify-between border-b border-[rgba(244,241,232,0.08)] pb-4">
            <span className="editorial-label">Verdict Météorologique</span>
            <span
              className={`mono text-xs uppercase tracking-wider ${
                assessment.verdict === 'Favorable'
                  ? 'text-[#d4a574]'
                  : assessment.verdict === 'Prudence'
                    ? 'text-[#c96442]'
                    : 'text-[#c95642]'
              }`}
            >
              {assessment.verdict}
            </span>
          </div>

          <div>
            <h2 className="font-editorial text-3xl text-[#f4f1e8]">
              {activity} — <em>{windowSlot}</em>
            </h2>
            <p className="mt-3 text-sm text-[#c8c4b8] leading-relaxed">{assessment.summary}</p>
          </div>

          <div className="grid grid-cols-3 gap-4 border-y border-[rgba(244,241,232,0.08)] py-4 text-xs">
            <div>
              <div className="text-[#7a7670] uppercase">Pluie max</div>
              <div className="mono text-lg text-[#f4f1e8] mt-1">{rainProb}%</div>
            </div>
            <div>
              <div className="text-[#7a7670] uppercase">Vent max</div>
              <div className="mono text-lg text-[#f4f1e8] mt-1">{Math.round(windMax)} km/h</div>
            </div>
            <div>
              <div className="text-[#7a7670] uppercase">Indice UV</div>
              <div className="mono text-lg text-[#f4f1e8] mt-1">{uvMax.toFixed(1)}</div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs uppercase tracking-[0.16em] text-[#7a7670]">Préparation conseillée</div>
            {assessment.checklist.map((item, i) => (
              <div key={i} className="flex items-center gap-2.5 text-sm text-[#f4f1e8]">
                <CheckCircle2 size={15} className="text-[#d4a574] shrink-0" aria-hidden="true" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Saved Outings */}
      <section className="surface-card p-7 space-y-5">
        <div className="flex items-center gap-3 border-b border-[rgba(244,241,232,0.08)] pb-4">
          <Calendar size={18} className="text-[#c96442]" aria-hidden="true" />
          <h2 className="font-editorial text-2xl text-[#f4f1e8]">Agenda enregistré</h2>
        </div>

        {outings.length === 0 ? (
          <p className="text-sm text-[#7a7670] py-4">
            Aucun créneau planifié pour le moment. Sélectionnez une date ci-dessus pour l’ajouter.
          </p>
        ) : (
          <div className="divide-y divide-[rgba(244,241,232,0.08)]">
            {outings.map((o) => (
              <div key={o.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-[#f4f1e8]">
                    {o.activity} · <span className="text-[#d4a574]">{o.city}</span>
                  </div>
                  <div className="text-xs text-[#7a7670] mt-1">
                    <span className="mono">{o.date}</span> · {o.window} · {o.verdict} — {o.note}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(o.id)}
                  className="inline-flex items-center gap-1.5 text-xs text-[#7a7670] hover:text-[#c95642] transition-colors self-start sm:self-center"
                  aria-label="Supprimer ce créneau"
                >
                  <Trash2 size={14} />
                  <span>Retirer</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
