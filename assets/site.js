(function () {
  var root = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- Theme ---- */
  var toggle = document.getElementById('themeToggle');
  var meta = document.querySelector('meta[name="theme-color"]');
  function applyTheme(t, persist) {
    root.setAttribute('data-theme', t);
    meta.setAttribute('content', t === 'dark' ? '#0b0a1a' : '#fbf7f1');
    toggle.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    toggle.setAttribute('aria-pressed', String(t === 'dark'));
    if (persist) { try { localStorage.setItem('lj-theme', t); } catch (e) {} }
  }
  applyTheme(root.getAttribute('data-theme') || 'light', false);
  toggle.addEventListener('click', function () {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    if (!document.startViewTransition || reduce) {
      root.classList.add('theme-anim');
      applyTheme(next, true);
      setTimeout(function () { root.classList.remove('theme-anim'); }, 650);
      return;
    }
    var r = toggle.getBoundingClientRect();
    var x = r.left + r.width / 2, y = r.top + r.height / 2;
    var end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    var vt = document.startViewTransition(function () { applyTheme(next, true); });
    vt.ready.then(function () {
      root.animate({ clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + end + 'px at ' + x + 'px ' + y + 'px)'] },
        { duration: 700, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' });
    }).catch(function () {});
  });
  var mq = window.matchMedia('(prefers-color-scheme: dark)');
  if (mq.addEventListener) mq.addEventListener('change', function (e) {
    var saved = null; try { saved = localStorage.getItem('lj-theme'); } catch (_) {}
    if (!saved) applyTheme(e.matches ? 'dark' : 'light', false);
  });

  /* ---- Scroll: progress bar and nav border ---- */
  var nav = document.getElementById('nav');
  var bar = document.querySelector('.progress');
  function onScroll() {
    var h = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = 'scaleX(' + (h > 0 ? Math.min(scrollY / h, 1) : 0) + ')';
    nav.classList.toggle('scrolled', scrollY > 8);
  }
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---- Reveal on scroll ---- */
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.reveal').forEach(function (el) { io.observe(el); });

  /* ---- Count-up numbers ---- */
  function fmt(v, dec) { return v.toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec }); }
  var counters = document.querySelectorAll('[data-count]');
  if (!reduce) counters.forEach(function (el) { el.textContent = fmt(0, +(el.dataset.dec || 0)); });
  var cio = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      cio.unobserve(e.target);
      var el = e.target, end = parseFloat(el.dataset.count), dec = +(el.dataset.dec || 0);
      if (reduce) { el.textContent = fmt(end, dec); return; }
      var t0 = performance.now(), dur = 1500;
      (function tick(now) {
        var p = Math.min((now - t0) / dur, 1);
        el.textContent = fmt(end * (1 - Math.pow(1 - p, 3)), dec);
        if (p < 1) requestAnimationFrame(tick);
      })(t0);
    });
  }, { threshold: 0.5 });
  counters.forEach(function (c) { cio.observe(c); });

  /* ---- Card spotlight ---- */
  document.querySelectorAll('.spot').forEach(function (card) {
    card.addEventListener('pointermove', function (e) {
      var r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });

  /* ---- Stars for the dark theme ---- */
  var sky = document.querySelector('.stars');
  if (sky) {
    var frag = document.createDocumentFragment();
    for (var i = 0; i < 90; i++) {
      var s = document.createElement('i');
      var size = Math.random() < 0.85 ? 1.5 : 2.5;
      s.style.cssText = 'left:' + (Math.random() * 100).toFixed(2) + '%;top:' + (Math.random() * 100).toFixed(2) + '%;width:' + size + 'px;height:' + size + 'px;animation-delay:' + (Math.random() * 4).toFixed(2) + 's;animation-duration:' + (3 + Math.random() * 3).toFixed(2) + 's';
      frag.appendChild(s);
    }
    sky.appendChild(frag);
  }

  /* ---- Copy buttons ---- */
  var toast = document.getElementById('toast'), tt;
  function showToast(msg) {
    toast.textContent = msg; toast.classList.add('show');
    clearTimeout(tt); tt = setTimeout(function () { toast.classList.remove('show'); }, 1800);
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove(); return ok;
  }
  document.querySelectorAll('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var text = b.getAttribute('data-copy'), msg = b.getAttribute('data-copy-msg') || 'Copied';
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(function () { showToast(msg); }, function () { showToast(fallbackCopy(text) ? msg : 'Could not copy'); });
      } else {
        showToast(fallbackCopy(text) ? msg : 'Could not copy');
      }
    });
  });

  /* ---- Large view: every picture with data-src opens; the arrows stay inside its own set ---- */
  var lb = document.getElementById('lightbox');
  if (!lb) return;
  var set = [], idx = 0, pic = lb.querySelector('img'), words = lb.querySelector('figcaption');
  function show(n) {
    idx = (n + set.length) % set.length;
    pic.src = set[idx].dataset.src; pic.alt = set[idx].dataset.alt || set[idx].dataset.caption || '';
    words.textContent = (set[idx].dataset.caption || '') + (set.length > 1 ? '  ·  ' + (idx + 1) + ' of ' + set.length : '');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-src]');
    if (!b) return;
    var home = b.closest('[data-set]') || document;
    set = Array.prototype.slice.call(home.querySelectorAll('[data-src]')); show(Math.max(0, set.indexOf(b))); lb.showModal();
  });
  lb.querySelector('.lb-close').addEventListener('click', function () { lb.close(); });
  lb.querySelector('.lb-prev').addEventListener('click', function () { show(idx - 1); });
  lb.querySelector('.lb-next').addEventListener('click', function () { show(idx + 1); });
  lb.addEventListener('click', function (e) { if (e.target === lb) lb.close(); });
  lb.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') show(idx + 1); if (e.key === 'ArrowLeft') show(idx - 1); });
  lb.addEventListener('close', function () { pic.removeAttribute('src'); });
})();
