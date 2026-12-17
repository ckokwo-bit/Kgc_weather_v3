import { Copy, LogOut, Star, Trash2, User } from 'lucide-react';
import { useState } from 'react';
import { PageRoute, PersonaKey, SavedCity, UserProfile } from '../types/weather';

interface ProfilePageProps {
  profile: UserProfile | null;
  unit: 'C' | 'F';
  persona: PersonaKey;
  xp: number;
  favorites: SavedCity[];
  onToggleUnit: () => void;
  onChangePersona: (p: PersonaKey) => void;
  onSelectCity: (city: SavedCity) => void;
  onRemoveFavorite: (city: SavedCity) => void;
  onLogout: () => void;
  onNavigate: (route: PageRoute) => void;
}

const PERSONA_OPTIONS: Array<{ key: PersonaKey; label: string; desc: string }> = [
  { key: 'student', label: 'Élève / Étudiant', desc: 'Conseils trajets scolaires, protection des affaires et pauses.' },
  { key: 'merchant', label: 'Commerçant', desc: 'Gestion d’étal extérieur, protection contre la pluie et vent.' },
  { key: 'household', label: 'Maison', desc: 'Organisation de la lessive, aération et séchage.' },
  { key: 'rider', label: 'Motard / Cycliste', desc: 'Adhérence de chaussée, rafales latérales et visibilité.' },
];

export function ProfilePage({
  profile,
  unit,
  persona,
  xp,
  favorites,
  onToggleUnit,
  onChangePersona,
  onSelectCity,
  onRemoveFavorite,
  onLogout,
  onNavigate,
}: ProfilePageProps) {
  const [copied, setCopied] = useState(false);

  const copyReferral = () => {
    if (!profile?.referralCode) return;
    navigator.clipboard?.writeText(profile.referralCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mx-auto max-w-[1024px] px-6 py-12 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-b border-[rgba(244,241,232,0.08)] pb-6">
        <div>
          <span className="editorial-label">Préférences &amp; Compte</span>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#f4f1e8] mt-3">
            {profile ? (
              <>
                Profil de <em>{profile.username}</em>
              </>
            ) : (
              <>
                Votre <em>profil</em>
              </>
            )}
          </h1>
        </div>

        {profile ? (
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 rounded-full border border-[rgba(244,241,232,0.2)] px-4 py-2 text-xs text-[#c8c4b8] hover:border-[#c95642] hover:text-[#c95642] transition-colors self-start"
          >
            <LogOut size={14} aria-hidden="true" />
            <span>Déconnexion</span>
          </button>
        ) : (
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="rounded-full bg-[#f4f1e8] px-5 py-2.5 text-xs font-medium text-[#0a0908] hover:bg-[#c96442] hover:text-[#f4f1e8] transition-colors"
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => onNavigate('register')}
              className="rounded-full border border-[rgba(244,241,232,0.2)] px-5 py-2.5 text-xs text-[#f4f1e8] hover:border-[#c96442] transition-colors"
            >
              Créer un compte
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Preferences */}
        <div className="surface-card p-7 space-y-6">
          <h2 className="font-editorial text-2xl text-[#f4f1e8]">Réglages d’affichage</h2>

          <div className="flex items-center justify-between border-b border-[rgba(244,241,232,0.08)] pb-4">
            <div>
              <div className="text-sm text-[#f4f1e8]">Unité de température</div>
              <div className="text-xs text-[#7a7670]">Appliquée à tout le bulletin</div>
            </div>
            <button
              type="button"
              onClick={onToggleUnit}
              className="mono rounded-lg border border-[rgba(244,241,232,0.2)] bg-[#181715] px-4 py-2 text-xs text-[#f4f1e8] hover:border-[#c96442]"
            >
              {unit === 'C' ? 'Celsius (°C)' : 'Fahrenheit (°F)'}
            </button>
          </div>

          <div className="space-y-3">
            <div className="text-sm text-[#f4f1e8]">Profil de conseils par défaut</div>
            {PERSONA_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => onChangePersona(opt.key)}
                className={`w-full rounded-lg border p-3.5 text-left transition-colors ${
                  persona === opt.key
                    ? 'border-[#c96442] bg-[#c96442]/12'
                    : 'border-[rgba(244,241,232,0.08)] bg-[#181715] hover:border-[rgba(244,241,232,0.2)]'
                }`}
              >
                <div className="text-sm font-medium text-[#f4f1e8]">{opt.label}</div>
                <div className="text-xs text-[#7a7670] mt-1">{opt.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Account & Favorites */}
        <div className="space-y-8">
          <div className="surface-card p-7 space-y-4">
            <div className="flex items-center gap-3">
              <User size={18} className="text-[#c96442]" aria-hidden="true" />
              <h2 className="font-editorial text-2xl text-[#f4f1e8]">Statut d’exploration</h2>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2">
              <div>
                <div className="text-xs uppercase text-[#7a7670]">Expérience</div>
                <div className="mono text-2xl text-[#d4a574] mt-1">{xp} XP</div>
              </div>
              <div>
                <div className="text-xs uppercase text-[#7a7670]">Villes suivies</div>
                <div className="mono text-2xl text-[#f4f1e8] mt-1">{favorites.length}</div>
              </div>
            </div>

            {profile && (
              <div className="border-t border-[rgba(244,241,232,0.08)] pt-4 flex items-center justify-between">
                <div>
                  <div className="text-xs text-[#7a7670] uppercase">Code parrainage</div>
                  <div className="mono text-sm text-[#f4f1e8] mt-0.5">{profile.referralCode}</div>
                </div>
                <button
                  type="button"
                  onClick={copyReferral}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(244,241,232,0.16)] px-3 py-1.5 text-xs text-[#c8c4b8] hover:text-[#f4f1e8]"
                >
                  <Copy size={13} />
                  <span>{copied ? 'Copié' : 'Copier'}</span>
                </button>
              </div>
            )}
          </div>

          <div className="surface-card p-7 space-y-4">
            <div className="flex items-center gap-2">
              <Star size={16} className="text-[#d4a574]" aria-hidden="true" />
              <h2 className="font-editorial text-2xl text-[#f4f1e8]">Villes favorites</h2>
            </div>

            <div className="divide-y divide-[rgba(244,241,232,0.08)]">
              {favorites.map((city) => (
                <div key={`${city.name}-${city.lat}`} className="py-3 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCity(city);
                      onNavigate('home');
                    }}
                    className="text-left hover:text-[#c96442] transition-colors"
                  >
                    <div className="text-sm text-[#f4f1e8]">{city.name}</div>
                    <div className="text-xs text-[#7a7670]">{city.country}</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveFavorite(city)}
                    className="text-[#7a7670] hover:text-[#c95642] p-1"
                    aria-label={`Retirer ${city.name}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
