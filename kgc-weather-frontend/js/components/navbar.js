// Barre de navigation collante éditoriale — KGC Weather V3 (cohérence par statut)
(function () {
  function tr(key, fallback) {
    return window.i18n ? window.i18n.t(key, fallback) : fallback;
  }

  function esc(val) {
    return window.escapeHtml ? window.escapeHtml(val) : String(val ?? '');
  }

  function hasSeenTrailer() {
    if (window.storage && typeof window.storage.getCookie === 'function') {
      if (window.storage.getCookie('kgc_visited') === 'true') return true;
    }
    try {
      return Boolean(
        window.localStorage.getItem('kgc_trailer_seen') ||
          (window.storage ? window.storage.get('kgc_trailer_seen', false) : false)
      );
    } catch {
      return false;
    }
  }

  function initNavbar(activePage = '') {
    const host = document.getElementById('navbar-root');
    if (!host) return;

    const role = window.auth ? window.auth.getUserRole() : 'anonymous';
    const user = window.auth ? window.auth.getCurrentUser() : null;
    const isDashboard = activePage === 'dashboard';
    const currentLang = window.i18n ? window.i18n.getLang() : 'fr';

    const homeUrl = 'index.html?from=trailer';
    const logoHref = role === 'anonymous' ? homeUrl : 'dashboard.html';
    const logoAria = role === 'anonymous' ? 'KGC Weather — Accueil' : 'KGC Weather — Tableau de bord';

    let links = [];
    if (role === 'anonymous') {
      links = [
        { href: homeUrl, label: tr('nav.home', 'Accueil'), key: 'landing' },
        { href: 'dashboard.html', label: tr('nav.dashboard', 'Météo'), key: 'dashboard' },
        { href: 'register.html', label: tr('nav.register', 'Créer un compte'), key: 'register' },
        { href: 'login.html', label: tr('nav.login', 'Connexion'), key: 'login' },
      ];
    } else {
      links = [
        { href: homeUrl, label: tr('nav.home', 'Accueil'), key: 'landing' },
        { href: 'dashboard.html', label: tr('nav.dashboard', 'Météo'), key: 'dashboard' },
        { href: 'chat.html', label: tr('nav.chat', 'Chat'), key: 'chat' },
        { href: 'planner.html', label: tr('nav.planner', 'Planificateur'), key: 'planner' },
        { href: 'rewards.html', label: tr('nav.rewards', 'Récompenses'), key: 'rewards' },
      ];
      // L'URL secrète Admin provient uniquement de la réponse authentifiée du serveur
      if (role === 'admin' && user?.admin_path) {
        links.push({ href: user.admin_path, label: tr('nav.admin', 'Admin'), key: 'admin' });
      }
    }

    const linksHtml = links
      .map(
        (l) =>
          `<a href="${esc(l.href)}" class="${activePage === l.key ? 'is-active' : ''}">${esc(l.label)}</a>`
      )
      .join('');

    const searchHtml = isDashboard
      ? `
        <div class="navbar__search" role="search">
          <div class="relative navbar__search-input-wrap">
            <label for="dash-city-input" class="sr-only">${esc(tr('nav.search_placeholder', 'Changer de ville...'))}</label>
            <input
              type="text"
              id="dash-city-input"
              class="input navbar__search-input"
              placeholder="${esc(tr('nav.search_placeholder', 'Changer de ville...'))}"
              autocomplete="off"
            />
            <div id="dash-city-results" class="autocomplete-list hidden"></div>
          </div>
          <button type="button" id="dash-geoloc-btn" class="navbar__icon-btn dash-press" title="${esc(tr('nav.geolocate', 'Me géolocaliser'))}" aria-label="${esc(tr('nav.geolocate', 'Me géolocaliser'))}">
            <img src="assets/icons/map-pin.svg" alt="" width="16" height="16" />
          </button>
        </div>
      `
      : '';

    const appliedTheme =
      window.theme && typeof window.theme.resolve === 'function'
        ? window.theme.resolve(window.theme.get())
        : document.documentElement.getAttribute('data-theme') || 'dark';
    const isLightTheme = appliedTheme === 'light';

    const themeBtnHtml = `
      <button
        type="button"
        id="navbar-theme-toggle"
        class="navbar__icon-btn dash-press"
        title="${isLightTheme ? 'Mode sombre' : 'Mode clair'}"
        aria-label="${isLightTheme ? 'Passer en mode sombre' : 'Passer en mode clair'}"
      >
        <img id="navbar-theme-icon" src="assets/icons/${isLightTheme ? 'moon' : 'sun'}.svg" alt="" width="16" height="16" />
      </button>
    `;

    const langBtnHtml = `
      <button type="button" id="navbar-lang-toggle" class="navbar__icon-btn dash-press" title="${currentLang === 'fr' ? 'Switch to English' : 'Passer en français'}" aria-label="Changer de langue" style="font-family: var(--font-mono); font-size: 0.7rem; font-weight: 600;">
        ${currentLang === 'fr' ? 'EN' : 'FR'}
      </button>
    `;

    const streakDays = Number(user?.current_streak ?? user?.streak ?? 0);
    const streakBroken = Boolean(user?.streak_broken);
    const streakHtml =
      role === 'anonymous'
        ? ''
        : `
          <a href="series.html" id="navbar-streak-link" class="navbar__streak${streakBroken ? ' is-broken' : ''}${activePage === 'series' ? ' is-active' : ''}" title="${esc(tr('nav.series', 'Ma série de connexions'))}" aria-label="${streakDays} jours de série">
            <svg viewBox="0 0 24 24" width="15" height="15" class="navbar__streak-flame" aria-hidden="true">
              <path d="M12.5 2C12.5 2 18 6.8 18 12.6C18 16.9 15.1 20.5 12 21.8C8.9 20.5 6 16.9 6 12.6C6 10.3 7.1 8.1 8.4 6.5C8.6 8.3 9.7 9.6 10.9 10C10.5 7.2 11.4 4.2 12.5 2Z" fill="currentColor" />
            </svg>
            <span class="font-mono" id="navbar-streak-count">${streakDays}</span>
          </a>
        `;

    const initials = esc(user?.username ? user.username.slice(0, 2).toUpperCase() : 'KG');
    const displayName = esc(user?.username || 'Membre');

    const userMenuHtml =
      role === 'anonymous'
        ? ''
        : `
          <div class="navbar__user-wrap" id="navbar-user-wrap">
            <button
              type="button"
              id="navbar-user-trigger"
              class="navbar__user-btn dash-press"
              aria-haspopup="menu"
              aria-expanded="false"
              aria-label="${displayName}"
            >
              <span class="navbar__avatar">${initials}</span>
              <span class="navbar__user-name">${displayName}</span>
            </button>
            <div class="navbar__user-menu" id="navbar-user-menu" role="menu" hidden>
              <a href="series.html" role="menuitem" class="${activePage === 'series' ? 'is-active' : ''}">${esc(tr('nav.series', 'Ma série'))} (${streakDays}j)</a>
              <a href="profile.html" role="menuitem" class="${activePage === 'profile' ? 'is-active' : ''}">${esc(tr('nav.profile', 'Profil'))}</a>
              <a href="settings.html" role="menuitem" class="${activePage === 'settings' ? 'is-active' : ''}">${esc(tr('nav.settings', 'Paramètres'))}</a>
              <button type="button" role="menuitem" class="navbar__user-logout" data-nav-logout>${esc(tr('nav.logout', 'Se déconnecter'))}</button>
            </div>
          </div>
        `;

    const drawerAccountHtml =
      role === 'anonymous'
        ? `<button type="button" class="navbar__drawer-pwa hidden" data-pwa-install>Installer l’application</button>`
        : `
          <a href="series.html" class="${activePage === 'series' ? 'is-active' : ''}">${esc(tr('nav.series', 'Ma série'))} (${streakDays}j)</a>
          <a href="profile.html" class="${activePage === 'profile' ? 'is-active' : ''}">${esc(tr('nav.profile', 'Profil'))}</a>
          <a href="settings.html" class="${activePage === 'settings' ? 'is-active' : ''}">${esc(tr('nav.settings', 'Paramètres'))}</a>
          <button type="button" class="navbar__drawer-pwa hidden" data-pwa-install>Installer l’application</button>
          <button type="button" class="navbar__drawer-logout" data-nav-logout>${esc(tr('nav.logout', 'Se déconnecter'))}</button>
        `;

    const existingSearch = isDashboard ? host.querySelector('.navbar__search') : null;

    host.innerHTML = `
      <header class="navbar" id="main-navbar">
        <div class="navbar__inner">
          <a href="${esc(logoHref)}" class="navbar__logo kgc-brand" aria-label="${esc(logoAria)}">
            <img src="assets/logo/kgc-logo-dark.png" alt="KGC Technologies" class="kgc-brand__logo kgc-brand__logo--dark" />
            <img src="assets/logo/kgc-logo-light.png" alt="KGC Technologies" class="kgc-brand__logo kgc-brand__logo--light" />
            <span class="kgc-brand__text">KGC <em>Weather</em></span>
          </a>
          ${searchHtml}
          <nav class="navbar__links" aria-label="Navigation principale">
            ${linksHtml}
          </nav>
          <div class="navbar__actions">
            ${themeBtnHtml}
            ${langBtnHtml}
            ${streakHtml}
            ${userMenuHtml}
            <button type="button" class="navbar__burger" id="navbar-burger" aria-label="Menu" aria-expanded="false">
              <img src="assets/icons/menu.svg" alt="" width="20" height="20" />
            </button>
          </div>
        </div>
        <div class="navbar__drawer" id="navbar-drawer">
          ${linksHtml}
          ${drawerAccountHtml}
        </div>
      </header>
    `;

    if (existingSearch) {
      const freshSearch = host.querySelector('.navbar__search');
      if (freshSearch) {
        freshSearch.replaceWith(existingSearch);
        const existingInput = existingSearch.querySelector('#dash-city-input');
        if (existingInput) {
          existingInput.setAttribute('placeholder', tr('nav.search_placeholder', 'Changer de ville...'));
        }
      }
    }

    const burger = document.getElementById('navbar-burger');
    const drawer = document.getElementById('navbar-drawer');
    const header = document.getElementById('main-navbar');
    const themeBtn = document.getElementById('navbar-theme-toggle');
    const langBtn = document.getElementById('navbar-lang-toggle');
    const userTrigger = document.getElementById('navbar-user-trigger');
    const userMenu = document.getElementById('navbar-user-menu');

    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        if (window.theme && typeof window.theme.toggle === 'function') {
          window.theme.toggle();
        }
      });
    }

    if (langBtn) {
      langBtn.addEventListener('click', () => {
        if (window.i18n) {
          window.i18n.toggleLang();
        }
        initNavbar(activePage);
      });
    }

    if (userTrigger && userMenu) {
      userTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = userMenu.hidden;
        userMenu.hidden = !isOpen;
        userTrigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      });

      document.addEventListener('click', (e) => {
        const wrap = document.getElementById('navbar-user-wrap');
        if (wrap && !wrap.contains(e.target)) {
          userMenu.hidden = true;
          userTrigger.setAttribute('aria-expanded', 'false');
        }
      });
    }

    document.querySelectorAll('[data-nav-logout]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (window.auth) window.auth.logout();
      });
    });

    if (burger && drawer) {
      burger.addEventListener('click', () => {
        const open = drawer.classList.toggle('is-open');
        burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      });

      // Ferme le tiroir mobile automatiquement au clic sur un lien
      drawer.querySelectorAll('a, button').forEach((item) => {
        item.addEventListener('click', () => {
          drawer.classList.remove('is-open');
          burger.setAttribute('aria-expanded', 'false');
        });
      });
    }

    window.addEventListener(
      'scroll',
      () => {
        if (header) header.classList.toggle('is-scrolled', window.scrollY > 24);
      },
      { passive: true }
    );

    if (window.pwa && typeof window.pwa.refreshInstallButtons === 'function') {
      window.pwa.refreshInstallButtons();
    }
  }

  let lastActivePage = '';
  let authListenersBound = false;

  function bindAuthNavbarSync() {
    if (authListenersBound) return;
    authListenersBound = true;
    const refresh = () => {
      const host = document.getElementById('navbar-root');
      if (!host) return;
      initNavbar(lastActivePage);
    };
    document.addEventListener('auth:expired', refresh);
    document.addEventListener('auth:synced', refresh);
    document.addEventListener('streak:updated', refresh);
  }

  window.initNavbar = function (activePage = '') {
    lastActivePage = activePage;
    bindAuthNavbarSync();
    return initNavbar(activePage);
  };
})();
