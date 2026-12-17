import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
} from 'lucide-react';

interface WeatherGlyphProps {
  code: number;
  isDay?: number;
  size?: number;
  className?: string;
}

export function WeatherGlyph({ code, isDay = 1, size = 20, className = '' }: WeatherGlyphProps) {
  const strokeWidth = 1.5;

  if (code === 0 || code === 1) {
    return isDay ? (
      <Sun size={size} strokeWidth={strokeWidth} className={`text-[#d4a574] ${className}`} aria-hidden="true" />
    ) : (
      <Moon size={size} strokeWidth={strokeWidth} className={`text-[#c8c4b8] ${className}`} aria-hidden="true" />
    );
  }
  if (code === 2) {
    return isDay ? (
      <CloudSun size={size} strokeWidth={strokeWidth} className={`text-[#d4a574] ${className}`} aria-hidden="true" />
    ) : (
      <Cloud size={size} strokeWidth={strokeWidth} className={`text-[#c8c4b8] ${className}`} aria-hidden="true" />
    );
  }
  if (code === 3) {
    return <Cloud size={size} strokeWidth={strokeWidth} className={`text-[#c8c4b8] ${className}`} aria-hidden="true" />;
  }
  if (code === 45 || code === 48) {
    return <CloudFog size={size} strokeWidth={strokeWidth} className={`text-[#7a7670] ${className}`} aria-hidden="true" />;
  }
  if ([51, 53, 55].includes(code)) {
    return <CloudDrizzle size={size} strokeWidth={strokeWidth} className={`text-[#c96442] ${className}`} aria-hidden="true" />;
  }
  if ([61, 63, 65, 80, 81, 82].includes(code)) {
    return <CloudRain size={size} strokeWidth={strokeWidth} className={`text-[#c96442] ${className}`} aria-hidden="true" />;
  }
  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    return <CloudSnow size={size} strokeWidth={strokeWidth} className={`text-[#f4f1e8] ${className}`} aria-hidden="true" />;
  }
  if ([95, 96, 99].includes(code)) {
    return <CloudLightning size={size} strokeWidth={strokeWidth} className={`text-[#d4a574] ${className}`} aria-hidden="true" />;
  }
  return <CloudSun size={size} strokeWidth={strokeWidth} className={`text-[#d4a574] ${className}`} aria-hidden="true" />;
}
