// Contrôleur de la page Ma série de connexions (series.html)
(function () {
  function esc(val) {
    return window.escapeHtml ? window.escapeHtml(val) : String(val ?? '');
  }

  function renderStreakState(data) {
    const count = Number(data.current_streak ?? 0);
    const broken = Boolean(data.streak_broken);
    const checkedToday = Boolean(data.checked_in_today);

    const flameWrap = document.getElementById('streak-flame-wrap');
    const brokenBanner = document.getElementById('streak-broken-banner');
    const bigCountEl = document.getElementById('streak-big-count');
    const unitLabelEl = document.getElementById('streak-unit-label');
    const startDateEl = document.getElementById('streak-start-date');
    const nextLabelEl = document.getElementById('streak-next-label');
    const pctEl = document.getElementById('streak-progress-pct');
    const fillEl = document.getElementById('streak-progress-fill');
    const checkinBtn = document.getElementById('streak-checkin-btn');
    const todayBadge = document.getElementById('streak-today-badge');
    const statCurrent = document.getElementById('streak-stat-current');
    const statBest = document.getElementById('streak-stat-best');
    const statTotal = document.getElementById('streak-stat-total');

    const activeDisplay = broken ? 0 : count;
    if (flameWrap) flameWrap.classList.toggle('is-broken', broken || activeDisplay === 0);
    if (brokenBanner) brokenBanner.classList.toggle('hidden', !broken);

    if (bigCountEl) bigCountEl.textContent = String(activeDisplay);
    if (unitLabelEl) unitLabelEl.textContent = activeDisplay <= 1 ? 'jour d’affilée' : 'jours d’affilée';

    if (startDateEl) {
      if (broken) {
        startDateEl.textContent = 'Votre série précédente est éteinte. Reconnectez-vous aujourd’hui pour repartir à 1 jour.';
      } else if (data.streak_start_date) {
        startDateEl.textContent = `Série en cours depuis le ${data.streak_start_date}`;
      } else {
        startDateEl.textContent = 'Démarrez votre première série aujourd’hui.';
      }
    }

    const nextM = data.next_milestone || { days: 3, coins: 25, reached: false };
    const pct = Math.max(0, Math.min(100, Number(data.progress_pct ?? 0)));
    if (nextLabelEl) {
      nextLabelEl.textContent = nextM.reached
        ? `Palier maximal atteint (${nextM.days}j) !`
        : `Prochain palier : ${nextM.days} jours (+${nextM.coins} coins)`;
    }
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (fillEl) fillEl.style.width = `${pct}%`;

    if (checkinBtn) {
      checkinBtn.disabled = checkedToday;
      checkinBtn.textContent = checkedToday ? 'Connexion validée aujourd’hui' : 'Se connecter aujourd’hui';
    }
    if (todayBadge) {
      todayBadge.className = `badge ${checkedToday ? 'badge-gold' : 'badge-accent'}`;
      todayBadge.textContent = checkedToday ? 'Validé aujourd’hui' : 'À valider aujourd’hui';
    }

    if (statCurrent) statCurrent.textContent = `${activeDisplay}j`;
    if (statBest) statBest.textContent = `${Number(data.best_streak ?? 0)}j`;
    if (statTotal) statTotal.textContent = `${Number(data.total_days_connected ?? 0)}j`;

    const weekHost = document.getElementById('streak-week-calendar');
    if (weekHost && Array.isArray(data.week_calendar)) {
      weekHost.innerHTML = data.week_calendar
        .map((day) => {
          const cls = `series-day-cell${day.connected ? ' is-connected' : ''}${day.is_today ? ' is-today' : ''}`;
          const icon = day.connected
            ? `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12.5 2C12.5 2 18 6.8 18 12.6C18 16.9 15.1 20.5 12 21.8C8.9 20.5 6 16.9 6 12.6C6 10.3 7.1 8.1 8.4 6.5C8.6 8.3 9.7 9.6 10.9 10C10.5 7.2 11.4 4.2 12.5 2Z"/></svg>`
            : '<span>—</span>';
          return `
            <div class="${cls}" title="${esc(day.date)}">
              <span class="series-day-circle">${icon}</span>
              <span class="series-day-label">${esc(day.label)}</span>
            </div>
          `;
        })
        .join('');
    }

    const milestonesHost = document.getElementById('streak-milestones-list');
    if (milestonesHost && Array.isArray(data.milestones)) {
      milestonesHost.innerHTML = data.milestones
        .map(
          (m) => `
          <article class="series-milestone-card${m.reached ? ' is-reached' : ''}">
            <div class="flex-between">
              <strong class="font-mono">${Number(m.days)} jours</strong>
              <span class="badge ${m.reached ? 'badge-gold' : ''}">${m.reached ? 'Atteint' : 'À venir'}</span>
            </div>
            <p class="text-sm text-accent">+${Number(m.coins)} KGC Coins</p>
            ${m.badge ? `<p class="text-xs text-muted">Badge « ${esc(m.badge)} »</p>` : ''}
          </article>
        `
        )
        .join('');
    }

    // Synchronise le stockage utilisateur pour le compteur flamme de la navbar
    const curUser = window.auth ? window.auth.getCurrentUser() : null;
    if (curUser && window.storage) {
      window.storage.set('current_user', {
        ...curUser,
        streak: count,
        current_streak: count,
        best_streak: Number(data.best_streak ?? curUser.best_streak ?? count),
        checked_in_today: checkedToday,
        streak_at_risk: Boolean(data.streak_at_risk),
        streak_broken: broken,
        coins: Number(data.kgc_coins ?? data.coins ?? curUser.coins),
        kgc_coins: Number(data.kgc_coins ?? data.coins ?? curUser.coins),
      });
      document.dispatchEvent(new CustomEvent('streak:updated', { detail: data }));
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    if (!window.auth.requireAuth()) return;
    window.initNavbar('series');
    window.initFooter();
    window.weatherBg.init('dawn-dusk');

    const checkinBtn = document.getElementById('streak-checkin-btn');

    async function loadStreak() {
      try {
        const res = await window.api.get('/api/streak');
        renderStreakState(res);
      } catch (err) {
        window.toast?.error(err.message || 'Impossible de charger votre série.');
      }
    }

    await loadStreak();

    if (checkinBtn) {
      checkinBtn.addEventListener('click', async () => {
        checkinBtn.disabled = true;
        try {
          const res = await window.api.post('/api/streak/check', {});
          renderStreakState(res);

          if (res.broken_reset) {
            window.toast?.info('Votre série précédente s’était brisée. Nouvelle série démarrée à 1 jour !');
          } else if (!res.already_checked) {
            window.toast?.success(`Série validée : ${res.current_streak} jour(s) d’affilée !`);
          }

          if (res.milestone_reached && Number(res.coins_awarded) > 0) {
            window.toast?.success(
              `Palier ${res.milestone_reached.days}j atteint ! +${res.coins_awarded} coins`
            );
            if (window.coins && res.kgc_coins !== undefined) {
              window.coins.setBalanceLocal(res.kgc_coins, `Palier ${res.milestone_reached.days}j`);
            }
          }
        } catch (err) {
          checkinBtn.disabled = false;
          window.toast?.error(err.message || 'Validation impossible pour le moment.');
        }
      });
    }
  });
})();
