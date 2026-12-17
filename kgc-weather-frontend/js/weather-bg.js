// Gestionnaire d'arrière-plan météo dynamique, matrice 4 moments × 6 conditions et canvas plein écran
(function () {
  let activeAnimId = 0;
  let resizeBound = false;
  let momentTimerId = 0;
  let lastRawCondition = 'clear';
  let lastNormalizedCondition = 'clear';
  let lastMoment = '';
  let lastCustomHour = null;
  let lastAppliedAtMs = 0;
  let crossfadeTimerId = 0;

  // Normalise toute valeur de condition météo vers les 6 familles canoniques
  function normalizeCondition(rawCondition) {
    const cond = String(rawCondition || 'clear').toLowerCase();
    if (cond.includes('storm') || cond.includes('thunder') || cond.includes('orage')) return 'storm';
    if (cond.includes('rain') || cond.includes('drizzle') || cond.includes('pluie')) return 'rain';
    if (cond.includes('snow') || cond.includes('neige') || cond.includes('sleet')) return 'snow';
    if (cond.includes('fog') || cond.includes('mist') || cond.includes('haze') || cond.includes('brume')) return 'fog';
    if (cond.includes('cloud') || cond.includes('overcast') || cond.includes('nuag')) return 'clouds';
    return 'clear';
  }

  // Calcule le moment de la journée à partir de l'heure locale (0-23)
  function getMomentFromHour(hour) {
    const h = Number.isFinite(Number(hour)) ? ((Number(hour) % 24) + 24) % 24 : new Date().getHours();
    if (h >= 6 && h < 10) return 'morning';
    if (h >= 10 && h < 14) return 'noon';
    if (h >= 14 && h < 18) return 'afternoon';
    return 'night';
  }

  // Détermine l'heure effective (ville sélectionnée ou horloge locale)
  function resolveHour(rawCondition, hour) {
    if (Number.isFinite(Number(hour))) {
      return ((Number(hour) % 24) + 24) % 24;
    }
    const raw = String(rawCondition || '').toLowerCase();
    if (raw === 'clear-night') return 22;
    if (raw === 'dawn-dusk') return 17;
    return new Date().getHours();
  }

  // Sélectionne la teinte de fond du body selon l'heure locale et la condition
  function updateBodyBackground(condition, isDay, hour) {
    const cond = normalizeCondition(condition);
    const h = Number.isFinite(Number(hour)) ? ((Number(hour) % 24) + 24) % 24 : new Date().getHours();
    const dayFlag = isDay === undefined || isDay === null ? (h >= 6 && h < 18 ? 1 : 0) : Number(isDay);

    let bgVar = 'var(--bg-afternoon)';

    if (cond === 'rain' || cond === 'storm') {
      bgVar = 'var(--bg-rain)';
    } else if (cond === 'clouds' || cond === 'fog' || cond === 'snow') {
      bgVar = dayFlag === 0 || h >= 18 || h < 6 ? 'var(--bg-night)' : 'var(--bg-overcast)';
    } else if (dayFlag === 0 || h >= 18 || h < 6) {
      bgVar = 'var(--bg-night)';
    } else if (h >= 6 && h < 10) {
      bgVar = 'var(--bg-morning)';
    } else if (h >= 10 && h < 16) {
      bgVar = 'var(--bg-afternoon)';
    } else {
      bgVar = 'var(--bg-evening)';
    }

    document.documentElement.style.setProperty('--bg-current', bgVar);
    return bgVar;
  }

  function ensureStructure(container) {
    if (!container.querySelector('.weather-bg__image')) {
      container.innerHTML = `
        <div class="weather-bg__image"></div>
        <div class="weather-bg__glow"></div>
        <div class="weather-bg__flash"></div>
        <div class="weather-bg__overlay"></div>
        <div class="weather-bg__vignette"></div>
        <canvas class="weather-bg__canvas"></canvas>
      `;
    } else if (!container.querySelector('.weather-bg__flash')) {
      const glow = container.querySelector('.weather-bg__glow');
      const flash = document.createElement('div');
      flash.className = 'weather-bg__flash';
      if (glow && glow.parentNode) {
        glow.parentNode.insertBefore(flash, glow.nextSibling);
      } else {
        container.prepend(flash);
      }
    }
  }

  function observeBackgroundImages(container) {
    if (!container) return;
    if (!('IntersectionObserver' in window)) {
      container.classList.add('is-bg-ready');
      return;
    }
    if (!container.dataset.bgObserved) {
      container.dataset.bgObserved = 'true';
      const io = new window.IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('is-bg-ready');
            if (entry.target.dataset.bgSrc) {
              entry.target.style.backgroundImage = `url('${entry.target.dataset.bgSrc}')`;
              delete entry.target.dataset.bgSrc;
            }
            io.unobserve(entry.target);
          });
        },
        { rootMargin: '80px' }
      );
      io.observe(container);
      document.querySelectorAll('[data-bg-src]').forEach((el) => io.observe(el));
    }
  }

  // Vérification périodique toutes les 5 minutes pour actualiser data-moment automatiquement
  function startMomentWatcher() {
    if (momentTimerId) return;
    momentTimerId = window.setInterval(() => {
      let currentHour;
      if (lastCustomHour !== null && lastAppliedAtMs > 0) {
        const elapsedHours = Math.floor((Date.now() - lastAppliedAtMs) / 3600000);
        currentHour = (lastCustomHour + elapsedHours) % 24;
      } else {
        currentHour = new Date().getHours();
      }
      const nextMoment = getMomentFromHour(currentHour);
      if (nextMoment !== lastMoment) {
        setCondition(lastRawCondition, currentHour);
      }
    }, 5 * 60 * 1000);
  }

  function initWeatherBackground(initialCondition = 'clear', initialHour) {
    let container = document.querySelector('.weather-bg');
    if (!container) {
      container = document.createElement('div');
      container.id = 'weather-bg';
      container.className = 'weather-bg';
      container.setAttribute('aria-hidden', 'true');
      document.body.prepend(container);
    }
    ensureStructure(container);
    observeBackgroundImages(container);
    setCondition(initialCondition, initialHour);
    startMomentWatcher();
  }

  function setCondition(condition, hour) {
    const container = document.querySelector('.weather-bg');
    if (!container) return;
    ensureStructure(container);
    observeBackgroundImages(container);

    const rawCond = condition || 'clear';
    const cond = normalizeCondition(rawCond);
    const hasExplicitHour = Number.isFinite(Number(hour));
    const resolvedHour = resolveHour(rawCond, hour);
    const moment = getMomentFromHour(resolvedHour);

    lastRawCondition = rawCond;
    lastCustomHour = hasExplicitHour ? ((Number(hour) % 24) + 24) % 24 : null;
    lastAppliedAtMs = Date.now();

    const changed =
      container.getAttribute('data-condition') !== cond ||
      container.getAttribute('data-moment') !== moment;

    if (changed && lastMoment) {
      container.classList.add('is-crossfading');
      if (crossfadeTimerId) window.clearTimeout(crossfadeTimerId);
      crossfadeTimerId = window.setTimeout(() => {
        container.classList.remove('is-crossfading');
      }, 280);
    }

    lastNormalizedCondition = cond;
    lastMoment = moment;

    container.setAttribute('data-condition', cond);
    container.setAttribute('data-moment', moment);

    const canvas = container.querySelector('.weather-bg__canvas');
    if (!canvas) return;
    if (activeAnimId) window.cancelAnimationFrame(activeAnimId);

    const reduced =
      window.__KGC_LOW_POWER__ || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ctx = canvas.getContext('2d');
    const isNightClear = cond === 'clear' && moment === 'night';
    if (!ctx || reduced || (cond === 'clear' && moment !== 'night' && moment !== 'afternoon')) {
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    if (!resizeBound) {
      resizeBound = true;
      window.addEventListener(
        'resize',
        () => {
          const c = document.querySelector('.weather-bg__canvas');
          if (c) {
            width = c.width = window.innerWidth;
            height = c.height = window.innerHeight;
          }
        },
        { passive: true }
      );
    }

    // Angle de pluie 15° (~tan 15° ≈ 0.268)
    const rainAngleRad = (15 * Math.PI) / 180;
    const isRain = cond === 'rain';
    const isStorm = cond === 'storm';
    const isSnow = cond === 'snow';
    const isFog = cond === 'fog';

    const rainCount = isStorm ? 200 : isRain ? 150 : 0;
    const drops = Array.from({ length: rainCount }, () => {
      const speed = 8 + Math.random() * 7;
      return {
        x: Math.random() * (width + 200) - 100,
        y: Math.random() * height,
        len: 15 + Math.random() * 10,
        speed,
        vx: -Math.sin(rainAngleRad) * speed,
        vy: Math.cos(rainAngleRad) * speed,
      };
    });
    const splashes = [];

    const snowflakes = isSnow
      ? Array.from({ length: 80 }, () => ({
          x: Math.random() * width,
          y: Math.random() * height,
          size: 2 + Math.random() * 3,
          alpha: 0.6 + Math.random() * 0.4,
          vy: 1 + Math.random() * 2,
          phase: Math.random() * Math.PI * 2,
          amp: 0.4 + Math.random() * 0.9,
        }))
      : [];

    const stars = isNightClear
      ? Array.from({ length: 100 }, () => ({
          x: Math.random() * width,
          y: Math.random() * height * 0.82,
          size: 0.8 + Math.random() * 1.4,
          period: 2000 + Math.random() * 4000,
          offset: Math.random() * 6000,
        }))
      : [];

    const fogLayers = isFog
      ? Array.from({ length: 4 }, (_, idx) => ({
          x: (width / 4) * idx,
          y: height * (0.25 + idx * 0.16),
          rx: width * (0.45 + idx * 0.08),
          ry: 90 + idx * 28,
          vx: (idx % 2 === 0 ? 1 : -1) * (0.18 + idx * 0.05),
          alpha: 0.15 + idx * 0.04,
        }))
      : [];

    // Éclairs en rafale toutes les 3-8 secondes pour l'orage
    let nextLightningAt = performance.now() + 3000 + Math.random() * 5000;
    let burstRemaining = 0;
    let flashUntil = 0;
    let nextBurstAt = 0;

    function tick(now) {
      ctx.clearRect(0, 0, width, height);

      if (isRain || isStorm) {
        if (isStorm) {
          // Lueur violette lente en haut de l'écran
          const violetAlpha = 0.08 + 0.06 * Math.sin(now * 0.0012);
          const stormGrad = ctx.createRadialGradient(width * 0.5, 0, 10, width * 0.5, 0, height * 0.55);
          stormGrad.addColorStop(0, `rgba(128, 86, 182, ${violetAlpha})`);
          stormGrad.addColorStop(1, 'rgba(128, 86, 182, 0)');
          ctx.fillStyle = stormGrad;
          ctx.fillRect(0, 0, width, height);

          if (now >= nextLightningAt) {
            burstRemaining = 1 + Math.floor(Math.random() * 3);
            flashUntil = now + 50;
            nextBurstAt = now + 130;
            nextLightningAt = now + 3000 + Math.random() * 5000;
          } else if (burstRemaining > 0 && now >= nextBurstAt) {
            burstRemaining -= 1;
            flashUntil = now + 50;
            nextBurstAt = now + 110 + Math.random() * 90;
          }

          if (now <= flashUntil) {
            ctx.fillStyle = 'rgba(244, 241, 252, 0.34)';
            ctx.fillRect(0, 0, width, height);
          }
        }

        ctx.strokeStyle = 'rgba(180, 200, 220, 0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const d of drops) {
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - Math.sin(rainAngleRad) * d.len, d.y + Math.cos(rainAngleRad) * d.len);
          d.x += d.vx;
          d.y += d.vy;
          if (d.y > height) {
            if (splashes.length < 40 && Math.random() < 0.25) {
              splashes.push({ x: d.x, y: height - 4 - Math.random() * 14, r: 1, alpha: 0.45 });
            }
            d.y = -25;
            d.x = Math.random() * (width + 200) - 50;
          }
        }
        ctx.stroke();

        // Éclaboussures au sol
        for (let i = splashes.length - 1; i >= 0; i -= 1) {
          const s = splashes[i];
          ctx.strokeStyle = `rgba(180, 200, 220, ${s.alpha})`;
          ctx.beginPath();
          ctx.ellipse(s.x, s.y, s.r * 2.2, s.r * 0.7, 0, 0, Math.PI * 2);
          ctx.stroke();
          s.r += 0.45;
          s.alpha -= 0.03;
          if (s.alpha <= 0) splashes.splice(i, 1);
        }
      } else if (isSnow) {
        for (const f of snowflakes) {
          f.phase += 0.025;
          f.x += Math.sin(f.phase) * f.amp;
          f.y += f.vy;
          if (f.y > height + 8) {
            f.y = -8;
            f.x = Math.random() * width;
          }
          ctx.fillStyle = `rgba(244, 241, 232, ${f.alpha})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.size * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (isNightClear) {
        for (const st of stars) {
          const wave = (Math.sin(((now + st.offset) / st.period) * Math.PI * 2) + 1) * 0.5;
          const alpha = 0.3 + wave * 0.7;
          ctx.fillStyle = `rgba(244, 241, 232, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.size, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (isFog) {
        for (const fg of fogLayers) {
          fg.x += fg.vx;
          if (fg.x - fg.rx > width) fg.x = -fg.rx;
          if (fg.x + fg.rx < 0) fg.x = width + fg.rx;
          const g = ctx.createRadialGradient(fg.x, fg.y, 10, fg.x, fg.y, fg.rx);
          g.addColorStop(0, `rgba(218, 214, 204, ${fg.alpha})`);
          g.addColorStop(1, 'rgba(218, 214, 204, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(fg.x, fg.y, fg.rx, fg.ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (cond === 'clouds' || (cond === 'clear' && moment === 'afternoon')) {
        // Brise douce subtile pour nuages et fin d'après-midi
        const drift = Math.sin(now * 0.0004) * 20;
        const g = ctx.createRadialGradient(
          width * 0.5 + drift,
          height * 0.25,
          20,
          width * 0.5 + drift,
          height * 0.25,
          width * 0.5
        );
        g.addColorStop(0, 'rgba(212, 165, 116, 0.06)');
        g.addColorStop(1, 'rgba(212, 165, 116, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      }

      activeAnimId = window.requestAnimationFrame(tick);
    }

    activeAnimId = window.requestAnimationFrame(tick);
  }

  window.updateBodyBackground = updateBodyBackground;
  window.weatherBg = {
    init: initWeatherBackground,
    setCondition,
    updateBodyBackground,
    normalizeCondition,
    getMomentFromHour,
  };
})();
