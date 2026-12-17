// Contrôleur des pages d'authentification (login.html & register.html)
(function () {
  function computeStrength(pwd) {
    let score = 0;
    if (pwd.length >= 6) score += 1;
    if (pwd.length >= 9) score += 1;
    if (/[A-Z]/.test(pwd) && /[0-9]/.test(pwd)) score += 1;
    if (/[^A-Za-z0-9]/.test(pwd)) score += 1;
    return score;
  }

  function syncAuthThemeIcon() {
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

  document.addEventListener('DOMContentLoaded', () => {
    syncAuthThemeIcon();

    const themeBtn = document.getElementById('auth-theme-toggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        if (window.theme && typeof window.theme.toggle === 'function') {
          window.theme.toggle();
          syncAuthThemeIcon();
        }
      });
    }
    document.addEventListener('theme:change', syncAuthThemeIcon);

    const notice = window.storage.get('auth_notice', null);
    if (notice) {
      window.storage.remove('auth_notice');
      if (window.toast) window.toast.info(notice);
    }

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

    // Formulaire Login
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
      const emailInput = document.getElementById('login-email');
      const passInput = document.getElementById('login-password');
      const emailErr = document.getElementById('login-email-error');
      const passErr = document.getElementById('login-password-error');
      const submitBtn = document.getElementById('login-submit');

      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        emailErr.textContent = '';
        passErr.textContent = '';

        const email = emailInput.value.trim();
        const password = passInput.value;

        let valid = true;
        if (!email.includes('@')) {
          emailErr.textContent = 'Adresse e-mail invalide.';
          valid = false;
        }
        if (password.length < 4) {
          passErr.textContent = 'Mot de passe requis (4 caractères min.).';
          valid = false;
        }
        if (!valid) return;

        submitBtn.disabled = true;
        const originalText = submitBtn.innerHTML;
        submitBtn.innerHTML = '<span class="spinner-inline"></span> Connexion...';

        try {
          await window.auth.login(email, password);
          window.location.href = 'dashboard.html';
        } catch (err) {
          passErr.textContent = err.message || 'Identifiants incorrects.';
          if (window.toast) window.toast.error(err.message || 'Connexion impossible, vérifiez le serveur');
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalText;
        }
      });
    }

    // Formulaire Register
    const regForm = document.getElementById('register-form');
    if (regForm) {
      const userInput = document.getElementById('reg-username');
      const emailInput = document.getElementById('reg-email');
      const passInput = document.getElementById('reg-password');
      const confirmInput = document.getElementById('reg-confirm');
      const refInput = document.getElementById('reg-referral');
      const cguInput = document.getElementById('reg-cgu');
      const meterFill = document.getElementById('password-meter-fill');
      const meterLabel = document.getElementById('password-meter-label');
      const submitBtn = document.getElementById('register-submit');

      const errs = {
        user: document.getElementById('reg-username-error'),
        email: document.getElementById('reg-email-error'),
        pass: document.getElementById('reg-password-error'),
        confirm: document.getElementById('reg-confirm-error'),
        cgu: document.getElementById('reg-cgu-error'),
      };

      passInput.addEventListener('input', () => {
        const s = computeStrength(passInput.value);
        const widths = ['0%', '25%', '50%', '75%', '100%'];
        // Dégradé sémantique rouge -> orange -> ambre -> vert
        const colors = ['transparent', '#c95642', '#d9823b', '#d4a574', '#5b9a6f'];
        const labels = ['', 'Faible', 'Moyen', 'Bon', 'Solide'];
        meterFill.style.width = widths[s];
        meterFill.style.backgroundColor = colors[s];
        meterLabel.textContent = labels[s];
      });

      confirmInput.addEventListener('input', () => {
        errs.confirm.textContent =
          confirmInput.value && confirmInput.value !== passInput.value
            ? 'Les mots de passe ne correspondent pas.'
            : '';
      });

      regForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        Object.values(errs).forEach((el) => {
          if (el) el.textContent = '';
        });

        let ok = true;
        if (userInput.value.trim().length < 2) {
          errs.user.textContent = 'Nom d’utilisateur trop court.';
          ok = false;
        }
        if (!emailInput.value.includes('@')) {
          errs.email.textContent = 'E-mail invalide.';
          ok = false;
        }
        if (passInput.value.length < 6) {
          errs.pass.textContent = 'Minimum 6 caractères requis.';
          ok = false;
        }
        if (confirmInput.value !== passInput.value) {
          errs.confirm.textContent = 'Confirmation différente du mot de passe.';
          ok = false;
        }
        if (!cguInput.checked) {
          errs.cgu.textContent = 'Veuillez accepter les conditions d’utilisation.';
          ok = false;
        }
        if (!ok) return;

        submitBtn.disabled = true;
        const originalText = submitBtn.innerHTML;
        submitBtn.innerHTML = '<span class="spinner-inline"></span> Création...';

        try {
          await window.auth.register(
            userInput.value.trim(),
            emailInput.value.trim(),
            passInput.value,
            refInput.value.trim()
          );
          window.storage.set('welcome_toast', 'Bienvenue sur KGC Weather ! +100 KGC Coins offerts.');
          window.location.href = 'dashboard.html';
        } catch (err) {
          errs.email.textContent = err.message || 'Inscription impossible.';
          if (window.toast) window.toast.error(err.message || 'Connexion impossible, vérifiez le serveur');
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalText;
        }
      });
    }
  });
})();
