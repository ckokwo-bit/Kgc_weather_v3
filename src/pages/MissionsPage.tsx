import { Award, CheckCircle2, CloudSun, Send } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { WeatherResponse } from '../types/weather';
import { weatherApi } from '../utils/api';

interface MissionsPageProps {
  weather: WeatherResponse | null;
  xp: number;
  exploredCities: string[];
  completedMissions: string[];
  onMissionComplete: (missionId: string, xpReward: number) => void;
}

const SKY_OBSERVATIONS = [
  'Ciel parfaitement dégagé',
  'Nuageux mais sec',
  'Pluie fine en cours',
  'Forte averse ou orage',
  'Brouillard / brume matinale',
];

export function MissionsPage({
  weather,
  xp,
  exploredCities,
  completedMissions,
  onMissionComplete,
}: MissionsPageProps) {
  const [actualSky, setActualSky] = useState(SKY_OBSERVATIONS[0]);
  const [submitting, setSubmitting] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState(false);

  const rank =
    xp >= 200
      ? 'Maître du Climat'
      : xp >= 120
        ? 'Météorologue'
        : xp >= 50
          ? 'Sentinelle du Ciel'
          : 'Observateur';

  const missions = [
    {
      id: 'sky_verify',
      title: 'Vérifier le ciel local',
      desc: 'Comparez la prévision KGC avec ce que vous observez réellement dehors.',
      xp: 30,
      done: completedMissions.includes('sky_verify'),
    },
    {
      id: 'explore_3',
      title: 'Explorateur panafricain',
      desc: `Consultez la météo de 3 villes différentes (${Math.min(3, exploredCities.length)}/3).`,
      xp: 40,
      done: exploredCities.length >= 3 || completedMissions.includes('explore_3'),
    },
    {
      id: 'planner_create',
      title: 'Planifier une sortie',
      desc: 'Enregistrez un créneau dans le Planificateur de sorties.',
      xp: 20,
      done: completedMissions.includes('planner_create'),
    },
    {
      id: 'wheel_spin',
      title: 'Découverte par la Roue',
      desc: 'Tirez au sort une métropole africaine via la Roue Climatique.',
      xp: 25,
      done: completedMissions.includes('wheel_spin'),
    },
  ];

  const handleFeedbackSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!weather) return;
    setSubmitting(true);
    try {
      await weatherApi.submitFeedback({
        city: weather.city,
        expected: weather.current.description,
        actual: actualSky,
      });
      setFeedbackSent(true);
      onMissionComplete('sky_verify', 30);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-12 space-y-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-b border-[rgba(244,241,232,0.08)] pb-6">
        <div>
          <span className="editorial-label">Contribution citoyenne</span>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#f4f1e8] mt-3">
            Missions &amp; <em>Observations</em>
          </h1>
        </div>

        <div className="surface-card px-6 py-4 flex items-center gap-4">
          <Award size={24} className="text-[#d4a574]" aria-hidden="true" />
          <div>
            <div className="text-xs uppercase tracking-widest text-[#7a7670]">Rang actuel</div>
            <div className="font-editorial text-xl text-[#f4f1e8]">
              {rank} · <span className="mono text-[#d4a574]">{xp} XP</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Missions List */}
        <div className="lg:col-span-7 surface-card p-7 space-y-5">
          <h2 className="font-editorial text-2xl text-[#f4f1e8]">Objectifs en cours</h2>
          <div className="divide-y divide-[rgba(244,241,232,0.08)]">
            {missions.map((m) => (
              <div key={m.id} className="py-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2
                      size={16}
                      className={m.done ? 'text-[#d4a574]' : 'text-[#4a4844]'}
                      aria-hidden="true"
                    />
                    <span className="text-sm font-medium text-[#f4f1e8]">{m.title}</span>
                  </div>
                  <p className="text-xs text-[#7a7670] pl-6">{m.desc}</p>
                </div>
                <div className="mono text-xs shrink-0 text-[#c96442]">
                  {m.done ? 'Accompli' : `+${m.xp} XP`}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Sky Verification Form */}
        <div className="lg:col-span-5 surface-card p-7 space-y-5">
          <div className="flex items-center gap-2 text-[#c96442]">
            <CloudSun size={18} aria-hidden="true" />
            <span className="text-xs uppercase tracking-widest">Rapport terrain</span>
          </div>

          <h2 className="font-editorial text-2xl text-[#f4f1e8]">
            Que voyez-vous à <em>{weather?.city || 'l’horizon'}</em> ?
          </h2>
          <p className="text-xs text-[#c8c4b8] leading-relaxed">
            Prévision annoncée : <strong className="text-[#f4f1e8]">{weather?.current.description || '--'}</strong>. Signalez l’état réel du ciel pour affiner l’indice local.
          </p>

          <form onSubmit={handleFeedbackSubmit} className="space-y-4">
            <div className="space-y-2">
              {SKY_OBSERVATIONS.map((obs) => (
                <label
                  key={obs}
                  className={`flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-xs cursor-pointer transition-colors ${
                    actualSky === obs
                      ? 'border-[#c96442] bg-[#c96442]/12 text-[#f4f1e8]'
                      : 'border-[rgba(244,241,232,0.1)] bg-[#181715] text-[#c8c4b8]'
                  }`}
                >
                  <input
                    type="radio"
                    name="sky-obs"
                    value={obs}
                    checked={actualSky === obs}
                    onChange={() => setActualSky(obs)}
                    className="accent-[#c96442]"
                  />
                  <span>{obs}</span>
                </label>
              ))}
            </div>

            <button
              type="submit"
              disabled={submitting || !weather}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#f4f1e8] px-5 py-3 text-xs font-medium text-[#0a0908] hover:bg-[#c96442] hover:text-[#f4f1e8] transition-colors"
            >
              <Send size={14} aria-hidden="true" />
              <span>{submitting ? 'Envoi...' : feedbackSent ? 'Observation enregistrée' : 'Envoyer le rapport (+30 XP)'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
