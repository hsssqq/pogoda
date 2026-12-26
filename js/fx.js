// Погодные эффекты поверх фото: снег, дождь, туман, звёзды. Выключаются настройкой fx.
(function () {
  'use strict';
  var W = window.W = window.W || {};
  var fx = W.fx = W.fx || {};

  var canvas = null, ctx = null, raf = 0, particles = [], mode = 'none', running = false;

  function resize() {
    if (!canvas) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
  }

  function rand(a, b) { return a + Math.random() * (b - a); }

  function seed() {
    particles = [];
    var w = window.innerWidth, h = window.innerHeight;
    var i, n;
    if (mode === 'snow') {
      n = Math.min(220, Math.round(w / 6));
      for (i = 0; i < n; i++) particles.push({ type: 'snow', x: Math.random() * w, y: Math.random() * h, r: rand(1, 3.2), s: rand(0.5, 1.8), drift: rand(-0.4, 0.4), ph: rand(0, 6.28) });
    } else if (mode === 'rain') {
      n = Math.min(180, Math.round(w / 5));
      for (i = 0; i < n; i++) particles.push({ type: 'rain', x: Math.random() * w, y: Math.random() * h, len: rand(10, 22), s: rand(9, 15) });
    } else if (mode === 'stars') {
      n = 140;
      for (i = 0; i < n; i++) particles.push({ type: 'star', x: Math.random() * w, y: Math.random() * h * 0.7, r: rand(0.6, 1.8), ph: rand(0, 6.28), sp: rand(0.5, 2) });
    } else if (mode === 'fog') {
      for (i = 0; i < 7; i++) particles.push({ type: 'fog', x: Math.random() * w, y: h * rand(0.35, 0.95), r: rand(120, 300), s: rand(0.08, 0.3), ph: rand(0, 6.28) });
    }
  }

  function drawStatic() {
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    particles.forEach(function (pt) { drawParticle(pt, 0); });
  }

  function drawParticle(pt, t) {
    var w = window.innerWidth, h = window.innerHeight;
    if (pt.type === 'snow') {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, 6.29);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fill();
    } else if (pt.type === 'rain') {
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x - pt.len * 0.18, pt.y + pt.len);
      ctx.strokeStyle = 'rgba(190,215,255,0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (pt.type === 'star') {
      var a = 0.35 + 0.6 * Math.abs(Math.sin(pt.ph + t * 0.001 * pt.sp));
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, 6.29);
      ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
      ctx.fill();
    } else if (pt.type === 'fog') {
      var g = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, pt.r);
      g.addColorStop(0, 'rgba(220,230,245,0.20)');
      g.addColorStop(1, 'rgba(220,230,245,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, 6.29);
      ctx.fill();
    }
    void w; void h;
  }

  function frame(t) {
    if (!running) return;
    var w = window.innerWidth, h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);
    particles.forEach(function (pt) {
      if (pt.type === 'snow') {
        pt.y += pt.s; pt.x += pt.drift + Math.sin(t * 0.001 + pt.ph) * 0.3;
        if (pt.y > h + 4) { pt.y = -4; pt.x = Math.random() * w; }
        if (pt.x > w + 4) pt.x = -4; if (pt.x < -4) pt.x = w + 4;
      } else if (pt.type === 'rain') {
        pt.y += pt.s; pt.x -= pt.s * 0.18;
        if (pt.y > h + 24) { pt.y = -24; pt.x = Math.random() * (w + 100); }
      } else if (pt.type === 'fog') {
        pt.x += pt.s;
        if (pt.x - pt.r > w) pt.x = -pt.r;
      }
      drawParticle(pt, t);
    });
    raf = requestAnimationFrame(frame);
  }

  fx.modeFor = function (code, isDay) {
    if (!W.settings.fx) return 'none';
    if (code === 0 || code === 1) return isDay ? 'none' : 'stars';
    if (code === 45 || code === 48) return 'fog';
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
    if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) return 'snow';
    if (code >= 95) return 'rain';
    return 'none';
  };

  fx.start = function (newMode) {
    if (!canvas) {
      canvas = W.$('#fx');
      if (!canvas) return;
      ctx = canvas.getContext('2d');
      window.addEventListener('resize', resize);
    }
    mode = newMode || 'none';
    cancelAnimationFrame(raf);
    if (mode === 'none') {
      running = false;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      return;
    }
    resize();
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      running = false;
      drawStatic();
      return;
    }
    running = true;
    raf = requestAnimationFrame(frame);
  };

  document.addEventListener('visibilitychange', function () {
    if (!canvas || mode === 'none') return;
    if (document.hidden) {
      cancelAnimationFrame(raf);
    } else if (running) {
      raf = requestAnimationFrame(frame);
    }
  });
})();
