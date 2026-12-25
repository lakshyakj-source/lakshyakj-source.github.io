/* The Cut-outs page: the kaleidoscope, the turning rangolis, the changing colour behind the sun,
   the star trails and the slowest magazine in the world. */
(function () {
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---- Kaleidoscope: mirrors folded in a shader; opening it slides every pixel back to its place in the photo ---- */
  (function () {
    var box = document.querySelector('.turn'), cv = box.querySelector('canvas'), say = document.getElementById('say');
    var open = document.getElementById('open'), more = document.getElementById('another');
    /* k: pairs of mirrors, zoom, and the point of the photo they stand on; s: the angle they look along and how far it swings; o: how the photo sits when it is open */
    var PH = [
      { f: 'lotus', a: 'A lotus.', b: 'Too easy.', k: [8, .62, .45, .52], s: [3.1, 2.7], o: [.96, .46, .43], d: '#a3145e', i: '#ffe9c4' },
      { f: 'bridge', a: 'A bridge at night.', b: 'In its party lights.', k: [6, .66, .36, .36], s: [4.45, .55], o: [.62, .37, .27], d: '#f7e2ae', i: '#2b1108' },
      { f: 'butterfly', a: 'A butterfly.', b: 'Not a vinyl record.', k: [6, .54, .50, .565], s: [-.30, .34], o: [1, .50, .44], d: '#e0432d', i: '#fff0d2' },
      { f: 'telescope', a: 'A telescope.', b: 'From behind.', k: [6, .78, .50, .46], s: [3.4, 1.5], o: [1, .50, .47], d: '#2b2a7a', i: '#ffe9c4' },
      { f: 'cloud', a: 'One cloud.', b: 'Just the one.', k: [5, .80, .42, .62], s: [3.0, .95], o: [.92, .46, .50], d: '#f5c42c', i: '#17246b' },
      { f: 'fish', a: 'A fish.', b: 'Mid-sentence.', k: [9, .36, .615, .352], s: [2.27, .15], o: [.60, .47, .36], d: '#ef5a3c', i: '#fff0d2' }
    ];
    var gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }), U = {}, tex = [];
    function plain() { box.classList.add('plain'); }     // no WebGL: the photo stays, the buttons go
    if (!gl) { plain(); return; }
    var VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    var FS = 'precision highp float;uniform sampler2D A,B;uniform vec2 R;uniform vec4 kA,kB;uniform vec3 oA,oB;uniform float spin,dA,dB,open,iris;' +
      'vec2 fold(vec2 u){u=mod(u,2.);return mix(u,2.-u,step(1.,u));}' +
      'vec3 see(sampler2D T,vec4 k,vec3 o,float drift,vec2 p){' +
      ' float r=length(p),w=3.14159265/k.x,a=abs(mod(atan(p.y,p.x)+spin*.3,2.*w)-w);' +
      ' vec2 q=r*vec2(cos(a+drift),sin(a+drift))*k.y+k.zw;' +
      ' vec2 f=p*o.x+o.yz,e=abs(f-.5);vec3 c=texture2D(T,fold(mix(q,f,open))).rgb;' +
      ' return c*(1.-open*.6*smoothstep(.499,.503,max(e.x,e.y)));}' +
      'void main(){vec2 p=(gl_FragCoord.xy-.5*R)/min(R.x,R.y);vec3 c=see(A,kA,oA,dA,p);float r=length(p);' +
      ' if(iris>0.)c=mix(see(B,kB,oB,dB,p),c,smoothstep(iris-.014,iris,r));' +
      ' c*=1.-.30*(1.-open)*smoothstep(.40,1.05,r);gl_FragColor=vec4(c,1.);}';
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }
    function build() {
      var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
      gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      ['A', 'B', 'R', 'kA', 'kB', 'oA', 'oB', 'spin', 'dA', 'dB', 'open', 'iris'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
      gl.uniform1i(U.A, 0); gl.uniform1i(U.B, 1); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); tex = [];
      return true;
    }
    if (!build()) { plain(); return; }

    var now = 0, next = -1, spin = 0, drift = 0, speed = 0, opened = 0, goal = 0, iris = 0, seen = true, raf = 0, last = 0, ready = false;
    function load(i, done) {
      if (tex[i]) { if (tex[i].ok) done && done(); else tex[i].wait.push(done); return; }
      var t = tex[i] = { ok: false, wait: [done], t: gl.createTexture() }, im = new Image();
      im.onload = function () {
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t.t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
        [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p[0], p[1]); });
        t.ok = true; t.wait.forEach(function (f) { f && f(); }); t.wait = [];
      };
      im.src = 'assets/media/art/turn-' + PH[i].f + '.jpg';
    }
    function dress(i) { box.style.setProperty('--disc', PH[i].d); box.style.setProperty('--disc-ink', PH[i].i); }
    function size() {
      var r = box.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
      d *= Math.min(1, Math.sqrt(2.6e6 / (r.width * r.height * d * d)));
      cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); ask();
    }
    function look(i) { return PH[i].s[0] + PH[i].s[1] * Math.sin(drift); }
    function draw(t) {
      raf = 0; if (!ready) return;
      var dt = Math.min(50, t - (last || t)); last = t;
      if (!calm) { spin += dt * .00010 + speed; drift += dt * .00016 + speed * .9; }
      else { spin += speed; drift += speed * .9; }
      speed *= .93;
      var step = calm ? 1 : dt / 1300;
      if (opened !== goal) opened = goal > opened ? Math.min(1, opened + step) : Math.max(0, opened - step);
      if (next >= 0) { iris += calm ? 2 : dt / 700; if (iris > 1.4 * Math.max(cv.width, cv.height) / Math.min(cv.width, cv.height)) { now = next; next = -1; iris = 0; } }
      var e = opened * opened * (3 - 2 * opened), k = PH[now].k;
      gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(U.R, cv.width, cv.height);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[now].t); gl.uniform4f(U.kA, k[0], k[1], k[2], k[3]); gl.uniform3f(U.oA, PH[now].o[0], PH[now].o[1], PH[now].o[2]); gl.uniform1f(U.dA, look(now));
      var b = next >= 0 ? next : now, m = PH[b].k; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[b].t); gl.uniform4f(U.kB, m[0], m[1], m[2], m[3]); gl.uniform3f(U.oB, PH[b].o[0], PH[b].o[1], PH[b].o[2]); gl.uniform1f(U.dB, look(b));
      gl.uniform1f(U.spin, spin); gl.uniform1f(U.open, e); gl.uniform1f(U.iris, iris);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (seen && !document.hidden && (!calm || Math.abs(speed) > 1e-4 || opened !== goal || next >= 0)) ask();
    }
    function ask() { if (!raf) raf = requestAnimationFrame(draw); }

    var hold = null;
    cv.addEventListener('pointerdown', function (e) { hold = { x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
    cv.addEventListener('pointermove', function (e) {
      var far = Math.min(cv.clientWidth, cv.clientHeight);
      if (hold) { speed = clamp((e.clientX - hold.x + (e.clientY - hold.y) * .4) / far * .9, -.12, .12); hold = { x: e.clientX, y: e.clientY }; ask(); }
      else if (e.pointerType === 'mouse') { speed = clamp(speed + e.movementX / far * .10, -.03, .03); ask(); }
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { cv.addEventListener(n, function () { hold = null; }); });

    function tell(a, b) { say.textContent = ''; if (a) { var s = document.createElement('b'); s.textContent = a; say.appendChild(s); } say.appendChild(document.createTextNode(b)); }
    open.addEventListener('click', function () {
      goal = goal ? 0 : 1; box.classList.toggle('open', !!goal);
      open.textContent = goal ? 'Fold it again' : 'Show me the photo';
      var i = next >= 0 ? next : now;
      goal ? tell(PH[i].a, PH[i].b) : tell('', 'Drag to turn it. What is it?'); ask();
    });
    more.addEventListener('click', function () {
      var i = ((next >= 0 ? next : now) + 1) % PH.length;
      load(i, function () {
        if (next >= 0) { now = next; } next = i; iris = .001; goal = 0; box.classList.remove('open'); dress(i);
        open.textContent = 'Show me the photo'; tell('', i === 0 ? 'Back to the easy one. How many did you get?' : i === 5 ? 'Last one. Nobody gets this.' : 'And this one?');
        ask(); load((i + 1) % PH.length);
      });
    });
    load(0, function () { ready = true; box.classList.add('ready'); size(); setTimeout(function () { load(1); }, 1500); });
    new ResizeObserver(size).observe(box);
    new IntersectionObserver(function (e) { seen = e[0].isIntersecting; last = 0; if (seen) ask(); }).observe(box);
    document.addEventListener('visibilitychange', function () { last = 0; ask(); });
    // phones sometimes take the graphics memory back while the page is away
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); ready = false; cv.style.visibility = 'hidden'; });
    cv.addEventListener('webglcontextrestored', function () {
      if (!build()) { plain(); return; }
      if (next >= 0) { now = next; next = -1; iris = 0; }
      load(now, function () { ready = true; last = 0; cv.style.visibility = ''; size(); });
    });
  })();

  /* ---- Rangolis turn a little as they pass ---- */
  (function () {
    var w = [].slice.call(document.querySelectorAll('.wheels .disc')), waiting = false;
    if (calm || !w.length) return;
    function turn() {
      waiting = false;
      w.forEach(function (d, i) {
        var r = d.parentNode.getBoundingClientRect();
        if (r.bottom < -100 || r.top > innerHeight + 100) return;
        var u = (r.top + r.height / 2 - innerHeight / 2) / innerHeight;
        d.style.setProperty('--a', (u * 62 * (i % 2 ? 1 : -1)).toFixed(2) + 'deg');
      });
    }
    addEventListener('scroll', function () { if (!waiting) { waiting = true; requestAnimationFrame(turn); } }, { passive: true }); turn();
  })();

  /* ---- The room takes the colour of the picture in the middle ---- */
  (function () {
    var room = document.querySelector('.r-sun'), rail = room.querySelector('.figs'), f = [].slice.call(rail.children), out = room.querySelector('output'), at = 0, waiting = false;
    function look() {
      waiting = false; var m = rail.getBoundingClientRect(), c = m.left + m.width / 2, best = 1e9;
      f.forEach(function (b, i) { var r = b.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - c); if (d < best) { best = d; at = i; } });
      room.style.setProperty('--paper', f[at].dataset.paper); room.style.setProperty('--ink', f[at].dataset.ink || '#fff5da');
      out.textContent = 'Fig. ' + (at + 1) + ' of ' + f.length;
    }
    function go(n) { var b = f[clamp(n, 0, f.length - 1)]; rail.scrollTo({ left: b.offsetLeft - rail.offsetLeft - (rail.clientWidth - b.offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth' }); }
    rail.addEventListener('scroll', function () { if (!waiting) { waiting = true; requestAnimationFrame(look); } }, { passive: true });
    room.querySelector('.back').addEventListener('click', function () { go(at - 1); });
    room.querySelector('.fwd').addEventListener('click', function () { go(at + 1); });
    look();
  })();

  /* ---- Star trails: a long exposure around the pole ---- */
  (function () {
    var s = document.querySelector('.trails'), h = '', C = ['#fff1d6', '#ffc66b', '#ff8f6b', '#c9a4ff'], seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var i = 0; i < 130; i++) {
      var r = 14 + Math.pow(rnd(), .72) * 480, a = rnd() * 360, len = 10 + rnd() * 34;
      h += '<circle cx="500" cy="500" r="' + r.toFixed(1) + '" pathLength="360" stroke="' + C[(rnd() * 4) | 0] + '" stroke-width="' + (.5 + rnd() * 1.1).toFixed(2) + '" stroke-opacity="' + (.25 + rnd() * .6).toFixed(2) + '" stroke-dasharray="' + len.toFixed(1) + ' ' + (360 - len).toFixed(1) + '" transform="rotate(' + a.toFixed(1) + ' 500 500)"/>';
    }
    s.innerHTML = h;
  })();

  /* ---- Aaram Se: the next cover slides in over ten minutes ---- */
  (function () {
    var st = document.querySelector('.stand'), here = st.querySelector('.here'), coming = st.querySelector('.coming'), words = document.getElementById('slow');
    var TEN = 600, issue = 2, from = 0, timer = 0;
    var LAST = 4;
    function tick() {
      var s = (Date.now() - from) / 1000;
      if (s < TEN) {
        var left = Math.ceil(TEN - s), m = Math.floor(left / 60), c = left % 60;
        st.style.setProperty('--in', (97 * (1 - s / TEN)).toFixed(3) + '%');
        words.textContent = 'Issue ' + issue + ' is sliding in from the right. It gets here in ' + (m ? m + ' min ' : '') + c + ' s.';
        return;
      }
      here.src = coming.src; words.textContent = 'Issue ' + issue + ' is here. See? No rush.';
      if (issue === LAST) { clearInterval(timer); coming.remove(); return; }
      if (s > TEN + 12) { issue++; coming.src = 'assets/media/art/aaram-' + issue + '.jpg'; from = Date.now(); }
    }
    new IntersectionObserver(function (e, o) { if (!e[0].isIntersecting) return; o.disconnect(); from = Date.now(); tick(); timer = setInterval(tick, 1000); }, { threshold: .2 }).observe(st);
  })();
})();
