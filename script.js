(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  $('#y').textContent = new Date().getFullYear();

  // Missing photo fallback
  const photo = $('.photo');
  const probe = new Image();
  probe.onerror = () => photo.classList.add('noimg');
  probe.src = 'assets/profile.jpg';

  const touch = matchMedia('(hover: none), (pointer: coarse)').matches;
  const scene = $('#scene');
  const shine = $('.shine');

  const tiltScene = (x, y) => { // x,y in -1..1
    scene.style.transform = `rotateY(${x * -22}deg) rotateX(${y * 18}deg)`;
    shine.style.setProperty('--sx', `${50 - x * 60}%`);
  };

  if (!touch) {
    addEventListener('mousemove', e => {
      tiltScene((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    });
  } else {
    const onOrient = e => {
      if (e.gamma == null) return;
      tiltScene(clamp(e.gamma / 30, -1, 1), clamp(((e.beta || 0) - 45) / 30, -1, 1));
    };
    const enable = () => addEventListener('deviceorientation', onOrient);
    const btn = $('#motionBtn');
    if (typeof DeviceOrientationEvent !== 'undefined' &&
        typeof DeviceOrientationEvent.requestPermission === 'function') {
      btn.hidden = false; // iOS needs a user gesture
      btn.onclick = async () => {
        try {
          if ((await DeviceOrientationEvent.requestPermission()) === 'granted') { enable(); btn.hidden = true; }
        } catch (_) {}
      };
    } else enable();
  }

  // 3D tilt cards
  $$('.tilt').forEach(c => {
    if (touch) return;
    c.addEventListener('mousemove', e => {
      const r = c.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      c.style.transform = `rotateY(${x * 18}deg) rotateX(${y * -18}deg) translateZ(10px)`;
    });
    c.addEventListener('mouseleave', () => (c.style.transform = ''));
  });

  // Reveal on scroll
  $$('.card').forEach(c => c.classList.add('rv'));
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: .15 });
  $$('.rv').forEach((el, i) => { el.style.transitionDelay = `${(i % 3) * 90}ms`; io.observe(el); });

  // Mail form -> opens mail client
  $('#mailForm').addEventListener('submit', e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = `${f.get('msg')}\n\nنام: ${f.get('name')}\nایمیل: ${f.get('from')}`;
    location.href = `mailto:ali.mhi2219@gmail.com?subject=${encodeURIComponent('پیام از پورتفولیو - ' + f.get('name'))}&body=${encodeURIComponent(body)}`;
  });

  // 3D particle background (canvas, perspective projected)
  const cv = $('#bg'), ctx = cv.getContext('2d');
  let W, H, pts = [], mx = 0, my = 0, gx = 0, gy = 0;
  const N = touch ? 70 : 140;
  const resize = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; };
  resize(); addEventListener('resize', resize);
  for (let i = 0; i < N; i++) pts.push({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() });
  addEventListener('mousemove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; });
  addEventListener('deviceorientation', e => { if (e.gamma != null) { mx = clamp(e.gamma / 60, -.5, .5); my = clamp(((e.beta || 0) - 45) / 60, -.5, .5); } });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  (function loop() {
    gx += (mx - gx) * .05; gy += (my - gy) * .05;
    ctx.clearRect(0, 0, W, H);
    const proj = pts.map(p => {
      if (!reduce) { p.z -= .0015; if (p.z <= 0) p.z = 1; }
      const s = 1 / (p.z + .25);
      return { x: W / 2 + (p.x - gx * 1.2) * W * .35 * s, y: H / 2 + (p.y - gy * 1.2) * H * .35 * s, r: 1.2 * s, a: 1 - p.z };
    });
    for (let i = 0; i < proj.length; i++) {
      const a = proj[i];
      ctx.fillStyle = `rgba(120,200,255,${clamp(a.a, .1, .9)})`;
      ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, 7); ctx.fill();
      for (let j = i + 1; j < proj.length; j++) {
        const b = proj[j], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < 110) { ctx.strokeStyle = `rgba(108,123,255,${.25 * (1 - d / 110)})`; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
    }
    requestAnimationFrame(loop);
  })();
})();
