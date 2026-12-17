// Client HTTP centralisé pour l'API KGC Weather V3 (session cookie HttpOnly + CSRF)
(function () {
  const API_BASE = window.location.protocol === 'file:' ? 'http://localhost:3000' : '';

  async function request(endpoint, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'KGCWeather',
      ...(options.headers || {}),
    };

    let finalEndpoint = endpoint;
    const lang = window.i18n ? window.i18n.getLang() : (window.localStorage?.getItem('kgc_lang') || 'fr');
    if (finalEndpoint.startsWith('/api/weather') && !finalEndpoint.includes('language=')) {
      const sep = finalEndpoint.includes('?') ? '&' : '?';
      finalEndpoint = `${finalEndpoint}${sep}language=${encodeURIComponent(lang)}`;
    }

    let response;
    try {
      response = await window.fetch(`${API_BASE}${finalEndpoint}`, {
        credentials: 'same-origin',
        ...options,
        headers,
      });
    } catch (networkErr) {
      throw { status: 0, message: window.i18n ? window.i18n.t('err.network') : 'Connexion impossible, vérifiez le serveur' };
    }

    if (response.status === 401 && !options.skipAuthRedirect) {
      if (window.storage) {
        window.storage.remove('auth_token');
        window.storage.remove('current_user');
      }
      if (!window.location.pathname.endsWith('login.html') && !window.location.pathname.endsWith('register.html')) {
        window.location.href = 'login.html';
      }
      throw { status: 401, message: 'Session expirée, veuillez vous reconnecter.' };
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw {
        status: response.status,
        error: data.error,
        upgrade: Boolean(data.upgrade),
        message: data.message || data.error || `Erreur serveur (${response.status})`,
      };
    }

    return data;
  }

  const api = {
    API_BASE,
    request,
    get(endpoint, options = {}) {
      return request(endpoint, { ...options, method: 'GET' });
    },
    post(endpoint, body, options = {}) {
      const lang = window.i18n ? window.i18n.getLang() : (window.localStorage?.getItem('kgc_lang') || 'fr');
      const payload = endpoint.startsWith('/api/chat/send')
        ? { language: lang, ...(body || {}) }
        : (body || {});
      return request(endpoint, { ...options, method: 'POST', body: JSON.stringify(payload) });
    },
    put(endpoint, body, options = {}) {
      return request(endpoint, { ...options, method: 'PUT', body: JSON.stringify(body || {}) });
    },
    delete(endpoint, options = {}) {
      return request(endpoint, { ...options, method: 'DELETE' });
    },
  };

  window.api = api;
})();
