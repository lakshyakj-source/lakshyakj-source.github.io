/* The optical table on the home page. A beam leaves the full stop after the name,
   a cube splits it into three colours, two mirrors fold two of them, and each colour
   lands on a door. The mirrors can be turned, and find their way back by themselves. */
(function () {
  var hero = document.querySelector('.bench'), cv = document.getElementById('beams');
  if (!hero || !cv || !cv.getContext) return;
  var cx = cv.getContext('2d'), root = document.documentElement;
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var dot = document.getElementById('source'), gap = hero.querySelector('.gap'), cube = hero.querySelector('.cube');
  var doors = [].slice.call(hero.querySelectorAll('.door')), mirrors = [].slice.call(hero.querySelectorAll('.mirror'));
  var note = document.getElementById('bench-note'), caption = note.textContent;
  var INK = { light: [[106, 61, 240], [255, 140, 16], [227, 38, 111]], dark: [[149, 121, 255], [255, 178, 66], [255, 79, 147]] };
  var SPEED = 0.62;                              // how fast the light crosses the table, px per ms
  var H, D, S, C, M, wide, dpr, t0 = 0, seen = true, raf = 0;
  var turn = [0, 0], aim = [0, 0], held = [false, false], back = [0, 0];
  var want = [1, 1, 1], glow = [1, 1, 1], hits = [0, 1, 2], dust = [];

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function at(el) {
    var r = el.getBoundingClientRect();
    return { l: r.left - H.left, t: r.top - H.top, r: r.right - H.left, b: r.bottom - H.top, x: (r.left + r.right) / 2 - H.left, y: (r.top + r.bottom) / 2 - H.top };
  }
  function put(el, p) { el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; }

  function measure() {
    H = hero.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(H.width * dpr); cv.height = Math.round(H.height * dpr);
    wide = window.matchMedia('(min-width: 921px)').matches;
    D = doors.map(at); S = at(dot); var g = at(gap);
    C = wide ? { x: g.x, y: clamp(S.y, D[1].t + 16, D[1].b - 16) } : { x: clamp(S.x, D[1].l + 14, D[1].r - 14), y: g.y };
    M = wide ? [{ x: C.x, y: D[0].y }, { x: C.x, y: D[2].y }] : [{ x: D[0].x, y: C.y }, { x: D[2].x, y: C.y }];
    put(cube, C); put(mirrors[0], M[0]); put(mirrors[1], M[1]);
    hero.classList.add('on');
  }

  /* where a ray from p towards d first meets a box, or null */
  function enter(p, d, b) {
    var a = -1e9, z = 1e9;
    [[p.x, d.x, b.l, b.r], [p.y, d.y, b.t, b.b]].forEach(function (k) {
      if (Math.abs(k[1]) < 1e-6) { if (k[0] < k[2] || k[0] > k[3]) a = 2e9; return; }
      var u = (k[2] - k[0]) / k[1], v = (k[3] - k[0]) / k[1];
      a = Math.max(a, Math.min(u, v)); z = Math.min(z, Math.max(u, v));
    });
    return a > 0 && a <= z ? a : null;
  }
  /* a mirror turned by t sends the light off by twice t */
  function bounce(i) {
    var a = (wide ? 0 : Math.PI / 2) + 2 * turn[i] * Math.PI / 180, d = { x: Math.cos(a), y: Math.sin(a) }, p = M[i], far = 1e9, door = -1;
    D.forEach(function (b, k) { var t = enter(p, d, b); if (t !== null && t < far) { far = t; door = k; } });
    if (door < 0) far = Math.min(d.x > 0 ? (H.width - p.x) / d.x : d.x < 0 ? -p.x / d.x : 1e9, d.y > 0 ? (H.height - p.y) / d.y : d.y < 0 ? -p.y / d.y : 1e9);
    return { x: p.x + d.x * far, y: p.y + d.y * far, door: door };
  }
  function paths() {
    var a = bounce(0), b = bounce(1);
    hits = [a.door, 1, b.door];
    return [[C, M[0], a], [C, wide ? { x: D[1].l, y: C.y } : { x: C.x, y: D[1].t }], [C, M[1], b]];
  }
  function length(p) { for (var i = 1, n = 0; i < p.length; i++) n += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y); return n; }
  function upTo(p, reach) {
    var q = [p[0]];
    for (var i = 1; i < p.length && reach > 0; i++) {
      var dx = p[i].x - p[i - 1].x, dy = p[i].y - p[i - 1].y, n = Math.hypot(dx, dy) || 1, u = Math.min(1, reach / n);
      q.push({ x: p[i - 1].x + dx * u, y: p[i - 1].y + dy * u }); reach -= n;
    }
    return q;
  }
  function line(q, c, w, a, off) {
    var dx = q[1].x - q[0].x, dy = q[1].y - q[0].y, n = Math.hypot(dx, dy) || 1, ox = -dy / n * (off || 0), oy = dx / n * (off || 0);
    cx.beginPath(); cx.moveTo(q[0].x + ox, q[0].y + oy);
    for (var i = 1; i < q.length; i++) cx.lineTo(q[i].x + ox, q[i].y + oy);
    cx.lineWidth = w; cx.strokeStyle = 'rgba(' + c + ',' + a + ')'; cx.stroke();
  }
  function spot(p, r, c, a) {
    var g = cx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, 'rgba(' + c + ',' + a + ')'); g.addColorStop(.35, 'rgba(' + c + ',' + a * .38 + ')'); g.addColorStop(1, 'rgba(' + c + ',0)');
    cx.fillStyle = g; cx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  }

  function draw(now) {
    raf = 0;
    if (!D) return;
    var dark = root.getAttribute('data-theme') === 'dark', ink = INK[dark ? 'dark' : 'light'];
    var reach = calm ? 1e9 : (now - t0) * SPEED, into = [S, C], first = length(into), out = paths();
    mirrors.forEach(function (m, i) { m.firstElementChild.lastElementChild.setAttribute('transform', 'rotate(' + ((i ? (wide ? 225 : 45) : -45) + turn[i]) + ' 26 26)'); });
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, H.width, H.height);
    cx.globalCompositeOperation = dark ? 'lighter' : 'source-over'; cx.lineCap = 'butt'; cx.lineJoin = 'round';

    // all three colours, still together
    var q = upTo(into, reach), near = clamp(reach / 260, 0, 1);
    if (reach > 0) spot(S, dark ? 58 : 46, dark ? '255,236,214' : ink[1], (dark ? .75 : .55) * near);
    if (q.length > 1) {
      line(q, dark ? '190,170,255' : '150,110,230', 20, dark ? .10 : .07);
      ink.forEach(function (c, i) { line(q, c, dark ? 9 : 8, dark ? .13 : .10, (i - 1) * 3); line(q, c, dark ? 4.4 : 2.7, .95, (i - 1) * (dark ? 1.7 : 2.7)); });
      if (dark) line(q, '255,255,255', 1.6, .8);
    }
    // and after the cube, each on its own
    var lit = [false, false, false];
    out.forEach(function (p, i) {
      glow[i] += (want[i] - glow[i]) * (calm ? 1 : .12);
      var left = reach - first, k = glow[i], c = ink[i], all = length(p);
      if (left <= 0) return;
      var r = upTo(p, left); if (r.length < 2) return;
      line(r, c, 30, .045 * k); line(r, c, 15, .10 * k); line(r, c, 7, .22 * k); line(r, c, 2.8, Math.min(1, .95 * k));
      if (dark) line(r, '255,255,255', .9, .55 * k);
      if (left >= all) { spot(p[p.length - 1], 78, c, .62 * k); if (hits[i] >= 0) lit[hits[i]] = true; }
      if (!calm) {
        cx.setLineDash([3, 27]); cx.lineDashOffset = -now * .055; line(r, '255,255,255', 2.4, .85 * k); cx.setLineDash([]);
        // dust, seen only where the light is
        dust.forEach(function (m) {
          if (m.on !== i) return;
          var u = ((m.u + now * m.v) % 1 + 1) % 1, h = upTo(p, u * all), e = h[h.length - 1], f = h[Math.max(0, h.length - 2)], dx = e.x - f.x, dy = e.y - f.y, n = Math.hypot(dx, dy) || 1, o = m.o + Math.sin(now * .0006 + m.u * 40) * 3;
          if (u * all > left) return;
          cx.fillStyle = 'rgba(' + (dark ? '255,255,255' : c) + ',' + (.75 * Math.exp(-o * o / 60) * k).toFixed(3) + ')';
          cx.beginPath(); cx.arc(e.x - dy / n * o, e.y + dx / n * o, m.r, 0, 7); cx.fill();
        });
      }
    });
    if (reach > first) { spot(C, 92, ink[1], .16); }
    doors.forEach(function (d, i) { d.classList.toggle('lit', lit[i]); });
    follow(now);
    if (!calm && seen && !document.hidden) ask();
  }
  function ask() { if (!raf) raf = requestAnimationFrame(draw); }

  /* ---- turning the mirrors ---- */
  var lost = false, told = 0;
  function say(t) { if (note.textContent !== t) note.textContent = t; }
  function follow(now) {
    [0, 1].forEach(function (i) {
      if (held[i]) return;
      var home = back[i] && now >= back[i], d;
      if (home) aim[i] = 0;
      d = aim[i] - turn[i];
      if (!d) { if (home) back[i] = 0; return; }
      turn[i] = calm || Math.abs(d) < .05 ? aim[i] : turn[i] + d * (home ? .06 : .22);
      if (calm) ask();
    });
    var astray = hits[0] !== 0 || hits[2] !== 2;
    if (astray) {
      lost = true; told = now + 3200;
      say(hits[0] < 0 || hits[2] < 0 ? 'You lost the light. Finding it again is most of my job.' : 'Right light, wrong door.');
    } else if (lost) { lost = false; say('Found it.'); }
    else if (told && now > told) { told = 0; say(caption); }
  }
  function angle(e, p) { return Math.atan2(e.clientY - H0().top - p.y, e.clientX - H0().left - p.x) * 180 / Math.PI; }
  function H0() { return hero.getBoundingClientRect(); }
  mirrors.forEach(function (m, i) {
    var a0 = 0, was = 0, moved = false;
    m.addEventListener('pointerdown', function (e) {
      e.preventDefault(); m.setPointerCapture(e.pointerId);
      a0 = angle(e, M[i]); was = turn[i]; held[i] = true; moved = false;
    });
    m.addEventListener('pointermove', function (e) {
      if (!held[i]) return;
      var d = (angle(e, M[i]) - a0 + 540) % 360 - 180;
      if (Math.abs(d) > 2) moved = true;
      if (moved) { turn[i] = aim[i] = clamp(was + d, -40, 40); ask(); }
    });
    function later() { back[i] = performance.now() + 3600; ask(); if (calm) setTimeout(ask, 3700); }
    // a tap turns the mirror just far enough to miss its door, whatever the screen
    function nudge() {
      var way = aim[i] > 0 ? -1 : 1, here = turn[i], a = 12;
      do { a += 2; turn[i] = way * a; } while (a < 40 && bounce(i).door === i * 2);
      turn[i] = here; aim[i] = way * Math.min(40, a + 4);
    }
    function let_go() { if (!held[i]) return; held[i] = false; if (!moved) nudge(); else if (Math.abs(turn[i]) < 1.5) aim[i] = 0; later(); }
    m.addEventListener('pointerup', let_go); m.addEventListener('pointercancel', let_go);
    m.addEventListener('keydown', function (e) {
      var s = { ArrowLeft: -3, ArrowUp: -3, ArrowRight: 3, ArrowDown: 3 }[e.key];
      if (e.key === 'Enter' || e.key === ' ') nudge(); else if (s) aim[i] = clamp(aim[i] + s, -40, 40); else return;
      e.preventDefault(); later();
    });
  });
  doors.forEach(function (d, i) {
    function up() { want = [.35, .35, .35]; want[i] = 1.5; ask(); }
    function down() { want = [1, 1, 1]; ask(); }
    d.addEventListener('pointerenter', up); d.addEventListener('pointerleave', down); d.addEventListener('focus', up); d.addEventListener('blur', down);
  });

  for (var i = 0; i < 54; i++) dust.push({ on: i % 3, u: Math.random(), v: (Math.random() - .4) * .00004, o: (Math.random() - .5) * 22, r: .5 + Math.random() * .8 });

  function start() {
    measure(); t0 = performance.now() + 200;
    new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen) ask(); }).observe(hero);
    document.addEventListener('visibilitychange', ask);
    new ResizeObserver(function () { measure(); ask(); }).observe(hero);
    new MutationObserver(ask).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    ask();
  }
  // the beam starts at the full stop, so wait for the letters, but not for long
  var fonts = document.fonts && document.fonts.load ? document.fonts.load('700 100px Fraunces') : null, begun = false;
  function begin() { if (!begun) { begun = true; start(); } }
  if (fonts) { fonts.then(begin, begin); setTimeout(begin, 900); } else begin();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (begun) { measure(); ask(); } });
})();
