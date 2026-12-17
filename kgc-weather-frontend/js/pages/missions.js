// Contrôleur des missions quotidiennes et badges (missions.html — connectés uniquement)
(function () {
  function renderMissions(listEl, missions, onClaim) {
    if (!listEl) return;
    const esc = window.escapeHtml || ((v) => String(v ?? ''));
    listEl.innerHTML = missions
      .map(
        (m) => `
        <article class="card flex-between gap-4 flex-wrap">
          <div>
            <p class="eyebrow">Mission quotidienne</p>
            <h3 class="mt-2">${esc(m.title)}</h3>
            <p class="text-xs text-mono text-gold mt-2">+${Number(m.xp) || 0} XP · +${Number(m.coins) || 0} Pièces</p>
          </div>
          <div>
            ${
              m.completed
                ? `<span class="badge badge-gold">Validée</span>`
                : `<button type="button" class="btn btn-primary btn-sm" data-claim-id="${esc(m.id)}" data-xp="${Number(m.xp) || 0}" data-coins="${Number(m.coins) || 0}">Réclamer</button>`
            }
          </div>
        </article>`
      )
      .join('');

    listEl.querySelectorAll('[data-claim-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        onClaim(btn.dataset.claimId, Number(btn.dataset.xp), Number(btn.dataset.coins));
      });
    });
  }

  function renderBadges(gridEl, badges) {
    if (!gridEl) return;
    const esc = window.escapeHtml || ((v) => String(v ?? ''));
    gridEl.innerHTML = badges
      .map(
        (b) => `
        <article class="card ${b.unlocked ? '' : 'text-muted'}">
          <div class="flex-between mb-4">
            <img src="assets/icons/award.svg" alt="" width="20" height="20" />
            <span class="badge ${b.unlocked ? 'badge-accent' : ''}">${b.unlocked ? 'Débloqué' : 'Verrouillé'}</span>
          </div>
          <h4>${esc(b.name)}</h4>
          <p class="text-sm text-muted mt-2">${esc(b.desc)}</p>
        </article>`
      )
      .join('');
  }

  document.addEventListener('DOMContentLoaded', async () => {
    if (!window.auth.requireAuth()) return;
    window.initNavbar('missions');
    window.initFooter();
    window.weatherBg.init('clear-day');

    const streakEl = document.getElementById('missions-streak');
    const levelEl = document.getElementById('missions-level');
    const xpTextEl = document.getElementById('missions-xp-text');
    const xpBarEl = document.getElementById('missions-xp-bar');
    const coinsEl = document.getElementById('missions-coins');
    const listEl = document.getElementById('missions-list');
    const badgesEl = document.getElementById('missions-badges');

    async function loadStats() {
      try {
        const res = await window.api.get('/api/gamification/stats');
        if (streakEl) streakEl.textContent = `${res.streak} jours`;
        if (levelEl) levelEl.textContent = `Niveau ${res.level}`;
        if (xpTextEl) xpTextEl.textContent = `${res.xp_in_level} / ${res.next_level_xp} XP (Total ${res.xp} XP)`;
        if (coinsEl) coinsEl.textContent = `${res.coins} Pièces`;
        if (xpBarEl) {
          const pct = Math.min(100, Math.round((res.xp_in_level / res.next_level_xp) * 100));
          xpBarEl.style.width = `${pct}%`;
        }

        renderMissions(listEl, res.missions || [], async (missionId, xp, coins) => {
          try {
            await window.api.post('/api/gamification/claim', { mission_id: missionId, xp, coins });
            window.toast.success(`Récompense ajoutée : +${xp} XP, +${coins} Pièces`);
            await loadStats();
          } catch (err) {
            window.toast.error(err.message || 'Action impossible');
          }
        });

        renderBadges(badgesEl, res.badges || []);
      } catch (err) {
        window.toast.error(err.message || 'Impossible de charger les missions');
      }
    }

    await loadStats();
  });
})();
