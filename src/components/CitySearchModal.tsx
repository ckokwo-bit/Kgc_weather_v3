import { Compass, MapPin, Search, Star, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AFRICAN_CITIES } from '../data/cities';
import { GeocodeResult, SavedCity } from '../types/weather';
import { weatherApi } from '../utils/api';

interface CitySearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectCity: (city: SavedCity) => void;
  favorites: SavedCity[];
  onToggleFavorite: (city: SavedCity) => void;
}

export function CitySearchModal({
  isOpen,
  onClose,
  onSelectCity,
  favorites,
  onToggleFavorite,
}: CitySearchModalProps) {
  const [query, setQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<GeocodeResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);

  const localResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return AFRICAN_CITIES.slice(0, 12);
    return AFRICAN_CITIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q) ||
        c.region.toLowerCase().includes(q)
    ).slice(0, 10);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const q = query.trim();
    if (q.length < 2) {
      setRemoteResults([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await weatherApi.geocode(q);
        if (!cancelled) setRemoteResults(res);
      } catch {
        if (!cancelled) setRemoteResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, isOpen]);

  if (!isOpen) return null;

  const mergedResults: SavedCity[] = (() => {
    const base: SavedCity[] = localResults.map((c) => ({
      name: c.name,
      country: c.country,
      lat: c.lat,
      lon: c.lon,
    }));
    for (const r of remoteResults) {
      const exists = base.some(
        (b) => b.name.toLowerCase() === r.name.toLowerCase() && b.country.toLowerCase() === r.country.toLowerCase()
      );
      if (!exists) {
        base.push({
          name: r.name,
          country: r.country || r.admin1 || 'Monde',
          lat: r.lat,
          lon: r.lon,
        });
      }
    }
    return base.slice(0, 14);
  })();

  const handleGeolocate = async () => {
    setLocating(true);
    try {
      if ('geolocation' in navigator) {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 6000 })
        );
        onSelectCity({
          name: 'Ma position',
          country: 'GPS',
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        });
        onClose();
        return;
      }
    } catch {
      // Fallback to IP location
    }

    try {
      const ipLoc = await weatherApi.locateByIp();
      onSelectCity({
        name: ipLoc.city || 'Goma',
        country: ipLoc.country || 'RD Congo',
        lat: ipLoc.lat,
        lon: ipLoc.lon,
      });
      onClose();
    } finally {
      setLocating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#0a0908]/85 backdrop-blur-md p-4 pt-16 sm:pt-24"
      role="dialog"
      aria-modal="true"
      aria-label="Rechercher une ville"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[rgba(244,241,232,0.14)] bg-[#111010] p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-[rgba(244,241,232,0.08)] pb-4">
          <div>
            <p className="editorial-kicker">Atlas KGC</p>
            <h2 className="font-editorial text-2xl text-[#f4f1e8] mt-1">Choisir une destination</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[rgba(244,241,232,0.16)] p-2 text-[#c8c4b8] hover:text-[#f4f1e8] hover:border-[#c96442]"
            aria-label="Fermer la recherche"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-5 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7a7670]" aria-hidden="true" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher Goma, Kinshasa, Dakar, Paris..."
              autoFocus
              className="w-full rounded-lg border border-[rgba(244,241,232,0.14)] bg-[#181715] py-3 pl-10 pr-4 text-sm text-[#f4f1e8] placeholder-[#7a7670] focus:border-[#c96442] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={handleGeolocate}
            disabled={locating}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[rgba(244,241,232,0.2)] bg-[#1f1d1a] px-4 py-3 text-xs font-medium text-[#f4f1e8] hover:border-[#c96442] transition-colors whitespace-nowrap shrink-0"
          >
            <Compass size={15} className="text-[#c96442]" aria-hidden="true" />
            <span>{locating ? 'Localisation...' : 'Me localiser'}</span>
          </button>
        </div>

        {/* Saved Favorites */}
        {favorites.length > 0 && !query.trim() && (
          <div className="mt-5">
            <p className="text-xs uppercase tracking-[0.16em] text-[#7a7670] mb-2">Villes suivies</p>
            <div className="flex flex-wrap gap-2">
              {favorites.map((fav) => (
                <button
                  key={`${fav.name}-${fav.lat}`}
                  type="button"
                  onClick={() => {
                    onSelectCity(fav);
                    onClose();
                  }}
                  className="inline-flex items-center gap-2 rounded-lg border border-[rgba(244,241,232,0.12)] bg-[#181715] px-3 py-2 text-xs text-[#f4f1e8] hover:border-[#c96442] transition-colors"
                >
                  <MapPin size={12} className="text-[#c96442]" aria-hidden="true" />
                  <span>{fav.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Results */}
        <div className="mt-5 max-h-[340px] overflow-y-auto divide-y divide-[rgba(244,241,232,0.06)]">
          {loading && <p className="py-3 text-xs text-[#7a7670]">Recherche mondiale en cours...</p>}
          {mergedResults.map((city) => {
            const isFav = favorites.some(
              (f) => f.name.toLowerCase() === city.name.toLowerCase() && Math.abs(f.lat - city.lat) < 0.2
            );
            return (
              <div
                key={`${city.name}-${city.lat}-${city.lon}`}
                className="flex items-center justify-between gap-4 py-3 hover:bg-[#181715]/60 px-2 rounded transition-colors"
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectCity(city);
                    onClose();
                  }}
                  className="flex-1 text-left"
                >
                  <div className="text-sm font-medium text-[#f4f1e8]">{city.name}</div>
                  <div className="text-xs text-[#7a7670]">
                    {city.country} · <span className="mono">{city.lat.toFixed(2)}, {city.lon.toFixed(2)}</span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(city)}
                  className="p-2 text-[#7a7670] hover:text-[#d4a574] transition-colors"
                  aria-label={isFav ? `Retirer ${city.name} des favoris` : `Ajouter ${city.name} aux favoris`}
                >
                  <Star size={16} fill={isFav ? '#d4a574' : 'none'} className={isFav ? 'text-[#d4a574]' : ''} />
                </button>
              </div>
            );
          })}
          {!mergedResults.length && !loading && (
            <p className="py-6 text-center text-sm text-[#7a7670]">Aucune ville trouvée pour « {query} ».</p>
          )}
        </div>
      </div>
    </div>
  );
}
