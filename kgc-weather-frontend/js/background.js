// Point d'accès js/background.js (délègue ou initialise l'arrière-plan météo)
(function () {
  if (window.weatherBg && typeof window.updateBodyBackground === 'function') {
    window.background = window.weatherBg;
    return;
  }

  // Fallback si background.js est chargé seul sans weather-bg.js
  const script = document.createElement('script');
  script.src = 'js/weather-bg.js';
  document.head.appendChild(script);
})();
