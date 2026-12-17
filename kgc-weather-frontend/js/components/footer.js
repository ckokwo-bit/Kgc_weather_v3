// Pied de page éditorial 4 colonnes
(function () {
  function initFooter() {
    const host = document.getElementById('footer-root');
    if (!host) return;
    const currentYear = new Date().getFullYear();

    host.innerHTML = `
      <footer class="footer">
        <div class="footer__inner">
          <div class="footer__brand">
            <a href="index.html?from=trailer" class="kgc-brand" aria-label="KGC Weather — Accueil">
              <img src="assets/logo/kgc-logo-dark.png" alt="KGC Technologies" class="kgc-brand__logo kgc-brand__logo--dark" />
              <img src="assets/logo/kgc-logo-light.png" alt="KGC Technologies" class="kgc-brand__logo kgc-brand__logo--light" />
              <span class="kgc-brand__text">KGC <em>Weather</em></span>
            </a>
          </div>
          <div class="footer__grid">
            <div class="footer__col">
              <h4>Produit</h4>
              <a href="dashboard.html">Bulletin météo</a>
              <a href="planner.html">Planificateur</a>
              <a href="chat.html">Conseiller KGCAI</a>
              <a href="rewards.html">Récompenses &amp; Coins</a>
            </div>
            <div class="footer__col">
              <h4>Ressources</h4>
              <a href="missions.html">Missions quotidiennes</a>
              <a href="settings.html">Paramètres</a>
              <a href="help.html">Centre d’aide</a>
              <a href="trailer.html">Revoir le trailer</a>
              <button type="button" class="footer__pwa-btn hidden" data-pwa-install>Installer l’application</button>
            </div>
            <div class="footer__col">
              <h4>Légal</h4>
              <a href="legal.html">Mentions légales</a>
              <a href="privacy.html">Confidentialité</a>
              <a href="terms.html">Conditions d’utilisation</a>
            </div>
            <div class="footer__col">
              <h4>Contact</h4>
              <a href="https://www.facebook.com/profile.php?id=61572130796013" target="_blank" rel="noopener noreferrer" class="footer__social-link">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
                  <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
                </svg>
                <span>Suivez-nous sur Facebook</span>
              </a>
              <a href="mailto:kgctechnologies1@gmail.com">kgctechnologies1@gmail.com</a>
              <span>KGC Technologies · Afrique</span>
            </div>
          </div>
          <div class="footer__bottom">
            <span>KGC Weather V3 — KGC Technologies</span>
            <span>© ${currentYear} KGC Technologies — <a href="mailto:kgctechnologies1@gmail.com">kgctechnologies1@gmail.com</a></span>
          </div>
        </div>
      </footer>
    `;
  }

  window.initFooter = initFooter;
})();
