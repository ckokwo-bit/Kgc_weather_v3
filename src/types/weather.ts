export type WeatherConditionBg =
  | 'clear-day'
  | 'clear-night'
  | 'clouds'
  | 'rain'
  | 'storm'
  | 'fog'
  | 'snow'
  | 'dawn-dusk';

export type PersonaKey = 'student' | 'merchant' | 'household' | 'rider';

export interface RainAiPrediction {
  risk_level: 'none' | 'very_low' | 'low' | 'medium' | 'high';
  risk_score: number;
  confidence: number;
  intensity: 'none' | 'light' | 'moderate' | 'heavy';
  message: string;
  umbrella_needed: boolean;
  max_prob: number;
  max_mm: number;
}

export interface ActivityRecommendation {
  name: string;
  key: string;
  score: number;
  status: 'recommandee' | 'possible' | 'deconseille';
  reason: string;
}

export interface WeatherResponse {
  success: boolean;
  version: string;
  city: string;
  timezone: string;
  lat: number;
  lon: number;
  cached?: boolean;
  current: {
    temperature: number;
    feels_like: number;
    humidity: number;
    wind_speed: number;
    wind_direction: number;
    pressure: number;
    surface_pressure: number;
    uv_index: number;
    cloud_cover: number;
    precipitation: number;
    precipitation_intensity: string;
    is_raining: boolean;
    weather_code: number;
    description: string;
    bg_class: WeatherConditionBg;
    is_day: number;
    period: string;
    dewpoint: number;
    visibility: number | null;
    visibility_km: number | null;
  };
  hourly: {
    time: string[];
    temperature: number[];
    precipitation_prob: number[];
    precipitation: number[];
    weather_code: number[];
    wind_speed: number[];
    humidity: number[];
    visibility: Array<number | null>;
  };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_sum: number[];
    precipitation_probability_max: number[];
    wind_speed_10m_max: number[];
    uv_index_max: number[];
    sunrise: string[];
    sunset: string[];
    sunshine_duration_min: Array<number | null>;
    daylight_duration_h: Array<number | null>;
  };
  rain_ai: RainAiPrediction;
  combined_risk: number;
  clothing: {
    text: string;
    layers: string[];
  };
  activities: ActivityRecommendation[];
  contextual_advice: Record<PersonaKey, string>;
  alerts: string[];
  updated_at: string;
}

export interface GeocodeResult {
  name: string;
  lat: number;
  lon: number;
  country: string;
  admin1?: string;
}

export interface Announcement {
  id: number;
  type: 'info' | 'warning' | 'maintenance' | 'success';
  message: string;
  display_mode: 'banner' | 'popup';
  scope: 'all' | 'city';
  city_filter: string | null;
  is_active: boolean;
  created_at: string;
}

export interface SavedCity {
  name: string;
  country: string;
  lat: number;
  lon: number;
}

export interface UserProfile {
  username: string;
  email: string;
  persona: PersonaKey;
  unit: 'C' | 'F';
  xp: number;
  streak: number;
  referralCode: string;
  exploredCities: string[];
  completedMissions: string[];
  createdAt: string;
}

export interface PlannedOuting {
  id: string;
  city: string;
  date: string;
  window: 'Matin' | 'Midi' | 'Après-midi' | 'Soir';
  activity: string;
  verdict: 'Favorable' | 'Prudence' | 'Déconseillé';
  note: string;
  createdAt: string;
}

export type PageRoute =
  | 'home'
  | 'dashboard'
  | 'planner'
  | 'chat'
  | 'wheel'
  | 'missions'
  | 'profile'
  | 'login'
  | 'register'
  | 'admin'
  | 'legal'
  | 'privacy'
  | '404';
