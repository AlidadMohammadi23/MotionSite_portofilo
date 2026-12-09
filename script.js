(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  $('#y').textContent = new Date().getFullYear();

  // Missing photo fallback
  const photo = $('.photo');
  const probe = new Image();
  probe.onerror = () => photo.classList.add('noimg');
  probe.src = 'assets/cutout.png';

  const touch = matchMedia('(hover: none), (pointer: coarse)').matches;
  const scene = $('#scene');
  const shine = $('.shine');

  const look = (window.__look = { x: 0, y: 0 });
  const tiltScene = (x, y) => { // x,y in -1..1
    scene.style.transform = `rotateY(${x * -22}deg) rotateX(${y * 18}deg)`;
    shine.style.setProperty('--sx', `${50 - x * 60}%`);
    look.x = x; look.y = y;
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

// Real depth parallax: WebGL shifts pixels by a depth map (assets/depth.png)
(() => {
  const look = window.__look;
  const cv = document.getElementById('gl'), photo = cv.parentElement;
  const gl = cv.getContext('webgl', { antialias: true, alpha: true });
  if (!gl) return;
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;v.y=1.-v.y;gl_Position=vec4(p,0,1);}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision highp float;varying vec2 v;
uniform sampler2D img,dep;uniform vec2 m;uniform vec2 px;
float D(vec2 u){return texture2D(dep,u).r;}
void main(){
  float d=D(v);
  // iterative parallax: nearer pixels move more
  vec2 o=-m*0.075; vec2 u=v;
  for(int i=0;i<6;i++){u=v+o*(D(u)-0.35);}
  u=clamp(u,0.001,0.999);
  vec3 c=texture2D(img,u).rgb;
  // relief lighting from depth gradient
  vec2 g=vec2(D(u+vec2(px.x*3.,0.))-D(u-vec2(px.x*3.,0.)),D(u+vec2(0.,px.y*3.))-D(u-vec2(0.,px.y*3.)));
  float l=dot(normalize(vec3(-g*6.,1.)),normalize(vec3(-m.x*.6,m.y*.6,1.)));
  c*=0.9+0.22*l;
  float a=texture2D(img,u).a;gl_FragColor=vec4(c*a,a);}`));
  gl.linkProgram(pr); gl.useProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const load = (src, unit, name) => new Promise((ok, no) => {
    const i = new Image(); i.onload = () => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i);
      const pot = !(i.width & (i.width - 1)) && !(i.height & (i.height - 1));
      if (pot) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, pot ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(gl.getUniformLocation(pr, name), unit);
      ok(i);
    }; i.onerror = no; i.src = src;
  });
  Promise.all([load('assets/cutout.png', 0, 'img'), load('assets/depth.png', 1, 'dep')]).then(([im]) => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const fit = () => {
      const r = cv.getBoundingClientRect();
      cv.width = Math.round(r.width * dpr) || im.width; cv.height = Math.round(r.height * dpr) || im.height;
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(gl.getUniformLocation(pr, 'px'), 1 / im.width, 1 / im.height);
    };
    fit(); addEventListener('resize', fit);
    const mu = gl.getUniformLocation(pr, 'm'); let cx = 0, cy = 0;
    photo.classList.add('gl-on');
    (function draw() {
      cx += (look.x - cx) * .12; cy += (look.y - cy) * .12;
      gl.uniform2f(mu, cx, cy);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      requestAnimationFrame(draw);
    })();
  }).catch(() => {});
})();
