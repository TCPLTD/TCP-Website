/* Featured project pages: the photo slideshow (swipe, arrows, moves on by itself),
   the before and after tabs, and the drag slider between existing and approved drawings.
   Nothing moves by itself for visitors who have asked their device for reduced motion. */
(function () {
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Slideshow
  document.querySelectorAll('[data-slideshow]').forEach(function (root) {
    var track = root.querySelector('.ss-track'), slides = track.children, total = slides.length;
    var count = root.querySelector('[data-count]'), pause = root.querySelector('[data-pause]');
    var at = 0, timer = null, paused = still, hover = false;
    function go(i) {
      at = (i + total) % total;
      track.querySelectorAll('video').forEach(function (v) { if (!slides[at].contains(v) && !v.paused) v.pause(); });
      track.scrollTo({ left: at * track.clientWidth, behavior: still ? 'auto' : 'smooth' });
      count.textContent = (at + 1) + ' / ' + total;
      root.classList.toggle('on-video', !!slides[at].querySelector('video'));
      restart();
    }
    function restart() {
      clearTimeout(timer);
      if (!paused && !hover) timer = setTimeout(function () { go(at + 1); }, 5000);
    }
    function setPaused(p) {
      paused = p; pause.classList.toggle('is-paused', p);
      pause.setAttribute('aria-label', (p ? 'Play' : 'Pause') + ' slideshow'); restart();
    }
    root.querySelector('[data-prev]').addEventListener('click', function () { go(at - 1); restart(); });
    root.querySelector('[data-next]').addEventListener('click', function () { go(at + 1); restart(); });
    pause.addEventListener('click', function () { setPaused(!paused); });
    track.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(at + 1); restart(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(at - 1); restart(); }
    });
    root.addEventListener('mouseenter', function () { hover = true; restart(); });
    root.addEventListener('mouseleave', function () { hover = false; restart(); });
    root.addEventListener('focusin', function () { hover = true; restart(); });
    root.addEventListener('focusout', function (e) { if (!root.contains(e.relatedTarget)) { hover = false; restart(); } });
    var t;
    track.addEventListener('scroll', function () {   // keep the count right after a swipe
      clearTimeout(t);
      t = setTimeout(function () {
        var i = Math.round(track.scrollLeft / track.clientWidth);
        if (i !== at) { at = i; count.textContent = (at + 1) + ' / ' + total; root.classList.toggle('on-video', !!slides[at].querySelector('video')); restart(); }
      }, 120);
    });
    // A video slide holds the slideshow while it plays, then moves on when it ends.
    track.querySelectorAll('video').forEach(function (v) {
      v.addEventListener('play', function () { clearTimeout(timer); v._playing = true; });
      v.addEventListener('pause', function () { v._playing = false; restart(); });
      v.addEventListener('ended', function () { v._playing = false; go(at + 1); });
    });
    var restart0 = restart;
    restart = function () {
      var cur = slides[at] && slides[at].querySelector('video');
      if (cur && cur._playing) { clearTimeout(timer); return; }
      restart0();
    };
    if (still) track.querySelectorAll('video[autoplay]').forEach(function (v) { v.removeAttribute('autoplay'); v.pause(); });
    root.classList.toggle('on-video', !!(slides[0] && slides[0].querySelector('video')));
    setPaused(paused);
  });

  // Video tour: a button under the photos opens a pop-up player. Closing it stops the video.
  // The slideshow pauses while the video is open.
  document.querySelectorAll('.tour').forEach(function (root) {
    var btn = root.querySelector('[data-tour]'), dlg = root.querySelector('dialog'), v = dlg.querySelector('video');
    var ssPause = document.querySelector('[data-slideshow] [data-pause]');
    btn.addEventListener('click', function () {
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      if (ssPause && !ssPause.classList.contains('is-paused')) { ssPause.click(); dlg._resume = true; }
      v.currentTime = 0; var r = v.play(); if (r && r.catch) r.catch(function () {});
    });
    function close() { v.pause(); if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
    dlg.querySelector('[data-tour-close]').addEventListener('click', close);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });   // click outside the video
    dlg.addEventListener('close', function () {
      v.pause();
      if (dlg._resume && ssPause) { dlg._resume = false; ssPause.click(); }
      btn.focus();
    });
  });

  // Tabs (before and after, drawings); before and after also moves on by itself until someone picks a tab
  document.querySelectorAll('[data-tabs]').forEach(function (root) {
    var tabs = [].slice.call(root.querySelectorAll('[role="tab"]'));
    var at = 0, timer = null, wait = parseInt(root.getAttribute('data-autoplay') || '0', 10);
    function pick(i, focus) {
      at = (i + tabs.length) % tabs.length;
      tabs.forEach(function (t, k) {
        var on = k === at;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        var pane = document.getElementById(t.getAttribute('aria-controls'));
        pane.hidden = !on;
        if (on) pane.dispatchEvent(new CustomEvent('paneshown'));
      });
      if (focus) tabs[at].focus();
    }
    function stop() { clearInterval(timer); timer = null; }
    tabs.forEach(function (t, k) {
      t.addEventListener('click', function () { stop(); pick(k); });
      t.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight') { e.preventDefault(); stop(); pick(at + 1, true); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); stop(); pick(at - 1, true); }
      });
    });
    if (wait && !still) {
      timer = setInterval(function () { pick(at + 1); }, wait);
      root.addEventListener('pointerdown', stop);
      root.addEventListener('focusin', stop);
    }
  });

  // Drag slider between two drawings. It sweeps across once by itself (to one side, to the other,
  // then back to the middle) when it first comes into view and each time its tab is picked.
  // Grabbing it stops the sweep straight away.
  function sweep(box, range) {
    if (still || !box.offsetParent) return;
    var run = (box._run || 0) + 1; box._run = run;
    var keys = [50, 85, 15, 50], seg = 1100, t0 = null;
    function set(v) { box.style.setProperty('--pos', v + '%'); range.value = Math.round(v); }
    function frame(ts) {
      if (box._run !== run) return;
      if (t0 === null) t0 = ts;
      var e = ts - t0, i = Math.floor(e / seg);
      if (i >= keys.length - 1) { set(50); return; }
      var f = (e % seg) / seg; f = f < .5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
      set(keys[i] + (keys[i + 1] - keys[i]) * f);
      requestAnimationFrame(frame);
    }
    setTimeout(function () { if (box._run === run) requestAnimationFrame(frame); }, 350);
  }
  document.querySelectorAll('[data-compare]').forEach(function (box) {
    var range = box.querySelector('input[type="range"]');
    function grab() {
      box._run = (box._run || 0) + 1;   // stop any sweep
      document.querySelectorAll('.cmp').forEach(function (b) { b.classList.add('cmp-used'); });
    }
    range.addEventListener('input', function () { box.style.setProperty('--pos', range.value + '%'); });
    ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) { range.addEventListener(ev, grab, { passive: true }); });
    if ('IntersectionObserver' in window) {
      var seen = false;
      new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (!seen && e.isIntersecting && e.intersectionRatio > .5 && box.offsetParent) { seen = true; sweep(box, range); } });
      }, { threshold: [0, .5, .6] }).observe(box);
    }
    var pane = box.closest('[role="tabpanel"]');
    if (pane) pane.addEventListener('paneshown', function () { setTimeout(function () { sweep(box, range); }, 30); });
  });
  // Before and after photos: tap a photo (or the enlarge button at its top right) to see it bigger in a pop-up.
  // The pop-up flicks between that part's before, after and furnished views; close with the X, Esc,
  // or a tap on the blurred area around the photo, and you are back where you were.
  (function () {
    var panes = document.querySelectorAll('.ba-pane');
    if (!panes.length) return;
    var dlg = document.createElement('dialog');
    dlg.className = 'lb';
    dlg.setAttribute('aria-label', 'Enlarged photo');
    dlg.innerHTML = '<div class="lb-box"><div class="lb-top"><h2 class="lb-title"></h2><button type="button" class="lb-x" aria-label="Close">&times;</button></div>'
      + '<div class="lb-stage"><img alt=""><button type="button" class="lb-nav lb-prev" aria-label="Previous view">&#8249;</button><button type="button" class="lb-nav lb-next" aria-label="Next view">&#8250;</button></div>'
      + '<div class="lb-views" role="group" aria-label="Choose a view"></div></div>';
    document.body.appendChild(dlg);
    var img = dlg.querySelector('img'), title = dlg.querySelector('.lb-title'), views = dlg.querySelector('.lb-views');
    var prev = dlg.querySelector('.lb-prev'), next = dlg.querySelector('.lb-next');
    var items = [], at = 0, label = '', opener = null;
    function show(i) {
      at = (i + items.length) % items.length;
      var it = items[at];
      img.src = it.src; img.alt = it.alt;
      title.textContent = label + ' · ' + it.tag;
      [].forEach.call(views.children, function (b, k) { b.setAttribute('aria-pressed', k === at ? 'true' : 'false'); });
    }
    function open(pane, i, from) {
      var tab = document.getElementById(pane.getAttribute('aria-labelledby'));
      label = tab ? tab.textContent : '';
      items = [].map.call(pane.querySelectorAll('figure'), function (f) {
        var im = f.querySelector('img'), t = f.querySelector('.tag');
        return { src: im.currentSrc || im.src, alt: im.alt, tag: t ? t.textContent.trim() : '' };
      });
      views.innerHTML = '';
      items.forEach(function (it, k) {
        var b = document.createElement('button'); b.type = 'button'; b.textContent = it.tag;
        b.addEventListener('click', function () { show(k); }); views.appendChild(b);
      });
      var many = items.length > 1;
      prev.hidden = next.hidden = views.hidden = !many;
      opener = from;
      show(i);
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      document.documentElement.classList.add('lb-open');
    }
    function close() { if (dlg.close) dlg.close(); else { dlg.removeAttribute('open'); onClose(); } }
    function onClose() { document.documentElement.classList.remove('lb-open'); img.removeAttribute('src'); if (opener) opener.focus(); }
    dlg.addEventListener('close', onClose);
    dlg.querySelector('.lb-x').addEventListener('click', close);
    prev.addEventListener('click', function () { show(at - 1); });
    next.addEventListener('click', function () { show(at + 1); });
    dlg.addEventListener('click', function (e) {   // a tap anywhere outside the photo and controls closes it
      if (e.target === dlg || e.target.classList.contains('lb-box') || e.target.classList.contains('lb-stage')) close();
    });
    dlg.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); show(at + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(at - 1); }
    });
    var x0 = null;
    img.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    img.addEventListener('touchend', function (e) {
      if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40 && items.length > 1) show(at + (dx < 0 ? 1 : -1));
    });
    panes.forEach(function (pane) {
      pane.querySelectorAll('figure').forEach(function (f, i) {
        var t = f.querySelector('.tag'), what = t ? t.textContent.trim().toLowerCase() : 'photo';
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'ba-zoom';
        b.setAttribute('aria-label', 'Enlarge the ' + what + ' photo');
        b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>';
        b.addEventListener('click', function () { open(pane, i, b); });
        f.appendChild(b);
        var im = f.querySelector('img');
        im.style.cursor = 'zoom-in';
        im.addEventListener('click', function () { open(pane, i, b); });
      });
    });
  })();
})();
