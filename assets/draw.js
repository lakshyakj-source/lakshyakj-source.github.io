/* The Art page. The drawings are never changed: the script only decides when a stroke shows, how close we look, and where a piece lies. */
(() => {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
  const near = (el, fn, margin = '700px') => { const o = new IntersectionObserver(l => { if (l.some(e => e.isIntersecting)) { o.disconnect(); fn(); } }, { rootMargin: margin }); o.observe(el); };
  const seen = (el, fn, threshold = 0) => new IntersectionObserver(l => fn(l[l.length - 1].isIntersecting), { threshold }).observe(el);

  /* ---- Ink: shows a drawing stroke by stroke. A second small picture holds the moment at which each stroke appears. ---- */
  const VS = 'attribute vec2 a;varying vec2 p;void main(){p=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}';
  const FS = `precision highp float;varying vec2 p;uniform sampler2D ink,when;uniform float t,trail,from,timed,crisp;uniform vec3 fresh,eye;uniform vec4 view;uniform vec2 size,gaze;
  vec4 soft(vec2 uv){vec2 q=uv*size-.5,f=fract(q);q-=f;vec2 a=f*f,b=a*f,w0=(1.-3.*f+3.*a-b)/6.,w1=(4.-6.*a+3.*b)/6.,w3=b/6.,w2=1.-w0-w1-w3,g0=w0+w1,g1=w2+w3,h0=(q-.5+w1/g0)/size,h1=(q+1.5+w3/g1)/size;
    return g0.y*(g0.x*texture2D(ink,h0)+g1.x*texture2D(ink,vec2(h1.x,h0.y)))+g1.y*(g0.x*texture2D(ink,vec2(h0.x,h1.y))+g1.x*texture2D(ink,h1));}
  void main(){vec2 uv=p*view.zw+view.xy,e=step(vec2(0.),uv)*step(uv,vec2(1.));
    if(eye.z>0.){vec2 d=(uv-eye.xy)/vec2(.047,.027*size.x/size.y);uv-=gaze*(1.-smoothstep(.3,1.,length(d)));}
    vec3 c=crisp>.01?mix(texture2D(ink,uv,-.6).rgb,soft(uv).rgb,min(1.,crisp*2.)):texture2D(ink,uv,-.6).rgb;float b=1.-min(c.r,min(c.g,c.b)),a=clamp((b-.035)/.965,0.,1.);vec3 m=(c-(1.-b))*(b>.004?a/b:0.);
    if(crisp>.01){float s=smoothstep(.5-.5/(1.+2.4*crisp),.5+.5/(1.+2.4*crisp),a);m*=a>.004?s/a:0.;a=s;}
    float k=1.;if(timed>.5){float T=texture2D(when,uv).r;k=clamp((t-T)/.012,0.,1.);float f=(1.-clamp((t-T)/trail,0.,1.))*step(from,T);m=mix(m,fresh*a,f);}
    gl_FragColor=vec4(m,a)*k*e.x*e.y;}`;
  function ink(box, o = {}) {
    const img = $('img', box), cv = $('canvas', box), opt = { premultipliedAlpha: true, antialias: false, alpha: true };
    const gl = cv.getContext('webgl2', opt) || cv.getContext('webgl', opt);
    if (!gl) return null;
    const me = { t: 1.2, view: [0, 0, 1, 1], crisp: 0, gaze: [0, 0], ready: false }, U = {};
    let map = null, w = 0, h = 0;
    function shader(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    function tex(unit, pic, sharp) {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic);
      const mips = !sharp && gl.generateMipmap && 'drawBuffers' in gl;
      if (mips) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, sharp ? gl.NEAREST : mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, sharp ? gl.NEAREST : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    function build() {
      const pr = gl.createProgram(); gl.attachShader(pr, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
      gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      ['ink', 'when', 't', 'trail', 'from', 'timed', 'crisp', 'fresh', 'eye', 'view', 'size', 'gaze'].forEach(n => { U[n] = gl.getUniformLocation(pr, n); });
      tex(0, img); if (map) tex(1, map, true);
      gl.uniform1i(U.ink, 0); gl.uniform1i(U.when, 1); gl.uniform1f(U.timed, map ? 1 : 0); gl.uniform1f(U.trail, o.trail || .05); gl.uniform1f(U.from, o.from || 0);
      gl.uniform3fv(U.fresh, o.fresh || [0, 0, 0]); gl.uniform3fv(U.eye, o.eye ? [...o.eye, 1] : [0, 0, 0]); gl.uniform2f(U.size, img.naturalWidth, img.naturalHeight);
      return true;
    }
    me.size = () => { const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2.5); w = r.width; h = r.height; const W = Math.round(w * d), H = Math.round(h * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } return [w, h]; };
    me.draw = () => { if (!me.ready || !cv.width) return; gl.viewport(0, 0, cv.width, cv.height); gl.uniform1f(U.t, me.t); gl.uniform4fv(U.view, me.view); gl.uniform1f(U.crisp, me.crisp); gl.uniform2fv(U.gaze, me.gaze); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); me.ready = false; box.classList.remove('live'); });
    cv.addEventListener('webglcontextrestored', () => { me.ready = build(); if (me.ready) { me.draw(); box.classList.add('live'); } });
    const load = pic => pic.decode ? pic.decode().catch(() => {}) : Promise.resolve();
    img.loading = 'eager';
    if (o.when) { map = new Image(); map.src = o.when; }
    me.start = Promise.all([load(img), map && load(map)]).then(() => {
      if (!img.naturalWidth || (map && !map.naturalWidth) || !(me.ready = build())) return false;
      me.size(); me.draw(); return true;
    });
    addEventListener('resize', () => { if (me.ready) { me.size(); (o.placed || me.draw)(); } });
    return me;
  }

  /* ---- The flying bird. Five photos were taken while it was drawn; stop[n] is the last stroke in photo n. ---- */
  const bird = $('#bird'), scrub = $('#scrub'), play = $('#play'), clock = $('#clock'), frames = $$('.reel li');
  const stop = [0, .462, .602, .722, .967, 1], minutes = [0, 17 * 60 + 42, 18 * 60 + 41, 18 * 60 + 58, 20 * 60 + 16, 20 * 60 + 21], seconds = [6.4, 2.6, 2.6, 3.8, 1];
  let pos = 5, going = 0, flyer = null;
  const say = m => { const h = Math.floor(m / 60) % 12 || 12, q = String(Math.floor(m % 60)).padStart(2, '0'); return h + ':' + q + ' pm'; };
  function birdAt(x) {
    pos = clamp(x, 0, 5); const i = Math.min(4, Math.floor(pos)), f = pos - i;
    if (flyer) { flyer.t = pos >= 5 && !going ? 1.2 : mix(stop[i], stop[i + 1], f) + (pos > 4.99 ? .06 : 0); flyer.draw(); }
    const s = i ? say(mix(minutes[i], minutes[i + 1], f)) : f < 1 && pos < 1 ? 'before 5:42 pm' : say(minutes[1]);
    if (clock.textContent !== s) clock.textContent = s;
    scrub.value = pos * 200; scrub.style.setProperty('--at', pos * 20 + '%'); scrub.setAttribute('aria-valuetext', s);
    frames.forEach((li, n) => li.classList.toggle('past', pos >= n + 1 - .004));
  }
  function fly(from) {
    let last = 0; const id = ++going; play.textContent = 'Stop'; let x = from;
    requestAnimationFrame(function step(now) {
      if (id !== going) return;
      const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
      if (x < 5) x = Math.min(5, x + dt / seconds[Math.min(4, Math.floor(x))]);
      if (x >= 5) { settle(id); return; }
      birdAt(x); requestAnimationFrame(step);
    });
  }
  function settle(id) {
    let k = 0, last = 0; birdAt(5);
    requestAnimationFrame(function step(now) { if (id !== going) return; k += last ? Math.min(.05, (now - last) / 1000) : 0; last = now; flyer.t = 1 + k * .35; flyer.draw(); if (k < .6) requestAnimationFrame(step); else hold(); });
  }
  function hold() { going = 0; play.textContent = pos >= 4.99 ? 'Draw it again' : 'Go on'; }
  if (bird) {
    flyer = ink(bird, { when: 'assets/media/draw/bird-time.png', fresh: [1, .29, .15], trail: .05 });
    if (!flyer) { $('.reel').classList.add('still'); $('.reel .line').hidden = true; scrub.hidden = true; frames.forEach(li => { li.classList.add('past'); $('button', li).disabled = true; }); }
    else {
      if (!calm) { flyer.t = 0; birdAt(0); }
      flyer.start.then(ok => { if (!ok) { flyer = null; birdAt(5); return; } bird.classList.add('live'); if (calm) birdAt(5); else fly(0); });
      scrub.addEventListener('input', () => { going = 0; birdAt(scrub.value / 200); hold(); });
      play.addEventListener('click', () => { if (going) { going = 0; hold(); } else fly(pos >= 4.99 ? 0 : pos); });
      $$('[data-stop]').forEach(b => b.addEventListener('click', () => { going = 0; birdAt(+b.dataset.stop); hold(); }));
    }
  }

  /* ---- Scenes that hold still while the page scrolls: p goes from 0 to 1 ---- */
  const scenes = [];
  const pin = (el, fn) => { const s = { el, fn, p: -1 }; scenes.push(s); return s; };
  let asked = false;
  const look = () => { asked = false; for (const s of scenes) { const r = s.el.getBoundingClientRect(), v = innerHeight; if (r.bottom < -v || r.top > 2 * v) continue; const p = clamp(-r.top / Math.max(1, r.height - v)); if (p !== s.p || s.again) { s.p = p; s.fn(p); } } };
  const ask = () => { if (!asked) { asked = true; requestAnimationFrame(look); } };
  addEventListener('scroll', ask, { passive: true }); addEventListener('resize', () => { scenes.forEach(s => { s.p = -1; }); ask(); });

  /* ---- The eagle: the picture starts at the eye, and the pupil follows whoever is there ---- */
  const eagle = $('.eagle'), eyeBox = $('#eye');
  if (eagle) near(eagle, () => {
    const E = [.4525, .4075], R = 1567 / 2178, g = [0, 0], want = [0, 0]; let on = false, p = 0, w = 0, h = 0, at = [0, 0], quiet = 0, loop = 0;
    const e = calm ? null : ink(eyeBox, { eye: E, placed: () => { place(); } });
    if (!e) { eagle.classList.add('static'); return; }
    function place() {
      [w, h] = e.size(); const wide = w > 900, W1 = wide ? Math.min(w * .7, h * 1.24) : w * 1.04;
      const end = wide ? [w - W1 * 1.0 - w * .015 + W1 * E[0], h * .5 + (E[1] - .5) * W1 * R] : [w * .98 + (E[0] - .955) * W1, h * .40 + (E[1] - .5) * W1 * R];
      const W0 = Math.max(w / .19, h * .62 / .19), q = ease(clamp((p - .06) / .72)), W = Math.exp(mix(Math.log(W0), Math.log(W1), q)), k = clamp((W0 - W) / (W0 - W1));
      at = [mix(w / 2, end[0], k), mix(h * .47, end[1], k)];
      e.view = [E[0] - at[0] / W, E[1] - at[1] / (W * R), w / W, h / (W * R)]; e.crisp = clamp((W / 2178 * Math.min(devicePixelRatio || 1, 2.5) - .9) / 2.2); e.draw();
    }
    function tick(now) {
      if (!on) { loop = 0; return; }
      if (now - quiet > 2600) { quiet = now - 900 - Math.random() * 1200; const a = Math.random() * 6.28, r = Math.random() < .35 ? 0 : .35 + Math.random() * .65; want[0] = Math.cos(a) * r; want[1] = Math.sin(a) * r * .7; }
      const nx = mix(g[0], want[0], .16), ny = mix(g[1], want[1], .16);
      if (Math.abs(nx - g[0]) + Math.abs(ny - g[1]) > .0008) { g[0] = nx; g[1] = ny; e.gaze = [g[0] * .0125, g[1] * .0085 / R * .72]; e.draw(); }
      loop = requestAnimationFrame(tick);
    }
    const watch = ev => { if (!on) return; const r = eyeBox.getBoundingClientRect(), x = ev.clientX - r.left - at[0], y = ev.clientY - r.top - at[1], d = Math.hypot(x, y) || 1, k = Math.min(1, d / (Math.min(w, h) * .3)); want[0] = x / d * k; want[1] = y / d * k; quiet = performance.now() + 3200; };
    e.start.then(ok => {
      if (!ok) { eagle.classList.add('static'); return; }
      eyeBox.classList.add('live'); pin(eagle, v => { p = v; eagle.style.setProperty('--p', v.toFixed(4)); place(); }); place(); look();
      seen(eagle, v => { on = v; if (v && !loop) loop = requestAnimationFrame(tick); });
      addEventListener('pointermove', watch, { passive: true }); addEventListener('pointerdown', watch, { passive: true });
    });
  });

  /* ---- The tree: branches first, then the leaves, green for a moment before they are blue ink ---- */
  const tree = $('.tree'), wood = $('#wood'), grow = $('#grow'), cord = $('#cord');
  if (tree) {
    let t = 1.2, to = 1.2, last = 0, id = 0, tr = null;
    const run = (goal, speed) => { const me = ++id; to = goal; last = 0; grow.textContent = goal < 1 ? 'Bring spring' : 'Winter again'; requestAnimationFrame(function step(now) { if (me !== id) return; const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now; const d = to - t; t = Math.abs(d) <= dt * speed ? to : t + Math.sign(d) * dt * speed; tr.t = t; tr.draw(); if (t !== to) requestAnimationFrame(step); }); };
    near(tree, () => {
      tr = ink(wood, { when: 'assets/media/draw/tree-time.png', fresh: [.36, .72, .1], from: .521, trail: .13 });
      if (!tr) { grow.hidden = true; return; }
      if (!calm) { t = 0; tr.t = 0; }
      tr.start.then(ok => {
        if (!ok) { grow.hidden = true; return; }
        wood.classList.add('live'); if (calm) return;
        const o = new IntersectionObserver(l => { if (l[0].isIntersecting) { o.disconnect(); run(1.2, .125); } }, { threshold: .35 }); o.observe(wood);
      });
    });
    grow.addEventListener('click', () => { if (!tr) return; const winter = to > 1; if (calm) { t = to = winter ? .52 : 1.2; tr.t = t; tr.draw(); grow.textContent = winter ? 'Bring spring' : 'Winter again'; } else run(winter ? .52 : 1.2, winter ? .34 : .1); });
    let y0 = null, far = 0;
    const flip = () => { const on = tree.classList.toggle('warm'); cord.setAttribute('aria-pressed', String(on)); };
    const let_go = () => { if (y0 === null) return; y0 = null; cord.classList.remove('held'); cord.style.setProperty('--pull', '0px'); };
    cord.addEventListener('pointerdown', e => { y0 = e.clientY; far = 0; cord.setPointerCapture(e.pointerId); cord.classList.add('held'); });
    cord.addEventListener('pointermove', e => { if (y0 === null) return; far = Math.max(far, e.clientY - y0); cord.style.setProperty('--pull', clamp((e.clientY - y0) * .7, 0, 46) + 'px'); });
    cord.addEventListener('pointerup', let_go); cord.addEventListener('pointercancel', let_go);
    cord.addEventListener('click', () => { flip(); if (far < 10 && !calm) { cord.style.setProperty('--pull', '22px'); setTimeout(() => cord.style.setProperty('--pull', '0px'), 130); } far = 0; });
  }

  /* ---- The rose: under the lens it is 6:42 pm ---- */
  const dew = $('#dew'), lens = $('#lens'), found = $('#found');
  if (dew) {
    const D = [[.441, .332], [.522, .424], [.512, .468], [.56, .508]], got = new Set(); let x = .62, y = .26;
    const count = ['Four drops to find', 'One drop. Three to go', 'Two drops. Two to go', 'Three drops. One to go', 'All four. They were gone by 11:08.'];
    function put(nx, ny) {
      x = clamp(nx, .02, .98); y = clamp(ny, .02, .98); dew.style.setProperty('--x', x * 100 + '%'); dew.style.setProperty('--y', y * 100 + '%');
      const w = dew.clientWidth, h = dew.clientHeight, r = lens.offsetWidth / 2;
      D.forEach((d, i) => { if (!got.has(i) && Math.hypot((d[0] - x) * w, (d[1] - y) * h) < r * .62) { got.add(i); dew.style.setProperty('--m' + (i + 1), `radial-gradient(circle ${w * .034}px at ${d[0] * 100}% ${d[1] * 100}%,#000 70%,transparent)`); found.textContent = count[got.size]; } });
    }
    const go = e => { const r = dew.getBoundingClientRect(); put((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
    dew.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || lens.hasPointerCapture(e.pointerId)) go(e); });
    dew.addEventListener('click', e => { if (e.detail) go(e); });
    lens.addEventListener('pointerdown', e => lens.setPointerCapture(e.pointerId));
    lens.addEventListener('keydown', e => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (k) { e.preventDefault(); put(x + k[0] * .03, y + k[1] * .025); } });
  }

  /* ---- The lion's pencil lines ---- */
  const jaw = $('#jaw');
  if (jaw) jaw.addEventListener('click', () => { const on = $('.lion').classList.toggle('plans'); jaw.setAttribute('aria-pressed', String(on)); jaw.textContent = on ? 'Hide the pencil lines' : 'Show the pencil lines'; });

  /* ---- The crayon sheet slides past behind the letters ---- */
  const wax = $('.wax');
  if (wax && !calm) { const s = pin(wax, () => { const r = wax.getBoundingClientRect(); wax.style.setProperty('--slide', clamp((innerHeight - r.top) / (innerHeight + r.height)) * 100 + '%'); }); s.again = true; }

  /* ---- The painted bird: fourteen pieces on the floor, then one bird ---- */
  const kit = $('.kit'), toy = $('#toy');
  const P = [ // name, label, left, top, width, height (percent of the painting), where it lies: [column, row] wide, [column, row] on a phone
    ['sun', 'sun', 6.045, 4.682, 28.875, 24.455], ['crest', 'crest', 72.283, 0.045, 20.193, 12.409], ['head', 'head, eye included', 37.17, 8.682, 47.46, 16.545],
    ['tuft', 'collar, left', 60.322, 20.818, 8.424, 11.864], ['ruff', 'collar, right', 69.582, 20.818, 16.077, 15], ['neck', 'spine', 22.894, 18.727, 50.868, 51.909],
    ['wing1', 'wing, upper', 21.35, 27.818, 42.122, 27.455], ['wing2', 'wing, lower', 26.174, 34.545, 44.309, 27.227], ['feet', 'pair of feet', 1.029, 38.136, 21.158, 18.864],
    ['egg', 'egg, do not shake', 32.154, 53.091, 27.781, 18.227], ['dots', 'set of buttons', 57.363, 60.091, 7.138, 10.273], ['plume1', 'cape', 47.717, 46.773, 50.161, 46.591],
    ['plume2', 'fringe', 53.376, 73.591, 13.698, 16.455], ['tail', 'tail', 2.186, 69.045, 42.122, 30.455]];
  if (kit) near(kit, () => {
    if (calm) { kit.classList.add('static'); return; }
    const pinned = $('.pin', kit), sign = new Image(); let floor = [];
    P.push(['sign', '', 1.222, 70.773, 5.531, 12.636]);
    const els = P.map(([n, l, x, y, w, h], i) => {
      const s = document.createElement('span'); s.className = 'part'; s.style.cssText = `left:${x}%;top:${y}%;width:${w}%;height:${h}%`;
      const im = new Image(); im.alt = ''; im.src = `assets/media/draw/bird-parts/${n}.webp`; s.append(im); toy.append(s);
      let tag = null; if (l) { tag = document.createElement('p'); tag.className = 'tag'; tag.setAttribute('aria-hidden', 'true'); tag.textContent = '1 × ' + l; pinned.append(tag); }
      return { s, im, tag, x, y, w, h, i, tilt: [-14, 9, -6, 18, -20, 38, 22, -24, 12, -10, 16, -34, 14, 20][i] || 0 };
    });
    function lay() {
      const v = pinned.getBoundingClientRect(), b = { w: toy.offsetWidth, h: toy.offsetHeight, x: toy.offsetLeft - toy.offsetWidth / 2, y: 0 }, narrow = v.width <= 900;
      b.y = narrow ? toy.offsetTop : toy.offsetTop - toy.offsetHeight / 2;
      const head = $('header', kit).getBoundingClientRect().bottom - v.top + 16, area = narrow ? { x: 14, y: head, w: v.width - 28, h: v.height - head - 14, c: 3, r: 5 } : { x: v.width * .31, y: 84, w: v.width * .67, h: v.height - 100, c: 5, r: 3 };
      const cw = area.w / area.c, ch = area.h / area.r;
      floor = els.map(e => {
        if (!e.tag) return null; const c = e.i % area.c, r = Math.floor(e.i / area.c), last = r === area.r - 1 ? (area.c * area.r - 14) / 2 : 0;
        const w = e.w / 100 * b.w, h = e.h / 100 * b.h, a = e.tilt * Math.PI / 180, bw = Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a)), bh = Math.abs(h * Math.cos(a)) + Math.abs(w * Math.sin(a));
        const k = Math.min(1.15, (cw - 18) / bw, (ch - 44) / bh), cx = area.x + (c + last + .5) * cw, cy = area.y + r * ch + (ch - 26) / 2;
        e.tag.style.transform = `translate(${cx}px,${area.y + (r + 1) * ch - 30}px) translateX(-50%)`;
        return { dx: cx - (b.x + (e.x + e.w / 2) / 100 * b.w), dy: cy - (b.y + (e.y + e.h / 2) / 100 * b.h), k };
      });
    }
    function put(p) {
      const q = clamp((p - .16) / .62);
      els.forEach((e, n) => {
        if (!e.tag) { e.s.style.opacity = clamp((q - .9) * 10); return; }
        const s = 1 - ease(clamp((q * 1.9 - n / 14 * .9))), f = floor[n], up = Math.sin(s * Math.PI) * -26;
        e.s.style.transform = `translate(${f.dx * s}px,${f.dy * s + up}px) rotate(${e.tilt * s}deg) scale(${mix(1, f.k, s)})`; e.tag.style.opacity = clamp(1 - (1 - s) * 9);
      });
      $('.how', kit).style.opacity = clamp(1 - q * 3); $('.done', kit).style.opacity = clamp((q - .93) * 14);
    }
    Promise.all(els.map(e => e.im.decode ? e.im.decode().catch(() => {}) : 0)).then(() => {
      toy.classList.add('cut'); lay(); let p = 0; const s = pin(kit, v => { p = v; put(v); }); addEventListener('resize', () => { lay(); put(p); }); look(); if (s.p < 0) put(0);
    });
  });

  /* ---- The bookmarks swing from their threads ---- */
  $$('.mark').forEach((m, i) => {
    if (calm) return; let a = 0, v = 0, on = false, last = 0, y = scrollY;
    const push = f => { v += f; if (!on && show) { on = true; last = 0; requestAnimationFrame(step); } }; let show = false;
    function step(now) { const dt = last ? Math.min(.04, (now - last) / 1000) : 0; last = now; v += (-a * (22 + i * 3) - v * .55) * dt; a += v * dt; m.style.setProperty('--a', a.toFixed(3) + 'deg'); if (show && Math.abs(a) + Math.abs(v) > .03) requestAnimationFrame(step); else on = false; }
    seen(m, s => { const was = show; show = s; if (s && !was) push(i ? -22 : 26); });
    m.addEventListener('pointerenter', e => push((e.movementX || (i ? -4 : 4)) > 0 ? 24 : -24));
    addEventListener('scroll', () => { const d = scrollY - y; y = scrollY; if (show) push(clamp(d * .12, -7, 7) * (i ? 1 : -1)); }, { passive: true });
  });

  /* ---- The old notebook: a pile of pages ---- */
  const pile = $('#pile'), nextPage = $('#next-page'), closer = $('#closer');
  if (pile) {
    const pages = $$('.page', pile), n = pages.length; let top = 0, busy = false;
    const deal = () => pages.forEach((p, i) => { const d = (i - top + n) % n; p.style.zIndex = n - d; p.style.setProperty('--r', (i === top ? (i ? -1.2 : 0) : ((i * 37) % 11 - 5) * .9) + 'deg'); p.inert = d > 0; });
    const tell = () => { const cover = !top; closer.hidden = cover; nextPage.textContent = cover ? 'Open it' : top === n - 1 ? 'Close it' : 'Next page'; if (!cover) count(pages[top]); };
    function turn() {
      if (busy) return; busy = true; const p = pages[top], left = top % 2 === 0; p.style.setProperty('--fx', left ? '-118%' : '118%'); p.style.setProperty('--fr', left ? '-20deg' : '20deg'); p.classList.add('off');
      top = (top + 1) % n; pages.forEach((q, i) => { if (q !== p) q.inert = i !== top; });
      setTimeout(() => { const s = p.style.transition; p.style.transition = 'none'; deal(); p.classList.remove('off'); void p.offsetWidth; p.style.transition = s; busy = false; }, calm ? 0 : 430);
      pages[top].style.setProperty('--r', (top ? -1.2 : 0) + 'deg'); tell();
    }
    deal(); tell();
    pile.addEventListener('click', e => { if (e.target.closest('[data-src]')) { e.stopPropagation(); turn(); } else if (e.target.closest('.page')) turn(); });
    nextPage.addEventListener('click', turn);
    closer.addEventListener('click', () => { const im = $('img', pages[top]); if (im) open(im); });
    let sx = null; pile.addEventListener('pointerdown', e => { sx = e.clientX; }); pile.addEventListener('pointerup', e => { if (sx !== null && Math.abs(e.clientX - sx) > 40) { turn(); } sx = null; });
    // the pile answers a tap by turning the page, so the large view opens through this
    function open(im) { const b = document.createElement('button'); b.hidden = true; Object.assign(b.dataset, im.dataset, { alt: im.alt }); document.body.append(b); b.click(); b.remove(); }
  }

  /* ---- Lunch: the chick shouts until the seed arrives, and three seconds later it shouts again. Points are in 1500ths of the drawing's width. ---- */
  const lunch = $('#lunch'), pair = $('#pair');
  if (pair) {
    const chick = $('.chick', pair), parent = $('.parent', pair), seed = $('.seed', pair), air = $('.noise', pair), feed = $('#feed'), fed = $('#fed'), say = $('.say', fed), hold = $('#carry');
    const NECK = [715, 268], BEAK = [885, 249], MOUTH = [1150, 303], unit = () => pair.clientWidth / 1500;
    const LANES = [ // three points on the way out of the beak, how large the shout gets, how it leans, how much of the way it stays solid
      [[950, 110], [700, -90], [-220, 90], 340, -12, .95], [[1000, 340], [930, 440], [860, 690], 170, 9, .7], [[980, 70], [880, -110], [380, -60], 240, -4, .75],
      [[900, 240], [380, 180], [-260, 330], 380, -6, .95], [[1045, 180], [1000, 40], [960, -120], 190, 6, .7], [[930, 60], [520, -30], [-240, 220], 400, -14, .95]];
    const shouts = LANES.concat(LANES, LANES.slice(0, 2)).map(() => { const s = document.createElement('span'); s.textContent = 'चीं'; air.append(s); return s; });
    let loud = .4, on = false, n = 0, clock = 0, back = 0, carried = null, ready = true, given = 0;
    const bez = (a, b, c, d, k) => { const m = 1 - k; return m * m * m * a + 3 * m * m * k * b + 3 * m * k * k * c + k * k * k * d; };
    function path(s, lane, size) {
      const u = unit(), [a, b, c, , lean, solid] = LANES[lane], f = [];
      for (let i = 0; i <= 14; i++) {
        const k = i / 14, e = 1 - (1 - k) * (1 - k * .35), x = bez(1112, a[0], b[0], c[0], e) * u, y = bez(282, a[1], b[1], c[1], e) * u;
        f.push({ transform: `translate(${x}px,${y}px) rotate(${lean * (1.6 - e)}deg) scale(${.09 + .91 * e}) translate(-50%,-50%)`, opacity: k < .07 ? 0 : k > solid ? (1 - k) / (1 - solid) : 1, offset: k });
      }
      s.style.fontSize = size * u + 'px'; return f;
    }
    const still = el => el.getAnimations().forEach(a => a.cancel());
    function shout() {
      clearTimeout(clock); if (!on || calm) return;
      const i = n++ % shouts.length, lane = (n - 1) % LANES.length, s = shouts[i]; loud = Math.min(1, loud + .055); still(s);
      s.animate(path(s, lane, LANES[lane][3] * mix(.5, 1, loud)), { duration: mix(3300, 2900, loud), easing: 'linear' });
      chick.animate([{ transform: 'none' }, { transform: `rotate(${-3 - 4 * loud}deg) scale(${1 + .03 * loud})`, offset: .3 }, { transform: 'rotate(1.5deg)', offset: .7 }, { transform: 'none' }], { duration: 300, easing: 'ease-out' });
      if (loud > .8 && ready && !carried && n % 3 === 0) parent.animate([{ transform: 'none' }, { transform: 'rotate(-2.4deg)', offset: .3 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
      clock = setTimeout(shout, mix(620, 270, loud));
    }
    // silence: whatever is still in the air falls down
    function hush() {
      clearTimeout(clock); loud = .22;
      if (calm) { air.style.visibility = 'hidden'; clock = setTimeout(() => { air.style.visibility = ''; }, 3000); return; }
      shouts.forEach((s, i) => {
        if (!s.getAnimations().length) return; const c = getComputedStyle(s), m = c.transform, o = c.opacity; still(s);
        s.animate([{ transform: m, opacity: o }, { transform: `translateY(${pair.clientHeight * .8}px) ${m} rotate(${(i % 2 ? 1 : -1) * (24 + i * 5)}deg)`, opacity: 0 }], { duration: 620 + i * 25, easing: 'cubic-bezier(.5,0,.9,.5)' });
      });
      clock = setTimeout(shout, 3000);
    }
    const SAY = ['', 'Silence. It lasts about three seconds.', 'Two. It says it hasn’t eaten all day.', 'Three. Still open.', 'Four. Where does it go?', 'Five. It is a very small bird.', 'Six. The big one hasn’t had any.'];
    function eat() {
      ready = false; carried = null; lunch.classList.remove('held'); face(null); still(seed); seed.style.translate = 'none'; seed.style.opacity = 0; hush();
      if (!calm) chick.animate([{ transform: 'none' }, { transform: 'rotate(11deg) scale(1.02,1.05)', offset: .35 }, { transform: 'rotate(-3deg)', offset: .75 }, { transform: 'none' }], { duration: 620, easing: 'ease-in-out' });
      const f = $$('.fan i', fed); f.slice(0, ++given).forEach(i => i.classList.add('on'));
      if (given < 7) { fed.classList.add('on'); say.textContent = SAY[given]; }
      else if (given === 7) {
        f.forEach((i, k) => { i.style.setProperty('--fly', (k * 17 - 80) + 'px'); i.style.transitionDelay = .45 + k * .07 + 's'; }); say.textContent = '';
        setTimeout(() => { fed.classList.add('done'); say.innerHTML = '<b lang="hi">खिलाने वाले गिनते नहीं।</b>The ones who feed you never count.'; }, calm ? 0 : 520);
      }
      clearTimeout(back); back = setTimeout(() => { ready = true; seed.style.opacity = 1; if (!calm) seed.animate([{ scale: 0 }, { scale: 1.35, offset: .6 }, { scale: 1 }], { duration: 320 }); }, 850);
    }
    // the parent bows, flicks its head up and lets go
    const nod = t => t < 190 ? 10 * ease(t / 190) : t < 330 ? mix(10, -14, ease((t - 190) / 140)) : mix(-14, 0, ease(clamp((t - 330) / 430)));
    const held = t => { const r = nod(t) * Math.PI / 180, x = BEAK[0] - NECK[0], y = BEAK[1] - NECK[1]; return [NECK[0] + x * Math.cos(r) - y * Math.sin(r), NECK[1] + x * Math.sin(r) + y * Math.cos(r)]; };
    function toss() {
      if (!ready || carried) return; ready = false; if (calm) { eat(); return; }
      const u = unit(), GO = 285, AIR = 440, END = 90, from = held(GO), f = [], p = [];
      for (let t = 0; t <= GO + AIR + END; t += 15) {
        const k = clamp((t - GO) / AIR), d = clamp((t - GO - AIR) / END), [x, y] = t < GO ? held(t) : [mix(from[0], MOUTH[0] - 26, k) + 26 * d, mix(from[1], MOUTH[1] - 14, k) - 560 * k * (1 - k) + 14 * d];
        f.push({ transform: `translate(${(x - BEAK[0]) * u}px,${(y - BEAK[1]) * u}px) rotate(${k * 400}deg) scale(${1 + 2 * k * (1 - k) - .8 * d})` });
      }
      for (let t = 0; t <= 760; t += 20) p.push({ transform: `rotate(${nod(t)}deg)` });
      still(parent); parent.animate(p, { duration: 760 }); setTimeout(() => { chick.style.rotate = '7deg'; }, GO);
      seed.animate(f, { duration: GO + AIR + END, fill: 'forwards' }).finished.then(eat, () => {});
    }
    // the open beak follows the pointer, or the seed
    function face(p) { let a = 0; if (p) { a = Math.atan2(p[1] - 330, p[0] - 1180) * 180 / Math.PI + 158; a = clamp((a + 540) % 360 - 180, -60, 60) * .15; } chick.style.rotate = a.toFixed(1) + 'deg'; }
    const spot = e => { const r = pair.getBoundingClientRect(), u = r.width / 1500; return [(e.clientX - r.left) / u, (e.clientY - r.top) / u]; };
    lunch.addEventListener('pointermove', e => {
      if (carried) { const p = carried = spot(e), u = unit(); seed.style.translate = `${(p[0] - BEAK[0]) * u}px ${(p[1] - BEAK[1]) * u}px`; face(p); if (Math.hypot(p[0] - 1125, p[1] - 295) < 62) eat(); }
      else if (e.pointerType === 'mouse' && ready && !calm) face(spot(e));
    });
    lunch.addEventListener('pointerleave', () => { if (!carried) face(null); });
    hold.addEventListener('pointerdown', e => { if (!ready || e.button) return; carried = spot(e); hold.setPointerCapture(e.pointerId); lunch.classList.add('held'); });
    const drop = () => { if (!carried) return; carried = null; lunch.classList.remove('held'); face(null); const t = seed.style.translate; seed.style.translate = 'none'; if (t && t !== 'none' && !calm) seed.animate([{ translate: t }, { translate: '0 0' }], { duration: 320, easing: 'cubic-bezier(.3,1.4,.5,1)' }); };
    hold.addEventListener('pointerup', drop); hold.addEventListener('pointercancel', drop);
    let downX = 0; pair.addEventListener('pointerdown', e => { downX = e.clientX; }); pair.addEventListener('click', e => { if (Math.abs(e.clientX - downX) < 8) toss(); });
    feed.addEventListener('click', toss);
    if (calm) [[0, 7], [1, 6], [2, 7], [4, 7], [5, 11]].forEach(([l, i]) => { const s = shouts[l]; s.style.transform = path(s, l, LANES[l][3] * .8)[i].transform; s.style.opacity = 1; });
    seen(lunch, v => { if (v === on) return; on = v; clearTimeout(clock); if (v) clock = setTimeout(shout, 250); else shouts.forEach(still); }, .12);
  }

  /* ---- The tally: every drawing is counted once, when it is first seen ---- */
  const counted = new Set(), box = document.createElement('aside'); box.className = 'tally'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '<div><span>Birds</span><svg></svg></div><div><span>Not birds</span><svg></svg></div>'; document.body.append(box);
  const NS = 'http://www.w3.org/2000/svg', rand = s => { const v = Math.sin(s * 91.7) * 4375.5; return v - Math.floor(v) - .5; };
  function marks(svg, total) {
    const five = Math.ceil(total / 5), W = five * 62 - 14; svg.setAttribute('viewBox', `0 0 ${W} 44`); svg.innerHTML = '';
    for (let i = 0; i < total; i++) { const g = Math.floor(i / 5) * 62, k = i % 5, p = document.createElementNS(NS, 'path'), a = rand(i + 1) * 3, b = rand(i + 9) * 3; p.setAttribute('pathLength', 1); p.setAttribute('d', k < 4 ? `M${g + 6 + k * 11 + a} ${3 + b}L${g + 5 + k * 11 + b} ${41 + a}` : `M${g - 3 + a} ${33 + b}L${g + 47 + b} ${10 + a}`); svg.append(p); }
    return $$('path', svg);
  }
  const [birds, others] = $$('svg', box).map((s, i) => marks(s, i ? 8 : 10)); let nb = 0, no = 0, gone = 0, inHero = true, atEnd = false;
  function count(el) { if (!el.dataset.tally || counted.has(el)) return; counted.add(el); const l = el.dataset.tally === 'bird' ? birds[nb++] : others[no++]; if (!l) return; if (inHero || atEnd) { l.classList.add('on'); return; } box.classList.add('up'); clearTimeout(gone); setTimeout(() => l.classList.add('on'), 320); gone = setTimeout(() => box.classList.remove('up'), 2900); }
  const watchAll = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { watchAll.unobserve(e.target); count(e.target); } }), { rootMargin: '-45% 0px -45% 0px' });
  $$('[data-tally]').filter(el => !el.closest('.pile')).forEach(el => watchAll.observe(el));
  const hero = $('.fly'), sum = $('#count');
  if (hero && sum) {
    seen(hero, v => { inHero = v; });
    new IntersectionObserver(l => { const e = l[l.length - 1]; atEnd = e.isIntersecting || e.boundingClientRect.top < 0; if (atEnd) box.classList.remove('up'); }, { rootMargin: '0px 0px -10% 0px' }).observe(sum);
    const final = $$('[data-marks]', sum).map(s => marks(s, +s.dataset.marks));
    const o = new IntersectionObserver(l => { if (l[0].isIntersecting) { o.disconnect(); final.forEach((set, k) => set.forEach((p, i) => setTimeout(() => p.classList.add('on'), calm ? 0 : 160 * i + k * 1700))); } }, { threshold: .4 }); o.observe($('dl', sum));
  }
  ask();
})();
