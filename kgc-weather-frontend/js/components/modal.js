// Gestionnaire de modales avec focus trap, touche Échap et clic backdrop
(function () {
  let activeModal = null;
  let lastFocused = null;

  function onKeyDown(e) {
    if (!activeModal) return;
    if (e.key === 'Escape') {
      close(activeModal.id);
      return;
    }
    if (e.key === 'Tab') {
      const focusables = activeModal.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  function open(id) {
    const backdrop = document.getElementById(id);
    if (!backdrop) return;
    lastFocused = document.activeElement;
    activeModal = backdrop;
    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');

    const firstInput = backdrop.querySelector('button, input, a');
    if (firstInput) firstInput.focus();

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close(id);
    });
    document.addEventListener('keydown', onKeyDown);
  }

  function close(id) {
    const backdrop = id ? document.getElementById(id) : activeModal;
    if (!backdrop) return;
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    document.removeEventListener('keydown', onKeyDown);
    activeModal = null;
    if (lastFocused && typeof lastFocused.focus === 'function') {
      lastFocused.focus();
    }
  }

  window.modal = { open, close };
})();
