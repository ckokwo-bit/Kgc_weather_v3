// Contrôleur du panneau d'administration (route secrète — rôle ADMIN uniquement)
(function () {
  let overviewData = null;

  function getAdminBase() {
    const meta = document.querySelector('meta[name="kgc-admin-base"]');
    return meta ? meta.getAttribute('content') || '' : '';
  }

  function esc(val) {
    return window.escapeHtml ? window.escapeHtml(val) : String(val ?? '');
  }

  function switchPanel(panelName) {
    document.querySelectorAll('[data-admin-panel]').forEach((panel) => {
      panel.classList.toggle('hidden', panel.dataset.adminPanel !== panelName);
    });
    document.querySelectorAll('[data-admin-nav]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.adminNav === panelName);
    });
  }

  function renderOverview(data) {
    const usersEl = document.getElementById('adm-stat-users');
    const msgsEl = document.getElementById('adm-stat-messages');
    const analysesEl = document.getElementById('adm-stat-analyses');
    const annEl = document.getElementById('adm-stat-announcements');
    const adsEl = document.getElementById('adm-stat-ads');
    const cacheEl = document.getElementById('adm-stat-cache');
    if (usersEl) usersEl.textContent = data.stats.users_count ?? 0;
    if (msgsEl) msgsEl.textContent = data.stats.messages_count ?? 0;
    if (analysesEl) analysesEl.textContent = data.stats.analyses_count ?? 0;
    if (annEl) annEl.textContent = data.stats.active_announcements ?? 0;
    if (adsEl) adsEl.textContent = data.stats.active_ads ?? 0;
    if (cacheEl) cacheEl.textContent = data.stats.cache_entries ?? 0;
  }

  function renderUsers(users, onChangeRole) {
    const tbody = document.getElementById('adm-users-body');
    if (!tbody) return;
    tbody.innerHTML = users
      .map(
        (u) => `
        <tr>
          <td>${esc(u.username)}</td>
          <td class="text-mono text-xs">${esc(u.email)}</td>
          <td class="text-mono text-xs text-muted">${esc(String(u.created_at || '').slice(0, 10) || '--')}</td>
          <td class="text-mono">${Number(u.xp ?? 0)}</td>
          <td>
            <select class="input" data-user-role="${esc(u.id)}">
              <option value="FREE" ${u.account_type === 'FREE' ? 'selected' : ''}>FREE</option>
              <option value="PREMIUM" ${u.account_type === 'PREMIUM' ? 'selected' : ''}>PREMIUM</option>
              <option value="ADMIN" ${u.account_type === 'ADMIN' ? 'selected' : ''}>ADMIN</option>
            </select>
          </td>
        </tr>`
      )
      .join('');

    tbody.querySelectorAll('[data-user-role]').forEach((sel) => {
      sel.addEventListener('change', () => onChangeRole(sel.dataset.userRole, sel.value));
    });
  }

  function renderAnnouncements(items, onEdit, onDelete) {
    const list = document.getElementById('adm-announcements-list');
    if (!list) return;
    if (!items.length) {
      list.innerHTML = '<p class="text-sm text-muted">Aucune annonce active.</p>';
      return;
    }
    list.innerHTML = items
      .map(
        (a) => `
        <div class="card flex-between flex-wrap gap-4">
          <div>
            <div class="flex flex-wrap gap-2">
              <span class="badge badge-accent">${esc(a.type)}</span>
              <span class="badge">${esc(a.scope || 'all')}</span>
              ${a.target_country ? `<span class="badge badge-gold">${esc(a.target_country)}</span>` : ''}
            </div>
            <p class="mt-2 text-sm">${esc(a.message)}</p>
          </div>
          <div class="flex gap-2">
            <button type="button" class="btn btn-secondary btn-sm" data-edit-ann="${Number(a.id)}">Modifier</button>
            <button type="button" class="btn btn-danger btn-sm" data-del-ann="${Number(a.id)}">Supprimer</button>
          </div>
        </div>`
      )
      .join('');

    list.querySelectorAll('[data-edit-ann]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = items.find((x) => Number(x.id) === Number(btn.dataset.editAnn));
        if (found) onEdit(found);
      });
    });

    list.querySelectorAll('[data-del-ann]').forEach((btn) => {
      btn.addEventListener('click', () => onDelete(Number(btn.dataset.delAnn)));
    });
  }

  function renderAds(items, onEdit, onToggle, onDelete) {
    const list = document.getElementById('adm-ads-list');
    if (!list) return;
    if (!items.length) {
      list.innerHTML = '<p class="text-sm text-muted">Aucun encart partenaire enregistré.</p>';
      return;
    }
    list.innerHTML = items
      .map(
        (ad) => `
        <div class="card flex-between flex-wrap gap-4">
          <div>
            <div class="flex flex-wrap gap-2 items-center">
              <span class="badge ${ad.active ? 'badge-gold' : ''}">${ad.active ? 'Actif' : 'Inactif'}</span>
              <span class="badge">${esc(ad.placement || 'dashboard')}</span>
              <span class="text-mono text-xs text-muted">${Number(ad.clicks || 0)} clics</span>
            </div>
            <p class="mt-2 text-sm"><strong>${esc(ad.title)}</strong></p>
            ${ad.description ? `<p class="text-xs text-muted mt-1">${esc(ad.description)}</p>` : ''}
          </div>
          <div class="flex gap-2">
            <button type="button" class="btn btn-secondary btn-sm" data-toggle-ad="${Number(ad.id)}">${ad.active ? 'Désactiver' : 'Activer'}</button>
            <button type="button" class="btn btn-secondary btn-sm" data-edit-ad="${Number(ad.id)}">Modifier</button>
            <button type="button" class="btn btn-danger btn-sm" data-del-ad="${Number(ad.id)}">Supprimer</button>
          </div>
        </div>`
      )
      .join('');

    list.querySelectorAll('[data-toggle-ad]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = items.find((x) => Number(x.id) === Number(btn.dataset.toggleAd));
        if (found) onToggle(found);
      });
    });

    list.querySelectorAll('[data-edit-ad]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = items.find((x) => Number(x.id) === Number(btn.dataset.editAd));
        if (found) onEdit(found);
      });
    });

    list.querySelectorAll('[data-del-ad]').forEach((btn) => {
      btn.addEventListener('click', () => onDelete(Number(btn.dataset.delAd)));
    });
  }

  function renderLogs(logs) {
    const tbody = document.getElementById('adm-logs-body');
    if (!tbody) return;
    if (!logs.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="text-muted">Aucun événement récent.</td></tr>';
      return;
    }
    tbody.innerHTML = logs
      .map(
        (l) => `
        <tr>
          <td class="text-mono text-xs">${esc(String(l.timestamp || '').slice(0, 19).replace('T', ' '))}</td>
          <td class="text-xs">${esc(l.actor)}</td>
          <td class="text-xs text-accent">${esc(l.action)}</td>
          <td class="text-xs text-muted">${esc(l.details)}${l.ip ? ` · ${esc(l.ip)}` : ''}</td>
        </tr>`
      )
      .join('');
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const ADMIN_BASE = getAdminBase();
    if (!ADMIN_BASE) return;

    // Synchronise le profil courant côté client depuis la session serveur HttpOnly
    try {
      const me = await window.api.get('/api/auth/me', { skipAuthRedirect: true });
      if (me?.user) {
        window.storage?.set('current_user', me.user);
      }
    } catch {
      // Vérification ci-dessous
    }

    if (!window.auth.requireAdmin()) return;
    window.initNavbar('admin');
    window.initFooter();
    window.weatherBg.init('clear', 22);

    document.querySelectorAll('[data-admin-nav]').forEach((btn) => {
      btn.addEventListener('click', () => switchPanel(btn.dataset.adminNav));
    });

    const editIdInput = document.getElementById('adm-ann-edit-id');
    const annTypeInput = document.getElementById('adm-ann-type');
    const annMsgInput = document.getElementById('adm-ann-msg');
    const annScopeInput = document.getElementById('adm-ann-scope');
    const annCountryInput = document.getElementById('adm-ann-country');
    const annTitleEl = document.getElementById('adm-ann-form-title');
    const annSubmitBtn = document.getElementById('adm-ann-submit-btn');
    const annCancelBtn = document.getElementById('adm-ann-cancel-btn');

    const adEditIdInput = document.getElementById('adm-ad-edit-id');
    const adTitleInput = document.getElementById('adm-ad-title');
    const adDescInput = document.getElementById('adm-ad-desc');
    const adLinkInput = document.getElementById('adm-ad-link');
    const adPlaceInput = document.getElementById('adm-ad-placement');
    const adActiveInput = document.getElementById('adm-ad-active');
    const adFormTitle = document.getElementById('adm-ad-form-title');
    const adSubmitBtn = document.getElementById('adm-ad-submit-btn');
    const adCancelBtn = document.getElementById('adm-ad-cancel-btn');

    function resetAnnForm() {
      if (editIdInput) editIdInput.value = '';
      if (annMsgInput) annMsgInput.value = '';
      if (annTypeInput) annTypeInput.value = 'info';
      if (annScopeInput) annScopeInput.value = 'all';
      if (annCountryInput) annCountryInput.value = '';
      if (annTitleEl) annTitleEl.textContent = 'Publier une annonce';
      if (annSubmitBtn) annSubmitBtn.textContent = 'Diffuser l’annonce';
      if (annCancelBtn) annCancelBtn.classList.add('hidden');
    }

    function resetAdForm() {
      if (adEditIdInput) adEditIdInput.value = '';
      if (adTitleInput) adTitleInput.value = '';
      if (adDescInput) adDescInput.value = '';
      if (adLinkInput) adLinkInput.value = '';
      if (adPlaceInput) adPlaceInput.value = 'dashboard';
      if (adActiveInput) adActiveInput.checked = true;
      if (adFormTitle) adFormTitle.textContent = 'Créer un encart partenaire';
      if (adSubmitBtn) adSubmitBtn.textContent = 'Enregistrer l’encart';
      if (adCancelBtn) adCancelBtn.classList.add('hidden');
    }

    if (annCancelBtn) annCancelBtn.addEventListener('click', resetAnnForm);
    if (adCancelBtn) adCancelBtn.addEventListener('click', resetAdForm);

    async function loadAdminData() {
      try {
        overviewData = await window.api.get(`${ADMIN_BASE}/api/overview`);
        renderOverview(overviewData);

        renderUsers(overviewData.users || [], async (userId, role) => {
          try {
            await window.api.put(`${ADMIN_BASE}/api/users/${encodeURIComponent(userId)}`, { account_type: role });
            window.toast.success(`Rôle mis à jour : ${role}`);
            await loadAdminData();
          } catch (err) {
            window.toast.error(err.message || 'Mise à jour impossible');
          }
        });

        renderAnnouncements(
          overviewData.announcements || [],
          (ann) => {
            if (editIdInput) editIdInput.value = String(ann.id);
            if (annTypeInput) annTypeInput.value = ann.type || 'info';
            if (annMsgInput) annMsgInput.value = ann.message || '';
            if (annScopeInput) annScopeInput.value = ann.scope || 'all';
            if (annCountryInput) annCountryInput.value = ann.target_country || '';
            if (annTitleEl) annTitleEl.textContent = 'Modifier l’annonce';
            if (annSubmitBtn) annSubmitBtn.textContent = 'Enregistrer';
            if (annCancelBtn) annCancelBtn.classList.remove('hidden');
          },
          async (id) => {
            try {
              await window.api.delete(`${ADMIN_BASE}/api/announcements/${encodeURIComponent(id)}`);
              window.toast.info('Annonce supprimée');
              await loadAdminData();
            } catch (err) {
              window.toast.error(err.message || 'Suppression impossible');
            }
          }
        );

        renderAds(
          overviewData.ads || [],
          (ad) => {
            if (adEditIdInput) adEditIdInput.value = String(ad.id);
            if (adTitleInput) adTitleInput.value = ad.title || '';
            if (adDescInput) adDescInput.value = ad.description || '';
            if (adLinkInput) adLinkInput.value = ad.link_url || '';
            if (adPlaceInput) adPlaceInput.value = ad.placement || 'dashboard';
            if (adActiveInput) adActiveInput.checked = Boolean(ad.active);
            if (adFormTitle) adFormTitle.textContent = 'Modifier l’encart';
            if (adSubmitBtn) adSubmitBtn.textContent = 'Mettre à jour';
            if (adCancelBtn) adCancelBtn.classList.remove('hidden');
          },
          async (ad) => {
            try {
              await window.api.put(`${ADMIN_BASE}/api/ads/${encodeURIComponent(ad.id)}`, { active: !ad.active });
              window.toast.info(ad.active ? 'Encart désactivé' : 'Encart activé');
              await loadAdminData();
            } catch (err) {
              window.toast.error(err.message || 'Action impossible');
            }
          },
          async (id) => {
            try {
              await window.api.delete(`${ADMIN_BASE}/api/ads/${encodeURIComponent(id)}`);
              window.toast.info('Encart supprimé');
              await loadAdminData();
            } catch (err) {
              window.toast.error(err.message || 'Suppression impossible');
            }
          }
        );

        const maintInput = document.getElementById('adm-maintenance-mode');
        const bannerInput = document.getElementById('adm-banner-text');
        const untilInput = document.getElementById('adm-maintenance-until');
        const limitInput = document.getElementById('adm-chat-limit');
        const ttlInput = document.getElementById('adm-cache-ttl');
        if (maintInput) maintInput.checked = Boolean(overviewData.settings?.maintenance_mode);
        if (bannerInput) bannerInput.value = overviewData.settings?.maintenance_message || '';
        if (untilInput) untilInput.value = String(overviewData.settings?.maintenance_until || '').slice(0, 16);
        if (limitInput) limitInput.value = overviewData.settings?.free_daily_chat_limit ?? 5;
        if (ttlInput) ttlInput.value = overviewData.settings?.cache_ttl_minutes ?? 15;

        renderLogs(overviewData.logs || []);
      } catch (err) {
        window.toast.error(err.message || 'Accès refusé');
      }
    }

    await loadAdminData();

    const annForm = document.getElementById('adm-ann-form');
    if (annForm) {
      annForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const type = annTypeInput.value;
        const message = annMsgInput.value.trim();
        const scope = annScopeInput ? annScopeInput.value : 'all';
        const target_country = annCountryInput ? annCountryInput.value.trim() : '';
        const editId = editIdInput ? editIdInput.value.trim() : '';
        if (!message) return;
        try {
          if (editId) {
            await window.api.put(`${ADMIN_BASE}/api/announcements/${encodeURIComponent(editId)}`, {
              type,
              message,
              scope,
              target_country,
            });
            window.toast.success('Annonce modifiée');
          } else {
            await window.api.post(`${ADMIN_BASE}/api/announcements`, {
              type,
              message,
              scope,
              target_country,
            });
            window.toast.success('Annonce publiée');
          }
          resetAnnForm();
          await loadAdminData();
        } catch (err) {
          window.toast.error(err.message || 'Opération impossible');
        }
      });
    }

    const adForm = document.getElementById('adm-ad-form');
    if (adForm) {
      adForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
          title: adTitleInput?.value.trim() || '',
          description: adDescInput?.value.trim() || '',
          link_url: adLinkInput?.value.trim() || '',
          placement: adPlaceInput?.value || 'dashboard',
          active: Boolean(adActiveInput?.checked),
        };
        if (!payload.title) return;
        const editId = adEditIdInput ? adEditIdInput.value.trim() : '';
        try {
          if (editId) {
            await window.api.put(`${ADMIN_BASE}/api/ads/${encodeURIComponent(editId)}`, payload);
            window.toast.success('Encart mis à jour');
          } else {
            await window.api.post(`${ADMIN_BASE}/api/ads`, payload);
            window.toast.success('Encart créé');
          }
          resetAdForm();
          await loadAdminData();
        } catch (err) {
          window.toast.error(err.message || 'Opération impossible');
        }
      });
    }

    const settingsForm = document.getElementById('adm-settings-form');
    if (settingsForm) {
      settingsForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const maintenance_mode = Boolean(document.getElementById('adm-maintenance-mode')?.checked);
        const maintenance_message = (document.getElementById('adm-banner-text')?.value || '').trim();
        const rawUntil = (document.getElementById('adm-maintenance-until')?.value || '').trim();
        const maintenance_until = rawUntil ? new Date(rawUntil).toISOString() : '';
        const free_daily_chat_limit = Number(document.getElementById('adm-chat-limit').value || 5);
        const cache_ttl_minutes = Number(document.getElementById('adm-cache-ttl').value || 15);
        try {
          await window.api.put(`${ADMIN_BASE}/api/settings`, {
            maintenance_mode,
            maintenance_message,
            maintenance_until,
            free_daily_chat_limit,
            cache_ttl_minutes,
          });
          window.toast.success('Paramètres mis à jour');
          await loadAdminData();
        } catch (err) {
          window.toast.error(err.message || 'Mise à jour impossible');
        }
      });
    }

    const clearCacheBtn = document.getElementById('adm-clear-cache');
    if (clearCacheBtn) {
      clearCacheBtn.addEventListener('click', async () => {
        try {
          await window.api.delete(`${ADMIN_BASE}/api/cache`);
          window.toast.success('Cache météo vidé');
          await loadAdminData();
        } catch (err) {
          window.toast.error(err.message || 'Action impossible');
        }
      });
    }
  });
})();
