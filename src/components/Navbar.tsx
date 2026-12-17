import { Menu, Search, X } from 'lucide-react';
import { useState } from 'react';
import { PageRoute } from '../types/weather';

interface NavbarProps {
  currentRoute: PageRoute;
  onNavigate: (route: PageRoute) => void;
  onOpenSearch: () => void;
  currentCity: string;
}

const PRIMARY_NAV: Array<{ route: PageRoute; label: string }> = [
  { route: 'home', label: 'Bulletin' },
  { route: 'dashboard', label: 'Tableau' },
  { route: 'planner', label: 'Planificateur' },
  { route: 'chat', label: 'Conseiller' },
  { route: 'missions', label: 'Missions' },
];

export function Navbar({ currentRoute, onNavigate, onOpenSearch, currentCity }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const go = (route: PageRoute) => {
    onNavigate(route);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[rgba(244,241,232,0.08)] bg-[#0a0908]/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-6 py-4">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => go('home')}
          className="font-editorial text-xl font-light tracking-tight text-[#f4f1e8] whitespace-nowrap shrink-0 text-left"
        >
          KGC <em className="italic text-[#c96442]">Weather</em>
        </button>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Navigation principale">
          {PRIMARY_NAV.map((item) => {
            const active = currentRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => go(item.route)}
                className={`editorial-link text-xs tracking-[0.16em] uppercase whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'text-[#f4f1e8]' : 'text-[#7a7670] hover:text-[#f4f1e8]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            className="inline-flex items-center gap-2 rounded-full border border-[rgba(244,241,232,0.22)] bg-[#111010]/80 px-4 py-2 text-xs font-medium text-[#f4f1e8] hover:border-[#c96442] hover:text-[#c96442] transition-colors whitespace-nowrap shrink-0"
            aria-label={`Changer de ville (actuellement ${currentCity})`}
          >
            <Search size={14} aria-hidden="true" />
            <span className="max-w-[120px] truncate">{currentCity}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center rounded-full border border-[rgba(244,241,232,0.16)] p-2 text-[#f4f1e8]"
            aria-label={mobileOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[rgba(244,241,232,0.08)] bg-[#0a0908] px-6 py-4">
          <div className="flex flex-col gap-3">
            {[
              ...PRIMARY_NAV,
              { route: 'wheel' as PageRoute, label: 'Roue Climatique' },
              { route: 'profile' as PageRoute, label: 'Profil & Compte' },
              { route: 'admin' as PageRoute, label: 'Administration' },
            ].map((item) => (
              <button
                key={item.route}
                type="button"
                onClick={() => go(item.route)}
                className={`py-2 text-left text-sm tracking-[0.12em] uppercase border-b border-[rgba(244,241,232,0.06)] ${
                  currentRoute === item.route ? 'text-[#c96442]' : 'text-[#c8c4b8]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
