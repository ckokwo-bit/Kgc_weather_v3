import { PageRoute } from '../types/weather';

interface FooterProps {
  onNavigate: (route: PageRoute) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="relative z-10 mt-28 border-t border-[rgba(244,241,232,0.08)] bg-[#0a0908]/90 px-6 py-16">
      <div className="mx-auto max-w-[1280px]">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="font-editorial text-2xl font-light text-[#f4f1e8]">
              KGC <em className="italic text-[#c96442]">Weather</em>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#7a7670] max-w-xs">
              Publication météorologique indépendante dédiée à la précision locale, à la lecture du ciel africain et aux décisions quotidiennes.
            </p>
          </div>

          <div>
            <h4 className="text-xs uppercase tracking-[0.16em] text-[#7a7670] mb-4 font-sans">Éditions</h4>
            <ul className="space-y-2.5 text-sm text-[#c8c4b8]">
              <li>
                <button type="button" onClick={() => onNavigate('home')} className="hover:text-[#c96442] transition-colors">
                  Bulletin du jour
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('dashboard')} className="hover:text-[#c96442] transition-colors">
                  Tableau atmosphérique
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('planner')} className="hover:text-[#c96442] transition-colors">
                  Planificateur de sorties
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('chat')} className="hover:text-[#c96442] transition-colors">
                  Conseiller météo
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs uppercase tracking-[0.16em] text-[#7a7670] mb-4 font-sans">Exploration</h4>
            <ul className="space-y-2.5 text-sm text-[#c8c4b8]">
              <li>
                <button type="button" onClick={() => onNavigate('wheel')} className="hover:text-[#c96442] transition-colors">
                  La Roue Climatique
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('missions')} className="hover:text-[#c96442] transition-colors">
                  Missions &amp; Observations
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('profile')} className="hover:text-[#c96442] transition-colors">
                  Profil &amp; Préférences
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('login')} className="hover:text-[#c96442] transition-colors">
                  Connexion membre
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs uppercase tracking-[0.16em] text-[#7a7670] mb-4 font-sans">Institution</h4>
            <ul className="space-y-2.5 text-sm text-[#c8c4b8]">
              <li>
                <button type="button" onClick={() => onNavigate('legal')} className="hover:text-[#c96442] transition-colors">
                  Mentions légales
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('privacy')} className="hover:text-[#c96442] transition-colors">
                  Confidentialité
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('admin')} className="hover:text-[#c96442] transition-colors">
                  Console d’administration
                </button>
              </li>
              <li className="text-xs text-[#7a7670] pt-1">ckokwo@gmail.com</li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-t border-[rgba(244,241,232,0.08)] pt-6 text-xs text-[#7a7670]">
          <span>KGC Technologies · Données Open-Meteo en temps réel</span>
          <span>© 2026 KGC Weather</span>
        </div>
      </div>
    </footer>
  );
}
