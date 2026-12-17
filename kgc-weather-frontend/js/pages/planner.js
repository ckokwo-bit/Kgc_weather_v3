// Contrôleur du planificateur d'événements (planner.html — membres connectés, -50 KGC Coins)
(function () {
  function riskLabel(level) {
    if (level === 'HIGH') return { text: 'Risque élevé', badge: 'badge-accent' };
    if (level === 'MEDIUM') return { text: 'Vigilance modérée', badge: 'badge-gold' };
    return { text: 'Conditions favorables', badge: '' };
  }

  document.addEventListener('DOMContentLoaded', () => {
    window.initNavbar('planner');
    window.initFooter();
    window.weatherBg.init('clouds');

    window.citySearch.init('planner-city', 'planner-city-results');

    const form = document.getElementById('planner-form');
    const cityInput = document.getElementById('planner-city');
    const dateInput = document.getElementById('planner-date');
    const typeSelect = document.getElementById('planner-type');
    const submitBtn = document.getElementById('planner-submit-btn');
    const coinsNotice = document.getElementById('planner-coins-notice');
    const resultsWrap = document.getElementById('planner-results');
    const riskBadgeEl = document.getElementById('planner-risk-badge');
    const scoreEl = document.getElementById('planner-score');
    const summaryEl = document.getElementById('planner-summary');
    const recsEl = document.getElementById('planner-recs');
    const adviceEl = document.getElementById('planner-advice');
    const gateBody = document.getElementById('planner-gate-body');
    const gateOverlay = document.getElementById('planner-gate-overlay');

    if (dateInput && !dateInput.value) {
      dateInput.value = new Date().toISOString().slice(0, 10);
    }
    if (cityInput && !cityInput.value) {
      cityInput.value = window.storage.get('last_city', 'Nairobi');
    }

    function syncPlannerNotice() {
      if (!coinsNotice) return;
      if (!window.auth?.isAuthenticated()) {
        coinsNotice.classList.remove('hidden');
        coinsNotice.innerHTML =
          '<span class="text-muted">Connectez-vous pour évaluer un créneau (50 coins par analyse). <a href="login.html" class="text-accent">Connexion →</a></span>';
        return;
      }
      const bal = window.coins ? window.coins.getBalance() : 0;
      coinsNotice.classList.remove('hidden');
      if (bal < 50) {
        coinsNotice.innerHTML = `<span class="text-accent">Solde insuffisant (${bal}/50 coins). <a href="rewards.html" class="text-gold">Gagner des coins →</a></span>`;
      } else {
        coinsNotice.innerHTML = `<span class="text-muted">Solde actuel : <strong class="font-mono text-gold">${bal}</strong> coins · Coût : 50 coins</span>`;
      }
    }

    syncPlannerNotice();
    document.addEventListener('coins:change', syncPlannerNotice);

    document.addEventListener('city:select', (e) => {
      if (cityInput && e.detail?.name) cityInput.value = e.detail.name;
    });

    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!window.auth?.isAuthenticated()) {
          window.toast.info('Connectez-vous pour utiliser le planificateur.');
          if (resultsWrap) resultsWrap.classList.remove('hidden');
          if (gateBody) gateBody.classList.add('auth-gate__blur');
          if (gateOverlay) gateOverlay.classList.remove('hidden');
          return;
        }

        const city = cityInput.value.trim() || 'Nairobi';
        const date = dateInput.value;
        const eventType = typeSelect.value;
        if (submitBtn) submitBtn.disabled = true;

        try {
          const res = await window.api.post(
            '/api/event/planner',
            { city, date, event_type: eventType },
            { skipAuthRedirect: true }
          );

          if (window.coins && res.kgc_coins !== undefined) {
            window.coins.setBalanceLocal(res.kgc_coins, 'Planificateur');
          }

          if (resultsWrap) resultsWrap.classList.remove('hidden');
          const rk = riskLabel(res.risk_level);
          if (riskBadgeEl) {
            riskBadgeEl.className = `badge ${rk.badge}`;
            riskBadgeEl.textContent = rk.text;
          }
          if (scoreEl) scoreEl.textContent = `${res.score}/10`;
          if (summaryEl) {
            summaryEl.textContent = `${res.city} · ${res.date || ''} ${res.temperature_range ? `· ${res.temperature_range}` : ''}`;
          }

          if (recsEl) {
            const esc = window.escapeHtml || ((v) => String(v ?? ''));
            recsEl.innerHTML = (res.recommendations || [])
              .map((r) => `<li class="text-sm text-muted">• ${esc(r)}</li>`)
              .join('');
          }
          if (adviceEl) adviceEl.textContent = res.conseil_special || '';
          if (gateBody) gateBody.classList.remove('auth-gate__blur');
          if (gateOverlay) gateOverlay.classList.add('hidden');
          syncPlannerNotice();
        } catch (err) {
          if (err?.status === 402) {
            syncPlannerNotice();
            window.toast.error('Solde insuffisant (50 KGC Coins requis)');
          } else if (err?.status === 401) {
            window.toast.info('Connectez-vous pour continuer.');
          } else {
            window.toast.error(err.message || 'Analyse impossible actuellement');
          }
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }
  });
})();
