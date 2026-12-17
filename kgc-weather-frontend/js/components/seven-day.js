// Graphique unifié de tendance 7 jours (courbes max/min, points glow et sans scrollbar visible)
(function () {
  function smoothPath(points) {
    if (!points.length) return '';
    if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
    let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i += 1) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const midX = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${midX} ${p0.y.toFixed(1)}, ${midX} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  }

  function render(container, daily) {
    if (!container) return;
    if (!Array.isArray(daily) || !daily.length) {
      container.innerHTML = '<p class="text-sm text-muted">Prévisions 7 jours indisponibles.</p>';
      return;
    }

    const user = window.auth ? window.auth.getCurrentUser() : null;
    const guestPrefs = window.storage ? window.storage.get('guest_preferences', {}) : {};
    const useF = (user?.preferences?.unit || guestPrefs?.unit || 'C') === 'F';
    const convertTemp = (c) => (useF ? (c * 9) / 5 + 32 : c);

    const days = daily.slice(0, 7);
    const width = 680;
    const height = 220;
    const padX = 44;
    const topY = 44;
    const bottomY = 132;
    const stepX = days.length > 1 ? (width - padX * 2) / (days.length - 1) : 0;

    const allTemps = days.flatMap((d) => [convertTemp(Number(d.temp_max ?? 24)), convertTemp(Number(d.temp_min ?? 16))]);
    const rawMin = Math.min(...allTemps);
    const rawMax = Math.max(...allTemps);
    const rawSpan = Math.max(2, rawMax - rawMin);
    const minT = rawMin - rawSpan * 0.12;
    const maxT = rawMax + rawSpan * 0.12;
    const range = Math.max(1, maxT - minT);

    const toY = (temp) => bottomY - ((temp - minT) / range) * (bottomY - topY);

    const maxPts = days.map((d, idx) => {
      const tVal = convertTemp(Number(d.temp_max ?? 24));
      return {
        x: padX + idx * stepX,
        y: toY(tVal),
        val: Math.round(tVal),
      };
    });
    const minPts = days.map((d, idx) => {
      const tVal = convertTemp(Number(d.temp_min ?? 16));
      return {
        x: padX + idx * stepX,
        y: toY(tVal),
        val: Math.round(tVal),
      };
    });

    const maxLineD = smoothPath(maxPts);
    const minLineD = smoothPath(minPts);
    const areaD = `${maxLineD} L ${maxPts[maxPts.length - 1].x.toFixed(1)} ${bottomY + 18} L ${maxPts[0].x.toFixed(1)} ${bottomY + 18} Z`;

    const labelsHtml = days
      .map((d, idx) => {
        const ptMax = maxPts[idx];
        const ptMin = minPts[idx];
        const dayLabel =
          idx === 0
            ? 'Auj.'
            : idx === 1
              ? 'Dem.'
              : new Date(`${d.date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
        const iconName = d.icon || 'cloud-sun';

        return `
          <g>
            <line x1="${ptMax.x.toFixed(1)}" y1="${topY - 10}" x2="${ptMax.x.toFixed(1)}" y2="${bottomY + 18}" stroke="var(--color-line)" stroke-width="0.7" stroke-dasharray="2 4" />
            <circle cx="${ptMax.x.toFixed(1)}" cy="${ptMax.y.toFixed(1)}" r="8" fill="rgba(201, 100, 66, 0.22)" filter="url(#sevenDayGlow)" />
            <circle cx="${ptMax.x.toFixed(1)}" cy="${ptMax.y.toFixed(1)}" r="4.2" fill="var(--color-bg-2)" stroke="var(--color-accent)" stroke-width="2.2" />
            <text x="${ptMax.x.toFixed(1)}" y="${(ptMax.y - 12).toFixed(1)}" text-anchor="middle" fill="var(--color-ink)" font-size="11.5" font-weight="600" font-family="var(--font-mono)">${ptMax.val}°</text>
            <circle cx="${ptMin.x.toFixed(1)}" cy="${ptMin.y.toFixed(1)}" r="3" fill="rgba(148, 174, 198, 0.9)" />
            <text x="${ptMin.x.toFixed(1)}" y="${(ptMin.y + 15).toFixed(1)}" text-anchor="middle" fill="rgba(168, 188, 208, 0.88)" font-size="10" font-family="var(--font-mono)">${ptMin.val}°</text>
            <image href="assets/icons/${iconName}.svg" x="${(ptMax.x - 10).toFixed(1)}" y="162" width="20" height="20" />
            <text x="${ptMax.x.toFixed(1)}" y="200" text-anchor="middle" fill="var(--color-muted)" font-size="11" font-family="var(--font-sans)">${dayLabel}</text>
          </g>
        `;
      })
      .join('');

    container.innerHTML = `
      <svg class="seven-day-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Courbe des températures sur 7 jours">
        <defs>
          <filter id="sevenDayGlow" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id="sevenDayAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--color-accent)" stop-opacity="0.28" />
            <stop offset="100%" stop-color="var(--color-accent)" stop-opacity="0" />
          </linearGradient>
        </defs>
        <path class="seven-day-area-fade" d="${areaD}" fill="url(#sevenDayAreaGrad)" />
        <path class="seven-day-curve-min" d="${minLineD}" fill="none" stroke="rgba(148, 174, 198, 0.72)" stroke-width="1.5" stroke-linecap="round" />
        <path class="seven-day-curve-max" d="${maxLineD}" fill="none" stroke="var(--color-accent)" stroke-width="2.5" stroke-linecap="round" />
        ${labelsHtml}
      </svg>
    `;

    const maxPathEl = container.querySelector('.seven-day-curve-max');
    const minPathEl = container.querySelector('.seven-day-curve-min');
    if (maxPathEl && typeof maxPathEl.getTotalLength === 'function') {
      maxPathEl.style.setProperty('--curve-len', `${Math.ceil(maxPathEl.getTotalLength())}`);
    }
    if (minPathEl && typeof minPathEl.getTotalLength === 'function') {
      minPathEl.style.setProperty('--curve-min-len', `${Math.ceil(minPathEl.getTotalLength())}`);
    }
  }

  window.sevenDay = { render };
})();
