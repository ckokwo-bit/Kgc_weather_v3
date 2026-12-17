// Contrôleur du profil utilisateur et préférences (profile.html — connectés uniquement)
(function () {
  let currentProfile = null;

  function renderFavorites(listEl, favorites, onRemove) {
    if (!listEl) return;
    if (!favorites.length) {
      listEl.innerHTML = '<p class="text-sm text-muted">Aucune ville favorite enregistrée.</p>';
      return;
    }
    const esc = window.escapeHtml || ((v) => String(v ?? ''));
    listEl.innerHTML = favorites
      .map(
        (fav, idx) => `
        <div class="flex-between p-4 card" data-fav-index="${idx}">
          <div>
            <strong>${esc(fav.name)}</strong>
            <span class="text-xs text-muted block">${esc(fav.country || '')}</span>
          </div>
          <div class="flex gap-2">
            <a href="dashboard.html" class="btn btn-secondary btn-sm" data-open-city="${esc(fav.name)}">Ouvrir</a>
            <button type="button" class="btn btn-danger btn-sm" data-remove-fav="${idx}">Retirer</button>
          </div>
        </div>`
      )
      .join('');

    listEl.querySelectorAll('[data-open-city]').forEach((link) => {
      link.addEventListener('click', () => {
        window.storage.set('last_city', link.dataset.openCity);
      });
    });

    listEl.querySelectorAll('[data-remove-fav]').forEach((btn) => {
      btn.addEventListener('click', () => onRemove(Number(btn.dataset.removeFav)));
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    if (!window.auth.requireAuth()) return;
    window.initNavbar('profile');
    window.initFooter();
    window.weatherBg.init('clear-night');

    const avatarEl = document.getElementById('profile-avatar');
    const nameEl = document.getElementById('profile-username');
    const emailEl = document.getElementById('profile-email');
    const badgeEl = document.getElementById('profile-plan-badge');
    const xpEl = document.getElementById('profile-stat-xp');
    const coinsEl = document.getElementById('profile-stat-coins');
    const streakEl = document.getElementById('profile-stat-streak');
    const levelEl = document.getElementById('profile-stat-level');
    const favListEl = document.getElementById('profile-favorites-list');

    const langSelect = document.getElementById('pref-language');
    const modeSelect = document.getElementById('pref-mode');

    async function saveSettings(patch) {
      try {
        const res = await window.api.put('/api/user/settings', patch);
        currentProfile = res.user;
        window.storage.set('current_user', res.user);
        if (res.user?.preferences?.theme) {
          if (window.theme) window.theme.set(res.user.preferences.theme);
          else document.documentElement.setAttribute('data-theme', res.user.preferences.theme);
        }
        window.toast.success('Préférences enregistrées');
      } catch (err) {
        window.toast.error(err.message || 'Sauvegarde impossible');
      }
    }

    try {
      const res = await window.api.get('/api/user/profile');
      currentProfile = res.user;
      window.storage.set('current_user', res.user);

      if (avatarEl) avatarEl.textContent = (res.user.username || 'KG').slice(0, 2).toUpperCase();
      if (nameEl) nameEl.textContent = res.user.username;
      if (emailEl) emailEl.textContent = res.user.email;
      if (badgeEl) badgeEl.textContent = res.user.account_type;
      if (xpEl) xpEl.textContent = `${res.user.xp} XP`;
      if (coinsEl) coinsEl.textContent = `${res.user.coins}`;
      if (streakEl) streakEl.textContent = `${res.user.streak} j`;
      if (levelEl) levelEl.textContent = `Niv. ${res.user.level}`;

      const storedTheme = window.theme ? window.theme.get() : (res.user.preferences?.theme || 'dark');
      const themeRadio = document.querySelector(`input[name="pref-theme"][value="${storedTheme}"]`);
      if (themeRadio) themeRadio.checked = true;
      document.querySelectorAll('input[name="pref-theme"]').forEach((radio) => {
        radio.addEventListener('change', () => {
          if (radio.checked && window.theme) window.theme.set(radio.value);
        });
      });
      if (langSelect) langSelect.value = res.user.preferences?.language || 'fr';
      if (modeSelect) modeSelect.value = res.user.preferences?.mode || 'student';

      const syncFavs = () => {
        renderFavorites(favListEl, currentProfile.favorites || [], async (idx) => {
          const updated = (currentProfile.favorites || []).filter((_, i) => i !== idx);
          await saveSettings({ favorites: updated });
          syncFavs();
        });
      };
      syncFavs();

      window.citySearch.init('profile-fav-input', 'profile-fav-results');
      document.addEventListener('city:select', async (e) => {
        if (!e.detail?.name || !currentProfile) return;
        const exists = (currentProfile.favorites || []).some(
          (f) => f.name.toLowerCase() === e.detail.name.toLowerCase()
        );
        if (exists) {
          window.toast.info('Cette ville est déjà dans vos favoris.');
          return;
        }
        const updated = [
          ...(currentProfile.favorites || []),
          {
            name: e.detail.name,
            country: e.detail.country || '',
            lat: e.detail.lat || 0,
            lon: e.detail.lon || 0,
          },
        ];
        document.getElementById('profile-fav-input').value = '';
        await saveSettings({ favorites: updated });
        syncFavs();
      });
    } catch (err) {
      window.toast.error(err.message || 'Impossible de charger le profil');
    }

    const savePrefsBtn = document.getElementById('profile-save-prefs');
    if (savePrefsBtn) {
      savePrefsBtn.addEventListener('click', () => {
        const themeEl = document.querySelector('input[name="pref-theme"]:checked');
        saveSettings({
          preferences: {
            theme: themeEl ? themeEl.value : 'dark',
            language: langSelect ? langSelect.value : 'fr',
            mode: modeSelect ? modeSelect.value : 'student',
            unit: 'C',
          },
        });
      });
    }

    const logoutBtn = document.getElementById('profile-logout-btn');
    if (logoutBtn) logoutBtn.addEventListener('click', () => window.auth.logout());

    const openDeleteBtn = document.getElementById('profile-delete-open');
    const cancelDeleteBtn = document.getElementById('profile-delete-cancel');
    const confirmDeleteBtn = document.getElementById('profile-delete-confirm');

    if (openDeleteBtn) openDeleteBtn.addEventListener('click', () => window.modal.open('delete-account-modal'));
    if (cancelDeleteBtn) cancelDeleteBtn.addEventListener('click', () => window.modal.close('delete-account-modal'));
    if (confirmDeleteBtn) {
      confirmDeleteBtn.addEventListener('click', async () => {
        try {
          await window.api.delete('/api/user/profile');
          window.auth.logout();
        } catch (err) {
          window.toast.error(err.message || 'Suppression impossible');
        }
      });
    }
  });
})();
