// Contrôleur du tableau de bord éditorial — KGC Weather V3 (Analyse gratuite + accordéon)
(function () {
  let currentCityName = 'Nairobi';
  let lastWeatherData = null;
  let lastDisplayedTemp = null;
  let analysisController = null;

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Met en avant les chiffres et mots-clés météo en terracotta (lecture humaine)
  function formatEditorialText(text) {
    let safe = escapeHtml(text || '');
    safe = safe.replace(
      /\b(\d{1,3}(?:[.,]\d+)?\s*(?:\/\d+|%|°C|°F|°|km\/h|mph|hPa))\b/g,
      '<strong class="analysis-keyword">$1</strong>'
    );
    const keywords = [
      'Faible risque',
      'Risque modéré',
      'Risque élevé',
      'Nuit calme',
      'Temps agréable',
      'Situation stable',
      'Vigilance',
      'Chaleur marquée',
      'Averse possible',
      'Air humide',
      'Ciel dégagé',
    ];
    keywords.forEach((kw) => {
      const re = new RegExp(`(${kw})`, 'gi');
      safe = safe.replace(re, '<strong class="analysis-keyword">$1</strong>');
    });
    return safe;
  }

  // Découpe un long bloc en paragraphes courts (max 2 phrases pour éviter les murs de texte)
  function splitIntoShortParagraphs(text) {
    const clean = String(text || '').trim();
    if (!clean) return [];
    const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
    const chunks = [];
    for (let i = 0; i < sentences.length; i += 2) {
      chunks.push(sentences.slice(i, i + 2).join(' '));
    }
    return chunks.slice(0, 3);
  }

  function initScrollReveal() {
    const els = Array.from(document.querySelectorAll('.dash-reveal'));
    if (!els.length) return;
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      els.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const observer = new window.IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -20px 0px' }
    );
    els.forEach((el) => observer.observe(el));
  }

  function renderTempRoll(el, targetTemp, suffix) {
    if (!el || targetTemp === null || targetTemp === undefined) return;
    const text = `${Math.round(Number(targetTemp))}${suffix}`;
    if (lastDisplayedTemp === text) return;
    lastDisplayedTemp = text;
    el.innerHTML = `<span class="digit-roll-inner">${escapeHtml(text)}</span>`;
  }

  // Analyse KGC AI 100% GRATUITE, repliable en accordéon au clic sur la carte d'action
  function initAnalysisAccordion() {
    const section = document.getElementById('kgc-analysis-section');
    const toggleBtn = document.getElementById('action-analysis-toggle');
    const closeBtn = document.getElementById('analysis-close-btn');
    const refreshBtn = document.getElementById('analysis-top-refresh-btn');
    const bodyEl = document.getElementById('analysis-section-body');
    const subtitleEl = document.getElementById('analysis-subtitle');
    const confWrap = document.getElementById('analysis-confidence-wrap');
    const confLabel = document.getElementById('analysis-confidence-label');
    const confFill = document.getElementById('analysis-confidence-fill');

    if (!section || !bodyEl) return null;

    let isOpen = false;
    let isLoaded = false;

    function setConfidence(score) {
      if (!confWrap || !confLabel || !confFill) return;
      if (score === null || score === undefined || !Number.isFinite(Number(score))) {
        confWrap.classList.add('hidden');
        return;
      }
      const pct = Math.max(0, Math.min(100, Math.round(Number(score))));
      confLabel.textContent = `Fiabilité ${pct}%`;
      confFill.style.width = `${pct}%`;
      confWrap.classList.remove('hidden');
    }

    function buildFallbackInsights(data) {
      const cur = data?.weather?.current || {};
      const temp = Number.isFinite(Number(cur.temperature)) ? Math.round(Number(cur.temperature)) : 22;
      const hum = Number.isFinite(Number(cur.humidity)) ? Math.round(Number(cur.humidity)) : 60;
      const rain = Number.isFinite(Number(cur.rain_probability)) ? Math.round(Number(cur.rain_probability)) : 15;
      const desc = cur.description || 'temps calme';
      const isNight = cur.is_day === 0;
      const riskText = rain >= 55 ? 'Vigilance pluie' : rain >= 30 ? 'Risque modéré' : 'Faible risque';

      return {
        confidence_score: rain >= 50 ? 78 : 88,
        statut_alerte: rain >= 55 ? 'Vigilance pluie modérée' : 'Situation stable',
        is_alert: rain >= 55,
        headline: isNight ? `Nuit calme à ${currentCityName}` : `${riskText} aujourd’hui à ${currentCityName}`,
        analyse_complete:
          `${currentCityName} affiche actuellement ${temp}° avec ${desc.toLowerCase()}. ` +
          `L’humidité atteint ${hum}% et le risque de précipitation est estimé à ${rain}%. ` +
          `${rain >= 40 ? 'Prévoyez une protection imperméable si vous sortez.' : 'Les conditions restent favorables pour vos déplacements.'}`,
        conseils: [
          temp >= 27 ? 'Privilégiez des vêtements légers en coton ou lin.' : temp <= 17 ? 'Emportez une veste légère pour la fraîcheur.' : 'Une tenue respirante de mi-saison suffit.',
          rain >= 35 ? 'Gardez un parapluie compact à portée de main.' : 'Bonne visibilité pour les trajets extérieurs.',
          hum >= 75 ? 'Pensez à bien vous hydrater malgré la couverture nuageuse.' : 'Air relativement équilibré pour la journée.',
        ],
      };
    }

    function renderAnalysisContent(data) {
      const raw = data?.ia_insights || null;
      const info = raw
        ? {
            confidence_score: raw.confidence_score ?? 85,
            statut_alerte: raw.statut_alerte || 'Situation stable',
            is_alert: /vigilance|alerte|orage|risque/i.test(raw.statut_alerte || ''),
            headline: data?.dynamic_titles?.headline || data?.dynamic_titles?.titre || `Lecture du jour à ${currentCityName}`,
            analyse_complete: raw.analyse_complete || '',
            conseils: [
              raw.conseil_vestimentaire,
              raw.conseil_special,
              ...(Array.isArray(raw.activites_recommandees) ? raw.activites_recommandees.slice(0, 2) : []),
            ].filter(Boolean),
          }
        : buildFallbackInsights(data);

      setConfidence(info.confidence_score);
      if (subtitleEl) {
        subtitleEl.textContent = `Lecture gratuite préparée pour ${currentCityName}`;
      }

      const paragraphs = splitIntoShortParagraphs(info.analyse_complete)
        .map((p) => `<p class="analysis-paragraph">${formatEditorialText(p)}</p>`)
        .join('');

      const bulletsHtml = info.conseils.length
        ? `<ul class="analysis-bullets">
            ${info.conseils.map((item) => `<li>${formatEditorialText(item)}</li>`).join('')}
          </ul>`
        : '';

      const dotClass = info.is_alert ? 'status-dot--warning' : 'status-dot--stable';

      bodyEl.innerHTML = `
        <div class="analysis-editorial">
          <div class="analysis-status-row">
            <span class="analysis-status-badge">
              <span class="status-dot ${dotClass}" aria-hidden="true"></span>
              ${escapeHtml(info.statut_alerte)}
            </span>
          </div>
          <h3 class="analysis-editorial__headline">${formatEditorialText(info.headline)}</h3>
          <div class="analysis-editorial__body">${paragraphs}</div>
          ${bulletsHtml ? `<div class="analysis-editorial__tips"><p class="editorial-label">Conseils pratiques</p>${bulletsHtml}</div>` : ''}
        </div>
      `;

      isLoaded = true;
    }

    function renderLoading() {
      setConfidence(null);
      bodyEl.innerHTML = `
        <div class="analysis-loading-state" role="status" aria-live="polite">
          <div class="analysis-loading-head">
            <span class="analysis-cta-btn__spinner" aria-hidden="true"></span>
            <span>Préparation de l’analyse gratuite pour ${escapeHtml(currentCityName)}…</span>
          </div>
          <div class="analysis-skeleton" aria-hidden="true">
            <div class="analysis-skeleton__bar analysis-skeleton__bar--1"></div>
            <div class="analysis-skeleton__bar analysis-skeleton__bar--2"></div>
            <div class="analysis-skeleton__bar analysis-skeleton__bar--3"></div>
          </div>
        </div>
      `;
    }

    async function fetchAndRender() {
      renderLoading();
      try {
        const data = await window.api.get(`/api/weather?city=${encodeURIComponent(currentCityName)}`, {
          skipAuthRedirect: true,
        });
        lastWeatherData = data || lastWeatherData;
        renderAnalysisContent(lastWeatherData);
      } catch {
        renderAnalysisContent(lastWeatherData);
      }
    }

    function open() {
      isOpen = true;
      section.hidden = false;
      window.requestAnimationFrame(() => section.classList.add('is-open'));
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-expanded', 'true');
        toggleBtn.classList.add('is-active');
      }
      if (!isLoaded) {
        if (lastWeatherData) {
          renderAnalysisContent(lastWeatherData);
        } else {
          fetchAndRender();
        }
      }
      section.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function close() {
      isOpen = false;
      section.classList.remove('is-open');
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-expanded', 'false');
        toggleBtn.classList.remove('is-active');
      }
      window.setTimeout(() => {
        if (!isOpen) section.hidden = true;
      }, 280);
    }

    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        if (isOpen) close();
        else open();
      });
    }
    if (closeBtn) closeBtn.addEventListener('click', close);
    if (refreshBtn) refreshBtn.addEventListener('click', fetchAndRender);

    return {
      updateWeather(data) {
        lastWeatherData = data;
        isLoaded = false;
        if (isOpen) renderAnalysisContent(data);
      },
      open,
      close,
    };
  }

  async function loadFeedbackStats(city, role) {
    const likeCountEl = document.getElementById('feedback-like-count');
    const dislikeCountEl = document.getElementById('feedback-dislike-count');
    const likeBtn = document.getElementById('btn-like');
    const dislikeBtn = document.getElementById('btn-dislike');

    if (role === 'anonymous') {
      if (likeBtn) likeBtn.disabled = true;
      if (dislikeBtn) dislikeBtn.disabled = true;
    }

    try {
      const stats = await window.api.get(`/api/feedback/stats?city=${encodeURIComponent(city)}`);
      if (likeCountEl) likeCountEl.textContent = stats.likes ?? 0;
      if (dislikeCountEl) dislikeCountEl.textContent = stats.dislikes ?? 0;
    } catch {
      // Statistiques indisponibles
    }
  }

  async function detectInitialCity() {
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

  async function loadWeather(city, persistCity = false) {
    currentCityName = city;
    if (persistCity) {
      window.storage.set('last_city', city);
    }

    const role = window.auth.getUserRole();
    const cityEl = document.getElementById('dash-city-name');
    const countryEl = document.getElementById('dash-country-name');
    const tempEl = document.getElementById('dash-temp');
    const descEl = document.getElementById('dash-desc');
    const feelsEl = document.getElementById('dash-feels');
    const iconEl = document.getElementById('dash-icon');
    const condSubtitleEl = document.getElementById('dash-conditions-subtitle');
    const conditionsEl = document.getElementById('dash-conditions');
    const hourlyCanvas = document.getElementById('hourly-canvas');
    const sevenDayEl = document.getElementById('seven-day-grid');

    try {
      const lang = window.i18n ? window.i18n.getLang() : 'fr';
      const data = await window.api.get(
        `/api/weather?city=${encodeURIComponent(city)}&language=${encodeURIComponent(lang)}`
      );
      const cur = data.weather?.current || {};

      let cityTimeLabel = '';
      if (cur && data.weather?.hourly?.[0]?.time) {
        const hm = String(data.weather.hourly[0].time).split('T')[1] || '';
        const [hh, mm] = hm.split(':').map(Number);
        if (Number.isFinite(hh)) {
          cur._cityMinutes = hh * 60 + (Number.isFinite(mm) ? mm : 0);
          cityTimeLabel = `${String(hh).padStart(2, '0')}h${String(Number.isFinite(mm) ? mm : 0).padStart(2, '0')}`;
        }
      }
      if (!cityTimeLabel) {
        const now = new Date();
        cityTimeLabel = `${String(now.getHours()).padStart(2, '0')}h${String(now.getMinutes()).padStart(2, '0')}`;
      }

      window.weather = data.weather;
      lastWeatherData = data;

      const resolvedCity = data.city || city;
      currentCityName = resolvedCity;

      const user = window.auth.getCurrentUser();
      const guestPrefs = window.storage ? window.storage.get('guest_preferences', {}) : {};
      const activeUnit = user?.preferences?.unit || guestPrefs?.unit || 'C';
      const useF = activeUnit === 'F';
      const displayTemp = Number.isFinite(Number(cur.temperature))
        ? useF
          ? Math.round((Number(cur.temperature) * 9) / 5 + 32)
          : Number(cur.temperature)
        : null;
      const displayFeels = Number.isFinite(Number(cur.feels_like))
        ? useF
          ? Math.round((Number(cur.feels_like) * 9) / 5 + 32)
          : Number(cur.feels_like)
        : '--';
      const unitSuffix = useF ? '°F' : '°';

      if (cityEl) cityEl.textContent = resolvedCity;
      if (countryEl) countryEl.textContent = data.country || '';
      if (descEl) descEl.textContent = cur.description || '--';
      const feelsLabel = window.i18n ? window.i18n.t('dash.feels', 'Ressenti') : 'Ressenti';
      if (feelsEl) feelsEl.textContent = `${feelsLabel} ${displayFeels}${unitSuffix}`;
      if (condSubtitleEl) {
        condSubtitleEl.textContent = `Données relevées à ${resolvedCity} à ${cityTimeLabel}`;
      }
      if (iconEl && cur.icon) {
        iconEl.src = `assets/icons/${cur.icon}.svg`;
        iconEl.alt = cur.description || 'Condition météo';
      }

      renderTempRoll(tempEl, displayTemp, unitSuffix);

      if (window.weatherBg) {
        const condition = cur.bg_condition || 'clear';
        const cityHour = data.weather?.hourly?.[0]?.time
          ? Number(String(data.weather.hourly[0].time).split('T')[1]?.slice(0, 2))
          : new Date().getHours();
        window.weatherBg.setCondition(condition, cityHour);
        if (typeof window.weatherBg.updateBodyBackground === 'function') {
          window.weatherBg.updateBodyBackground(condition, cur.is_day, cityHour);
        }
      }

      window.weatherCard.renderConditions(conditionsEl, cur);
      window.hourlyChart.draw(hourlyCanvas, data.weather?.hourly || []);
      window.sevenDay.render(sevenDayEl, data.weather?.daily || []);

      if (analysisController) analysisController.updateWeather(data);
      loadFeedbackStats(resolvedCity, role);

      if (role !== 'anonymous' && window.coins && typeof window.coins.claimWeatherView === 'function') {
        window.coins.claimWeatherView();
      }
    } catch (err) {
      const isNotFound = err?.status === 404 || /introuvable|not found/i.test(err?.message || '');
      const msg = isNotFound
        ? (window.i18n ? window.i18n.t('err.city_not_found', 'Ville introuvable') : 'Ville introuvable')
        : (window.i18n ? window.i18n.t('err.weather_unavailable', 'Météo indisponible') : 'Météo indisponible');
      if (tempEl) tempEl.textContent = '--';
      if (descEl) descEl.textContent = msg;
      if (window.toast) window.toast.error(msg);
    }
  }

  function renderStreakBanner(state) {
    const bannerEl = document.getElementById('dash-streak-banner');
    if (!bannerEl || !state) return;

    if (state.streak_at_risk && Number(state.current_streak || 0) > 0) {
      bannerEl.innerHTML = `
        <span>Votre série de <strong>${Number(state.current_streak)} jours</strong> expire ce soir — validez votre passage du jour.</span>
        <a href="series.html" class="btn btn-primary btn-sm">Maintenir ma série →</a>
      `;
      bannerEl.classList.remove('hidden');
      return;
    }

    if (state.streak_broken) {
      bannerEl.innerHTML = `
        <span>Votre série précédente s’est interrompue (${Number(state.best_streak || 0)} j record). Relancez une nouvelle flamme aujourd’hui.</span>
        <a href="series.html" class="btn btn-secondary btn-sm">Voir ma série →</a>
      `;
      bannerEl.classList.remove('hidden');
      return;
    }

    bannerEl.classList.add('hidden');
  }

  async function syncStreakStatus() {
    try {
      const res = await window.api.post('/api/streak/check', {}, { skipAuthRedirect: true });
      if (res) {
        renderStreakBanner(res);
        if (typeof res.coins === 'number' && window.coins?.setBalanceLocal) {
          window.coins.setBalanceLocal(res.coins);
        }
        document.dispatchEvent(new CustomEvent('streak:updated', { detail: res }));
        if (res.milestone_reached?.coins && window.toast) {
          window.toast.success(`Palier ${res.milestone_reached.days} jours atteint ! +${res.milestone_reached.coins} coins`);
        }
      }
    } catch {
      // Vérification silencieuse si session expirée
    }
  }

  async function loadAnnouncements() {
    const strip = document.getElementById('dash-announcements-strip');
    if (!strip) return;
    try {
      const data = await window.api.get('/api/news', { skipAuthRedirect: true });
      const items = Array.isArray(data?.announcements) ? data.announcements : [];
      if (!items.length) {
        strip.classList.add('hidden');
        return;
      }
      strip.innerHTML = items
        .slice(0, 3)
        .map(
          (a) => `
          <div class="dash-announcement-item">
            <span class="badge ${a.type === 'alert' ? 'badge-accent' : 'badge-gold'}">${escapeHtml(a.type || 'info')}</span>
            <span>${escapeHtml(a.message)}</span>
          </div>`
        )
        .join('');
      strip.classList.remove('hidden');
    } catch {
      strip.classList.add('hidden');
    }
  }

  async function loadFacebookBanner(role) {
    const banner = document.getElementById('dash-fb-banner');
    if (!banner || role === 'anonymous') return;
    if (window.storage && window.storage.get('kgc_fb_banner_dismissed', false)) return;

    try {
      const status = await window.api.get('/api/missions/status', { skipAuthRedirect: true });
      if (!status || status.facebook_follow_completed) {
        banner.classList.add('hidden');
        return;
      }

      banner.innerHTML = `
        <div class="dash-fb-banner__copy">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" class="text-accent" aria-hidden="true">
            <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
          </svg>
          <span>Rejoignez la communauté KGC sur Facebook → <strong>+50 coins</strong></span>
        </div>
        <div class="dash-fb-banner__actions">
          <a href="rewards.html#fb-mission-card" class="btn btn-primary btn-sm">Réclamer</a>
          <button type="button" id="dash-fb-dismiss" class="dash-fb-banner__dismiss" title="Masquer" aria-label="Masquer cette bannière">×</button>
        </div>
      `;
      banner.classList.remove('hidden');

      const dismissBtn = document.getElementById('dash-fb-dismiss');
      if (dismissBtn) {
        dismissBtn.addEventListener('click', () => {
          if (window.storage) window.storage.set('kgc_fb_banner_dismissed', true);
          banner.classList.add('hidden');
        });
      }
    } catch {
      banner.classList.add('hidden');
    }
  }

  async function loadDashboardAds() {
    const slot = document.getElementById('dash-ad-slot');
    if (!slot) return;
    try {
      const data = await window.api.get('/api/ads/active?page=dashboard', { skipAuthRedirect: true });
      const ads = Array.isArray(data?.ads) ? data.ads : [];
      if (!ads.length) {
        slot.classList.add('hidden');
        return;
      }
      slot.innerHTML = ads
        .map((ad) => {
          const safeHref = /^https?:\/\//i.test(String(ad.link_url || '')) ? ad.link_url : '#';
          const ext = safeHref !== '#' ? ' target="_blank" rel="noopener noreferrer"' : '';
          return `
            <a href="${escapeHtml(safeHref)}" class="ad-banner-card" data-ad-id="${Number(ad.id)}"${ext}>
              <span class="ad-banner-card__badge">Partenaire</span>
              <span class="ad-banner-card__title">${escapeHtml(ad.title)}</span>
              ${ad.description ? `<span class="ad-banner-card__desc">${escapeHtml(ad.description)}</span>` : ''}
            </a>
          `;
        })
        .join('');
      slot.classList.remove('hidden');
      slot.querySelectorAll('[data-ad-id]').forEach((el) => {
        el.addEventListener('click', () => {
          const id = el.getAttribute('data-ad-id');
          if (id) window.api.post(`/api/ads/${encodeURIComponent(id)}/click`, {}, { skipAuthRedirect: true }).catch(() => {});
        });
      });
    } catch {
      slot.classList.add('hidden');
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const role = window.auth.getUserRole();
    window.initNavbar('dashboard');
    window.initFooter();
    window.weatherBg.init('clear');
    initScrollReveal();

    analysisController = initAnalysisAccordion();

    const authNotice = window.storage.get('auth_notice', null);
    if (authNotice) {
      window.storage.remove('auth_notice');
      if (window.toast) window.toast.error(authNotice);
    }

    const welcomeMsg = window.storage.get('welcome_toast', null);
    if (welcomeMsg) {
      window.storage.remove('welcome_toast');
      if (window.toast) window.toast.success(welcomeMsg);
    }

    if (role !== 'anonymous' && window.coins && typeof window.coins.claimDailyLogin === 'function') {
      window.coins.claimDailyLogin();
    }
    if (role !== 'anonymous') {
      syncStreakStatus();
      loadFacebookBanner(role);
    }
    loadAnnouncements();
    loadDashboardAds();

    window.citySearch.init('dash-city-input', 'dash-city-results');

    const cityInput = document.getElementById('dash-city-input');
    if (cityInput) {
      cityInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const val = cityInput.value.trim();
          if (val) {
            e.preventDefault();
            loadWeather(val, true);
            const resultsEl = document.getElementById('dash-city-results');
            if (resultsEl) resultsEl.classList.add('hidden');
          }
        }
      });
    }

    document.addEventListener('city:select', (e) => {
      if (e.detail?.name) loadWeather(e.detail.name, true);
    });

    document.addEventListener('lang:change', () => {
      if (currentCityName) loadWeather(currentCityName, false);
    });

    const geolocBtn = document.getElementById('dash-geoloc-btn');
    if (geolocBtn) {
      geolocBtn.addEventListener('click', async () => {
        const detected = await detectInitialCity();
        loadWeather(detected, true);
      });
    }

    const likeBtn = document.getElementById('btn-like');
    const dislikeBtn = document.getElementById('btn-dislike');
    const shareBtn = document.getElementById('btn-share');

    async function sendFeedback(type) {
      if (role === 'anonymous') {
        window.toast.info('Connectez-vous pour voter.');
        return;
      }
      try {
        const res = await window.api.post('/api/feedback', { city: currentCityName, type });
        document.getElementById('feedback-like-count').textContent = res.likes;
        document.getElementById('feedback-dislike-count').textContent = res.dislikes;
        window.toast.success('Merci pour votre avis');
      } catch (err) {
        window.toast.error(err.message || 'Impossible d’enregistrer votre avis');
      }
    }

    if (likeBtn) likeBtn.addEventListener('click', () => sendFeedback('like'));
    if (dislikeBtn) dislikeBtn.addEventListener('click', () => sendFeedback('dislike'));
    if (shareBtn) {
      shareBtn.addEventListener('click', async () => {
        if (navigator.clipboard) navigator.clipboard.writeText(window.location.href).catch(() => {});
        window.toast.info(`Lien copié pour ${currentCityName}`);
        if (role !== 'anonymous' && window.coins && typeof window.coins.claimShare === 'function') {
          await window.coins.claimShare();
        }
      });
    }

    const savedCity = window.storage.get('last_city', null);
    if (savedCity) {
      loadWeather(savedCity, false);
    } else {
      const initialCity = await detectInitialCity();
      loadWeather(initialCity, false);
    }
  });
})();
