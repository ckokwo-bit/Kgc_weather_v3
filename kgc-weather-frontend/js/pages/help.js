// Contrôleur du Centre d’aide (accordéons, sommaire et recherche en temps réel)
(function () {
  function openAccordionItem(item) {
    if (!item) return;
    const trigger = item.querySelector('.help-item__trigger');
    const panel = item.querySelector('.help-item__panel');
    if (!trigger || !panel) return;
    panel.removeAttribute('hidden');
    item.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
  }

  document.addEventListener('DOMContentLoaded', () => {
    window.initNavbar('help');
    window.initFooter();
    if (window.weatherBg) window.weatherBg.init('clear');

    const items = Array.from(document.querySelectorAll('.help-item'));
    const searchInput = document.getElementById('help-search-input');
    const emptyState = document.getElementById('help-empty-state');

    items.forEach((item) => {
      const trigger = item.querySelector('.help-item__trigger');
      const panel = item.querySelector('.help-item__panel');
      if (!trigger || !panel) return;

      trigger.addEventListener('click', () => {
        const willOpen = panel.hasAttribute('hidden');
        if (willOpen) {
          openAccordionItem(item);
        } else {
          panel.setAttribute('hidden', '');
          item.classList.remove('is-open');
          trigger.setAttribute('aria-expanded', 'false');
        }
      });
    });

    // Ouvre automatiquement la rubrique ciblée depuis le sommaire latéral
    document.querySelectorAll('.help-toc__nav a[href^="#"]').forEach((link) => {
      link.addEventListener('click', () => {
        const id = link.getAttribute('href').slice(1);
        const target = document.getElementById(id);
        if (target) {
          target.classList.remove('hidden');
          openAccordionItem(target);
        }
      });
    });

    if (searchInput) {
      searchInput.addEventListener('input', () => {
        const q = searchInput.value.trim().toLowerCase();
        let visibleCount = 0;

        items.forEach((item) => {
          const text = `${item.dataset.keywords || ''} ${item.textContent || ''}`.toLowerCase();
          const match = !q || text.includes(q);
          item.classList.toggle('hidden', !match);
          if (q && match) openAccordionItem(item);
          if (match) visibleCount += 1;
        });

        if (emptyState) {
          emptyState.classList.toggle('hidden', visibleCount > 0);
        }
      });
    }
  });
})();
