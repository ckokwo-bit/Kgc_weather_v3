// Contrôleur de la roue des récompenses (wheel.html — connectés uniquement)
(function () {
  const SEGMENTS = [
    { label: '+10 Coins', type: 'coins', value: 10, color: '#181715', textColor: '#f4f1e8' },
    { label: '+20 Coins', type: 'coins', value: 20, color: '#2a1d17', textColor: '#d4a574' },
    { label: '+50 Coins', type: 'coins', value: 50, color: '#1f1d1a', textColor: '#c96442' },
    { label: '+100 Coins', type: 'coins', value: 100, color: '#141312', textColor: '#f4f1e8' },
    { label: '+200 Coins', type: 'coins', value: 200, color: '#241a15', textColor: '#d4a574' },
    { label: '+500 Coins', type: 'coins', value: 500, color: '#181715', textColor: '#c96442' },
    { label: '+1000 Coins', type: 'coins', value: 1000, color: '#2b1e16', textColor: '#d4a574' },
  ];

  let isSpinning = false;
  let currentRotation = 0;
  let countdownTimer = 0;

  function buildWheelSvg(svg) {
    if (!svg) return;
    const cx = 200;
    const cy = 200;
    const r = 188;
    const count = SEGMENTS.length;
    const anglePer = (Math.PI * 2) / count;

    let markup = `<circle cx="${cx}" cy="${cy}" r="${r + 6}" fill="#0a0908" stroke="rgba(244,241,232,0.18)" stroke-width="2" />`;

    SEGMENTS.forEach((seg, idx) => {
      const startAngle = idx * anglePer - Math.PI / 2 - anglePer / 2;
      const endAngle = startAngle + anglePer;
      const x1 = cx + r * Math.cos(startAngle);
      const y1 = cy + r * Math.sin(startAngle);
      const x2 = cx + r * Math.cos(endAngle);
      const y2 = cy + r * Math.sin(endAngle);

      const d = `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
      const midDeg = idx * (360 / count);

      markup += `
        <path d="${d}" fill="${seg.color}" stroke="rgba(244,241,232,0.14)" stroke-width="1" />
        <g transform="rotate(${midDeg} ${cx} ${cy})">
          <text x="${cx}" y="${cy - r * 0.63}" text-anchor="middle" fill="${seg.textColor}" font-size="13" font-family="JetBrains Mono, monospace">${seg.label}</text>
        </g>
      `;
    });

    markup += `<circle cx="${cx}" cy="${cy}" r="28" fill="#0a0908" stroke="#c96442" stroke-width="2" />`;
    markup += `<circle cx="${cx}" cy="${cy}" r="7" fill="#d4a574" />`;
    svg.innerHTML = markup;
  }

  function renderHistory(history) {
    const list = document.getElementById('wheel-history');
    if (!list) return;
    if (!history || !history.length) {
      list.innerHTML = '<li class="text-sm text-muted">Aucun tirage enregistré pour le moment.</li>';
      return;
    }
    const esc = window.escapeHtml || ((v) => String(v ?? ''));
    list.innerHTML = history
      .slice(0, 8)
      .map(
        (h) => `
        <li class="flex-between p-4 border-b">
          <span class="text-sm">${esc(h.reward)}</span>
          <span class="text-xs text-mono text-muted">${esc(h.date)}</span>
        </li>`
      )
      .join('');
  }

  function formatRemainingUntilMidnight() {
    const now = new Date();
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    const diff = Math.max(0, Math.floor((midnight.getTime() - now.getTime()) / 1000));
    const h = String(Math.floor(diff / 3600)).padStart(2, '0');
    const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
    const s = String(diff % 60).padStart(2, '0');
    return `${h}h ${m}m ${s}s`;
  }

  function startMidnightCountdown(countdownEl) {
    if (!countdownEl) return;
    if (countdownTimer) window.clearInterval(countdownTimer);
    const update = () => {
      countdownEl.textContent = `Prochain tirage dans ${formatRemainingUntilMidnight()}`;
    };
    update();
    countdownEl.classList.remove('hidden');
    countdownTimer = window.setInterval(update, 1000);
  }

  function launchConfetti() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = document.getElementById('wheel-confetti');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    canvas.classList.remove('hidden');

    const colors = ['#c96442', '#d4a574', '#f4f1e8', '#5b9a6f'];
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.45;
    // Explosion de 60 particules colorées
    const parts = Array.from({ length: 60 }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 8;
      return {
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3,
        size: 4 + Math.random() * 5,
        color: colors[Math.floor(Math.random() * colors.length)],
      };
    });

    const start = performance.now();
    function step(now) {
      if (now - start > 2400) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        canvas.classList.add('hidden');
        return;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      parts.forEach((p) => {
        p.vy += 0.18;
        p.x += p.vx;
        p.y += p.vy;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size * 0.65);
      });
      window.requestAnimationFrame(step);
    }
    window.requestAnimationFrame(step);
  }

  function resolveSegmentIndex(res) {
    if (Number.isInteger(res.segment_index) && res.segment_index >= 0 && res.segment_index < SEGMENTS.length) {
      return res.segment_index;
    }
    const val = Number(res.reward?.value ?? res.reward?.amount);
    const typ = res.reward?.type;
    const found = SEGMENTS.findIndex((s) => s.value === val && (!typ || s.type === typ));
    return found >= 0 ? found : 0;
  }

  document.addEventListener('DOMContentLoaded', async () => {
    if (!window.auth.requireAuth()) return;
    window.initNavbar('wheel');
    window.initFooter();
    window.weatherBg.init('dawn-dusk');

    const svg = document.getElementById('wheel-svg');
    const spinBtn = document.getElementById('wheel-spin-btn');
    const statusEl = document.getElementById('wheel-status');
    const countdownEl = document.getElementById('wheel-countdown');
    const rewardTitleEl = document.getElementById('wheel-reward-title');
    const rewardDescEl = document.getElementById('wheel-reward-desc');
    const rewardIconEl = document.getElementById('wheel-reward-icon');

    buildWheelSvg(svg);

    async function refreshStatus() {
      try {
        const res = await window.api.get('/api/wheel/can-spin');
        const canSpin = Boolean(res.can_spin);
        if (spinBtn) spinBtn.disabled = !canSpin;
        if (statusEl) {
          statusEl.textContent = canSpin
            ? 'Tirage quotidien disponible (10 à 1000 coins)'
            : 'Vous avez déjà tourné aujourd’hui. Revenez demain.';
        }
        if (!canSpin) {
          startMidnightCountdown(countdownEl);
        } else if (countdownEl) {
          countdownEl.classList.add('hidden');
        }
        renderHistory(res.history || []);
      } catch (err) {
        window.toast.error(err.message || 'Impossible de charger la roue');
      }
    }

    await refreshStatus();

    if (spinBtn) {
      spinBtn.addEventListener('click', async () => {
        if (isSpinning) return;
        isSpinning = true;
        spinBtn.disabled = true;

        try {
          const res = await window.api.post('/api/wheel/spin', {});
          const idx = resolveSegmentIndex(res);
          const segAngle = 360 / SEGMENTS.length;
          const randomOffset = (Math.random() - 0.5) * 18;
          const targetMod = (360 - idx * segAngle + randomOffset + 360) % 360;
          const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          const extraTurns = reduced ? 0 : 1800; // Au moins 5 tours complets

          currentRotation += extraTurns + ((targetMod - (currentRotation % 360) + 360) % 360);
          if (svg) svg.style.transform = `rotate(${currentRotation}deg)`;

          const user = window.auth.getCurrentUser();
          if (user) {
            user.xp = res.xp;
            user.coins = res.coins;
            user.kgc_coins = res.coins;
            window.storage.set('current_user', user);
          }

          window.setTimeout(() => {
            isSpinning = false;
            const rewardText = res.reward?.message || res.reward?.label || 'Récompense';
            if (rewardIconEl) {
              rewardIconEl.src = res.reward?.type === 'coins' ? 'assets/icons/star.svg' : 'assets/icons/award.svg';
            }
            if (rewardTitleEl) rewardTitleEl.textContent = `Vous avez gagné ${rewardText}`;
            if (rewardDescEl) {
              rewardDescEl.textContent = `Solde mis à jour : ${res.xp} XP · ${res.coins} Pièces.`;
            }
            if (statusEl) statusEl.textContent = 'Vous avez déjà tourné aujourd’hui. Revenez demain.';
            startMidnightCountdown(countdownEl);
            renderHistory(res.history || []);
            launchConfetti();
            window.modal.open('wheel-reward-modal');
          }, reduced ? 120 : 4050);
        } catch (err) {
          isSpinning = false;
          if (err.status === 429) {
            window.toast.error('Déjà tourné aujourd’hui');
            if (statusEl) statusEl.textContent = 'Vous avez déjà tourné aujourd’hui. Revenez demain.';
            startMidnightCountdown(countdownEl);
          } else {
            spinBtn.disabled = false;
            window.toast.error(err.message || 'Tirage indisponible');
          }
        }
      });
    }

    const closeModalBtn = document.getElementById('wheel-modal-close');
    if (closeModalBtn) {
      closeModalBtn.addEventListener('click', () => window.modal.close('wheel-reward-modal'));
    }
  });
})();
