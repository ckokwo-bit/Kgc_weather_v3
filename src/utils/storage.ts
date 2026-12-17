import { PersonaKey, PlannedOuting, SavedCity, UserProfile } from '../types/weather';

const PREFIX = 'kgc_v3_';

export const storage = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = window.localStorage.getItem(PREFIX + key);
      if (raw === null) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },
  set<T>(key: string, value: T): void {
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      // Ignore storage quota errors
    }
  },
  remove(key: string): void {
    try {
      window.localStorage.removeItem(PREFIX + key);
    } catch {
      // Ignore
    }
  },
};

export const DEFAULT_CITY: SavedCity = {
  name: 'Goma',
  country: 'RD Congo',
  lat: -1.6585,
  lon: 29.2203,
};

export const DEFAULT_FAVORITES: SavedCity[] = [
  DEFAULT_CITY,
  { name: 'Kinshasa', country: 'RD Congo', lat: -4.3276, lon: 15.3136 },
  { name: 'Kigali', country: 'Rwanda', lat: -1.9441, lon: 30.0619 },
  { name: 'Nairobi', country: 'Kenya', lat: -1.2921, lon: 36.8219 },
  { name: 'Dakar', country: 'Sénégal', lat: 14.7167, lon: -17.4677 },
];

export function getSavedProfile(): UserProfile | null {
  return storage.get<UserProfile | null>('user_profile', null);
}

export function saveUserProfile(profile: UserProfile): void {
  storage.set('user_profile', profile);
}

export function getPreferences(): { unit: 'C' | 'F'; persona: PersonaKey } {
  const profile = getSavedProfile();
  if (profile) return { unit: profile.unit, persona: profile.persona };
  return storage.get('preferences', { unit: 'C', persona: 'student' });
}

export function setPreferences(prefs: { unit: 'C' | 'F'; persona: PersonaKey }): void {
  storage.set('preferences', prefs);
  const profile = getSavedProfile();
  if (profile) {
    saveUserProfile({ ...profile, unit: prefs.unit, persona: prefs.persona });
  }
}

export function getPlannedOutings(): PlannedOuting[] {
  return storage.get<PlannedOuting[]>('planned_outings', []);
}

export function savePlannedOutings(items: PlannedOuting[]): void {
  storage.set('planned_outings', items);
}
