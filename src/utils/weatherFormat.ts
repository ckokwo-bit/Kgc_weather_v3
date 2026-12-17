export function formatTemp(tempC: number, unit: 'C' | 'F'): string {
  if (!Number.isFinite(tempC)) return '--';
  const val = unit === 'F' ? Math.round((tempC * 9) / 5 + 32) : Math.round(tempC);
  return `${val}°`;
}

export function formatTempValue(tempC: number, unit: 'C' | 'F'): number {
  if (!Number.isFinite(tempC)) return 0;
  return unit === 'F' ? Math.round((tempC * 9) / 5 + 32) : Math.round(tempC);
}

export function formatHourLabel(isoTime: string): string {
  if (!isoTime) return '--h';
  const timePart = isoTime.split('T')[1];
  if (timePart) {
    return `${timePart.slice(0, 2)}h`;
  }
  const d = new Date(isoTime);
  return `${String(d.getHours()).padStart(2, '0')}h`;
}

export function formatDayShort(isoDate: string, idx: number): string {
  if (idx === 0) return 'Aujourd’hui';
  if (idx === 1) return 'Demain';
  const d = new Date(`${isoDate}T12:00:00`);
  return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function formatWindDirection(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  const index = Math.round(((deg % 360) / 45)) % 8;
  return dirs[index];
}

export function getWeatherCodeLabel(code: number): string {
  const labels: Record<number, string> = {
    0: 'Ciel dégagé',
    1: 'Peu nuageux',
    2: 'Éclaircies',
    3: 'Couvert',
    45: 'Brouillard',
    48: 'Brouillard givrant',
    51: 'Bruine légère',
    53: 'Bruine modérée',
    55: 'Bruine dense',
    61: 'Pluie légère',
    63: 'Pluie modérée',
    65: 'Forte pluie',
    71: 'Neige faible',
    73: 'Neige',
    75: 'Forte neige',
    80: 'Averses faibles',
    81: 'Averses modérées',
    82: 'Fortes averses',
    95: 'Orage',
    96: 'Orage & grêle',
    99: 'Orage violent',
  };
  return labels[code] || 'Variable';
}

export function getUvLabel(uv: number): string {
  if (uv >= 11) return 'Extrême';
  if (uv >= 8) return 'Très élevé';
  if (uv >= 6) return 'Élevé';
  if (uv >= 3) return 'Modéré';
  return 'Faible';
}
