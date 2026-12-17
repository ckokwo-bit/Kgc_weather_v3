// Gestionnaire intelligent du consentement cookies — KGC Weather V3
(function () {
  const ACCEPTED_COOKIE = 'kgc_cookies_accepted';
  const REFUSED_COOKIE = 'kgc_cookies_refused';
  const AUTH_PROMPTED_KEY = 'kgc_cookies_prompted_auth';
  const LOG_KEY = 'kgc_cookies_log';
  const COOKIE_DAYS = 365;

  function getCookieValue(name) {
    if (window.storage && typeof window.storage.getCookie === 'function') {
      return window.storage.getCookie(name);
    }
    const prefix = `${encodeURIComponent(name)}=`;
    const parts = document.cookie.split(';');
    for (let i = 0; i < parts.length; i += 1) {
      const item = parts[i].trim();
      if (item.startsWith(prefix)) {
        try {
          return decodeURIComponent(item.slice(prefix.length));
        } catch {
          return item.slice(prefix.length);
        }
      }
    }
    return null;
  }

  function setCookieValue(name, value, days) {
    if (window.storage && typeof window.storage.setCookie === 'function') {
      window.storage.setCookie(name, value, days);
      return;
    }
    const maxAge = Math.max(0, Math.round(days * 86400));
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
  }

  function deleteCookieValue(name) {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${encodeURIComponent(name)}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
  }

  function getStatus() {
    if (getCookieValue(ACCEPTED_COOKIE) === 'true') return 'accepted';
    if (getCookieValue(REFUSED_COOKIE) === 'true') return 'refused';
    return 'pending';
  }

  function canTrack() {
    return getStatus() === 'accepted';
  }

  function isUserAuthenticated() {
    try {
      return Boolean(window.auth && typeof window.auth.isAuthenticated === 'function' && window.auth.isAuthenticated());
    } catch {
      return false;
    }
  }

  function getLogs() {
    try {
      const raw = window.localStorage.getItem(LOG_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function recordConsent(action) {
    const entry = {
      action: action === 'accepted' ? 'accepted' : 'refused',
      timestamp: new Date().toISOString(),
      page: window.location.pathname || '/',
    };

    try {
      const logs = getLogs();
      logs.unshift(entry);
      if (logs.length > 30) logs.length = 30;
      window.localStorage.setItem(LOG_KEY, JSON.stringify(logs));
      if (isUserAuthenticated()) {
        window.localStorage.setItem(AUTH_PROMPTED_KEY, 'true');
      }
    } catch {
      // Ignorer si stockage indisponible
    }

    if (entry.action === 'accepted') {
      setCookieValue(ACCEPTED_COOKIE, 'true', COOKIE_DAYS);
      deleteCookieValue(REFUSED_COOKIE);
    } else {
      setCookieValue(REFUSED_COOKIE, 'true', COOKIE_DAYS);
      deleteCookieValue(ACCEPTED_COOKIE);
    }

    try {
      fetch('/api/cookies/consent', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'KGCWeather',
        },
        body: JSON.stringify(entry),
      }).catch(() => {});
    } catch {
      // Journalisation serveur non bloquante
    }

    document.dispatchEvent(new CustomEvent('cookies:consent', { detail: entry }));
  }

  let backdropEl = null;
  let bannerEl = null;

  function closeBanner() {
    if (backdropEl) backdropEl.classList.remove('is-open');
    if (bannerEl) {
      bannerEl.classList.remove('is-open');
      bannerEl.setAttribute('aria-hidden', 'true');
    }
  }

  function ensureBannerDom() {
    if (bannerEl && backdropEl) return;

    backdropEl = document.createElement('div');
    backdropEl.className = 'cookie-banner-backdrop';
    backdropEl.setAttribute('aria-hidden', 'true');

    bannerEl = document.createElement('section');
    bannerEl.className = 'cookie-banner';
    bannerEl.setAttribute('role', 'dialog');
    bannerEl.setAttribute('aria-modal', 'true');
    bannerEl.setAttribute('aria-labelledby', 'cookie-banner-title');
    bannerEl.setAttribute('aria-hidden', 'true');
    bannerEl.innerHTML = `
      <p class="eyebrow mb-1">Préférences</p>
      <h2 id="cookie-banner-title" class="cookie-banner__title">Cookies &amp; confidentialité</h2>
      <p class="cookie-banner__desc">
        Nous utilisons des cookies pour améliorer votre expérience. En continuant, vous acceptez notre politique.
      </p>
      <a href="privacy.html" target="_blank" rel="noopener noreferrer" class="cookie-banner__link" id="cookie-learn-more">
        Consulter la politique de confidentialité
      </a>
      <div class="cookie-banner__actions">
        <button type="button" id="cookie-refuse-btn" class="btn btn-secondary btn-sm">Refuser</button>
        <button type="button" id="cookie-accept-btn" class="btn btn-primary btn-sm">Accepter</button>
      </div>
    `;

    document.body.appendChild(backdropEl);
    document.body.appendChild(bannerEl);

    const acceptBtn = bannerEl.querySelector('#cookie-accept-btn');
    const refuseBtn = bannerEl.querySelector('#cookie-refuse-btn');

    if (acceptBtn) {
      acceptBtn.addEventListener('click', () => {
        recordConsent('accepted');
        closeBanner();
      });
    }

    if (refuseBtn) {
      refuseBtn.addEventListener('click', () => {
        recordConsent('refused');
        closeBanner();
      });
    }

    backdropEl.addEventListener('click', () => {
      recordConsent('refused');
      closeBanner();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && bannerEl && bannerEl.classList.contains('is-open')) {
        recordConsent('refused');
        closeBanner();
      }
    });
  }

  function openBanner() {
    ensureBannerDom();
    window.requestAnimationFrame(() => {
      if (backdropEl) backdropEl.classList.add('is-open');
      if (bannerEl) {
        bannerEl.classList.add('is-open');
        bannerEl.setAttribute('aria-hidden', 'false');
      }
    });
  }

  function shouldAutoShow() {
    const status = getStatus();
    if (status === 'accepted') return false;

    if (isUserAuthenticated()) {
      try {
        if (window.localStorage.getItem(AUTH_PROMPTED_KEY) === 'true') {
          return false;
        }
        window.localStorage.setItem(AUTH_PROMPTED_KEY, 'true');
        return true;
      } catch {
        return status === 'pending';
      }
    }

    return status === 'pending';
  }

  document.addEventListener('DOMContentLoaded', () => {
    const page = document.body?.dataset?.page || '';
    if (page === 'admin' || page === 'maintenance' || page === 'trailer') return;

    if (shouldAutoShow()) {
      window.setTimeout(() => {
        if (getStatus() !== 'accepted') {
          openBanner();
        }
      }, 2000);
    }
  });

  window.cookieConsent = {
    getStatus,
    canTrack,
    getLogs,
    accept() {
      recordConsent('accepted');
      closeBanner();
    },
    refuse() {
      recordConsent('refused');
      closeBanner();
    },
    reopen: openBanner,
  };
})();
