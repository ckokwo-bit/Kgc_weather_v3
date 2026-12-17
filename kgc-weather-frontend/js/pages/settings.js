// Contrôleur de la page Paramètres (settings.html) avec sauvegarde automatique
(function () {
  let saveTimer = null;

  function setStatus(text, isAccent = false) {
    const badge = document.getElementById('settings-save-status');
    if (!badge) return;
    badge.textContent = text;
    badge.className = isAccent ? 'badge badge-accent' : 'badge';
  }

  function readFormValues() {
    const themeEl = document.querySelector('input[name="settings-theme"]:checked');
    const tempUnitEl = document.querySelector('input[name="settings-temp-unit"]:checked');
    const windUnitEl = document.querySelector('input[name="settings-wind-unit"]:checked');
    const langEl = document.getElementById('settings-language');
    const modeEl = document.getElementById('settings-mode');

    return {
      preferences: {
        theme: themeEl ? themeEl.value : 'dark',
        language: langEl ? langEl.value : 'fr',
        unit: tempUnitEl ? tempUnitEl.value : 'C',
        wind_unit: windUnitEl ? windUnitEl.value : 'kmh',
        mode: modeEl ? modeEl.value : 'citizen',
      },
    };
  }

  function populateForm(prefs = {}) {
    const themeVal = window.theme ? window.theme.get() : prefs.theme || 'dark';
    const themeInput = document.querySelector(`input[name="settings-theme"][value="${themeVal}"]`);
    if (themeInput) themeInput.checked = true;

    const unitVal = prefs.unit === 'F' ? 'F' : 'C';
    const unitInput = document.querySelector(`input[name="settings-temp-unit"][value="${unitVal}"]`);
    if (unitInput) unitInput.checked = true;

    const windVal = prefs.wind_unit === 'mph' ? 'mph' : 'kmh';
    const windInput = document.querySelector(`input[name="settings-wind-unit"][value="${windVal}"]`);
    if (windInput) windInput.checked = true;

    const langEl = document.getElementById('settings-language');
    if (langEl && (prefs.language === 'fr' || prefs.language === 'en')) langEl.value = prefs.language;

    const modeEl = document.getElementById('settings-mode');
    if (modeEl && prefs.mode) modeEl.value = prefs.mode;
  }

  async function persistSettings() {
    const payload = readFormValues();
    window.storage?.set('guest_preferences', payload.preferences);

    if (window.theme) {
      window.theme.set(payload.preferences.theme);
    }
    if (window.i18n && payload.preferences.language) {
      window.i18n.setLang(payload.preferences.language);
    }

    if (!window.auth?.isAuthenticated()) {
      setStatus('Enregistré localement');
      return;
    }

    setStatus('Enregistrement…', true);
    try {
      const res = await window.api.post('/api/user/settings', payload, { skipAuthRedirect: true });
      if (res?.user) {
        window.storage?.set('current_user', res.user);
      }
      setStatus('Modifications enregistrées');
    } catch (err) {
      setStatus('Erreur de sauvegarde');
      window.toast?.error(err.message || 'Impossible d’enregistrer les paramètres');
    }
  }

  function scheduleSave() {
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(persistSettings, 160);
  }

  document.addEventListener('DOMContentLoaded', async () => {
    window.initNavbar('settings');
    window.initFooter();
    window.weatherBg.init('clear-night');

    const isAuth = window.auth ? window.auth.isAuthenticated() : false;
    const dangerSection = document.getElementById('settings-danger-zone');

    if (isAuth) {
      const cachedUser = window.auth.getCurrentUser();
      populateForm(cachedUser?.preferences);
      try {
        const res = await window.api.get('/api/user/profile', { skipAuthRedirect: true });
        if (res?.user) {
          window.storage?.set('current_user', res.user);
          populateForm(res.user.preferences);
        }
      } catch {
        // Ignore si erreur transitoire
      }
    } else {
      const guestPrefs = window.storage?.get('guest_preferences', {}) || {};
      populateForm(guestPrefs);
      if (dangerSection) {
        dangerSection.innerHTML = `
          <p class="eyebrow mb-2">Synchronisation compte</p>
          <p class="text-sm text-muted mb-4">Connectez-vous pour synchroniser vos préférences sur tous vos appareils.</p>
          <a href="login.html" class="btn btn-primary btn-sm">Se connecter</a>
        `;
      }
    }

    document
      .querySelectorAll(
        'input[name="settings-theme"], input[name="settings-temp-unit"], input[name="settings-wind-unit"], #settings-language, #settings-mode'
      )
      .forEach((field) => {
        field.addEventListener('change', () => {
          if (field.name === 'settings-theme' && window.theme) {
            window.theme.set(field.value);
          }
          scheduleSave();
        });
      });

    // Double confirmation suppression compte
    const openBtn = document.getElementById('settings-delete-open');
    const cancelBtn = document.getElementById('settings-delete-cancel');
    const confirmBtn = document.getElementById('settings-delete-confirm');
    const confirmInput = document.getElementById('settings-delete-input');

    if (openBtn) {
      openBtn.addEventListener('click', () => {
        if (confirmInput) confirmInput.value = '';
        if (confirmBtn) confirmBtn.disabled = true;
        window.modal?.open('settings-delete-modal');
      });
    }

    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => window.modal?.close('settings-delete-modal'));
    }

    if (confirmInput && confirmBtn) {
      confirmInput.addEventListener('input', () => {
        confirmBtn.disabled = confirmInput.value.trim().toUpperCase() !== 'SUPPRIMER';
      });
    }

    if (confirmBtn) {
      confirmBtn.addEventListener('click', async () => {
        if (confirmBtn.disabled) return;
        confirmBtn.disabled = true;
        try {
          await window.api.delete('/api/user/profile');
          window.toast?.success('Compte supprimé');
          window.auth?.logout();
        } catch (err) {
          confirmBtn.disabled = false;
          window.toast?.error(err.message || 'Suppression impossible');
        }
      });
    }
  });
})();
