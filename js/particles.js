/* ============================================================
   LabArchive — particles.js
   Sistema de partículas canvas para index.html
   - Partículas flotantes con conexiones suaves
   - Reacción al mouse (atracción suave en radio limitado)
   - Respeta prefers-reduced-motion
   - Sin dependencias externas
   ============================================================ */

(function () {
  'use strict';

  /* ── Configuración ─────────────────────────────────────── */
  const CONFIG = {
    // Número base de partículas; se reduce en pantallas pequeñas
    COUNT_DESKTOP : 72,
    COUNT_TABLET  : 44,
    COUNT_MOBILE  : 0,      // desactivado en móvil (<600px) para rendimiento

    // Radio máximo de conexión entre partículas (px)
    LINK_DISTANCE : 140,

    // Radio de influencia del mouse (px)
    MOUSE_RADIUS  : 180,

    // Fuerza de atracción hacia el mouse (0 = nada, 1 = total)
    MOUSE_STRENGTH: 0.018,

    // Velocidad base de las partículas (px/frame)
    SPEED_MIN : 0.18,
    SPEED_MAX : 0.55,

    // Tamaño de las partículas
    RADIUS_MIN: 1.2,
    RADIUS_MAX: 2.4,

    // Paleta — coincide con --indigo y --teal del CSS
    COLORS: [
      'rgba(99, 102, 241,',   // indigo
      'rgba(165, 180, 252,',  // indigo-lt
      'rgba(45,  212, 191,',  // teal
      'rgba(99,  102, 241,',  // indigo (doble peso)
    ],

    // Opacidad de las líneas de conexión
    LINK_ALPHA_MAX: 0.22,
  };

  /* ── Inicialización ────────────────────────────────────── */

  // Respetar preferencia de movimiento reducido
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) return;

  const canvas = document.getElementById('particles-canvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  let W, H, particles, rafId;
  let mouse = { x: -9999, y: -9999 };

  /* ── Determinación de cantidad según viewport ─────────── */
  function resolveCount() {
    if (W < 600)  return CONFIG.COUNT_MOBILE;
    if (W < 1024) return CONFIG.COUNT_TABLET;
    return CONFIG.COUNT_DESKTOP;
  }

  /* ── Clase Partícula ───────────────────────────────────── */
  function createParticle() {
    const color = CONFIG.COLORS[Math.floor(Math.random() * CONFIG.COLORS.length)];
    const speed = CONFIG.SPEED_MIN + Math.random() * (CONFIG.SPEED_MAX - CONFIG.SPEED_MIN);
    const angle = Math.random() * Math.PI * 2;
    return {
      x    : Math.random() * W,
      y    : Math.random() * H,
      vx   : Math.cos(angle) * speed,
      vy   : Math.sin(angle) * speed,
      r    : CONFIG.RADIUS_MIN + Math.random() * (CONFIG.RADIUS_MAX - CONFIG.RADIUS_MIN),
      alpha: 0.35 + Math.random() * 0.45,
      color,
    };
  }

  /* ── Resize ────────────────────────────────────────────── */
  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
    initParticles();
  }

  function initParticles() {
    const count = resolveCount();
    particles = Array.from({ length: count }, createParticle);
  }

  /* ── Loop de animación ─────────────────────────────────── */
  function tick() {
    rafId = requestAnimationFrame(tick);
    ctx.clearRect(0, 0, W, H);

    const len = particles.length;

    /* — Actualizar posiciones con atracción al mouse — */
    for (let i = 0; i < len; i++) {
      const p = particles[i];

      // Atracción suave hacia el mouse
      const dx = mouse.x - p.x;
      const dy = mouse.y - p.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < CONFIG.MOUSE_RADIUS && dist > 0.5) {
        p.vx += (dx / dist) * CONFIG.MOUSE_STRENGTH;
        p.vy += (dy / dist) * CONFIG.MOUSE_STRENGTH;
      }

      // Amortiguación para evitar aceleración infinita
      p.vx *= 0.992;
      p.vy *= 0.992;

      // Velocidad mínima para que siempre haya movimiento
      const spd = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      if (spd < CONFIG.SPEED_MIN) {
        p.vx = (p.vx / spd) * CONFIG.SPEED_MIN;
        p.vy = (p.vy / spd) * CONFIG.SPEED_MIN;
      }

      // Mover
      p.x += p.vx;
      p.y += p.vy;

      // Rebote suave en los bordes (wrap-around)
      if (p.x < -10)    p.x = W + 10;
      if (p.x > W + 10) p.x = -10;
      if (p.y < -10)    p.y = H + 10;
      if (p.y > H + 10) p.y = -10;
    }

    /* — Dibujar líneas de conexión — */
    for (let i = 0; i < len; i++) {
      for (let j = i + 1; j < len; j++) {
        const a  = particles[i];
        const b  = particles[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d  = Math.sqrt(dx * dx + dy * dy);

        if (d < CONFIG.LINK_DISTANCE) {
          // La opacidad decrece con la distancia
          const alpha = (1 - d / CONFIG.LINK_DISTANCE) * CONFIG.LINK_ALPHA_MAX;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = `rgba(99, 102, 241, ${alpha.toFixed(3)})`;
          ctx.lineWidth   = 0.8;
          ctx.stroke();
        }
      }
    }

    /* — Dibujar puntos — */
    for (let i = 0; i < len; i++) {
      const p = particles[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `${p.color} ${p.alpha.toFixed(2)})`;
      ctx.fill();
    }
  }

  /* ── Eventos ───────────────────────────────────────────── */
  window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });

  // Resetear posición del mouse al salir de la ventana
  window.addEventListener('mouseleave', () => {
    mouse.x = -9999;
    mouse.y = -9999;
  });

  // Táctil: actualizar coordenadas
  window.addEventListener('touchmove', e => {
    if (e.touches.length > 0) {
      mouse.x = e.touches[0].clientX;
      mouse.y = e.touches[0].clientY;
    }
  }, { passive: true });

  window.addEventListener('touchend', () => {
    mouse.x = -9999;
    mouse.y = -9999;
  }, { passive: true });

  // Debounce del resize para no llamar resize() en cada pixel
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 160);
  });

  /* ── Arranque ──────────────────────────────────────────── */
  resize();
  tick();

})();
