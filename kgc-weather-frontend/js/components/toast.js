// Notifications toast réutilisables (max 3 empilés, auto-fermeture 3s)
(function () {
  function ensureContainer(position = 'bottom') {
    const className =
      position === 'top-right' ? 'toast-container toast-container--top-right' : 'toast-container';
    const selector =
      position === 'top-right'
        ? '.toast-container--top-right'
        : '.toast-container:not(.toast-container--top-right)';

    let el = document.querySelector(selector);
    if (!el) {
      el = document.createElement('div');
      el.className = className;
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    return el;
  }

  function showIn(position, message, type = 'info') {
    const container = ensureContainer(position);
    while (container.children.length >= 3) {
      container.firstElementChild.remove();
    }

    const item = document.createElement('div');
    item.className = `toast toast--${type}`;
    item.textContent = message;
    container.appendChild(item);

    window.requestAnimationFrame(() => item.classList.add('is-visible'));

    window.setTimeout(() => {
      item.classList.remove('is-visible');
      window.setTimeout(() => item.remove(), 320);
    }, 3000);
  }

  function show(message, type = 'info') {
    showIn('bottom', message, type);
  }

  function showTopRight(message, type = 'info') {
    showIn('top-right', message, type);
  }

  window.toast = {
    show,
    showTopRight,
    success: (msg) => show(msg, 'success'),
    error: (msg) => show(msg, 'error'),
    info: (msg) => show(msg, 'info'),
  };
})();
