// Contrôleur de la page de connexion (login.html) — KGC Weather V3
(function () {
  const EYE_OPEN_SVG = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"></path>
      <circle cx="12" cy="12" r="3"></circle>
    </svg>
  `;

  const EYE_CLOSED_SVG = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a21.77 21.77 0 0 1 5.06-5.94"></path>
      <path d="M9.9 4.24A10.94 10.94 0 0 1 12 5c7 0 11 7 11 7a21.8 21.8 0 0 1-3.17 4.49"></path>
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"></path>
      <line x1="1" y1="1" x2="23" y2="23"></line>
    </svg>
  `;

  // Synchronise l'icône et le libellé du bouton de thème clair/sombre
  function syncThemeToggle() {
    const icon = document.getElementById('auth-theme-icon');
    const btn = document.getElementById('auth-theme-toggle');
    const applied =
      window.theme && typeof window.theme.resolve === 'function'
        ? window.theme.resolve(window.theme.get())
        : document.documentElement.getAttribute('data-theme') || 'dark';
    const isLight = applied === 'light';

    if (icon) {
      icon.src = isLight ? 'assets/icons/moon.svg' : 'assets/icons/sun.svg';
    }
    if (btn) {
      btn.setAttribute('aria-label', isLight ? 'Passer en mode sombre' : 'Passer en mode clair');
      btn.title = isLight ? 'Mode sombre' : 'Mode clair';
    }
  }

  // Initialise le champ d'étoiles / particules atmosphériques douces comme sur le landing
  function initAuthParticles() {
    const canvas = document.getElementById('auth-particles');
    if (!canvas) return;
    const reduced =
      window.__KGC_LOW_POWER__ ||
      (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduced) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const particles = Array.from({ length: 56 }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 0.6 + Math.random() * 1.4,
      period: 2600 + Math.random() * 4400,
      offset: Math.random() * 6000,
      warm: idx % 4 === 0,
      drift: (Math.random() - 0.5) * 0.12,
    }));

    window.addEventListener(
      'resize',
      () => {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
      },
      { passive: true }
    );

    function render(now) {
      ctx.clearRect(0, 0, width, height);
      const isLight = document.documentElement.getAttribute('data-theme') === 'light';

      for (const p of particles) {
        p.x += p.drift;
        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;

        const wave = (Math.sin(((now + p.offset) / p.period) * Math.PI * 2) + 1) * 0.5;
        const alpha = (0.14 + wave * 0.48).toFixed(2);
        if (isLight) {
          ctx.fillStyle = p.warm
            ? `rgba(160, 77, 46, ${alpha})`
            : `rgba(184, 135, 78, ${alpha})`;
        } else {
          ctx.fillStyle = p.warm
            ? `rgba(212, 165, 116, ${alpha})`
            : `rgba(244, 241, 232, ${alpha})`;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      window.requestAnimationFrame(render);
    }

    window.requestAnimationFrame(render);
  }

  // Découpe le titre h1 mot par mot avec maintien de la balise <em>
  function initSplitHeading() {
    const headings = document.querySelectorAll('.js-auth-split');
    const reduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    headings.forEach((h1) => {
      if (h1.dataset.splitReady) return;
      h1.dataset.splitReady = '1';

      const temp = document.createElement('div');
      temp.innerHTML = h1.innerHTML;
      const frag = document.createDocumentFragment();
      let wordIdx = 0;

      const appendWord = (word, isEm) => {
        const mask = document.createElement('span');
        mask.className = 'auth-word-mask';
        const inner = document.createElement('span');
        inner.className = 'auth-word';
        if (isEm) {
          const em = document.createElement('em');
          em.textContent = word;
          inner.appendChild(em);
        } else {
          inner.textContent = word;
        }
        inner.style.transitionDelay = reduced ? '0ms' : `${180 + wordIdx * 100}ms`;
        wordIdx += 1;
        mask.appendChild(inner);
        frag.appendChild(mask);
        frag.appendChild(document.createTextNode(' '));
      };

      Array.from(temp.childNodes).forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          node.textContent
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .forEach((w) => appendWord(w, false));
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          const isEm = node.tagName.toLowerCase() === 'em';
          node.textContent
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .forEach((w) => appendWord(w, isEm));
        }
      });

      h1.innerHTML = '';
      h1.appendChild(frag);

      window.requestAnimationFrame(() => {
        h1.querySelectorAll('.auth-word').forEach((w) => w.classList.add('is-visible'));
      });
    });
  }

  // Cascade d'entrée de la carte et de chaque élément interne (stagger 100ms)
  function runEntranceAnimations() {
    const card = document.getElementById('auth-card');
    const staggerItems = document.querySelectorAll('.auth-stagger');
    const reduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      if (card) card.classList.add('is-entered');
      staggerItems.forEach((el) => el.classList.add('is-visible'));
      initSplitHeading();
      return;
    }

    initSplitHeading();

    window.requestAnimationFrame(() => {
      if (card) card.classList.add('is-entered');
      staggerItems.forEach((el, index) => {
        el.style.transitionDelay = `${index * 100}ms`;
        el.classList.add('is-visible');
      });
    });
  }

  // Active le bouton œil afficher/masquer sur les champs mot de passe
  function bindPasswordToggles() {
    document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-toggle-password');
        const input = targetId ? document.getElementById(targetId) : null;
        if (!input) return;
        const willShow = input.type === 'password';
        input.type = willShow ? 'text' : 'password';
        btn.setAttribute('aria-pressed', willShow ? 'true' : 'false');
        btn.setAttribute(
          'aria-label',
          willShow ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
        );
        btn.innerHTML = willShow ? EYE_CLOSED_SVG : EYE_OPEN_SVG;
      });
    });
  }

  // Affiche ou efface une erreur sur un champ donné
  function setFieldError(inputEl, errEl, message) {
    if (inputEl) {
      inputEl.classList.toggle('error', Boolean(message));
    }
    if (errEl) {
      errEl.textContent = message || '';
      errEl.classList.toggle('is-visible', Boolean(message));
    }
  }

  // Secousse horizontale légère en cas d'erreur de validation ou de connexion
  function shakeForm(formEl) {
    if (!formEl) return;
    formEl.classList.remove('is-shaking');
    void formEl.offsetWidth;
    formEl.classList.add('is-shaking');
  }

  document.addEventListener('DOMContentLoaded', () => {
    syncThemeToggle();
    initAuthParticles();
    runEntranceAnimations();
    bindPasswordToggles();

    const themeBtn = document.getElementById('auth-theme-toggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        if (window.theme && typeof window.theme.toggle === 'function') {
          window.theme.toggle();
          syncThemeToggle();
        }
      });
    }
    document.addEventListener('theme:change', syncThemeToggle);

    const notice = window.storage ? window.storage.get('auth_notice', null) : null;
    if (notice) {
      window.storage.remove('auth_notice');
      if (window.toast) window.toast.info(notice);
    }

    // Modale mot de passe oublié
    const forgotBtn = document.getElementById('login-forgot-btn');
    const forgotClose = document.getElementById('forgot-modal-close');
    if (forgotBtn) {
      forgotBtn.addEventListener('click', () => {
        window.modal?.open('forgot-password-modal');
      });
    }
    if (forgotClose) {
      forgotClose.addEventListener('click', () => {
        window.modal?.close('forgot-password-modal');
      });
    }

    const loginForm = document.getElementById('login-form');
    if (!loginForm) return;

    const card = document.getElementById('auth-card');
    const emailInput = document.getElementById('login-email');
    const passInput = document.getElementById('login-password');
    const emailErr = document.getElementById('login-email-error');
    const passErr = document.getElementById('login-password-error');
    const submitBtn = document.getElementById('login-submit');
    const defaultSubmitHtml = submitBtn.innerHTML;

    // Nettoyage visuel de l'erreur dès la saisie
    emailInput.addEventListener('input', () => {
      if (emailInput.classList.contains('error')) {
        setFieldError(emailInput, emailErr, '');
      }
    });
    passInput.addEventListener('input', () => {
      if (passInput.classList.contains('error')) {
        setFieldError(passInput, passErr, '');
      }
    });

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      setFieldError(emailInput, emailErr, '');
      setFieldError(passInput, passErr, '');

      const email = emailInput.value.trim();
      const password = passInput.value;

      let valid = true;
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setFieldError(emailInput, emailErr, 'Veuillez saisir une adresse e-mail valide.');
        valid = false;
      }
      if (password.length < 4) {
        setFieldError(passInput, passErr, 'Mot de passe requis (4 caractères min.).');
        valid = false;
      }
      if (!valid) {
        shakeForm(loginForm);
        return;
      }

      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span class="spinner-inline" aria-hidden="true"></span><span>Chargement...</span>';

      try {
        await window.auth.login(email, password);
        submitBtn.innerHTML = '<span>✓ Connexion...</span>';
        if (card) card.classList.add('is-success');
        window.setTimeout(() => {
          window.location.href = 'dashboard.html';
        }, 400);
      } catch (err) {
        const message = err?.message || 'Identifiants incorrects.';
        setFieldError(passInput, passErr, message);
        shakeForm(loginForm);
        if (window.toast) window.toast.error(message);
        submitBtn.disabled = false;
        submitBtn.innerHTML = defaultSubmitHtml;
      }
    });
  });
})();
