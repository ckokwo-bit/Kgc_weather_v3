import { X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CitySearchModal } from './components/CitySearchModal';
import { CustomCursor } from './components/CustomCursor';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { WeatherBackground } from './components/WeatherBackground';
import { AdminPage } from './pages/AdminPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { ChatPage } from './pages/ChatPage';
import { DashboardPage } from './pages/DashboardPage';
import { HomePage } from './pages/HomePage';
import { MissionsPage } from './pages/MissionsPage';
import { PlannerPage } from './pages/PlannerPage';
import { ProfilePage } from './pages/ProfilePage';
import { LegalPage, NotFoundPage, PrivacyPage } from './pages/StaticPages';
import { WheelPage } from './pages/WheelPage';
import { Announcement, PageRoute, PersonaKey, SavedCity, UserProfile, WeatherResponse } from './types/weather';
import { weatherApi } from './utils/api';
import {
  DEFAULT_CITY,
  DEFAULT_FAVORITES,
  getPreferences,
  getSavedProfile,
  saveUserProfile,
  setPreferences,
  storage,
} from './utils/storage';

const VALID_ROUTES: PageRoute[] = [
  'home',
  'dashboard',
  'planner',
  'chat',
  'wheel',
  'missions',
  'profile',
  'login',
  'register',
  'admin',
  'legal',
  'privacy',
  '404',
];

function parseHashRoute(): PageRoute {
  const hash = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  if (!hash) return 'home';
  return VALID_ROUTES.includes(hash as PageRoute) ? (hash as PageRoute) : '404';
}

export default function App() {
  const [route, setRoute] = useState<PageRoute>(() => parseHashRoute());
  const [selectedCity, setSelectedCity] = useState<SavedCity>(() => storage.get('selected_city', DEFAULT_CITY));
  const [favorites, setFavorites] = useState<SavedCity[]>(() => storage.get('favorites', DEFAULT_FAVORITES));
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const initialPrefs = getPreferences();
  const [unit, setUnit] = useState<'C' | 'F'>(initialPrefs.unit);
  const [persona, setPersona] = useState<PersonaKey>(initialPrefs.persona);
  const [profile, setProfile] = useState<UserProfile | null>(() => getSavedProfile());
  const [xp, setXp] = useState<number>(() => storage.get('xp', profile?.xp ?? 20));
  const [exploredCities, setExploredCities] = useState<string[]>(() => storage.get('explored_cities', ['Goma']));
  const [completedMissions, setCompletedMissions] = useState<string[]>(() => storage.get('completed_missions', []));

  const [searchOpen, setSearchOpen] = useState(false);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [dismissedAnnIds, setDismissedAnnIds] = useState<number[]>([]);
  const [maintenance, setMaintenance] = useState<{ is_active: boolean; message: string }>({
    is_active: false,
    message: '',
  });
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const navigate = useCallback((next: PageRoute) => {
    setRoute(next);
    window.location.hash = next === 'home' ? '' : `#${next}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const fetchAnnouncements = useCallback(async (cityName: string) => {
    try {
      const res = await weatherApi.getAnnouncements(cityName);
      setAnnouncements(res.announcements || []);
      setMaintenance(res.maintenance || { is_active: false, message: '' });
    } catch {
      // Non-blocking
    }
  }, []);

  const loadWeather = useCallback(
    async (city: SavedCity) => {
      setLoading(true);
      setError(null);
      try {
        const res = await weatherApi.getWeather(city.lat, city.lon, city.name);
        setWeather(res);
      } catch (err: any) {
        setError(err?.message || 'Impossible de charger les prévisions météo.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadWeather(selectedCity);
    fetchAnnouncements(selectedCity.name);
  }, [selectedCity, loadWeather, fetchAnnouncements]);

  const handleCompleteMission = useCallback(
    (missionId: string, reward: number) => {
      setCompletedMissions((prev) => {
        if (prev.includes(missionId)) return prev;
        const next = [...prev, missionId];
        storage.set('completed_missions', next);
        setXp((curXp) => {
          const updated = curXp + reward;
          storage.set('xp', updated);
          if (profile) saveUserProfile({ ...profile, xp: updated, completedMissions: next });
          return updated;
        });
        showToast(`Mission accomplie · +${reward} XP`);
        return next;
      });
    },
    [profile, showToast]
  );

  const handleSelectCity = useCallback(
    (city: SavedCity) => {
      setSelectedCity(city);
      storage.set('selected_city', city);

      setExploredCities((prev) => {
        if (prev.includes(city.name)) return prev;
        const next = [...prev, city.name];
        storage.set('explored_cities', next);
        if (next.length >= 3) {
          handleCompleteMission('explore_3', 40);
        }
        return next;
      });
    },
    [handleCompleteMission]
  );

  const handleToggleFavorite = useCallback(
    (city: SavedCity) => {
      setFavorites((prev) => {
        const exists = prev.some(
          (c) => c.name.toLowerCase() === city.name.toLowerCase() && Math.abs(c.lat - city.lat) < 0.2
        );
        const next = exists
          ? prev.filter((c) => !(c.name.toLowerCase() === city.name.toLowerCase() && Math.abs(c.lat - city.lat) < 0.2))
          : [city, ...prev];
        storage.set('favorites', next);
        showToast(exists ? `${city.name} retirée des favoris` : `${city.name} ajoutée aux favoris`);
        return next;
      });
    },
    [showToast]
  );

  const handleToggleUnit = () => {
    const nextUnit = unit === 'C' ? 'F' : 'C';
    setUnit(nextUnit);
    setPreferences({ unit: nextUnit, persona });
  };

  const handleChangePersona = (nextPersona: PersonaKey) => {
    setPersona(nextPersona);
    setPreferences({ unit, persona: nextPersona });
  };

  const handleLogout = () => {
    storage.remove('user_profile');
    setProfile(null);
    showToast('Session fermée');
  };

  const isSelectedFavorite = favorites.some(
    (c) => c.name.toLowerCase() === selectedCity.name.toLowerCase() && Math.abs(c.lat - selectedCity.lat) < 0.2
  );

  const visibleAnnouncements = announcements.filter((a) => !dismissedAnnIds.includes(a.id));
  const bgCondition = weather?.current.bg_class || 'clear-day';

  return (
    <div className="relative min-h-screen flex flex-col text-[#f4f1e8]">
      <WeatherBackground condition={bgCondition} />
      <CustomCursor />

      <Navbar
        currentRoute={route}
        onNavigate={navigate}
        onOpenSearch={() => setSearchOpen(true)}
        currentCity={selectedCity.name}
      />

      {/* System Announcements Banner */}
      {visibleAnnouncements.length > 0 && route !== 'admin' && (
        <div className="relative z-20 border-b border-[rgba(244,241,232,0.1)] bg-[#111010]/90 backdrop-blur-md">
          <div className="mx-auto max-w-[1280px] px-6 py-2.5 flex items-center justify-between gap-4 text-xs">
            <p className="text-[#c8c4b8]">
              <span className="uppercase tracking-widest text-[#d4a574] mr-2">Note</span>
              {visibleAnnouncements[0].message}
            </p>
            <button
              type="button"
              onClick={() => setDismissedAnnIds((prev) => [...prev, visibleAnnouncements[0].id])}
              className="text-[#7a7670] hover:text-[#f4f1e8] p-1"
              aria-label="Fermer l’annonce"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Maintenance Overlay (bypassable on Admin route) */}
      {maintenance.is_active && route !== 'admin' ? (
        <main className="relative z-10 flex-1 flex items-center justify-center px-6 py-24">
          <div className="surface-card p-10 max-w-lg text-center space-y-4">
            <span className="editorial-kicker">Maintenance programmée</span>
            <h1 className="font-editorial text-4xl text-[#f4f1e8]">
              Station en <em>révision</em>
            </h1>
            <p className="text-sm text-[#c8c4b8]">
              {maintenance.message || 'Nos services météorologiques sont momentanément en maintenance. Revenez dans quelques instants.'}
            </p>
          </div>
        </main>
      ) : (
        <main className="relative z-10 flex-1">
          {route === 'home' && (
            <HomePage
              weather={weather}
              loading={loading}
              error={error}
              unit={unit}
              persona={persona}
              onChangePersona={handleChangePersona}
              onToggleUnit={handleToggleUnit}
              onOpenSearch={() => setSearchOpen(true)}
              onSelectCity={handleSelectCity}
              onRefresh={() => loadWeather(selectedCity)}
              onNavigate={navigate}
              isFavorite={isSelectedFavorite}
              onToggleFavorite={() => handleToggleFavorite(selectedCity)}
            />
          )}

          {route === 'dashboard' && (
            <DashboardPage
              weather={weather}
              unit={unit}
              favorites={favorites}
              onSelectCity={(city) => {
                handleSelectCity(city);
                navigate('home');
              }}
            />
          )}

          {route === 'planner' && (
            <PlannerPage weather={weather} unit={unit} onMissionComplete={handleCompleteMission} />
          )}

          {route === 'chat' && <ChatPage weather={weather} unit={unit} />}

          {route === 'wheel' && (
            <WheelPage
              onSelectCity={handleSelectCity}
              weather={weather}
              unit={unit}
              onMissionComplete={handleCompleteMission}
            />
          )}

          {route === 'missions' && (
            <MissionsPage
              weather={weather}
              xp={xp}
              exploredCities={exploredCities}
              completedMissions={completedMissions}
              onMissionComplete={handleCompleteMission}
            />
          )}

          {route === 'profile' && (
            <ProfilePage
              profile={profile}
              unit={unit}
              persona={persona}
              xp={xp}
              favorites={favorites}
              onToggleUnit={handleToggleUnit}
              onChangePersona={handleChangePersona}
              onSelectCity={handleSelectCity}
              onRemoveFavorite={handleToggleFavorite}
              onLogout={handleLogout}
              onNavigate={navigate}
            />
          )}

          {route === 'login' && (
            <LoginPage
              onSuccess={(p) => {
                setProfile(p);
                showToast(`Bienvenue, ${p.username}`);
              }}
              onNavigate={navigate}
            />
          )}

          {route === 'register' && (
            <RegisterPage
              onSuccess={(p) => {
                setProfile(p);
                setXp(p.xp);
                storage.set('xp', p.xp);
                showToast(`Compte créé · +${p.xp} XP`);
              }}
              onNavigate={navigate}
            />
          )}

          {route === 'admin' && (
            <AdminPage onAnnouncementsChanged={() => fetchAnnouncements(selectedCity.name)} />
          )}

          {route === 'legal' && <LegalPage onNavigate={navigate} />}
          {route === 'privacy' && <PrivacyPage onNavigate={navigate} />}
          {route === '404' && <NotFoundPage onNavigate={navigate} />}
        </main>
      )}

      <Footer onNavigate={navigate} />

      <CitySearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectCity={handleSelectCity}
        favorites={favorites}
        onToggleFavorite={handleToggleFavorite}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-full border border-[rgba(244,241,232,0.2)] bg-[#1f1d1a] px-5 py-2.5 text-xs text-[#f4f1e8] shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
