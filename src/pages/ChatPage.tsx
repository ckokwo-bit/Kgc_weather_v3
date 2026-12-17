import { Send } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { WeatherResponse } from '../types/weather';
import { formatDayShort, formatHourLabel, formatTemp } from '../utils/weatherFormat';

interface ChatPageProps {
  weather: WeatherResponse | null;
  unit: 'C' | 'F';
}

interface ChatMessage {
  id: string;
  role: 'user' | 'advisor';
  text: string;
  time: string;
}

const QUICK_PROMPTS = [
  'Va-t-il pleuvoir aujourd’hui ?',
  'Comment m’habiller maintenant ?',
  'Conditions pour rouler à moto ?',
  'Puis-je faire sécher le linge dehors ?',
  'Quel temps fera-t-il cette semaine ?',
];

function buildAdvisorReply(question: string, weather: WeatherResponse, unit: 'C' | 'F'): string {
  const q = question.toLowerCase();
  const { current, rain_ai, clothing, contextual_advice, daily, hourly } = weather;

  if (q.includes('plu') || q.includes('parapluie') || q.includes('averse') || q.includes('orage')) {
    const nextRainIdx = hourly.precipitation_prob.findIndex((p) => p >= 45);
    const timing =
      nextRainIdx >= 0
        ? `Le pic le plus probable est prévu autour de ${formatHourLabel(hourly.time[nextRainIdx])} (${hourly.precipitation_prob[nextRainIdx]}%).`
        : 'Aucune heure ne dépasse 45% de probabilité sur les prochaines 24 heures.';
    return `Sur ${weather.city}, l’analyse pluie indique un risque ${rain_ai.risk_level === 'high' ? 'élevé' : rain_ai.risk_level === 'medium' ? 'modéré' : 'faible'} (${rain_ai.max_prob}% max, cumul jusqu’à ${rain_ai.max_mm.toFixed(1)} mm/h). ${rain_ai.message} ${timing}`;
  }

  if (q.includes('habill') || q.includes('vêtement') || q.includes('porter') || q.includes('tenue') || q.includes('froid') || q.includes('chaud')) {
    return `Il fait actuellement ${formatTemp(current.temperature, unit)} (ressenti ${formatTemp(current.feels_like, unit)}) à ${weather.city}. ${clothing.text} Pièces recommandées : ${clothing.layers.join(', ')}.`;
  }

  if (q.includes('moto') || q.includes('vélo') || q.includes('route') || q.includes('roul')) {
    return `Conseil motard pour ${weather.city} (vent ${current.wind_speed} km/h, pluie ${current.precipitation} mm) : ${contextual_advice.rider}`;
  }

  if (q.includes('linge') || q.includes('lessive') || q.includes('séch') || q.includes('maison')) {
    return `Pour la maison à ${weather.city} : ${contextual_advice.household} Humidité actuelle : ${current.humidity}%, couverture nuageuse : ${current.cloud_cover}%.`;
  }

  if (q.includes('semaine') || q.includes('demain') || q.includes('jours')) {
    const lines = (daily.time || []).slice(0, 5).map((d, i) => {
      const max = formatTemp(daily.temperature_2m_max?.[i] ?? current.temperature, unit);
      const min = formatTemp(daily.temperature_2m_min?.[i] ?? current.temperature, unit);
      const p = daily.precipitation_probability_max?.[i] ?? 0;
      return `${formatDayShort(d, i)} : ${min} à ${max} (pluie ${p}%)`;
    });
    return `Aperçu sur 5 jours à ${weather.city} — ${lines.join(' · ')}.`;
  }

  if (q.includes('uv') || q.includes('soleil')) {
    return `L’indice UV actuel à ${weather.city} est de ${current.uv_index} (max prévu aujourd’hui : ${(daily.uv_index_max?.[0] ?? current.uv_index).toFixed(1)}). ${current.uv_index >= 6 ? 'Protégez-vous du soleil entre 11h et 15h.' : 'Rayonnement solaire modéré.'}`;
  }

  return `À ${weather.city}, il fait ${formatTemp(current.temperature, unit)} avec « ${current.description.toLowerCase()} ». Vent à ${current.wind_speed} km/h, humidité à ${current.humidity}%. ${rain_ai.message} Conseil du moment : ${contextual_advice.student}`;
}

export function ChatPage({ weather, unit }: ChatPageProps) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'advisor',
      text: 'Bonjour. Posez-moi une question sur la pluie, la tenue adaptée, vos trajets ou la tendance de la semaine.',
      time: 'Maintenant',
    },
  ]);

  const sendQuestion = (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || !weather) return;

    const now = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      time: now,
    };
    const replyMsg: ChatMessage = {
      id: `a_${Date.now() + 1}`,
      role: 'advisor',
      text: buildAdvisorReply(trimmed, weather, unit),
      time: now,
    };

    setMessages((prev) => [...prev, userMsg, replyMsg]);
    setInput('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendQuestion(input);
  };

  return (
    <div className="mx-auto max-w-[960px] px-6 py-12 space-y-8">
      <div className="border-b border-[rgba(244,241,232,0.08)] pb-6">
        <span className="editorial-label">Dialogue météorologique</span>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#f4f1e8] mt-3">
          Conseiller <em>KGC</em>
        </h1>
        <p className="mt-2 text-sm text-[#c8c4b8]">
          Réponses calculées directement à partir des relevés et prévisions en cours pour{' '}
          <strong className="text-[#f4f1e8] font-medium">{weather?.city || 'votre ville'}</strong>.
        </p>
      </div>

      {/* Quick Prompt Controls */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => sendQuestion(prompt)}
            className="rounded-lg border border-[rgba(244,241,232,0.14)] bg-[#111010] px-3.5 py-2 text-xs text-[#c8c4b8] hover:border-[#c96442] hover:text-[#f4f1e8] transition-colors"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Transcript */}
      <div className="surface-card p-6 space-y-5 min-h-[340px] max-h-[500px] overflow-y-auto">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div className="text-[11px] uppercase tracking-widest text-[#7a7670] mb-1.5">
              {msg.role === 'user' ? 'Vous' : 'Conseiller KGC'} · <span className="mono">{msg.time}</span>
            </div>
            <div
              className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-[#c96442] text-[#f4f1e8]'
                  : 'bg-[#181715] border border-[rgba(244,241,232,0.08)] text-[#f4f1e8]'
              }`}
            >
              {msg.text}
            </div>
          </div>
        ))}
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="flex gap-3">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ex: Risque de pluie ce soir ? Tenue conseillée ?"
          className="flex-1 rounded-full border border-[rgba(244,241,232,0.16)] bg-[#111010] px-5 py-3 text-sm text-[#f4f1e8] placeholder-[#7a7670] focus:border-[#c96442] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || !weather}
          className="inline-flex items-center gap-2 rounded-full bg-[#f4f1e8] px-6 py-3 text-xs font-medium text-[#0a0908] hover:bg-[#c96442] hover:text-[#f4f1e8] disabled:opacity-40 transition-colors"
        >
          <span>Envoyer</span>
          <Send size={14} aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
