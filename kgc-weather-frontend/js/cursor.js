// Curseur éditorial personnalisé (desktop uniquement)
(function () {
  document.addEventListener('DOMContentLoaded', () => {
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!fine || reduced) return;

    document.body.classList.add('custom-cursor');

    const dot = document.createElement('div');
    dot.className = 'cursor-dot';
    const ring = document.createElement('div');
    ring.className = 'cursor-ring';
    document.body.appendChild(dot);
    document.body.appendChild(ring);

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;

    document.addEventListener('mousemove', (e) => {
      targetX = e.clientX;
      targetY = e.clientY;
      dot.style.left = `${targetX}px`;
      dot.style.top = `${targetY}px`;

      const overInteractive = Boolean(e.target.closest('a, button, input, select, textarea, [role="button"]'));
      ring.classList.toggle('hover', overInteractive);
    });

    function loop() {
      currentX += (targetX - currentX) * 0.15;
      currentY += (targetY - currentY) * 0.15;
      ring.style.left = `${currentX}px`;
      ring.style.top = `${currentY}px`;
      window.requestAnimationFrame(loop);
    }

    window.requestAnimationFrame(loop);
  });
})();
