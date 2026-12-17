// Contrôleur de la page Récompenses & KGC Coins (rewards.html — connectés uniquement)
(function () {
  const WHEEL_SEGMENTS = [
    { label: '+10', amount: 10, color: '#181715', textColor: '#f4f1e8' },
    { label: '+20', amount: 20, color: '#2a1d17', textColor: '#d4a574' },
    { label: '+50', amount: 50, color: '#1f1d1a', textColor: '#c96442' },
    { label: '+100', amount: 100, color: '#141312', textColor: '#f4f1e8' },
    { label: '+200', amount: 200, color: '#241a15', textColor: '#d4a574' },
    { label: '+500', amount: 500, color: '#181715', textColor: '#c96442' },
    { label: '+1000', amount: 1000, color: '#2b1e16', textColor: '#d4a574' },
  ];

  let isSpinning = false;
  let currentRotation = 0;
  let countdownTimer = 0;

  function buildWheelSvg(svg) {
    if (!svg) return;
    const cx = 200;
    const cy = 200;
    const r = 188;
    const count = WHEEL_SEGMENTS.length;
    const anglePer = (Math.PI * 2) / count;

    let markup = `<circle cx="${cx}" cy="${cy}" r="${r + 6}" fill="#0a0908" stroke="rgba(244,241,232,0.18)" stroke-width="2" />`;

    WHEEL_SEGMENTS.forEach((seg, idx) => {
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
          <text x="${cx}" y="${cy - r * 0.63}" text-anchor="middle" fill="${seg.textColor}" font-size="14" font-family="JetBrains Mono, Courier New, monospace">${seg.label}</text>
        </g>
      `;
    });

    markup += `<circle cx="${cx}" cy="${cy}" r="28" fill="#0a0908" stroke="#c96442" stroke-width="2" />`;
    markup += `<circle cx="${cx}" cy="${cy}" r="7" fill="#d4a574" />`;
    svg.innerHTML = markup;
  }

  function renderHistory(history = []) {
    const list = document.getElementById('rewards-coin-history');
    if (!list) return;
    if (!history.length) {
      list.innerHTML = '<li class="text-sm text-muted">Aucune opération enregistrée.</li>';
      return;
    }
    const esc = window.escapeHtml || ((v) => String(v ?? ''));
    list.innerHTML = history
      .slice(0, 12)
      .map((entry) => {
        const delta = Number(entry.delta ?? 0);
        const cls = delta >= 0 ? 'rewards-history-delta--plus' : 'rewards-history-delta--minus';
        const sign = delta >= 0 ? `+${delta}` : `−${Math.abs(delta)}`;
        return `
          <li class="rewards-history-item">
            <span>${esc(entry.label || 'Opération KGC')} <span class="text-xs text-muted">· ${esc(entry.date || '')}</span></span>
            <strong class="${cls}">${sign}</strong>
          </li>
        `;
      })
      .join('');
  }

  function renderMissions(missions = [], onClaim) {
    const host = document.getElementById('rewards-missions-list');
    if (!host) return;
    const esc = window.escapeHtml || ((v) => String(v ?? ''));
    host.innerHTML = missions
      .map(
        (m) => `
        <div class="rewards-mission-row">
          <label class="rewards-mission-check">
            <input type="checkbox" ${m.completed ? 'checked disabled' : ''} data-mission-id="${esc(m.id)}" data-xp="${Number(m.xp) || 0}" data-coins="${Number(m.coins) || 0}" />
            <span>
              <strong class="block text-sm">${esc(m.title)}</strong>
              <span class="text-xs text-muted">${m.completed ? 'Validée aujourd’hui' : 'Cocher pour réclamer'}</span>
            </span>
          </label>
          <span class="badge ${m.completed ? 'badge-gold' : 'badge-accent'}">+${Number(m.coins) || 0} coins</span>
        </div>
      `
      )
      .join('');

    host.querySelectorAll('input[data-mission-id]').forEach((box) => {
      box.addEventListener('change', () => {
        if (!box.checked || box.disabled) return;
        box.disabled = true;
        onClaim(box.dataset.missionId, Number(box.dataset.xp), Number(box.dataset.coins));
      });
    });
  }

  function renderBadges(badges = []) {
    const grid = document.getElementById('rewards-badges-grid');
    if (!grid) return;
    const esc = window.escapeHtml || ((v) => String(v ?? ''));
    grid.innerHTML = badges
      .map(
        (b) => `
        <article class="card reward-badge ${b.unlocked ? 'reward-badge--unlocked' : 'reward-badge--locked'}">
          <div class="flex-between">
            <span class="reward-badge__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="9" r="5" />
                <path d="M9.5 13.5L8 21l4-2.2L16 21l-1.5-7.5" />
              </svg>
            </span>
            <span class="badge ${b.unlocked ? 'badge-gold' : ''}">${b.unlocked ? 'Débloqué' : 'Verrouillé'}</span>
          </div>
          <h4>${esc(b.name)}</h4>
          <p class="text-xs text-muted">${esc(b.desc)}</p>
        </article>
      `
      )
      .join('');
  }

  function renderStreakSummary(streakState) {
    if (!streakState) return;
    const flameEl = document.getElementById('rewards-streak-flame');
    const titleEl = document.getElementById('rewards-streak-title');
    const nextEl = document.getElementById('rewards-streak-next');
    const fillEl = document.getElementById('rewards-streak-fill');
    const count = streakState.streak_broken ? 0 : Number(streakState.current_streak ?? 0);

    if (flameEl) flameEl.classList.toggle('is-broken', Boolean(streakState.streak_broken) || count === 0);
    if (titleEl) titleEl.textContent = `${count} ${count <= 1 ? 'jour d’affilée' : 'jours d’affilée'}`;
    if (nextEl && streakState.next_milestone) {
      nextEl.textContent = streakState.next_milestone.reached
        ? `Palier maximal atteint (${streakState.next_milestone.days}j) !`
        : `Prochain palier : ${streakState.next_milestone.days} jours (+${streakState.next_milestone.coins} coins)`;
    }
    if (fillEl) fillEl.style.width = `${Math.max(0, Math.min(100, Number(streakState.progress_pct ?? 0)))}%`;
  }

  function formatCountdown() {
    const now = new Date();
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    const diff = Math.max(0, Math.floor((midnight.getTime() - now.getTime()) / 1000));
    const h = String(Math.floor(diff / 3600)).padStart(2, '0');
    const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
    const s = String(diff % 60).padStart(2, '0');
    return `${h}h ${m}m ${s}s`;
  }

  function startCountdown(el) {
    if (!el) return;
    if (countdownTimer) window.clearInterval(countdownTimer);
    const update = () => {
      el.textContent = `Prochain tirage dans ${formatCountdown()}`;
    };
    update();
    el.classList.remove('hidden');
    countdownTimer = window.setInterval(update, 1000);
  }

  function launchConfetti() {
    if (window.__KGC_LOW_POWER__ || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = document.getElementById('rewards-confetti');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    canvas.classList.remove('hidden');

    const colors = ['#c96442', '#d4a574', '#f4f1e8', '#5b9a6f'];
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.42;
    const parts = Array.from({ length: 48 }, () => {
      const a = Math.random() * Math.PI * 2;
      const v = 3 + Math.random() * 7;
      return { x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, size: 5, color: colors[Math.floor(Math.random() * colors.length)] };
    });

    const start = performance.now();
    function tick(now) {
      if (now - start > 2200) {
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
        ctx.fillRect(p.x, p.y, p.size, p.size * 0.7);
      });
      window.requestAnimationFrame(tick);
    }
    window.requestAnimationFrame(tick);
  }

  document.addEventListener('DOMContentLoaded', async () => {
    if (!window.auth.requireAuth()) return;
    window.initNavbar('rewards');
    window.initFooter();
    window.weatherBg.init('dawn-dusk');

    const wheelSvg = document.getElementById('rewards-wheel-svg');
    const spinBtn = document.getElementById('rewards-spin-btn');
    const wheelStatus = document.getElementById('rewards-wheel-status');
    const wheelCountdown = document.getElementById('rewards-wheel-countdown');
    const balEl = document.getElementById('rewards-balance-val');
    const metaEl = document.getElementById('rewards-meta');
    const refEl = document.getElementById('rewards-referral-code');
    const copyBtn = document.getElementById('rewards-copy-code');

    buildWheelSvg(wheelSvg);

    function renderFacebookMission(statusData) {
      const card = document.getElementById('fb-mission-card');
      const badge = document.getElementById('fb-mission-badge');
      const counter = document.getElementById('fb-mission-counter');
      const followLink = document.getElementById('fb-follow-link');
      const confirmBtn = document.getElementById('fb-confirm-btn');
      if (!card) return;

      const count = Number(statusData?.facebook_followers_count ?? 0);
      const completed = Boolean(statusData?.facebook_follow_completed);

      if (counter) {
        counter.textContent =
          count <= 1
            ? `${count} personne a déjà rejoint la communauté`
            : `${count} personnes ont déjà rejoint la communauté`;
      }

      card.classList.toggle('is-completed', completed);
      if (badge) {
        badge.textContent = completed ? 'Mission accomplie ✓' : '+50 KGC Coins';
        badge.className = `badge ${completed ? 'badge-gold' : 'badge-accent'}`;
      }
      if (confirmBtn) {
        confirmBtn.disabled = completed;
        confirmBtn.textContent = completed ? 'Mission accomplie ✓' : 'Confirmer';
      }
      if (followLink) {
        followLink.textContent = completed ? 'Voir la page Facebook' : 'Suivre sur Facebook';
      }
    }

    async function loadAllStats() {
      try {
        const [stats, wheelInfo, missionsStatus] = await Promise.all([
          window.api.get('/api/gamification/stats'),
          window.api.get('/api/wheel/can-spin'),
          window.api.get('/api/missions/status', { skipAuthRedirect: true }),
        ]);

        const coins = Number(stats.kgc_coins ?? stats.coins ?? 0);
        if (balEl) balEl.textContent = String(coins);
        if (metaEl) metaEl.textContent = `Série ${stats.streak || 0} j · Niveau ${stats.level || 1} (${stats.xp || 0} XP)`;
        if (refEl) refEl.textContent = stats.referral_code || 'KGC-0000';

        renderFacebookMission(missionsStatus);
        renderStreakSummary(stats.streak_state);
        renderHistory(stats.coin_history || []);
        renderBadges(stats.badges || []);
        renderMissions(stats.missions || [], async (missionId, xp, gainCoins) => {
          try {
            const res = await window.api.post('/api/gamification/claim', {
              mission_id: missionId,
              xp,
              coins: gainCoins,
            });
            const nextCoins = Number(res.kgc_coins ?? res.coins ?? coins + gainCoins);
            if (window.coins) {
              window.coins.setBalanceLocal(nextCoins, 'Mission validée');
            }
            await loadAllStats();
          } catch (err) {
            window.toast.error(err.message || 'Impossible de valider la mission');
          }
        });

        const canSpin = Boolean(wheelInfo.can_spin);
        if (spinBtn) spinBtn.disabled = !canSpin;
        if (wheelStatus) {
          wheelStatus.textContent = canSpin
            ? 'Tirage quotidien prêt (10 à 1000 coins)'
            : 'Tirage déjà effectué aujourd’hui. Revenez demain.';
        }
        if (!canSpin) {
          startCountdown(wheelCountdown);
        } else if (wheelCountdown) {
          wheelCountdown.classList.add('hidden');
        }
      } catch (err) {
        window.toast.error(err.message || 'Impossible de charger les récompenses');
      }
    }

    await loadAllStats();

    const fbFollowLink = document.getElementById('fb-follow-link');
    const fbConfirmBtn = document.getElementById('fb-confirm-btn');

    if (fbFollowLink) {
      fbFollowLink.addEventListener('click', () => {
        if (fbConfirmBtn && !fbConfirmBtn.disabled) {
          window.storage.set('kgc_fb_follow_clicked', true);
          window.toast.info('Vous avez suivi ? Confirmez pour recevoir vos coins');
        }
      });
    }

    window.addEventListener('focus', () => {
      if (window.storage.get('kgc_fb_follow_clicked', false) && fbConfirmBtn && !fbConfirmBtn.disabled) {
        window.storage.remove('kgc_fb_follow_clicked');
        window.toast.info('Vous avez suivi ? Confirmez pour recevoir vos coins');
      }
    });

    if (fbConfirmBtn) {
      fbConfirmBtn.addEventListener('click', async () => {
        if (fbConfirmBtn.disabled) return;
        fbConfirmBtn.disabled = true;
        try {
          const res = await window.api.post('/api/missions/complete-facebook', {});
          window.storage.remove('kgc_fb_follow_clicked');
          const nextCoins = Number(res.kgc_coins ?? res.coins ?? 0);
          if (window.coins && typeof window.coins.setBalanceLocal === 'function') {
            window.coins.setBalanceLocal(nextCoins, 'Mission Facebook');
          }
          renderFacebookMission(res);
          if (!res.already_completed) {
            launchConfetti();
            window.toast.success(`+${Number(res.awarded || 50)} KGC Coins ajoutés ! Merci d’avoir rejoint la page.`);
          } else {
            window.toast.info('Mission Facebook déjà accomplie.');
          }
          await loadAllStats();
        } catch (err) {
          fbConfirmBtn.disabled = false;
          window.toast.error(err.message || 'Impossible de valider la mission Facebook');
        }
      });
    }

    if (spinBtn) {
      spinBtn.addEventListener('click', async () => {
        if (isSpinning) return;
        isSpinning = true;
        spinBtn.disabled = true;

        try {
          const res = await window.api.post('/api/wheel/spin', {});
          const idx = Number.isInteger(res.segment_index) ? res.segment_index : 0;
          const segAngle = 360 / WHEEL_SEGMENTS.length;
          const randomOffset = (Math.random() - 0.5) * 18;
          const targetMod = (360 - idx * segAngle + randomOffset + 360) % 360;
          const reduced =
            window.__KGC_LOW_POWER__ || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          const extraTurns = reduced ? 0 : 1800;

          currentRotation += extraTurns + ((targetMod - (currentRotation % 360) + 360) % 360);
          if (wheelSvg) wheelSvg.style.transform = `rotate(${currentRotation}deg)`;

          const nextCoins = Number(res.kgc_coins ?? res.coins ?? 0);
          window.setTimeout(async () => {
            isSpinning = false;
            if (window.coins) {
              window.coins.setBalanceLocal(nextCoins, 'Roue de la fortune');
            }
            const titleEl = document.getElementById('rewards-modal-title');
            const descEl = document.getElementById('rewards-modal-desc');
            if (titleEl) {
              titleEl.textContent = res.reward?.is_jackpot
                ? `JACKPOT ${res.reward?.label || '+1000 Coins'} !`
                : res.reward?.label || `+${res.reward?.amount || 0} Coins`;
            }
            if (descEl) descEl.textContent = `Votre nouveau solde est de ${nextCoins} KGC Coins.`;
            if (wheelStatus) wheelStatus.textContent = 'Tirage déjà effectué aujourd’hui. Revenez demain.';
            startCountdown(wheelCountdown);
            launchConfetti();
            window.modal?.open('rewards-wheel-modal');
            await loadAllStats();
          }, reduced ? 120 : 4050);
        } catch (err) {
          isSpinning = false;
          if (err.status === 429) {
            startCountdown(wheelCountdown);
            window.toast.error('Tirage déjà effectué aujourd’hui');
          } else {
            spinBtn.disabled = false;
            window.toast.error(err.message || 'Tirage indisponible');
          }
        }
      });
    }

    const closeModalBtn = document.getElementById('rewards-modal-close');
    if (closeModalBtn) {
      closeModalBtn.addEventListener('click', () => window.modal?.close('rewards-wheel-modal'));
    }

    if (copyBtn && refEl) {
      copyBtn.addEventListener('click', async () => {
        const code = refEl.textContent.trim();
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(code);
          }
          copyBtn.textContent = 'Copié !';
          window.toast.success(`Code ${code} copié`);
          window.setTimeout(() => {
            copyBtn.textContent = 'Copier le code';
          }, 2000);
        } catch {
          window.toast.info(`Code : ${code}`);
        }
      });
    }
  });
})();
