// Gestionnaire de thème clair / sombre / automatique et détection faible puissance — KGC Weather V3
(function () {
  const THEME_KEY = 'kgc_theme';
  const LEGACY_KEY = 'theme';

  // Détection d'appareil à faible puissance pour optimiser les effets visuels
  const isLowPower =
    (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency < 4) ||
    (typeof navigator.deviceMemory === 'number' && navigator.deviceMemory < 2);

  window.__KGC_LOW_POWER__ = isLowPower;
  if (isLowPower) {
    document.documentElement.classList.add('is-low-power');
  }

  function getTheme() {
    if (window.storage) {
      const saved = window.storage.get(THEME_KEY, null);
      if (saved) return saved;
      const legacy = window.storage.get(LEGACY_KEY, null);
      if (legacy) {
        window.storage.set(THEME_KEY, legacy);
        return legacy;
      }
      return 'dark';
    }
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved) return saved;
      const legacy = window.localStorage.getItem(LEGACY_KEY);
      if (legacy) {
        window.localStorage.setItem(THEME_KEY, legacy);
        return legacy;
      }
      return 'dark';
    } catch {
      return 'dark';
    }
  }

  function resolveTheme(theme) {
    if (theme === 'auto') {
      const prefersLight =
        window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
      return prefersLight ? 'light' : 'dark';
    }
    if (theme === 'light' || theme === 'contrast') return theme;
    return 'dark';
  }

  function updateToggleIcon(applied) {
    const icon = document.getElementById('navbar-theme-icon');
    const btn = document.getElementById('navbar-theme-toggle');
    if (icon) {
      icon.src = applied === 'light' ? 'assets/icons/moon.svg' : 'assets/icons/sun.svg';
    }
    if (btn) {
      btn.setAttribute(
        'aria-label',
        applied === 'light' ? 'Passer en mode sombre' : 'Passer en mode clair'
      );
      btn.title = applied === 'light' ? 'Mode sombre' : 'Mode clair';
    }
  }

  function setTheme(theme) {
    const clean = theme || 'dark';
    const applied = resolveTheme(clean);
    document.documentElement.setAttribute('data-theme', applied);

    if (window.storage) {
      window.storage.set(THEME_KEY, clean);
    } else {
      try {
        window.localStorage.setItem(THEME_KEY, clean);
      } catch {
        // Ignorer
      }
    }

    updateToggleIcon(applied);
    document.dispatchEvent(new CustomEvent('theme:change', { detail: { theme: clean, applied } }));
    return applied;
  }

  function toggleTheme() {
    const currentApplied = resolveTheme(getTheme());
    return setTheme(currentApplied === 'light' ? 'dark' : 'light');
  }

  window.theme = {
    get: getTheme,
    set: setTheme,
    toggle: toggleTheme,
    resolve: resolveTheme,
    isLowPower,
  };

  // Application immédiate au chargement de la page
  setTheme(getTheme());

  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
      if (getTheme() === 'auto') setTheme('auto');
    });
  }
})();
