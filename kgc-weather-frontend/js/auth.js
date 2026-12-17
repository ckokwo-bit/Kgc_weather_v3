// Gestion de l'authentification et des rôles KGC Weather V3
(function () {
  async function login(email, password) {
    const res = await window.api.post(
      '/auth/login',
      { email, password },
      { skipAuthRedirect: true }
    );
    window.storage.remove('auth_token');
    if (res.user) {
      window.storage.set('current_user', res.user);
    }
    return res.user;
  }

  async function register(username, email, password, referral = '') {
    const res = await window.api.post(
      '/auth/register',
      { username, email, password, referral },
      { skipAuthRedirect: true }
    );
    window.storage.remove('auth_token');
    if (res.user) {
      window.storage.set('current_user', res.user);
    }
    return res.user;
  }

  function clearSession() {
    window.storage.remove('auth_token');
    window.storage.remove('current_user');
    document.dispatchEvent(new CustomEvent('auth:expired'));
  }

  async function logout() {
    try {
      if (window.api) {
        await window.api.post('/auth/logout', {}, { skipAuthRedirect: true });
      }
    } catch {
      // Nettoyage local assuré même si hors-ligne
    }
    clearSession();
    window.location.href = 'index.html?from=trailer';
  }

  function isAuthenticated() {
    return Boolean(window.storage.get('current_user', null));
  }

  function getCurrentUser() {
    return window.storage.get('current_user', null);
  }

  function getUserRole() {
    const user = getCurrentUser();
    if (!isAuthenticated() || !user) return 'anonymous';
    const role = String(user.account_type || 'FREE').toLowerCase();
    if (role === 'admin') return 'admin';
    if (role === 'premium') return 'premium';
    return 'free';
  }

  function requireAuth() {
    if (!isAuthenticated()) {
      const msg = window.i18n ? window.i18n.t('err.access_denied', 'Connectez-vous pour accéder à cette section.') : 'Connectez-vous pour accéder à cette section.';
      window.storage.set('auth_notice', msg);
      window.location.href = 'login.html';
      return false;
    }
    return true;
  }

  function requireAdmin() {
    if (getUserRole() !== 'admin') {
      const msg = window.i18n ? window.i18n.t('err.access_denied', 'Accès refusé') : 'Accès refusé';
      window.storage.set('auth_notice', msg);
      window.location.href = 'dashboard.html';
      return false;
    }
    return true;
  }

  async function syncSession() {
    if (!isAuthenticated() || !window.api) return null;
    if (document.querySelector('meta[name="kgc-admin-base"]')) return getCurrentUser();
    const path = window.location.pathname || '';
    if (path.endsWith('login.html') || path.endsWith('register.html')) return getCurrentUser();
    try {
      const res = await window.api.get('/api/auth/me', { skipAuthRedirect: true });
      if (res && res.user) {
        window.storage.set('current_user', res.user);
        document.dispatchEvent(new CustomEvent('auth:synced', { detail: res.user }));
        return res.user;
      }
    } catch (err) {
      if (err && err.status === 401) {
        clearSession();
      }
    }
    return null;
  }

  document.addEventListener('DOMContentLoaded', () => {
    syncSession();
  });

  window.auth = {
    login,
    register,
    clearSession,
    logout,
    syncSession,
    isAuthenticated,
    getCurrentUser,
    getUserRole,
    requireAuth,
    requireAdmin,
  };
})();
