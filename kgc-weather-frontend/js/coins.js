// Gestionnaire de l'économie de KGC Coins — KGC Weather V3
(function () {
  const PLANNER_COST = 50;
  const CHAT_COST = 15;

  function getBalance() {
    const user = window.auth ? window.auth.getCurrentUser() : null;
    if (!user) return 0;
    const val = Number(user.kgc_coins ?? user.coins ?? 0);
    return Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;
  }

  function animateValue(el, fromVal, toVal, duration = 500) {
    if (!el) return;
    const start = Number.isFinite(fromVal) ? fromVal : toVal;
    const end = Number.isFinite(toVal) ? toVal : start;
    if (start === end || window.__KGC_LOW_POWER__) {
      el.textContent = String(end);
      return;
    }

    const startTime = performance.now();
    function frame(now) {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = String(Math.round(start + (end - start) * eased));
      if (progress < 1) {
        window.requestAnimationFrame(frame);
      } else {
        el.textContent = String(end);
      }
    }
    window.requestAnimationFrame(frame);
  }

  function updateDomControls(balance, prevBalance = balance, animate = false) {
    const navVal = document.getElementById('navbar-coins-val');
    if (navVal) {
      if (animate) {
        animateValue(navVal, prevBalance, balance, 500);
      } else {
        navVal.textContent = String(balance);
      }
    }

    const popoverBalance = document.getElementById('navbar-coins-popover-val');
    if (popoverBalance) {
      popoverBalance.textContent = `${balance} KGC Coins`;
    }

    const rewardsBal = document.getElementById('rewards-balance-val');
    if (rewardsBal) {
      if (animate) {
        animateValue(rewardsBal, prevBalance, balance, 500);
      } else {
        rewardsBal.textContent = String(balance);
      }
    }
  }

  function setBalanceLocal(nextBalance, label = '') {
    const cleanNext = Math.max(0, Math.round(Number(nextBalance) || 0));
    const user = window.auth ? window.auth.getCurrentUser() : null;
    const prevBalance = getBalance();

    if (user && window.storage) {
      window.storage.set('current_user', {
        ...user,
        coins: cleanNext,
        kgc_coins: cleanNext,
      });
    }

    const delta = cleanNext - prevBalance;
    updateDomControls(cleanNext, prevBalance, delta !== 0);
    document.dispatchEvent(
      new CustomEvent('coins:change', {
        detail: { balance: cleanNext, previous: prevBalance, delta, label },
      })
    );

    if (delta !== 0 && window.toast?.showTopRight) {
      const prefix = delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`;
      const suffix = label ? ` · ${label}` : '';
      window.toast.showTopRight(`${prefix} coins${suffix}`, delta > 0 ? 'success' : 'info');
    }

    return cleanNext;
  }

  function handleUnauthorized() {
    if (window.auth && typeof window.auth.clearSession === 'function') {
      window.auth.clearSession();
    } else if (window.storage) {
      window.storage.remove('auth_token');
      window.storage.remove('current_user');
    }
    updateDomControls(0, 0, false);
  }

  async function syncBalance() {
    if (!window.auth?.isAuthenticated() || !window.api) return null;
    try {
      const data = await window.api.get('/api/coins/balance', { skipAuthRedirect: true });
      const next = Number(data.kgc_coins ?? data.coins ?? 0);
      const user = window.auth.getCurrentUser();
      if (user && window.storage) {
        window.storage.set('current_user', { ...user, coins: next, kgc_coins: next });
      }
      updateDomControls(next, next, false);
      return data;
    } catch (err) {
      if (err && err.status === 401) {
        handleUnauthorized();
      }
      return null;
    }
  }

  async function spend(amount, action = 'Action KGC') {
    if (!window.auth?.isAuthenticated()) {
      return { ok: false, unauthenticated: true };
    }
    try {
      const res = await window.api.post(
        '/api/coins/spend',
        { amount, action },
        { skipAuthRedirect: true }
      );
      const next = Number(res.kgc_coins ?? res.coins ?? getBalance() - amount);
      setBalanceLocal(next, action);
      return { ok: true, coins: next, history: res.history || [] };
    } catch (err) {
      if (err && err.status === 401) {
        handleUnauthorized();
        return {
          ok: false,
          unauthenticated: true,
          message: 'Session expirée — veuillez vous reconnecter.',
        };
      }
      if (err && (err.status === 402 || err.error === 'insufficient_coins')) {
        return {
          ok: false,
          insufficient: true,
          message: err.message || 'Solde insuffisant — Gagnez des coins',
        };
      }
      return {
        ok: false,
        error: true,
        message: err.message || 'Opération impossible actuellement',
      };
    }
  }

  async function claimDailyLogin() {
    if (!window.auth?.isAuthenticated() || !window.api) return null;
    const today = new Date().toISOString().slice(0, 10);
    const guardKey = `daily_login_${today}`;
    if (window.storage?.get(guardKey, null)) return null;

    try {
      const res = await window.api.post('/api/coins/daily-login', {}, { skipAuthRedirect: true });
      window.storage?.set(guardKey, true);
      if (Number(res.awarded) > 0) {
        const next = Number(res.kgc_coins ?? res.coins ?? getBalance());
        setBalanceLocal(next, 'Connexion quotidienne');
      }
      return res;
    } catch (err) {
      if (err && err.status === 401) handleUnauthorized();
      return null;
    }
  }

  async function claimWeatherView() {
    if (!window.auth?.isAuthenticated() || !window.api) return null;
    const today = new Date().toISOString().slice(0, 10);
    const guardKey = `weather_view_${today}`;
    if (window.storage?.get(guardKey, null)) return null;

    try {
      const res = await window.api.post('/api/coins/weather-view', {}, { skipAuthRedirect: true });
      window.storage?.set(guardKey, true);
      if (Number(res.awarded) > 0) {
        const next = Number(res.kgc_coins ?? res.coins ?? getBalance());
        setBalanceLocal(next, 'Bulletin consulté');
      }
      return res;
    } catch (err) {
      if (err && err.status === 401) handleUnauthorized();
      return null;
    }
  }

  async function claimShare() {
    if (!window.auth?.isAuthenticated() || !window.api) return null;
    try {
      const res = await window.api.post('/api/coins/share', {}, { skipAuthRedirect: true });
      if (Number(res.awarded) > 0) {
        const next = Number(res.kgc_coins ?? res.coins ?? getBalance());
        setBalanceLocal(next, 'Partage météo');
      }
      return res;
    } catch (err) {
      if (err && err.status === 401) handleUnauthorized();
      return null;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (window.auth?.isAuthenticated()) {
      updateDomControls(getBalance(), getBalance(), false);
      syncBalance();
    }
  });

  window.coins = {
    PLANNER_COST,
    CHAT_COST,
    getBalance,
    syncBalance,
    spend,
    claimDailyLogin,
    claimWeatherView,
    claimShare,
    setBalanceLocal,
    refreshUi: () => updateDomControls(getBalance(), getBalance(), false),
  };
})();
