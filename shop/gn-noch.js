/* ==========================================================================
   GORY NOCH · «Горы. Ночь» — поведение оформления
   Подключается в <head> без defer: помощники нужны скриптам магазина.
   ========================================================================== */
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('noch');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var CUT = '/gory-noch-design/assets/images/menu/cut/';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* Заголовок-надпись: первая буква росчерком, остальное плотным гротеском.
     Поправки — насколько подвинуть строку к росчерку (в долях его кегля). */
  var KERN = { 'Р': -0.12, 'С': -0.03, 'В': -0.05, 'П': -0.04, 'З': -0.07, 'Г': -0.16, 'Д': -0.03, 'К': -0.03, 'Н': -0.03, 'Б': -0.08, 'А': -0.04, 'М': -0.02 };
  window.capTitle = function (t) {
    t = String(t == null ? '' : t).trim();
    if (!/^[А-ЯA-Z]/.test(t)) return esc(t);
    var k = KERN[t[0]] == null ? -0.07 : KERN[t[0]];
    return '<span class="lock" role="text" aria-label="' + esc(t) + '"><span aria-hidden="true"><i class="cap" style="margin-right:' + k + 'em">' + esc(t[0]) + '</i>' + esc(t.slice(1)) + '</span></span>';
  };

  /* Фото из меню → вырезанное блюдо (ops/cutouts.py). Нет вырезки — обычное фото. */
  var IDX = {};
  window.cutsReady = fetch(CUT + 'index.json').then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { return (IDX = j); }, function () { return {}; });
  window.cutInfo = function (url) { var f = (url || '').split('?')[0].split('/').pop(), i = IDX[f]; return i && i.m !== 'raw' ? i : null; };
  window.cutPhoto = function (url) {
    var m = /^\/gory-noch-design\/assets\/images\/menu\/([^\/?]+\.webp)(\?.*)?$/.exec(url || '');
    return m && window.cutInfo(url) ? { lg: CUT + m[1] + (m[2] || ''), sm: CUT + 's/' + m[1] + (m[2] || '') } : null;
  };
  window.cutFallback = function (img, src, mark) {
    img.onerror = function () { if (window.imgFallback) imgFallback(img, mark); };
    img.classList.remove('is-cut'); img.classList.add('is-raw');
    img.removeAttribute('srcset'); img.src = src;
  };

  /* Снимок блюда для строки заказа: вырезанный, а если вырезки нет — обычный. */
  window.dishImg = function (photo, mark) {
    if (!photo) return '<img class="' + mark + '" src="/gory-noch-design/assets/images/logo-mark.png" alt="">';
    var c = window.cutPhoto(photo);
    return c
      ? '<img class="is-cut" src="' + esc(c.sm) + '" alt="" loading="lazy" onerror="cutFallback(this,\'' + esc(photo) + '\',\'' + mark + '\')">'
      : '<img class="is-raw" src="' + esc(photo) + '" alt="" loading="lazy" onerror="imgFallback(this,\'' + mark + '\')">';
  };

  /* Блюдо вместо луны. Круглая тарелка закрывает диск целиком, всё остальное лежит на нём. */
  window.moonDish = function (photo) {
    var c = photo && window.cutPhoto(photo), i = c && window.cutInfo(photo), disc = '<span class="sky__disc"></span>';
    if (!i || !i.box) return disc;
    var b = i.box, w = b[2] * 1200, h = b[3] * 900;
    var round = Math.abs(w / h - 1) < 0.07 && i.fill > 0.74 && i.fill < 0.83;
    var k = (round ? 1.01 : 0.86) * 1200 / Math.max(w, h) * 100;
    return (round ? '' : disc) + '<img src="' + esc(c.lg) + '" alt="" decoding="async" onerror="this.remove()" style="width:' + k.toFixed(1)
      + '%;transform:translate(' + (-(b[0] + b[2] / 2) * 100).toFixed(2) + '%,' + (-(b[1] + b[3] / 2) * 100).toFixed(2) + '%)">';
  };
  /* Снимки из заказа, которые годятся в луны: последние добавленные — первыми. */
  window.moonPhotos = function (lines) {
    return lines.map(function (l) { return typeof cartPhoto === 'function' ? cartPhoto(l) : l.photo; })
      .filter(function (p, n, all) { var i = window.cutInfo(p); return i && i.box && i.m !== 'soft' && all.indexOf(p) === n; }).reverse();
  };
  /* Меняем луну, только когда сменилось блюдо: иначе она мигала бы на каждый «+». */
  window.setMoon = function (el, photo) {
    if (!el || el.dataset.p === String(photo || '')) return;
    el.dataset.p = photo || ''; el.innerHTML = window.moonDish(photo);
  };

  /* Блюдо на афишу раздела: чисто вырезанное, в наличии; иначе — что есть. */
  window.leadDish = function (its) {
    var ok = its.filter(function (i) { return i.photo && !i.out_of_stock && window.cutInfo(i.photo); });
    return ok.find(function (i) { return window.cutInfo(i.photo).m !== 'soft'; }) || ok[0] || null;
  };

  function rub(n) { return new Intl.NumberFormat('ru-RU').format(n) + ' ₽'; }
  function plural(n, a, b, c) { var d = n % 10, h = n % 100; return d === 1 && h !== 11 ? a : d >= 2 && d <= 4 && (h < 10 || h >= 20) ? b : c; }

  /* ---------- живая сцена ---------- */

  // Круглые миски, которые хорошо смотрятся луной; если в меню их нет или они
  // в стопе — берём любые другие круглые блюда.
  var MOONS = ['zolotoy-ramen-so-svininoy', 'p-losos.webp', 'su-tom-yam-krev', 'salat-s-rostbifom', 'o-vok-krev', 'krem-sup-s-yaponskimi'];

  function round(menu, idx) {
    var ok = (menu.items || []).filter(function (it) {
      if (!it.photo || it.out_of_stock || /bar|kofe|napitki|garniry|deserty|zakuski/.test(it.cat)) return false;
      var b = idx[(it.photo.split('?')[0].split('/').pop())];
      return b && b.box && Math.abs(b.box[2] * 1200 / (b.box[3] * 900) - 1) < 0.06 && b.fill > 0.75 && b.fill < 0.82 && b.box[3] > 0.7;
    });
    var best = MOONS.map(function (k) { return ok.find(function (it) { return it.photo.indexOf('/' + k) > 0; }); }).filter(Boolean);
    ok.forEach(function (it) { if (best.length < 6 && best.indexOf(it) < 0) best.push(it); });
    return best.slice(0, 6).map(function (it) {
      return { it: it, src: window.cutPhoto(it.photo).lg, box: idx[it.photo.split('?')[0].split('/').pop()].box };
    });
  }

  function scene() {
    var cv = document.getElementById('scene');
    if (!cv || !window.GNScene) return;
    var label = document.getElementById('moonLabel'), list = [];
    var S = window.GNScene(cv, {
      onDish: function (i) {
        var d = list[i]; if (!d || !label) return;
        label.hidden = false; label.classList.remove('is-in'); void label.offsetWidth; label.classList.add('is-in');
        label.href = '/gory-noch-design/product/' + encodeURIComponent(d.it.id);
        label.querySelector('b').textContent = d.it.name;
        label.querySelector('span').textContent = d.it.no_price ? '' : rub(d.it.price);
      }
    });
    if (!S) { root.classList.add('no-scene'); return; }
    root.classList.add('has-scene'); window.GNS = S;
    // пока открыто окно выбора, луна ждёт за горами
    var born = Date.now();
    (function wait() {
      var g = document.getElementById('visitGate');
      S.hold(!!g); root.classList.toggle('is-waiting', !!g);
      if (g || Date.now() - born < 1200) setTimeout(wait, 150);
    })();

    // холст виден только сквозь «ночные» окна; нет окон на экране — не рисуем
    var wins = Array.prototype.slice.call(document.querySelectorAll('[data-look]'));
    var vis = new Map();
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { vis.set(e.target, e.isIntersecting ? e.intersectionRect.height : 0); });
      var top = null, h = 0;
      vis.forEach(function (v, el) { if (v > h) { h = v; top = el; } });
      if (top) S.look(top.dataset.look);
      S.run(!!top && !document.hidden);
    }, { threshold: [0, 0.05, 0.2, 0.4, 0.6, 0.8, 1] });
    wins.forEach(function (w) { io.observe(w); });
    // подвал рисуется скриптом позже — подхватываем его, когда появится
    new MutationObserver(function () {
      document.querySelectorAll('[data-look]').forEach(function (w) { if (wins.indexOf(w) < 0) { wins.push(w); io.observe(w); } });
    }).observe(document.body, { childList: true });
    document.addEventListener('visibilitychange', function () { if (document.hidden) S.run(false); else S.run(Array.from(vis.values()).some(function (v) { return v > 0; })); });

    Promise.all([typeof loadMenu === 'function' ? loadMenu() : fetch('/api/menu').then(function (r) { return r.json(); }),
      window.cutsReady]).then(function (r) {
      list = round(r[0], r[1]); if (list.length) return S.setDishes(list);
    }).catch(function () {});
  }

  /* ---------- афиши разделов ---------- */

  function posters() {
    var row = document.getElementById('posters');
    if (!row || row.__on || typeof loadMenu !== 'function') return; row.__on = 1;
    Promise.all([loadMenu(), window.cutsReady]).then(function (r) {
      var menu = r[0], idx = r[1];
      var cats = (menu.categories || []).slice().sort(function (a, b) { return (a.sort || 0) - (b.sort || 0); });
      row.innerHTML = cats.map(function (c) {
        var its = (menu.items || []).filter(function (i) { return i.cat === c.id; });
        if (!its.length) return '';
        var hero = window.leadDish(its);
        var cut = hero && window.cutPhoto(hero.photo);
        // вписываем само блюдо, а не кадр: у бутылки и у миски разные поля
        var b = hero ? idx[hero.photo.split('?')[0].split('/').pop()].box : null, st = '';
        if (b) {
          var w = Math.min(0.90 / b[2], 1.02 / (b[3] * 0.75 * 1.0)) * 100;
          st = 'width:' + w.toFixed(1) + '%;transform:translate(' + (-(b[0] + b[2] / 2) * 100).toFixed(2) + '%,' + (-(b[1] + b[3] / 2) * 100).toFixed(2) + '%)';
        }
        return '<a class="poster" href="/gory-noch-design/category/' + encodeURIComponent(c.id) + '" draggable="false">'
          + '<span class="poster__bg" style="background-image:url(/gory-noch-design/assets/images/night/poster-' + c.id + '.webp)"></span>'
          + (cut ? '<span class="poster__dish"><img src="' + esc(cut.sm) + '" srcset="' + esc(cut.sm) + ' 640w, ' + esc(cut.lg) + ' 1200w" sizes="420px" style="' + st + '" alt="" loading="lazy" decoding="async" draggable="false"></span>' : '')
          + '<span class="poster__name">' + window.capTitle(c.title) + '</span>'
          + '<span class="poster__n">' + its.length + ' ' + (/bar|napitki|kofe/.test(c.id) ? plural(its.length, 'напиток', 'напитка', 'напитков') : plural(its.length, 'блюдо', 'блюда', 'блюд')) + '</span></a>';
      }).join('');
      drag(row);
    }).catch(function () { var s = row.closest('.posters'); if (s) s.hidden = true; });
  }

  // мышью ряд тянется как лист бумаги, с инерцией; тачпад и палец — родная прокрутка
  function drag(row) {
    var down = false, x0 = 0, s0 = 0, v = 0, lx = 0, moved = 0, raf = 0;
    row.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse' || e.button) return; down = true; x0 = lx = e.clientX; s0 = row.scrollLeft; v = moved = 0; cancelAnimationFrame(raf); });
    window.addEventListener('pointermove', function (e) {
      if (!down) return; moved = Math.max(moved, Math.abs(e.clientX - x0)); if (moved > 4) row.classList.add('is-drag');
      v = e.clientX - lx; lx = e.clientX; row.scrollLeft = s0 - (e.clientX - x0);
    });
    window.addEventListener('pointerup', function () {
      if (!down) return; down = false; setTimeout(function () { row.classList.remove('is-drag'); }, 0);
      if (reduce) return;
      (function glide() { v *= 0.94; if (Math.abs(v) < 0.4) return; row.scrollLeft -= v; raf = requestAnimationFrame(glide); })();
    });
    row.addEventListener('click', function (e) { if (moved > 6) { e.preventDefault(); e.stopPropagation(); moved = 0; } }, true);
  }

  /* ---------- шапка: какой фон под ней ---------- */

  function chrome() {
    var top = document.querySelector('.night--top');
    var tick = false, lastY = window.scrollY, up = false;
    function upd() {
      tick = false;
      var y = 36, over = Array.prototype.some.call(document.querySelectorAll('.night, .cat-head, .sky--page, .ftr'), function (n) { var r = n.getBoundingClientRect(); return r.top <= y && r.bottom >= y + 20; });
      root.classList.toggle('at-night', over);
      // в подвале шапка уходит и не ложится на текст; потянули вверх — возвращается
      var f = document.querySelector('.ftr'), inFoot = !!f && f.getBoundingClientRect().top <= y, sy = window.scrollY;
      if (Math.abs(sy - lastY) > 3) { up = sy < lastY; lastY = sy; }
      root.classList.toggle('in-foot', inFoot); root.classList.toggle('foot-down', inFoot && !up);
      root.classList.toggle('is-leaving', !!top && window.scrollY > 70);
      root.classList.toggle('at-top', !!top && top.getBoundingClientRect().bottom > window.innerHeight * 0.25);
    }
    function on() { if (!tick) { tick = true; requestAnimationFrame(upd); } }
    window.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on);
    if (top) root.classList.add('at-night', 'at-top');
    upd();
    return upd;
  }

  /* ---------- отклик: добавили в корзину ---------- */

  document.addEventListener('click', function (e) {
    var add = e.target.closest && e.target.closest('button.add-btn, .pd__add, #pdAction button');
    if (!add || reduce) return;
    var card = add.closest('.item, .pd'); if (card) { card.classList.remove('is-hot'); void card.offsetWidth; card.classList.add('is-hot'); }
    setTimeout(function () {
      document.querySelectorAll('.cart-btn, .rail-cart, .cart-bar').forEach(function (b) { b.classList.remove('is-hot'); void b.offsetWidth; b.classList.add('is-hot'); });
    }, 0);
  }, true);

  // заголовки блоков в разметке — той же надписью, что и разделы меню
  function titles() {
    document.querySelectorAll('.section-title').forEach(function (h) {
      if (h.children.length || h.__cap) return; h.__cap = 1; h.innerHTML = window.capTitle(h.textContent);
    });
  }

  // рядом с вопросами лежит горячее блюдо и поворачивается вместе с прокруткой
  function askDish() {
    var faq = document.querySelector('.faq'), h = faq && faq.querySelector('.section-title');
    if (!h || typeof loadMenu !== 'function') return;
    Promise.all([loadMenu(), window.cutsReady]).then(function (r) {
      var l = round(r[0], r[1]), d = l[Math.min(2, l.length - 1)]; if (!d) return;
      var box = document.createElement('div'); box.className = 'faq__side';
      h.parentNode.insertBefore(box, h); box.appendChild(h);
      box.insertAdjacentHTML('beforeend', '<a class="faq__dish" href="/gory-noch-design/product/' + encodeURIComponent(d.it.id) + '" aria-label="' + esc(d.it.name) + '"><img src="' + esc(d.src) + '" alt="" loading="lazy"></a>');
      if (reduce) return;
      var img = box.querySelector('img'), t = false;
      window.addEventListener('scroll', function () { if (t) return; t = true; requestAnimationFrame(function () { t = false; var b = faq.getBoundingClientRect(); if (b.bottom < 0 || b.top > innerHeight) return; img.style.rotate = ((innerHeight - b.top) * 0.055).toFixed(2) + 'deg'; }); }, { passive: true });
    });
  }

  function boot() {
    titles(); askDish();
    var upd = chrome();
    posters(); scene();
    if (window.MutationObserver) {
      var n = 0; new MutationObserver(function () { if (n++ < 40) { upd = upd || chrome(); upd(); } }).observe(document.body, { childList: true });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
