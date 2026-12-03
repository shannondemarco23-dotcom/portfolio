/* Motion layer for the portfolio. No dependencies. */
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  /* ---------- Generated dot grids ---------- */
  $$('.dot-grid').forEach(function (g) {
    var total = +g.dataset.dots, on = +g.dataset.on, step = +(g.dataset.step || 14);
    var html = '';
    for (var i = 0; i < total; i++) {
      html += '<i' + (i < on ? ' class="on"' : '') + ' style="--dd:' + Math.round(i * step) + 'ms"></i>';
    }
    g.innerHTML = html;
  });

  /* ---------- Count-up numbers ---------- */
  function countUp(el) {
    if (el.dataset.done) return;
    el.dataset.done = '1';
    var to = parseFloat(el.dataset.count);
    var from = parseFloat(el.dataset.from || 0);
    var dec = +(el.dataset.decimals || 0);
    var fmt = function (v) { return v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }); };
    /* numbers appear at their final value; only the playbook diagram counts */
    if (reduce || !el.classList.contains('collapse-num')) { el.textContent = fmt(to); return; }
    var dur = +(el.dataset.dur || 1400), t0 = null;
    function tick(t) {
      if (!t0) t0 = t;
      var p = Math.min(1, (t - t0) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  /* ---------- Staggered scroll reveal ---------- */
  $$('[data-stagger]').forEach(function (group) {
    var gap = +(group.dataset.stagger || 90);
    $$('[data-reveal]', group).forEach(function (el, i) { el.style.setProperty('--d', i * gap + 'ms'); });
  });

  function show(el) {
    el.classList.add('in');
    var delay = parseFloat(getComputedStyle(el).getPropertyValue('--d')) || 0;
    setTimeout(function () { $$('[data-count]', el).forEach(countUp); if (el.dataset.count) countUp(el); }, delay);
    /* hand hover transitions back once the entrance is over */
    setTimeout(function () { el.removeAttribute('data-reveal'); el.style.removeProperty('--d'); }, delay + 1300);
  }

  var reveals = $$('[data-reveal]');
  if (reduce || !('IntersectionObserver' in window)) {
    reveals.forEach(show);
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { show(en.target); io.unobserve(en.target); }
      });
    }, { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
    reveals.forEach(function (el) { io.observe(el); });
  }

  /* ---------- Looping clips: play only while on screen ---------- */
  var loops = $$('video[data-loop]');
  if (!reduce && 'IntersectionObserver' in window) {
    var vio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var v = en.target;
        if (en.isIntersecting) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
        else v.pause();
      });
    }, { threshold: 0.25 });
    loops.forEach(function (v) { vio.observe(v); });
  }

  /* ---------- Hover-play video ---------- */
  $$('.hover-video').forEach(function (box) {
    var v = box.querySelector('video'), bar = box.querySelector('.hv-progress');
    function start() { box.classList.add('playing'); var p = v.play(); if (p && p.catch) p.catch(function () {}); }
    function stop() { box.classList.remove('playing'); v.pause(); }
    box.addEventListener('mouseenter', start);
    box.addEventListener('mouseleave', stop);
    box.addEventListener('focus', start);
    box.addEventListener('blur', stop);
    box.addEventListener('click', function () { if (v.paused) start(); else stop(); });
    v.addEventListener('timeupdate', function () { if (bar && v.duration) bar.style.width = (v.currentTime / v.duration * 100) + '%'; });
  });

  /* ---------- Playbook collapse diagram ---------- */
  $$('.collapse').forEach(function (box) {
    var grid = box.querySelector('.task-grid'), num = box.querySelector('.collapse-num');
    var cols = 20, rows = 10, total = cols * rows, lit = {};
    /* fixed scatter so the same ~50 tasks read as completed on every load */
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    var count = 0;
    while (count < 50) { var k = Math.floor(rnd() * total); if (!lit[k]) { lit[k] = 1; count++; } }
    var html = '';
    for (var i = 0; i < total; i++) {
      var c = i % cols, r = Math.floor(i / cols);
      var tx = ((cols - 1) / 2 - c) * 118, ty = ((rows - 1) / 2 - r) * 118;
      var dist = Math.abs((cols - 1) / 2 - c) + Math.abs((rows - 1) / 2 - r);
      html += '<i' + (lit[i] ? ' class="lit"' : '') + ' style="--tx:' + tx + '%;--ty:' + ty + '%;--cd:' + Math.round((14 - dist) * 22 + rnd() * 120) + 'ms"></i>';
    }
    grid.innerHTML = html;

    function setNum(from, to) {
      num.dataset.done = ''; num.dataset.from = from; num.dataset.count = to; num.dataset.dur = 900;
      delete num.dataset.done; countUp(num);
    }
    if (reduce) return;
    var timer = null, done = false;
    function flip() {
      done = !done;
      box.classList.toggle('done', done);
      setNum(done ? 200 : 1, done ? 1 : 200);
      timer = setTimeout(flip, done ? 4200 : 3200);
    }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        clearTimeout(timer);
        if (en.isIntersecting) timer = setTimeout(flip, 1500);
      });
    }, { threshold: 0.45 }).observe(box);
  });

  /* ---------- Agents list: auto-advance, pause on hover ---------- */
  $$('.agents').forEach(function (list) {
    var items = $$('.agent', list), idx = 0, timer = null, DUR = 3600, running = false, held = false;
    list.style.setProperty('--dur', DUR + 'ms');
    function activate(i) {
      items.forEach(function (it, j) { it.classList.toggle('active', j === i); it.setAttribute('aria-expanded', j === i); });
      idx = i;
    }
    function next() { activate((idx + 1) % items.length); schedule(); }
    function schedule() { clearTimeout(timer); if (running && !held && !reduce) timer = setTimeout(next, DUR); }
    items.forEach(function (it, i) {
      it.addEventListener('mouseenter', function () { held = true; clearTimeout(timer); activate(i); });
      it.addEventListener('focus', function () { held = true; clearTimeout(timer); activate(i); });
      it.addEventListener('click', function () { activate(i); });
    });
    list.addEventListener('mouseleave', function () { held = false; schedule(); });
    activate(0);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { running = en.isIntersecting; schedule(); });
      }, { threshold: 0.3 }).observe(list);
    }
  });


  /* ---------- Webinar clips: one plays at a time ---------- */
  $$('.web-grid').forEach(function (grid) {
    var cards = $$('.web-card', grid), idx = -1, timer = null, inView = false, held = false, STEP = 7000;
    function go(i) {
      idx = i;
      cards.forEach(function (c, k) {
        var v = c.querySelector('video');
        c.classList.toggle('live', k === i);
        if (!v) return;
        if (k === i && !reduce) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause();
      });
    }
    function schedule() { clearTimeout(timer); if (inView && !held && !reduce) timer = setTimeout(function () { go((idx + 1) % cards.length); schedule(); }, STEP); }
    cards.forEach(function (c, i) {
      c.addEventListener('mouseenter', function () { held = true; clearTimeout(timer); go(i); });
      c.addEventListener('mouseleave', function () { held = false; schedule(); });
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          inView = en.isIntersecting;
          if (inView) { if (idx < 0) go(0); else go(idx); schedule(); }
          else { clearTimeout(timer); cards.forEach(function (c) { var v = c.querySelector('video'); if (v) v.pause(); }); }
        });
      }, { threshold: 0.2 }).observe(grid);
    } else go(0);
  });

  /* ---------- About: chapter tabs ---------- */
  $$('.ch').forEach(function (box) {
    var tabs = $$('.ch-tab', box), panels = $$('.ch-panel', box);
    function pick(i, user) {
      box.dataset.active = i;
      tabs.forEach(function (t, k) { t.classList.toggle('on', k === i); t.setAttribute('aria-selected', k === i); });
      panels.forEach(function (p, k) { p.classList.toggle('on', k === i); });
      if (user) $$('[data-reveal]', panels[i]).forEach(show);
    }
    tabs.forEach(function (t, i) { t.addEventListener('click', function () { pick(i, true); }); });
    pick(+(box.dataset.active || 0));
  });

  /* ---------- Look underneath: open and close ---------- */
  $$('.under').forEach(function (u) {
    var btn = u.querySelector('.under-btn');
    btn.addEventListener('click', function () {
      var on = u.classList.toggle('open');
      btn.setAttribute('aria-expanded', on);
    });
  });

  /* ---------- Ticker: duplicate the track for a seamless loop ---------- */
  $$('.ticker-track').forEach(function (t) { t.innerHTML += t.innerHTML; });

  /* ---------- Nav progress + portrait drift ---------- */
  var nav = document.querySelector('.nav'), prog = document.querySelector('.nav-progress');
  var photo = document.querySelector('.hero-photo'), ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () {
      var y = window.scrollY, max = document.documentElement.scrollHeight - window.innerHeight;
      if (nav) nav.classList.toggle('scrolled', y > 8);
      if (prog) prog.style.transform = 'scaleX(' + (max > 0 ? y / max : 0) + ')';
      if (photo && !reduce && y < window.innerHeight * 1.2 && window.innerWidth > 900) photo.style.transform = 'translateY(' + (y * -0.05) + 'px)';
      ticking = false;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();
