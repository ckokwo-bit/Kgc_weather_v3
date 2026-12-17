// Rendu des 4 cadrans météo corrigés (Soleil/Lune jour-nuit, Vent pivot épais, Humidité vague, Pression)
(function () {
  function timeToMinutes(hhmm) {
    if (!hhmm || !hhmm.includes(':')) return null;
    const [h, m] = hhmm.split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    return h * 60 + m;
  }

  function windDirectionLabel(deg) {
    const dirs = ['Nord', 'Nord-Est', 'Est', 'Sud-Est', 'Sud', 'Sud-Ouest', 'Ouest', 'Nord-Ouest'];
    const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
    return `Vent du ${dirs[idx]}`;
  }

  function getUserUnits() {
    const user = window.auth ? window.auth.getCurrentUser() : null;
    const guestPrefs = window.storage ? window.storage.get('guest_preferences', {}) : {};
    return {
      windUnit: user?.preferences?.wind_unit || guestPrefs?.wind_unit || 'kmh',
    };
  }

  function formatWind(kmh, windUnit) {
    const val = Number(kmh ?? 0);
    if (windUnit === 'mph') return `${Math.round(val * 0.621371)} mph`;
    return `${Math.round(val)} km/h`;
  }

  function polarPoint(cx, cy, r, deg) {
    const rad = (deg * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function describeArc(cx, cy, r, startDeg, endDeg) {
    const start = polarPoint(cx, cy, r, startDeg);
    const end = polarPoint(cx, cy, r, endDeg);
    const largeArc = endDeg - startDeg <= 180 ? 0 : 1;
    return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
  }

  // A. SOLEIL / LUNE — Bascule automatique selon lever/coucher + arc jour (terracotta) / nuit (gris foncé)
  function buildSunDial(current) {
    const sunriseStr = current.sunrise || '06:00';
    const sunsetStr = current.sunset || '18:05';
    const srMin = timeToMinutes(sunriseStr) ?? 360;
    const ssMin = timeToMinutes(sunsetStr) ?? 1085;
    const nowMin = Number.isFinite(current._cityMinutes)
      ? current._cityMinutes
      : new Date().getHours() * 60 + new Date().getMinutes();

    const isNight = current.is_day === 0 || nowMin < srMin || nowMin > ssMin;

    let t = 0.5;
    if (isNight) {
      // Progression nocturne de sunset à sunrise
      const nightTotal = Math.max(1, 1440 - ssMin + srMin);
      const nightElapsed = nowMin >= ssMin ? nowMin - ssMin : 1440 - ssMin + nowMin;
      t = Math.max(0.06, Math.min(0.94, nightElapsed / nightTotal));
    } else {
      t = Math.max(0.04, Math.min(0.96, (nowMin - srMin) / Math.max(1, ssMin - srMin)));
    }

    // Courbe quadratique P0(14,76), P1(110,8), P2(206,76)
    const p0 = { x: 14, y: 76 };
    const p1 = { x: 110, y: 8 };
    const p2 = { x: 206, y: 76 };
    const posX = (1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * p1.x + t * t * p2.x;
    const posY = (1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * p1.y + t * t * p2.y;

    const totalLen = 232;
    const dashOffset = (1 - t) * totalLen;

    const celestial = isNight
      ? `<g style="transform: translate(${posX.toFixed(1)}px, ${posY.toFixed(1)}px)">
           <circle cx="0" cy="0" r="14" fill="rgba(220, 228, 244, 0.14)" filter="url(#sunBlurGlow)" />
           <circle cx="0" cy="0" r="7.5" fill="#f4f1e8" />
           <circle cx="3.2" cy="-2.2" r="6.4" fill="#18181b" />
         </g>`
      : `<g style="transform: translate(${posX.toFixed(1)}px, ${posY.toFixed(1)}px)">
           <circle class="dial-sun-pulse" cx="0" cy="0" r="17" fill="url(#sunHaloGrad)" filter="url(#sunBlurGlow)" />
           <circle class="dial-sun-pulse" cx="0" cy="0" r="9" fill="rgba(229, 138, 92, 0.32)" />
           <circle class="dial-sun-pulse" cx="0" cy="0" r="5.5" fill="var(--color-accent)" />
         </g>`;

    const labelTop = isNight ? 'Cycle nocturne' : 'Soleil';
    const arcColor = isNight ? 'rgba(130, 140, 160, 0.55)' : 'var(--color-accent)';

    return `
      <article class="weather-dial ${isNight ? 'weather-dial--night' : ''}" aria-label="${labelTop}">
        <span class="weather-dial__title">${labelTop}</span>
        <svg class="weather-dial__svg weather-dial__svg--wide" viewBox="0 0 220 96" aria-hidden="true">
          <defs>
            <filter id="sunBlurGlow" x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <radialGradient id="sunHaloGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="var(--color-accent)" stop-opacity="0.88" />
              <stop offset="60%" stop-color="var(--color-gold)" stop-opacity="0.34" />
              <stop offset="100%" stop-color="var(--color-accent)" stop-opacity="0" />
            </radialGradient>
          </defs>
          <line x1="10" y1="76" x2="210" y2="76" stroke="var(--color-line-2)" stroke-width="1" stroke-dasharray="3 3" />
          <!-- Portion nuit en gris foncé -->
          <path d="M 14 76 Q 110 8 206 76" fill="none" stroke="rgba(120, 120, 128, 0.3)" stroke-width="2.2" stroke-linecap="round" />
          <!-- Portion parcourue (terracotta le jour, gris clair la nuit) -->
          <path d="M 14 76 Q 110 8 206 76" fill="none" stroke="${arcColor}" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="${totalLen}" stroke-dashoffset="${dashOffset.toFixed(1)}" />
          ${celestial}
        </svg>
        <div class="weather-dial__sun-times">
          <span>${isNight ? `Coucher ${sunsetStr}` : `Lever ${sunriseStr}`}</span>
          <span>${isNight ? `Lever ${sunriseStr}` : `Coucher ${sunsetStr}`}</span>
        </div>
      </article>
    `;
  }

  // B. VENT — aiguille épaissie avec pivot central + flèches orbitales plus discrètes
  function buildWindDial(current, windUnit) {
    const speedKmh = Number(current.wind_speed ?? 0);
    const windDeg = Number.isFinite(Number(current.wind_deg)) ? Number(current.wind_deg) : 45;
    const speedLabel = formatWind(speedKmh, windUnit);
    const spinDuration = Math.max(4, Math.min(20, 20 - speedKmh * 0.35)).toFixed(1);

    return `
      <article class="weather-dial" aria-label="Rose des vents">
        <span class="weather-dial__title">Vent</span>
        <svg class="weather-dial__svg" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="42" fill="rgba(255,255,255,0.015)" stroke="var(--color-line-2)" stroke-width="1" />
          <g class="dial-wind-swirl" style="animation-duration: ${spinDuration}s">
            <path d="M 50 6 A 44 44 0 0 1 73 13" fill="none" stroke="var(--color-accent)" stroke-opacity="0.34" stroke-width="1" stroke-linecap="round" />
            <path d="M 94 50 A 44 44 0 0 1 87 73" fill="none" stroke="var(--color-gold)" stroke-opacity="0.28" stroke-width="1" stroke-linecap="round" />
            <path d="M 50 94 A 44 44 0 0 1 27 87" fill="none" stroke="var(--color-accent)" stroke-opacity="0.26" stroke-width="1" stroke-linecap="round" />
          </g>
          <text x="50" y="16" text-anchor="middle" fill="var(--color-muted)" font-size="6.8" font-family="var(--font-mono)">N</text>
          <text x="85.5" y="52.5" text-anchor="middle" fill="var(--color-muted)" font-size="6.8" font-family="var(--font-mono)">E</text>
          <text x="50" y="89" text-anchor="middle" fill="var(--color-muted)" font-size="6.8" font-family="var(--font-mono)">S</text>
          <text x="14.5" y="52.5" text-anchor="middle" fill="var(--color-muted)" font-size="6.8" font-family="var(--font-mono)">O</text>
          <g class="dial-needle" data-target-rot="${windDeg}" style="transform: rotate(0deg)">
            <g class="dial-wind-oscillate">
              <polygon points="50,14 44.2,50 55.8,50" fill="var(--color-accent)" />
              <polygon points="50,80 45.6,50 54.4,50" fill="var(--color-muted)" fill-opacity="0.45" />
            </g>
          </g>
          <circle cx="50" cy="50" r="15.5" fill="var(--color-bg-2)" stroke="var(--color-line-2)" stroke-width="1.2" />
          <circle cx="50" cy="50" r="2.2" fill="var(--color-accent)" opacity="0.7" />
          <text x="50" y="52.2" text-anchor="middle" fill="var(--color-accent)" font-size="6.6" font-weight="600" font-family="var(--font-mono)">${speedLabel}</text>
        </svg>
        <span class="weather-dial__caption">${windDirectionLabel(windDeg)}</span>
      </article>
    `;
  }

  // C. HUMIDITÉ — goutte agrandie contour fin, vague SVG animée
  function buildHumidityDial(current) {
    const humidity = Math.max(0, Math.min(100, Math.round(Number(current.humidity ?? 60))));
    const fillH = Math.round((humidity / 100) * 86);
    const fillY = 94 - fillH;

    return `
      <article class="weather-dial" aria-label="Jauge d’humidité">
        <span class="weather-dial__title">Humidité</span>
        <svg class="weather-dial__svg" viewBox="0 0 88 104" aria-hidden="true">
          <defs>
            <clipPath id="humidityDropClip">
              <path d="M44 6 C44 6 12 45 12 66 A32 32 0 0 0 76 66 C76 45 44 6 44 6 Z" />
            </clipPath>
            <linearGradient id="waterFillGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--color-accent)" stop-opacity="0.88" />
              <stop offset="100%" stop-color="var(--color-accent)" stop-opacity="0.52" />
            </linearGradient>
          </defs>
          <path d="M44 6 C44 6 12 45 12 66 A32 32 0 0 0 76 66 C76 45 44 6 44 6 Z" fill="rgba(255,255,255,0.03)" stroke="var(--color-line-strong)" stroke-width="1.15" />
          <g clip-path="url(#humidityDropClip)">
            <g class="dial-humidity-wave">
              <path d="M 0 ${fillY} Q 15 ${fillY - 5} 30 ${fillY} T 60 ${fillY} T 90 ${fillY} T 120 ${fillY} T 150 ${fillY} L 150 110 L 0 110 Z" fill="url(#waterFillGrad)" />
            </g>
            <path class="dial-drop-glint" d="M27 42 Q22 56 26 70" fill="none" stroke="rgba(255,255,255,0.52)" stroke-width="1.8" stroke-linecap="round" />
          </g>
          <text x="44" y="69" text-anchor="middle" fill="var(--color-ink)" font-size="14" font-weight="600" font-family="var(--font-mono)">${humidity}%</text>
        </svg>
        <span class="weather-dial__caption">Humidité relative</span>
      </article>
    `;
  }

  // D. PRESSION — jauge sombre agrandie, aiguille tremblante
  function buildPressureDial(current) {
    const pressure = Math.round(Number(current.pressure ?? 1013));
    const clamped = Math.max(973, Math.min(1053, pressure));
    const needleDeg = ((clamped - 1013) / 40) * 135;
    const status = pressure < 1005 ? 'Basse' : pressure > 1020 ? 'Haute' : 'Normale';

    const lowArc = describeArc(50, 50, 40, 135, 225);
    const normalArc = describeArc(50, 50, 40, 225, 315);
    const highArc = describeArc(50, 50, 40, 315, 405);

    return `
      <article class="weather-dial weather-dial--pressure" aria-label="Baromètre atmosphérique">
        <span class="weather-dial__title">Pression</span>
        <svg class="weather-dial__svg" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="45" fill="rgba(5,5,6,0.55)" stroke="var(--color-line)" stroke-width="0.9" />
          <path d="${lowArc}" fill="none" stroke="var(--color-accent)" stroke-width="4.5" stroke-linecap="round" stroke-opacity="0.9" />
          <path d="${normalArc}" fill="none" stroke="var(--color-ink-2)" stroke-width="4.5" stroke-opacity="0.4" />
          <path d="${highArc}" fill="none" stroke="var(--color-gold)" stroke-width="4.5" stroke-linecap="round" stroke-opacity="0.9" />
          <g class="dial-needle" data-target-rot="${needleDeg.toFixed(1)}" style="transform: rotate(-135deg)">
            <g class="dial-pressure-tremor">
              <polygon points="50,14 47.2,50 52.8,50" fill="var(--color-ink)" />
            </g>
          </g>
          <circle cx="50" cy="50" r="17" fill="#0d0c0d" stroke="var(--color-line-2)" stroke-width="1.1" />
          <text x="50" y="51.5" text-anchor="middle" fill="var(--color-ink)" font-size="9.5" font-weight="600" font-family="var(--font-mono)">${pressure}</text>
          <text x="50" y="61.5" text-anchor="middle" fill="var(--color-muted)" font-size="5.6" font-family="var(--font-mono)">hPa</text>
        </svg>
        <span class="weather-dial__caption">Pression · ${status}</span>
      </article>
    `;
  }

  function animateDials(container) {
    if (!container) return;
    window.requestAnimationFrame(() => {
      container.querySelectorAll('.dial-needle[data-target-rot]').forEach((el) => {
        el.style.transform = `rotate(${el.dataset.targetRot}deg)`;
      });
    });
  }

  function renderConditions(container, current) {
    if (!container || !current) return;
    const { windUnit } = getUserUnits();

    container.className = 'dials-grid';
    container.innerHTML = [
      buildSunDial(current),
      buildWindDial(current, windUnit),
      buildHumidityDial(current),
      buildPressureDial(current),
    ].join('');

    animateDials(container);
  }

  function renderInsights() {}

  window.weatherCard = { renderConditions, renderInsights };
})();
