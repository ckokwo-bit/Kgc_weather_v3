import { FormEvent, useState } from 'react';
import { PageRoute, UserProfile } from '../types/weather';
import { getSavedProfile, saveUserProfile } from '../utils/storage';

interface AuthProps {
  onSuccess: (profile: UserProfile) => void;
  onNavigate: (route: PageRoute) => void;
}

export function LoginPage({ onSuccess, onNavigate }: AuthProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!email.includes('@') || password.length < 4) {
      setError('Veuillez saisir un e-mail valide et un mot de passe (4 caractères minimum).');
      return;
    }
    const existing = getSavedProfile();
    const profile: UserProfile = existing && existing.email === email
      ? existing
      : {
          username: email.split('@')[0],
          email,
          persona: 'student',
          unit: 'C',
          xp: existing?.xp ?? 20,
          streak: existing?.streak ?? 1,
          referralCode: `KGC-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
          exploredCities: existing?.exploredCities ?? ['Goma'],
          completedMissions: existing?.completedMissions ?? [],
          createdAt: new Date().toISOString(),
        };
    saveUserProfile(profile);
    onSuccess(profile);
    onNavigate('profile');
  };

  return (
    <div className="mx-auto max-w-md px-6 py-20">
      <div className="surface-card p-8 space-y-6">
        <div>
          <span className="editorial-label">Espace Membre</span>
          <h1 className="font-editorial text-4xl text-[#f4f1e8] mt-3">
            Se <em>connecter</em>
          </h1>
        </div>

        {error && (
          <div className="rounded-lg border border-[#c95642]/50 bg-[#c95642]/15 px-4 py-3 text-xs text-[#f4f1e8]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs uppercase tracking-wider text-[#7a7670] mb-1.5">
              Adresse e-mail
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vous@exemple.com"
              className="w-full rounded-lg border border-[rgba(244,241,232,0.14)] bg-[#181715] px-4 py-3 text-sm text-[#f4f1e8] focus:border-[#c96442] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="login-pass" className="block text-xs uppercase tracking-wider text-[#7a7670] mb-1.5">
              Mot de passe
            </label>
            <input
              id="login-pass"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-[rgba(244,241,232,0.14)] bg-[#181715] px-4 py-3 text-sm text-[#f4f1e8] focus:border-[#c96442] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-full bg-[#f4f1e8] py-3 text-xs font-medium text-[#0a0908] hover:bg-[#c96442] hover:text-[#f4f1e8] transition-colors"
          >
            Accéder à mon profil
          </button>
        </form>

        <div className="border-t border-[rgba(244,241,232,0.08)] pt-4 text-xs text-[#7a7670] flex justify-between">
          <span>Pas encore inscrit ?</span>
          <button type="button" onClick={() => onNavigate('register')} className="text-[#d4a574] hover:underline">
            Créer un compte
          </button>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage({ onSuccess, onNavigate }: AuthProps) {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referral, setReferral] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (username.trim().length < 2 || !email.includes('@') || password.length < 4) {
      setError('Renseignez un nom d’utilisateur, un e-mail valide et un mot de passe (4+ caractères).');
      return;
    }

    const bonusXp = referral.trim() ? 35 : 15;
    const profile: UserProfile = {
      username: username.trim(),
      email: email.trim(),
      persona: 'student',
      unit: 'C',
      xp: bonusXp,
      streak: 1,
      referralCode: `KGC-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      exploredCities: ['Goma'],
      completedMissions: [],
      createdAt: new Date().toISOString(),
    };
    saveUserProfile(profile);
    onSuccess(profile);
    onNavigate('profile');
  };

  return (
    <div className="mx-auto max-w-md px-6 py-20">
      <div className="surface-card p-8 space-y-6">
        <div>
          <span className="editorial-label">Nouveau Membre</span>
          <h1 className="font-editorial text-4xl text-[#f4f1e8] mt-3">
            Créer un <em>compte</em>
          </h1>
        </div>

        {error && (
          <div className="rounded-lg border border-[#c95642]/50 bg-[#c95642]/15 px-4 py-3 text-xs text-[#f4f1e8]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="reg-user" className="block text-xs uppercase tracking-wider text-[#7a7670] mb-1.5">
              Nom ou pseudo
            </label>
            <input
              id="reg-user"
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Amina K."
              className="w-full rounded-lg border border-[rgba(244,241,232,0.14)] bg-[#181715] px-4 py-3 text-sm text-[#f4f1e8] focus:border-[#c96442] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs uppercase tracking-wider text-[#7a7670] mb-1.5">
              Adresse e-mail
            </label>
            <input
              id="reg-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vous@exemple.com"
              className="w-full rounded-lg border border-[rgba(244,241,232,0.14)] bg-[#181715] px-4 py-3 text-sm text-[#f4f1e8] focus:border-[#c96442] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="reg-pass" className="block text-xs uppercase tracking-wider text-[#7a7670] mb-1.5">
              Mot de passe
            </label>
            <input
              id="reg-pass"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-[rgba(244,241,232,0.14)] bg-[#181715] px-4 py-3 text-sm text-[#f4f1e8] focus:border-[#c96442] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="reg-ref" className="block text-xs uppercase tracking-wider text-[#7a7670] mb-1.5">
              Code parrainage (optionnel)
            </label>
            <input
              id="reg-ref"
              type="text"
              value={referral}
              onChange={(e) => setReferral(e.target.value)}
              placeholder="KGC-XXXX"
              className="w-full rounded-lg border border-[rgba(244,241,232,0.14)] bg-[#181715] px-4 py-3 text-sm text-[#f4f1e8] focus:border-[#c96442] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-full bg-[#f4f1e8] py-3 text-xs font-medium text-[#0a0908] hover:bg-[#c96442] hover:text-[#f4f1e8] transition-colors"
          >
            Rejoindre KGC Weather
          </button>
        </form>

        <div className="border-t border-[rgba(244,241,232,0.08)] pt-4 text-xs text-[#7a7670] flex justify-between">
          <span>Déjà membre ?</span>
          <button type="button" onClick={() => onNavigate('login')} className="text-[#d4a574] hover:underline">
            Se connecter
          </button>
        </div>
      </div>
    </div>
  );
}
