// Initialisation légère pour les pages éditoriales, légales et 404
(function () {
  document.addEventListener('DOMContentLoaded', () => {
    const pageKey = document.body.dataset.page || '';
    if (window.initNavbar) window.initNavbar(pageKey);
    if (window.initFooter) window.initFooter();
    if (window.weatherBg) window.weatherBg.init(document.body.dataset.weather || 'clear-night');

    const manageCookiesBtn = document.getElementById('privacy-cookie-manage');
    if (manageCookiesBtn) {
      manageCookiesBtn.addEventListener('click', () => {
        if (window.cookieConsent && typeof window.cookieConsent.reopen === 'function') {
          window.cookieConsent.reopen();
        }
      });
    }
  });
})();
