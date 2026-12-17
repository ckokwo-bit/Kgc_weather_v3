import { Announcement, GeocodeResult, WeatherResponse } from '../types/weather';

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  const resp = await fetch(url, { ...options, headers });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.error || `Erreur HTTP ${resp.status}`);
  }
  return data as T;
}

export const weatherApi = {
  getWeather(lat: number, lon: number, city: string): Promise<WeatherResponse> {
    const qs = new URLSearchParams({
      lat: String(lat),
      lon: String(lon),
      city,
    });
    return apiFetch<WeatherResponse>(`/api/weather?${qs.toString()}`);
  },

  geocode(q: string): Promise<GeocodeResult[]> {
    return apiFetch<GeocodeResult[]>(`/api/geocode?q=${encodeURIComponent(q)}`);
  },

  locateByIp(): Promise<{ success: boolean; city: string; lat: number; lon: number; country: string }> {
    return apiFetch('/api/location/ip');
  },

  getAnnouncements(city?: string): Promise<{
    success: boolean;
    announcements: Announcement[];
    maintenance: { is_active: boolean; message: string };
  }> {
    const qs = city ? `?city=${encodeURIComponent(city)}` : '';
    return apiFetch(`/api/announcements${qs}`);
  },

  submitFeedback(payload: { city: string; expected: string; actual: string }): Promise<{ success: boolean }> {
    return apiFetch('/api/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
