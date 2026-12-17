import { useEffect, useRef } from 'react';
import { WeatherConditionBg } from '../types/weather';

interface WeatherBackgroundProps {
  condition: WeatherConditionBg;
}

const BACKDROP_MAP: Record<WeatherConditionBg, string> = {
  'clear-day': '/src/assets/images/bg_clear_day_1796759727925.jpg',
  'clear-night': '/src/assets/images/bg_clear_night_1796759728091.jpg',
  clouds: '/src/assets/images/bg_clouds_1796759728102.jpg',
  rain: '/src/assets/images/bg_rain_1796759727961.jpg',
  storm: '/src/assets/images/bg_storm_1796759727904.jpg',
  'dawn-dusk': '/src/assets/images/bg_dawn_dusk_1796759728596.jpg',
  fog: '/src/assets/images/bg_clouds_1796759728102.jpg',
  snow: '/src/assets/images/bg_clouds_1796759728102.jpg',
};

export function WeatherBackground({ condition }: WeatherBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgUrl = BACKDROP_MAP[condition] || BACKDROP_MAP['clear-day'];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    interface Particle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      len: number;
      alpha: number;
      size: number;
    }

    const count =
      condition === 'rain' || condition === 'storm'
        ? 95
        : condition === 'snow'
          ? 70
          : condition === 'clear-night'
            ? 45
            : 22;

    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx:
        condition === 'rain' || condition === 'storm'
          ? -1.6
          : condition === 'snow'
            ? (Math.random() - 0.5) * 0.8
            : (Math.random() - 0.5) * 0.25,
      vy:
        condition === 'rain' || condition === 'storm'
          ? 10 + Math.random() * 6
          : condition === 'snow'
            ? 0.9 + Math.random() * 1.4
            : -0.15 - Math.random() * 0.2,
      len: 12 + Math.random() * 16,
      alpha: 0.14 + Math.random() * 0.35,
      size: 1 + Math.random() * 2,
    }));

    let flashAlpha = 0;

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      if (condition === 'storm' && Math.random() < 0.004) {
        flashAlpha = 0.22;
      }
      if (flashAlpha > 0) {
        ctx.fillStyle = `rgba(212, 165, 116, ${flashAlpha})`;
        ctx.fillRect(0, 0, width, height);
        flashAlpha *= 0.88;
        if (flashAlpha < 0.01) flashAlpha = 0;
      }

      for (const p of particles) {
        if (condition === 'rain' || condition === 'storm') {
          ctx.strokeStyle = `rgba(244, 241, 232, ${p.alpha * 0.65})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx, p.y + p.len);
          ctx.stroke();
        } else if (condition === 'snow') {
          ctx.fillStyle = `rgba(244, 241, 232, ${p.alpha * 0.7})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (condition === 'clear-night') {
          ctx.fillStyle = `rgba(212, 165, 116, ${p.alpha * 0.75})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.75, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(244, 241, 232, ${p.alpha * 0.22})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }

        p.x += p.vx;
        p.y += p.vy;

        if (p.y > height + 20) {
          p.y = -20;
          p.x = Math.random() * width;
        } else if (p.y < -20) {
          p.y = height + 20;
          p.x = Math.random() * width;
        }
        if (p.x > width + 20) p.x = -20;
        if (p.x < -20) p.x = width + 20;
      }

      animId = window.requestAnimationFrame(render);
    };

    animId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, [condition]);

  return (
    <div className="weather-bg" data-condition={condition} aria-hidden="true">
      <div
        className="weather-bg__image"
        style={{
          backgroundImage: `url("${bgUrl}")`,
          filter:
            condition === 'fog'
              ? 'brightness(0.42) saturate(0.6) blur(3px)'
              : condition === 'snow'
                ? 'brightness(0.55) saturate(0.55)'
                : 'brightness(0.46) saturate(0.88)',
        }}
      />
      <div className="weather-bg__overlay" />
      <canvas ref={canvasRef} className="weather-bg__canvas" />
    </div>
  );
}
