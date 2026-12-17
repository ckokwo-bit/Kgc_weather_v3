// Contrôleur du trailer cinématique (10s · 5 slides via requestAnimationFrame + Web Audio API)
(function () {
  const TIMELINE = [
    { index: 0, startTime: 0 },
    { index: 1, startTime: 2000 },
    { index: 2, startTime: 4000 },
    { index: 3, startTime: 6000 },
    { index: 4, startTime: 8000 },
  ];
  const TOTAL_DURATION = 10000;
  const BREATHING_GAP_MS = 150;

  // Synthétiseur audio minimaliste (nappe de quintes, whoosh de transition, boom logo)
  function createTrailerAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return {
        unlock: () => {},
        playWhoosh: () => {},
        playLogoBoom: () => {},
        fadeOut: () => {},
      };
    }

    let ctx = null;
    let masterGain = null;
    let ambientStarted = false;

    function ensureContext() {
      if (ctx) {
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        return ctx;
      }
      try {
        ctx = new AudioCtx();
        masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.05, ctx.currentTime);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(800, ctx.currentTime);
        filter.Q.setValueAtTime(0.7, ctx.currentTime);

        filter.connect(masterGain);
        masterGain.connect(ctx.destination);

        // 3 oscillateurs sinus en quinte (110 Hz / 165 Hz / 220 Hz)
        if (!ambientStarted) {
          ambientStarted = true;
          const freqs = [110, 165, 220];
          freqs.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const oscGain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, ctx.currentTime);
            oscGain.gain.setValueAtTime(idx === 1 ? 0.28 : 0.36, ctx.currentTime);
            osc.connect(oscGain);
            oscGain.connect(filter);
            osc.start();
          });
        }
      } catch {
        return null;
      }
      return ctx;
    }

    function playWhoosh() {
      if (!ctx || ctx.state !== 'running' || !masterGain) return;
      try {
        const now = ctx.currentTime;
        const duration = 0.28;
        const bufferSize = Math.floor(ctx.sampleRate * duration);
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i += 1) {
          data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
        }

        const noise = ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(240, now);
        filter.frequency.exponentialRampToValueAtTime(680, now + duration);
        filter.Q.setValueAtTime(1.2, now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.45, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(masterGain);
        noise.start(now);
        noise.stop(now + duration);
      } catch {
        // Ignorer si audio bloqué
      }
    }

    function playLogoBoom() {
      if (!ctx || ctx.state !== 'running' || !masterGain) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(88, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.65);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.85, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.75);
      } catch {
        // Ignorer si audio bloqué
      }
    }

    function fadeOut(ms = 300) {
      if (!ctx || !masterGain) return;
      try {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
        masterGain.gain.exponentialRampToValueAtTime(0.0001, now + ms / 1000);
        window.setTimeout(() => {
          if (ctx && ctx.state !== 'closed') {
            ctx.close().catch(() => {});
          }
        }, ms + 60);
      } catch {
        // Ignorer
      }
    }

    return {
      unlock: ensureContext,
      playWhoosh,
      playLogoBoom,
      fadeOut,
    };
  }

  function markTrailerSeen() {
    if (window.storage && typeof window.storage.setCookie === 'function') {
      window.storage.setCookie('kgc_visited', 'true', 365);
    } else {
      try {
        document.cookie = 'kgc_visited=true; max-age=31536000; path=/; SameSite=Lax';
      } catch {
        // Ignorer
      }
    }
    try {
      window.localStorage.setItem('kgc_trailer_seen', '1');
    } catch {
      if (window.storage) window.storage.set('kgc_trailer_seen', '1');
    }
  }

  function finishAndRedirect(targetUrl = 'index.html?from=trailer', fast = false, audio = null) {
    // Le cookie kgc_visited est posé avant toute redirection
    markTrailerSeen();
    const fadeMs = fast ? 300 : 600;
    if (audio && typeof audio.fadeOut === 'function') {
      audio.fadeOut(fadeMs);
    }
    const stage = document.querySelector('.trailer-stage');
    if (stage) {
      stage.classList.add(fast ? 'is-fading-out--fast' : 'is-fading-out');
      window.setTimeout(() => {
        window.location.href = targetUrl;
      }, fadeMs);
    } else {
      window.location.href = targetUrl;
    }
  }

  function startSlideRain(canvas) {
    if (!canvas) return () => {};
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => {};

    let active = true;
    const width = (canvas.width = window.innerWidth);
    const height = (canvas.height = window.innerHeight);
    const angle = (15 * Math.PI) / 180;
    const drops = Array.from({ length: 140 }, () => {
      const speed = 10 + Math.random() * 6;
      return {
        x: Math.random() * (width + 160),
        y: Math.random() * height,
        len: 16 + Math.random() * 12,
        vx: -Math.sin(angle) * speed,
        vy: Math.cos(angle) * speed,
      };
    });

    function frame() {
      if (!active) return;
      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = 'rgba(180, 200, 220, 0.42)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const d of drops) {
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - Math.sin(angle) * d.len, d.y + Math.cos(angle) * d.len);
        d.x += d.vx;
        d.y += d.vy;
        if (d.y > height) {
          d.y = -25;
          d.x = Math.random() * (width + 160);
        }
      }
      ctx.stroke();
      window.requestAnimationFrame(frame);
    }

    window.requestAnimationFrame(frame);
    return () => {
      active = false;
      ctx.clearRect(0, 0, width, height);
    };
  }

  document.addEventListener('DOMContentLoaded', () => {
    const slides = Array.from(document.querySelectorAll('.trailer-slide'));
    const progressBar = document.getElementById('trailer-progress-bar');
    const skipBtn = document.getElementById('trailer-skip');
    const rainCanvas = document.getElementById('trailer-rain-canvas');
    const audio = createTrailerAudio();

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let currentIndex = -1;
    let stopRain = null;
    let finished = false;
    let redirected = false;
    let breathingTimerId = 0;

    // Initialisation propre du contexte Web Audio dès le premier geste utilisateur
    function handleFirstGesture() {
      audio.unlock();
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    }
    window.addEventListener('pointerdown', handleFirstGesture, { once: true, passive: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true });

    function applySlideEffects(idx) {
      if (idx === 0 && window.animations) {
        window.animations.initSplitText('.js-trailer-split');
        window.setTimeout(() => {
          window.animations.initSplitText('.js-trailer-split-sub');
        }, 120);
      }

      if (idx === 2) {
        if (window.animations) {
          window.animations.scrambleText(document.getElementById('trailer-scramble-main'), 'Une intelligence', 750);
          window.animations.scrambleText(document.getElementById('trailer-scramble-sub'), 'qui vous conseille', 900);
        }
        stopRain = startSlideRain(rainCanvas);
      } else if (stopRain) {
        stopRain();
        stopRain = null;
      }

      if (idx === TIMELINE.length - 1) {
        audio.playLogoBoom();
        markTrailerSeen();
      }
    }

    function activateSlide(idx) {
      if (idx === currentIndex) return;
      const prevIdx = currentIndex;
      currentIndex = idx;

      if (breathingTimerId) {
        window.clearTimeout(breathingTimerId);
        breathingTimerId = 0;
      }

      if (prevIdx >= 0) {
        audio.playWhoosh();
        slides.forEach((slide, i) => {
          slide.classList.toggle('is-exiting', i === prevIdx);
          if (i !== idx && i !== prevIdx) slide.classList.remove('is-active');
        });
        // Respiration de 150ms avant l'entrée du nouveau slide
        slides[prevIdx].classList.remove('is-active');
        breathingTimerId = window.setTimeout(() => {
          if (currentIndex !== idx) return;
          slides.forEach((slide, i) => {
            slide.classList.toggle('is-active', i === idx);
            if (i !== idx) slide.classList.remove('is-exiting');
          });
          applySlideEffects(idx);
        }, BREATHING_GAP_MS);
      } else {
        slides.forEach((slide, i) => {
          slide.classList.toggle('is-active', i === idx);
          slide.classList.remove('is-exiting');
        });
        applySlideEffects(idx);
      }
    }

    if (skipBtn) {
      skipBtn.addEventListener('click', () => {
        if (redirected) return;
        redirected = true;
        finishAndRedirect('index.html?from=trailer', true, audio);
      });
    }

    document.querySelectorAll('[data-trailer-cta]').forEach((el) => {
      el.addEventListener('click', () => markTrailerSeen());
    });

    if (reduced) {
      activateSlide(TIMELINE.length - 1);
      if (progressBar) progressBar.style.width = '100%';
      window.setTimeout(() => {
        if (!redirected) {
          redirected = true;
          finishAndRedirect('index.html?from=trailer', false, audio);
        }
      }, 1500);
      return;
    }

    const startTime = performance.now();
    function tick(now) {
      if (redirected) return;
      const elapsed = now - startTime;
      const progress = Math.min(100, (elapsed / TOTAL_DURATION) * 100);
      if (progressBar) progressBar.style.width = `${progress}%`;

      let targetSlide = 0;
      for (const item of TIMELINE) {
        if (elapsed >= item.startTime) targetSlide = item.index;
      }
      activateSlide(targetSlide);

      if (elapsed < TOTAL_DURATION) {
        window.requestAnimationFrame(tick);
      } else if (!finished) {
        finished = true;
        if (progressBar) progressBar.style.width = '100%';
        markTrailerSeen();
        window.setTimeout(() => {
          if (!redirected) {
            redirected = true;
            finishAndRedirect('index.html?from=trailer', false, audio);
          }
        }, 800);
      }
    }

    window.requestAnimationFrame(tick);
  });
})();
