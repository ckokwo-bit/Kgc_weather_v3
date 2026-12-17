// Wrapper localStorage sécurisé avec sérialisation JSON
(function () {
  const storage = {
    get(key, fallback = null) {
      try {
        const raw = window.localStorage.getItem(key);
        if (raw === null) return fallback;
        return JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Ignorer quota ou mode privé
      }
    },
    remove(key) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignorer si indisponible
      }
    },
    clear() {
      try {
        window.localStorage.clear();
      } catch {
        // Ignorer si indisponible
      }
    },
    setCookie(name, value, days = 365) {
      try {
        const expires = new Date(Date.now() + days * 86400000).toUTCString();
        document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(String(value))}; expires=${expires}; path=/; SameSite=Lax`;
      } catch {
        // Ignorer si cookies bloqués
      }
    },
    getCookie(name) {
      try {
        const prefix = `${encodeURIComponent(name)}=`;
        const parts = document.cookie.split(';');
        for (const part of parts) {
          const trimmed = part.trim();
          if (trimmed.startsWith(prefix)) {
            return decodeURIComponent(trimmed.slice(prefix.length));
          }
        }
        return null;
      } catch {
        return null;
      }
    },
  };

  window.storage = storage;

  // Échappement HTML centralisé contre les injections XSS côté client
  window.escapeHtml = function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };
})();
