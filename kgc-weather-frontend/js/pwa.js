// Contrôleur PWA — enregistrement Service Worker, bannière hors-ligne et bouton d'installation
(function () {
  let deferredInstallPrompt = null;

  function isStandaloneMode() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  }

  function isIosDevice() {
    return /iphone|ipad|ipod/i.test(window.navigator.userAgent || '');
  }

  function showIosInstallGuide() {
    let backdrop = document.getElementById('pwa-ios-guide');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'pwa-ios-guide';
      backdrop.className = 'modal-backdrop is-open';
      backdrop.setAttribute('aria-hidden', 'false');
      backdrop.innerHTML = `
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="pwa-ios-title">
          <p class="eyebrow text-accent mb-2">Installation sur iPhone / iPad</p>
          <h2 id="pwa-ios-title">Ajouter KGC Weather à l’écran d’accueil</h2>
          <p class="text-sm text-muted mt-4">
            1. Appuyez sur le bouton <strong>Partager</strong> dans la barre Safari.<br />
            2. Faites défiler et choisissez <strong>Sur l’écran d’accueil</strong>.
          </p>
          <button type="button" id="pwa-ios-close" class="btn btn-primary mt-6">Compris</button>
        </div>
      `;
      document.body.appendChild(backdrop);
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop || e.target?.id === 'pwa-ios-close') {
          backdrop.classList.remove('is-open');
          backdrop.setAttribute('aria-hidden', 'true');
        }
      });
      return;
    }
    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
  }

  function updateInstallButtons() {
    const buttons = document.querySelectorAll('[data-pwa-install]');
    if (!buttons.length) return;

    const standalone = isStandaloneMode();
    const canShow = !standalone && (Boolean(deferredInstallPrompt) || isIosDevice());

    buttons.forEach((btn) => {
      if (canShow) {
        btn.classList.remove('hidden');
      } else {
        btn.classList.add('hidden');
      }
      if (btn.dataset.pwaBound !== 'true') {
        btn.dataset.pwaBound = 'true';
        btn.addEventListener('click', async () => {
          if (deferredInstallPrompt) {
            try {
              await deferredInstallPrompt.prompt();
              const choice = await deferredInstallPrompt.userChoice;
              if (choice?.outcome === 'accepted') {
                deferredInstallPrompt = null;
                updateInstallButtons();
              }
            } catch {
              // Ignorer si annulé
            }
            return;
          }
          if (isIosDevice()) {
            showIosInstallGuide();
          }
        });
      }
    });
  }

  function syncOfflineBanner() {
    let banner = document.getElementById('pwa-offline-banner');
    if (window.navigator.onLine) {
      if (banner) banner.remove();
      return;
    }
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'pwa-offline-banner';
      banner.className = 'pwa-offline-banner';
      banner.setAttribute('role', 'status');
      banner.textContent = window.i18n
        ? window.i18n.t('pwa.offline', 'Vous êtes hors-ligne — Mode hors-ligne')
        : 'Vous êtes hors-ligne — Mode hors-ligne';
      document.body.prepend(banner);
    }
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    updateInstallButtons();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    updateInstallButtons();
    if (window.toast) window.toast.success('KGC Weather installé sur votre appareil');
  });

  window.addEventListener('online', syncOfflineBanner);
  window.addEventListener('offline', syncOfflineBanner);

  document.addEventListener('DOMContentLoaded', () => {
    if ('serviceWorker' in window.navigator) {
      window.navigator.serviceWorker.register('/sw.js').catch(() => {
        // Enregistrement ignoré si contexte non supporté
      });
    }
    syncOfflineBanner();
    updateInstallButtons();
    window.setTimeout(updateInstallButtons, 300);
  });

  window.pwa = {
    refreshButtons: updateInstallButtons,
    isStandalone: isStandaloneMode,
  };
})();
