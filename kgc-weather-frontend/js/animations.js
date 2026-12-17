// Animations éditoriales réutilisables
(function () {
  function initReveal() {
    const els = document.querySelectorAll('.reveal');
    if (!els.length) return;

    if (!('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 }
    );

    els.forEach((el) => observer.observe(el));
  }

  function initSplitText(selector) {
    const elements = document.querySelectorAll(selector);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    elements.forEach((el) => {
      if (el.dataset.splitDone) return;
      el.dataset.splitDone = '1';

      const originalHtml = el.innerHTML;
      // Découpage propre des nœuds texte en préservant <em>
      const temp = document.createElement('div');
      temp.innerHTML = originalHtml;

      const frag = document.createDocumentFragment();
      let wordIndex = 0;

      const wrapWord = (wordText, isEm) => {
        const mask = document.createElement('span');
        mask.className = 'word-mask';
        const span = document.createElement('span');
        span.className = 'word';
        if (isEm) {
          const em = document.createElement('em');
          em.textContent = wordText;
          span.appendChild(em);
        } else {
          span.textContent = wordText;
        }
        span.style.transitionDelay = reduced ? '0ms' : `${wordIndex * 150}ms`;
        wordIndex += 1;
        mask.appendChild(span);
        frag.appendChild(mask);
        frag.appendChild(document.createTextNode(' '));
      };

      Array.from(temp.childNodes).forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          node.textContent
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .forEach((w) => wrapWord(w, false));
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          const isEm = node.tagName.toLowerCase() === 'em';
          node.textContent
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .forEach((w) => wrapWord(w, isEm));
        }
      });

      el.innerHTML = '';
      el.appendChild(frag);

      window.requestAnimationFrame(() => {
        el.querySelectorAll('.word').forEach((w) => w.classList.add('is-visible'));
      });
    });
  }

  function scrambleText(element, finalText, duration = 800) {
    if (!element) return;
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const start = performance.now();

    function frame(now) {
      const progress = Math.min(1, (now - start) / duration);
      const revealed = Math.floor(progress * finalText.length);
      let out = '';
      for (let i = 0; i < finalText.length; i += 1) {
        if (finalText[i] === ' ') out += ' ';
        else if (i < revealed) out += finalText[i];
        else out += chars[Math.floor(Math.random() * chars.length)];
      }
      element.textContent = out;
      if (progress < 1) window.requestAnimationFrame(frame);
      else element.textContent = finalText;
    }

    window.requestAnimationFrame(frame);
  }

  function animateCounter(element, target, duration = 800, suffix = '') {
    if (!element || !Number.isFinite(Number(target))) return;
    const endVal = Number(target);
    const startTime = performance.now();

    function step(now) {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      element.textContent = `${Math.round(endVal * eased)}${suffix}`;
      if (progress < 1) window.requestAnimationFrame(step);
      else element.textContent = `${endVal}${suffix}`;
    }

    window.requestAnimationFrame(step);
  }

  window.animations = { initReveal, initSplitText, scrambleText, animateCounter };
  document.addEventListener('DOMContentLoaded', () => initReveal());
})();
