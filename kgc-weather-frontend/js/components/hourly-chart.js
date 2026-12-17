// Graphique canvas des prévisions horaires (24h) avec marge Y de 10% anti-débordement
(function () {
  let lastCanvas = null;
  let lastHourly = null;

  function draw(canvas, hourly) {
    if (!canvas || !Array.isArray(hourly) || !hourly.length) return;
    lastCanvas = canvas;
    lastHourly = hourly;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const styles = window.getComputedStyle(document.documentElement);
    const inkColor = styles.getPropertyValue('--color-ink').trim() || '#f4f1e8';
    const mutedColor = styles.getPropertyValue('--color-muted').trim() || '#7a7670';
    const accentColor = styles.getPropertyValue('--color-accent').trim() || '#c96442';
    const goldColor = styles.getPropertyValue('--color-gold').trim() || '#d4a574';

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(260, rect.width || 560);
    const height = 220;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, width, height);

    const user = window.auth ? window.auth.getCurrentUser() : null;
    const guestPrefs = window.storage ? window.storage.get('guest_preferences', {}) : {};
    const useF = (user?.preferences?.unit || guestPrefs?.unit || 'C') === 'F';
    const convertTemp = (c) => (useF ? (c * 9) / 5 + 32 : c);

    const points = hourly.slice(0, 14);
    const temps = points
      .map((p) => Number(p.temperature))
      .filter(Number.isFinite)
      .map((t) => convertTemp(t));
    const rawMin = temps.length ? Math.min(...temps) : convertTemp(15);
    const rawMax = temps.length ? Math.max(...temps) : convertTemp(25);
    const rawSpan = Math.max(2, rawMax - rawMin);

    // Marge verticale de 10% en haut et en bas pour garantir que la courbe reste dans le cadre
    const minT = rawMin - rawSpan * 0.1;
    const maxT = rawMax + rawSpan * 0.1;
    const span = Math.max(1, maxT - minT);

    const padX = 28;
    const padTop = 30;
    const padBottom = 32;
    const innerW = Math.max(40, width - padX * 2);
    const innerH = Math.max(40, height - padTop - padBottom);

    const coords = points.map((p, i) => {
      const val = Number.isFinite(Number(p.temperature)) ? convertTemp(Number(p.temperature)) : rawMin;
      const ratio = (val - minT) / span;
      return {
        x: padX + (i / Math.max(1, points.length - 1)) * innerW,
        y: padTop + innerH - ratio * innerH,
        temp: Math.round(val),
        rain: Number(p.rain_probability || 0),
        hour: String(p.hour || ''),
      };
    });

    // Zone clippée pour interdire tout débordement graphique
    ctx.save();
    ctx.beginPath();
    ctx.rect(padX - 10, 4, innerW + 20, height - 8);
    ctx.clip();

    // Barres probabilité de pluie discrètes
    coords.forEach((c) => {
      const barH = (Math.min(100, c.rain) / 100) * innerH * 0.5;
      ctx.fillStyle = 'rgba(201, 100, 66, 0.22)';
      ctx.fillRect(c.x - 5, padTop + innerH - barH, 10, barH);
    });

    // Dégradé subtil sous la courbe
    const areaGrad = ctx.createLinearGradient(0, padTop, 0, padTop + innerH);
    areaGrad.addColorStop(0, 'rgba(212, 165, 116, 0.22)');
    areaGrad.addColorStop(1, 'rgba(212, 165, 116, 0)');
    ctx.beginPath();
    coords.forEach((c, idx) => {
      if (idx === 0) ctx.moveTo(c.x, c.y);
      else ctx.lineTo(c.x, c.y);
    });
    ctx.lineTo(coords[coords.length - 1].x, padTop + innerH);
    ctx.lineTo(coords[0].x, padTop + innerH);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    // Courbe thermique bornée
    ctx.beginPath();
    ctx.strokeStyle = goldColor;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    coords.forEach((c, idx) => {
      if (idx === 0) ctx.moveTo(c.x, c.y);
      else ctx.lineTo(c.x, c.y);
    });
    ctx.stroke();

    // Points + labels
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    coords.forEach((c, idx) => {
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 3.2, 0, Math.PI * 2);
      ctx.fill();

      if (idx % 2 === 0) {
        ctx.fillStyle = inkColor;
        ctx.fillText(`${c.temp}°`, c.x, Math.max(16, c.y - 10));
        ctx.fillStyle = mutedColor;
        ctx.fillText(`${c.hour.slice(0, 2)}h`, c.x, height - 10);
      }
    });

    ctx.restore();
  }

  document.addEventListener('theme:change', () => {
    if (lastCanvas && lastHourly) draw(lastCanvas, lastHourly);
  });

  window.addEventListener(
    'resize',
    () => {
      if (lastCanvas && lastHourly) draw(lastCanvas, lastHourly);
    },
    { passive: true }
  );

  window.hourlyChart = { draw };
})();
