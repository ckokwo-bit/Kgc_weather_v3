// Contrôleur de la page d'atterrissage (index.html) et routage initial
(function () {
  function hasVisitedCookie() {
    if (window.storage && typeof window.storage.getCookie === 'function') {
      if (window.storage.getCookie('kgc_visited') === 'true') return true;
    }
    return Boolean(
      window.localStorage.getItem('kgc_trailer_seen') ||
        (window.storage ? window.storage.get('kgc_trailer_seen', false) : false)
    );
  }

  function renderAdaptiveActions(isAuthenticated) {
    const heroActions = document.getElementById('landing-hero-actions');
    const footerActions = document.getElementById('landing-footer-actions');

    const markup = isAuthenticated
      ? `
        <a href="dashboard.html" class="btn btn-primary btn-lg">Accéder à la météo</a>
        <button type="button" class="landing-anon-link" data-landing-logout>Se déconnecter</button>
      `
      : `
        <a href="register.html" class="btn btn-primary btn-lg">Créer un compte</a>
        <a href="login.html" class="btn btn-secondary btn-lg">Se connecter</a>
        <a href="dashboard.html" class="landing-anon-link">Continuer en anonyme</a>
      `;

    if (heroActions) heroActions.innerHTML = markup;
    if (footerActions) footerActions.innerHTML = markup;

    document.querySelectorAll('[data-landing-logout]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (window.auth) window.auth.logout();
      });
    });
  }

  async function loadLandingSponsor() {
    const heroActions = document.getElementById('landing-hero-actions');
    if (!heroActions || !heroActions.parentElement) return;
    try {
      const res = await window.api.get('/api/ads/active?page=landing', { skipAuthRedirect: true });
      const ad = res && Array.isArray(res.ads) ? res.ads[0] : null;
      if (!ad) return;
      const esc = window.escapeHtml || ((v) => String(v ?? ''));
      const slot = document.getElementById('landing-ad-slot');
      if (!slot) return;
      const safeHref = /^https?:\/\//i.test(String(ad.link_url || '')) ? ad.link_url : '#';
      const ext = safeHref !== '#' ? ' target="_blank" rel="noopener noreferrer"' : '';
      slot.innerHTML = `
        <a href="${esc(safeHref)}"${ext} class="ad-banner-card" data-ad-id="${esc(ad.id)}">
          <span class="ad-banner-card__badge">Partenaire</span>
          <span class="ad-banner-card__title">${esc(ad.title)}</span>
          ${ad.description ? `<span class="ad-banner-card__desc">${esc(ad.description)}</span>` : ''}
        </a>
      `;
      slot.classList.remove('hidden');
      const link = slot.querySelector('[data-ad-id]');
      if (link) {
        link.addEventListener('click', () => {
          window.api.post(`/api/ads/${encodeURIComponent(ad.id)}/click`, {}, { skipAuthRedirect: true }).catch(() => {});
        });
      }
    } catch {
      // Silencieux si aucune annonce active
    }
  }

  async function detectLandingCity() {
    try {
      const geo = await window.api.get('/api/geolocate', { skipAuthRedirect: true });
      if (geo && geo.city) return geo.city;
    } catch {
      // Fallback ci-dessous
    }

    try {
      const featured = await window.api.get('/api/featured-cities', { skipAuthRedirect: true });
      if (featured && Array.isArray(featured.cities) && featured.cities.length) {
        const pick = featured.cities[Math.floor(Math.random() * featured.cities.length)];
        if (pick && pick.name) return pick.name;
      }
    } catch {
      // Fallback Nairobi
    }

    return 'Nairobi';
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const params = new URLSearchParams(window.location.search);
    const fromTrailer = params.get('from') === 'trailer';
    const isAuth = Boolean(window.auth && window.auth.isAuthenticated());

    // Règle C : connecté -> dashboard directement (sauf retour explicite via Accueil)
    if (isAuth && !fromTrailer) {
      window.location.href = 'dashboard.html';
      return;
    }

    // Règles A & B : première visite sans cookie -> trailer, sinon landing
    if (!isAuth && !hasVisitedCookie() && !fromTrailer) {
      window.location.href = 'trailer.html';
      return;
    }

    if (fromTrailer && window.storage && typeof window.storage.setCookie === 'function') {
      window.storage.setCookie('kgc_visited', 'true', 365);
    }

    renderAdaptiveActions(isAuth);
    loadLandingSponsor();

    if (window.initNavbar) window.initNavbar('landing');
    if (window.initFooter) window.initFooter();
    if (window.weatherBg) window.weatherBg.init('dawn-dusk');
    if (window.animations) {
      window.animations.initSplitText('.js-split-hero');
      window.animations.initReveal();
    }

    const regionLabel = document.getElementById('landing-region-label');
    const regionWeather = document.getElementById('landing-region-weather');
    const city = await detectLandingCity();

    try {
      const data = await window.api.get(`/api/weather?city=${encodeURIComponent(city)}`, {
        skipAuthRedirect: true,
      });
      const cur = data.weather?.current || {};
      const cityName = data.city || city;
      if (regionLabel) regionLabel.textContent = `Autour de vous · ${cityName}`;
      if (regionWeather && cur.temperature !== undefined) {
        regionWeather.textContent = `${cur.temperature}°C · ${cur.description || 'Ciel clair'} · Vent ${cur.wind_speed ?? 0} km/h`;
      }
      if (window.weatherBg) {
        window.weatherBg.setCondition(cur.bg_condition || 'dawn-dusk');
        const cityHour = data.weather?.hourly?.[0]?.time
          ? Number(String(data.weather.hourly[0].time).split('T')[1]?.slice(0, 2))
          : new Date().getHours();
        window.weatherBg.updateBodyBackground(cur.bg_condition || 'dawn-dusk', cur.is_day, cityHour);
      }
    } catch {
      if (regionLabel) regionLabel.textContent = 'Votre région';
    }
  });
})();
