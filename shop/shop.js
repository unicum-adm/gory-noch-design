

const TAG_RU = {
  hit: 'Хит', new: 'Новинка', spicy: 'Острое',
  veg: 'Веган', kids: 'Детям', alco: '18+',
};

function badgesHtml(it) {
  const b = (it.tags || []).map(t => `<span class="badge ${t}">${TAG_RU[t] || t}</span>`);
  if (it.out_of_stock) b.unshift('<span class="badge oos">Нет в наличии</span>');
  return b.join(' ');
}

const api = {
  async menu()   { const r = await fetch('/api/menu');   return r.json(); },
  async health() { const r = await fetch('/api/health'); return r.json(); },
};

const PREVIEW_PER_CAT = 5;
// Фото раздела-афиши и вырезанное блюдо; без слоя оформления — обычные фото
const posterVar = cat => `--poster:url(/gory-noch-design/assets/images/night/poster-${cat}.webp)`;
const titleHtml = t => window.capTitle ? capTitle(t) : escapeHtml(t);

const DRINK_CATS = new Set(['napitki', 'kofe_chai', 'bar']);

const SORTS = [
  { id: 'popular',    title: 'Популярные' },
  { id: 'price-asc',  title: 'Сначала дешевле' },
  { id: 'price-desc', title: 'Сначала дороже' },
  { id: 'name',       title: 'По алфавиту' },
];

function readFilterState() {
  const p = new URLSearchParams(location.search);
  const sort = p.get('sort');
  return {
    q:      p.get('q') || '',
    cat:    p.get('cat') || '',
    sub:    p.get('sub') || '',
    facets: (p.get('f') || '').split(',').filter(Boolean),
    sort:   SORTS.some(s => s.id === sort) ? sort : 'popular',
  };
}

function writeFilterState(st) {
  const p = new URLSearchParams();
  if (st.q)             p.set('q', st.q);
  if (st.cat)           p.set('cat', st.cat);
  if (st.sub)           p.set('sub', st.sub);
  if (st.facets.length) p.set('f', st.facets.join(','));
  if (st.sort !== 'popular') p.set('sort', st.sort);
  const qs = p.toString();
  history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
}

const filterActive = (st) => !!(st.q || st.cat || st.sub || st.facets.length);

const normQ = (s) => s.trim().toLowerCase().replace(/ё/g, 'е');

const haystack = (it) =>
  normQ([it.name, it.desc, ...(it.ingredients || [])].join(' '));

function within1(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (a.length > b.length) i++;
    else if (a.length < b.length) j++;
    else { i++; j++; }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}

const fuzzyHit = (hay, q) => hay.split(/[^0-9a-zа-я]+/).some(w =>
  w && (within1(q, w) || within1(q, w.slice(0, q.length)) || within1(q, w.slice(0, q.length + 1))));

function applyFilters(items, st) {
  const q = normQ(st.q);
  const scoped = items.filter(it => {
    if (st.cat && it.cat !== st.cat) return false;
    if (st.sub && it.sub !== st.sub) return false;
    return st.facets.every(f => (it.facets || []).includes(f));
  });

  let out = q ? scoped.filter(it => haystack(it).includes(q)) : scoped;

  if (q.length >= 4 && !out.length) {
    out = scoped.filter(it => fuzzyHit(haystack(it), q));
  }

  const by = {
    'price-asc':  (a, b) => (a.price || 0) - (b.price || 0),
    'price-desc': (a, b) => (b.price || 0) - (a.price || 0),
    'name':       (a, b) => a.name.localeCompare(b.name, 'ru'),
  }[st.sort];
  return by ? out.sort(by)
            : out.sort((a, b) => hitRank(a) - hitRank(b));
}

const hitRank = (it) => ((it.tags || []).includes('hit') ? 0
                       : (it.tags || []).includes('new') ? 1 : 2);

function searchBoxEl() {
  const el = document.createElement('div');
  el.className = 'flt__search flt-search';
  el.id = 'fltSearchBox';
  el.innerHTML = `
    <button class="flt__search-btn" type="button" id="fltSearchBtn" aria-label="Поиск">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
    </button>
    <input type="search" id="fltSearch" placeholder="Название или состав" autocomplete="off">`;
  return el;
}

function searchDockEl() {
  const dock = document.createElement('div');
  dock.className = 'search-dock';
  dock.id = 'searchDock';
  dock.appendChild(searchBoxEl());
  return dock;
}

function hookSearchDock() {
  const dock = document.getElementById('searchDock');
  const slot = document.querySelector('#searchSlot .wrap');
  const shell = document.getElementById('hdrShell');
  const slotBox = document.getElementById('searchSlot');
  if (!dock || !slot || !shell) return;
  let docked = false;

  const update = () => {
    const box = document.getElementById('fltSearchBox');
    if (!box) return;
    const rail = shell.querySelector('.rail-card');
    const gap = slotBox ? parseFloat(getComputedStyle(slotBox).paddingTop) || 0 : 0;
    const limit = (rail ? rail.getBoundingClientRect().bottom : shell.getBoundingClientRect().bottom) + gap;
    const top = dock.getBoundingClientRect().top;

    if (rail) {
      document.documentElement.style.setProperty(
        '--rail-left', Math.round(rail.getBoundingClientRect().left) + 'px');
    }
    if (!docked && top <= limit) {
      dock.style.height = box.offsetHeight + 'px';
      slot.appendChild(box);
      docked = true;
    } else if (docked && top > limit) {
      dock.appendChild(box);
      dock.style.height = '';
      docked = false;
    }
  };

  update();
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; update(); });
  }, { passive: true });
  window.addEventListener('resize', update);

  const rail = shell.querySelector('.rail-card');
  if (rail && window.ResizeObserver) new ResizeObserver(update).observe(rail);
}

function renderFilterBar(st, groups, items, dict, back) {
  const present = new Set(items.flatMap(it => it.facets || []));
  const facets = back ? (dict.facets || []).filter(f => present.has(f.id)) : [];
  const chip = (active, attr, label) =>
    `<button class="chipf${active ? ' is-active' : ''}" type="button" ${attr}>${label}</button>`;

  const sort = `
    <div class="flt__sort">
      <select id="fltSort" aria-label="Сортировка">
        ${SORTS.map(s => `<option value="${s.id}" ${s.id === st.sort ? 'selected' : ''}>${s.title}</option>`).join('')}
      </select>
    </div>`;
  const reset = `<button class="flt__reset" type="button" id="fltReset" ${filterActive(st) ? '' : 'hidden'}>Сбросить</button>`;
  const topRow = !!(back || groups.length);

  const sheet = !(groups.length || facets.length) ? '' : `
    <button class="fltfab" type="button" id="fltOpen" aria-label="Фильтры">
      Фильтры
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M7 12h10M10 17h4"/></svg>
    </button>
    <div class="fltsheet" id="fltSheet" hidden>
      <div class="fltsheet__back" data-fltclose></div>
      <div class="fltsheet__card">
        <div class="fltsheet__grip"></div>
        ${groups.length ? `<div class="fltsheet__group">
          <div class="fltsheet__title">Разделы</div>
          <div class="fltsheet__chips">
            ${chip(!st[groups[0].key], `data-group-key="${groups[0].key}" data-group=""`, 'Все')}
            ${groups.map(g => chip(st[g.key] === g.id,
                `data-group-key="${g.key}" data-group="${escapeHtml(g.id)}"`,
                escapeHtml(g.title))).join('')}
          </div></div>` : ''}
        <div class="fltsheet__group">
          <div class="fltsheet__title">Сортировка</div>
          <div class="fltsheet__chips">
            ${SORTS.map(o => chip(st.sort === o.id, `data-sort="${o.id}"`, escapeHtml(o.title))).join('')}
          </div></div>
        ${facets.length ? `<div class="fltsheet__group">
          <div class="fltsheet__title">Состав и признаки</div>
          <div class="fltsheet__chips">
            ${facets.map(f => chip((st.facets || []).includes(f.id),
                `data-facet="${escapeHtml(f.id)}"`,
                (f.photo
                  ? `<img class="chipf__ico" src="${escapeHtml(f.photo)}" alt="" loading="lazy">`
                  : `<span class="chipf__ico chipf__ico--svg">${(window.FACET_ICONS || {})[f.id] || ''}</span>`)
                + escapeHtml(f.title))).join('')}
          </div></div>` : ''}
        <div class="fltsheet__foot">
          <button class="btn btn-outline flt-reset" type="button">Сбросить всё</button>
          <button class="btn btn-primary" type="button" data-fltclose>Применить</button>
        </div>
      </div>
    </div>`;

  return `
    <div class="flt">
      ${sheet}
      ${topRow ? `<div class="flt__row">
        ${back ? `<a class="flt__back" href="${back}">${SVG.back}Все позиции</a>` : ''}
        ${groups.length ? `<div class="flt__chips">
          ${chip(!st[groups[0].key], `data-group-key="${groups[0].key}" data-group=""`, 'Все')}
          ${groups.map(g => chip(st[g.key] === g.id,
              `data-group-key="${g.key}" data-group="${escapeHtml(g.id)}"`,
              escapeHtml(g.title))).join('')}
        </div>` : '<div class="flt__chips"></div>'}
        ${sort}
      </div>` : ''}
      ${facets.length ? `<div class="flt__row flt__row--facets">
        ${topRow ? '' : sort}
        <div class="flt__chips">
          ${facets.map(f => chip((st.facets || []).includes(f.id),
              `data-facet="${escapeHtml(f.id)}"`,
              (f.photo
                ? `<img class="chipf__ico" src="${escapeHtml(f.photo)}" alt="" loading="lazy">`
                : `<span class="chipf__ico chipf__ico--svg">${(window.FACET_ICONS || {})[f.id] || ''}</span>`)
              + escapeHtml(f.title))).join('')}
        </div>
        ${reset}
      </div>` : topRow ? '' : `<div class="flt__row flt__row--sort">${sort}</div>`}
    </div>`;
}

function syncFilterBar(host, st) {
  host.querySelectorAll('[data-group-key]').forEach(b => {
    b.classList.toggle('is-active', (st[b.dataset.groupKey] || '') === b.dataset.group);
  });
  host.querySelectorAll('[data-facet]').forEach(b => {
    b.classList.toggle('is-active', st.facets.includes(b.dataset.facet));
  });
  host.querySelectorAll('[data-sort]').forEach(b => {
    b.classList.toggle('is-active', st.sort === b.dataset.sort);
  });
  const on = (st.sub ? 1 : 0) + (st.cat ? 1 : 0) + (st.facets || []).length;
  const fab = host.querySelector('#fltOpen');
  if (fab) fab.classList.toggle('has-on', on > 0);
  const reset = host.querySelector('#fltReset');
  if (reset) reset.hidden = !filterActive(st);
  const input = document.querySelector('#fltSearch');
  if (input && input.value !== st.q) input.value = st.q;
  document.querySelector('#fltSearchBox')?.classList.toggle('is-open', !!st.q || input === document.activeElement);
}

function hookFilterBar(host, st, onChange) {
  const commit = () => { writeFilterState(st); syncFilterBar(host, st); onChange(st); };

  const marks = () => host.querySelectorAll('.flt__chips').forEach(el => {
    el.classList.toggle('has-more', el.scrollWidth - el.clientWidth > 2);
  });
  marks();
  window.addEventListener('resize', marks);
  host.querySelectorAll('.flt__chips').forEach(el => el.addEventListener('scroll', marks));

  host.querySelectorAll('[data-group-key]').forEach(b => b.addEventListener('click', () => {
    const val = b.dataset.group;
    st[b.dataset.groupKey] = (st[b.dataset.groupKey] === val || !val) ? '' : val;
    commit();
  }));

  host.querySelectorAll('[data-facet]').forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.facet;
    st.facets = st.facets.includes(id) ? st.facets.filter(x => x !== id) : [...st.facets, id];
    commit();
  }));

  host.querySelector('#fltSort')?.addEventListener('change', (e) => {
    st.sort = e.target.value;
    commit();
  });

  host.querySelectorAll('[data-sort]').forEach(b => b.addEventListener('click', () => {
    st.sort = b.dataset.sort;
    commit();
  }));

  const sheet = host.querySelector('#fltSheet');
  const card = sheet?.querySelector('.fltsheet__card');
  let lockedAt = 0;
  const openSheet = () => {
    if (!sheet) return;
    lockedAt = window.scrollY;
    sheet.hidden = false;
    document.body.classList.add('gn-noscroll');
    document.body.style.top = `-${lockedAt}px`;
    document.body.style.position = 'fixed';
    document.body.style.width = '100%';
  };
  const closeSheet = () => {
    if (!sheet) return;
    sheet.hidden = true;
    document.body.classList.remove('gn-noscroll');
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.width = '';
    window.scrollTo(0, lockedAt);
    if (card) card.style.transform = '';
  };
  host.querySelector('#fltOpen')?.addEventListener('click', openSheet);
  host.querySelectorAll('[data-fltclose]').forEach(b =>
    b.addEventListener('click', closeSheet));

  if (card) {
    let y0 = null, yStart = 0, t0 = 0, dy = 0, dragging = false;
    card.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) { y0 = null; return; }
      y0 = e.touches[0].clientY;
      dy = 0; dragging = false;
    }, { passive: true });
    card.addEventListener('touchmove', (e) => {
      if (y0 === null) return;
      const y = e.touches[0].clientY;
      if (!dragging) {
        if (y > y0 && card.scrollTop <= 0) {
          dragging = true; yStart = y; t0 = e.timeStamp;
        } else {
          if (card.scrollHeight <= card.clientHeight) e.preventDefault();
          return;
        }
      }
      e.preventDefault();
      dy = Math.max(0, y - yStart);
      card.style.transition = 'none';
      card.style.transform = `translateY(${dy}px)`;
    }, { passive: false });
    const release = (e) => {
      if (y0 === null) return;
      y0 = null;
      if (!dragging) return;
      dragging = false;
      card.style.transition = '';
      const fast = dy > 30 && dy / Math.max(1, e.timeStamp - t0) > 0.5;
      if (dy > 90 || fast) closeSheet();
      else card.style.transform = '';
      dy = 0;
    };
    card.addEventListener('touchend', release);
    card.addEventListener('touchcancel', release);
  }

  const input = document.querySelector('#fltSearch');
  const box = document.querySelector('#fltSearchBox');
  if (st.q) { box?.classList.add('is-open'); if (input) input.value = st.q; }
  document.querySelector('#fltSearchBtn')?.addEventListener('click', () => {
    box.classList.toggle('is-open');
    if (box.classList.contains('is-open')) input.focus();
    else if (st.q) { st.q = ''; commit(); }
  });
  document.addEventListener('click', (e) => {
    if (!box?.classList.contains('is-open')) return;
    if (e.target.closest('#fltSearchBox')) return;
    box.classList.remove('is-open');
    if (st.q) { st.q = ''; commit(); }
  });

  let timer = null;
  input?.addEventListener('input', (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => { st.q = e.target.value; commit(); }, 220);
  });

  host.querySelectorAll('#fltReset, .flt-reset').forEach(b => b.addEventListener('click', () => {
    Object.assign(st, { q: '', cat: '', sub: '', facets: [] });
    commit();
  }));
}

const FINAL_STATUSES = new Set(['delivered', 'cancelled', 'failed', 'returned']);

async function checkActiveOrder() {
  const active = ActiveOrder.get();
  if (!active) return;
  try {
    const r = await fetch('/api/order/' + encodeURIComponent(active.id));
    if (r.status === 404) { ActiveOrder.clear(); return; }
    const o = await r.json();
    if (FINAL_STATUSES.has(o.status)) {
      Cart.clear();
      ActiveOrder.clear();
    }
  } catch {}
}
checkActiveOrder();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkActiveOrder(); });

const pageMode = (() => {
  const p = gnPath();
  const m = p.match(/^\/category\/([a-z_-]+)\/?$/);
  if (m) return { mode: 'category', slug: m[1] };
  const prod = p.match(/^\/product\/([\w-]+)\/?$/);
  if (prod) return { mode: 'product', slug: decodeURIComponent(prod[1]) };
  if (p === '/' || p === '/index.html') return { mode: 'index' };
  return { mode: 'other' };
})();

let cardScope = null;
function newCardScope() {
  cardScope?.abort();
  cardScope = new AbortController();
}

function itemCard(it, catTitle, view = {}) {
  const el = document.createElement('article');
  el.className = 'item' + (it.out_of_stock ? ' oos' : '') + (view.feature ? ' item--feature' : '');
  if (view.feature) el.style.cssText = posterVar(it.cat);
  const badges = badgesHtml(it);
  const mark = `<img class="item__mark" src="/gory-noch-design/assets/images/logo-mark.png" alt="">`;
  const cut = it.photo && window.cutPhoto ? cutPhoto(it.photo) : null;
  const photo = cut
    ? `<img class="is-cut" src="${escapeHtml(cut.sm)}" srcset="${escapeHtml(cut.sm)} 640w, ${escapeHtml(cut.lg)} 1200w"
            sizes="${view.feature ? '(max-width: 700px) 92vw, 620px' : '(max-width: 700px) 46vw, 320px'}"
            alt="${escapeHtml(it.name)}" loading="lazy" decoding="async"
            onerror="cutFallback(this,'${escapeHtml(it.photo)}','item__mark')">`
    : it.photo
    ? `<img class="is-raw" src="${escapeHtml(it.photo_sm || it.photo)}"
            ${it.photo_sm ? `srcset="${escapeHtml(it.photo_sm)} 800w, ${escapeHtml(it.photo)} 1200w"
            sizes="(max-width: 700px) 45vw, 400px"` : ''}
            alt="${escapeHtml(it.name)}" loading="lazy" decoding="async"
            onerror="imgFallback(this,'item__mark')">`
    : mark;
  const photoCls = 'item__photo' + (it.photo ? ' has-photo' : '');
  el.innerHTML = `
    <div class="${photoCls}">
      ${badges ? `<div class="item__badges">${badges}</div>` : ''}
      ${featOn('favorites_enabled') ? `<button class="item__fav" type="button" aria-label="В избранное">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
      </button>` : ''}
      ${photo}
    </div>
    <div class="item__body">
      <h3 class="item__name">${escapeHtml(it.name)}</h3>
      <div class="item__meta">${escapeHtml(it.weight || '')}</div>
      ${it.desc ? `<p class="item__desc">${escapeHtml(it.desc)}</p>` : ''}
      <div class="item__foot">
        <div class="item__price">${it.no_price
          ? '<span class="item__price-ask">Цена по выбору</span>'
          : `${new Intl.NumberFormat('ru-RU').format(it.price)}<span class="rub"> ₽</span>`}</div>
        <div class="item__action"></div>
      </div>
    </div>`;
  const slot = el.querySelector('.item__action');
  const favBtn = el.querySelector('.item__fav');
  refreshRow(slot, it);
  refreshFav(favBtn, it.id);
  const opts = { signal: cardScope?.signal };
  document.addEventListener('cart:update', () => refreshRow(slot, it), opts);
  document.addEventListener('favs:update', () => refreshFav(favBtn, it.id), opts);
  document.addEventListener('auth:update', () => refreshFav(favBtn, it.id), opts);
  favBtn.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (!getAuth()?.phone) { openModal('profile'); return; }
    Favs.toggle(it.id);
  });
  el.addEventListener('click', (e) => {
    if (e.target.closest('.item__fav, .item__action, .add-btn, .qty')) return;
    location.href = '/gory-noch-design/product/' + encodeURIComponent(it.id);
  });
  el.style.cursor = 'pointer';
  return el;
}

function refreshFav(btn, id) {
  const inFav = Favs.has(id);
  btn.classList.toggle('active', inFav);
  btn.setAttribute('aria-label', inFav ? 'Убрать из избранного' : 'В избранное');
}

function refreshRow(slot, it) {
  if (it.out_of_stock) {
    slot.innerHTML = `<span class="dine-in">Нет в наличии</span>`;
    return;
  }
  if (isDineIn(it)) {
    slot.innerHTML = `<span class="dine-in">${escapeHtml(DINE_IN.note)}</span>`;
    return;
  }
  if (it.no_price) {
    slot.innerHTML = `<span class="dine-in">Уточните у официанта</span>`;
    return;
  }
  if ((it.mod_groups || []).length) {
    slot.innerHTML = `<a class="add-btn" href="/gory-noch-design/product/${encodeURIComponent(it.id)}"
       aria-label="Выбрать и добавить ${escapeHtml(it.name)}">${SVG.plus}</a>`;
    return;
  }
  const inCart = Cart.items()[it.id];
  if (!inCart) {
    slot.innerHTML = `<button class="add-btn" type="button" aria-label="Добавить">${SVG.plus}</button>`;
    slot.querySelector('button').onclick = () => Cart.add(it);
  } else {
    slot.innerHTML = `<div class="qty">
      <button data-a="-" aria-label="Убрать">${SVG.minus}</button>
      <b>${inCart.qty}</b>
      <button data-a="+" aria-label="Добавить">${SVG.plus}</button>
    </div>`;
    slot.querySelector('[data-a="-"]').onclick = () => Cart.set(it.id, inCart.qty - 1);
    slot.querySelector('[data-a="+"]').onclick = () => Cart.set(it.id, inCart.qty + 1);
  }
}

function emptyResult(onReset) {
  const box = document.createElement('div');
  box.className = 'flt__empty';
  box.innerHTML = `
    <h3>Ничего не нашлось</h3>
    <p>Попробуйте убрать часть фильтров или изменить запрос.</p>
    <button class="btn btn-outline" type="button">Сбросить фильтры</button>`;
  box.querySelector('button').addEventListener('click', onReset);
  return box;
}

function hookBanners() {
  const track = $('bannerTrack'), dots = $('bannerDots');
  if (!track || !dots) return;
  const slides = [...track.children];

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const videos = [...track.querySelectorAll('video[data-src]')];
  if (videos.length && !still && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const v = e.target;
        if (e.isIntersecting) {
          if (!v.src) v.src = v.dataset.src;
          v.play().catch(() => {});
        } else if (v.src) {
          v.pause();
        }
      }
    }, { root: track, threshold: 0.6 });
    videos.forEach(v => io.observe(v));
  }
  if (slides.length < 2) { dots.hidden = true; return; }

  dots.innerHTML = slides.map((_, i) =>
    `<button class="banners__dot${i ? '' : ' is-active'}" type="button"
             data-i="${i}" aria-label="Баннер ${i + 1}"></button>`).join('');
  const marks = [...dots.children];

  dots.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (b) track.scrollTo({ left: slides[+b.dataset.i].offsetLeft, behavior: 'smooth' });
  });

  track.addEventListener('scroll', () => {
    let near = 0;
    slides.forEach((el, i) => {
      if (Math.abs(el.offsetLeft - track.scrollLeft) <
          Math.abs(slides[near].offsetLeft - track.scrollLeft)) near = i;
    });
    marks.forEach((m, i) => m.classList.toggle('is-active', i === near));
  }, { passive: true });

  if (still) return;
  let hold = 0;
  const step = () => {
    if (hold || document.hidden) return;
    let near = 0;
    slides.forEach((el, i) => {
      if (Math.abs(el.offsetLeft - track.scrollLeft) <
          Math.abs(slides[near].offsetLeft - track.scrollLeft)) near = i;
    });
    const next = slides[(near + 1) % slides.length];
    track.scrollTo({ left: next.offsetLeft, behavior: 'smooth' });
  };
  setInterval(step, 5000);
  const pause = () => { hold++; };
  const resume = () => { hold = Math.max(0, hold - 1); };
  track.addEventListener('pointerenter', pause);
  track.addEventListener('pointerleave', resume);
  track.addEventListener('pointerdown', pause);
  track.addEventListener('pointerup', resume);
  track.addEventListener('pointercancel', resume);
  track.addEventListener('focusin', pause);
  track.addEventListener('focusout', resume);
}

async function renderIndexCatalog() {
  const menu = await loadMenu();
  if (window.cutsReady) await cutsReady;
  const cats  = (menu.categories || []).slice().sort((a, b) => (a.sort || 0) - (b.sort || 0));
  const items = menu.items || [];
  const catTitle = Object.fromEntries(cats.map(c => [c.id, c.title]));

  const st = readFilterState();
  const groups = [];

  const host = $('catalog');
  const bar = document.createElement('div');
  bar.innerHTML = renderFilterBar(st, groups, items, menu);
  enhanceSelects(bar);
  const list = document.createElement('div');
  host.replaceChildren(bar, list);

  const draw = () => {
    newCardScope();
    const found = applyFilters(items, st);
    list.replaceChildren();

    if (!found.length) {
      list.append(emptyResult(() => {
        Object.assign(st, { q: '', cat: '', sub: '', facets: [] });
        writeFilterState(st); syncFilterBar(bar, st); draw();
      }));
      return;
    }

    if (!filterActive(st) && st.sort === 'popular') {
      for (const c of cats) {
        const inCat = found.filter(it => it.cat === c.id);
        if (!inCat.length) continue;
        const section = document.createElement('section');
        section.className = 'cat'; section.id = 'cat-' + c.id;
        section.innerHTML = `
          <div class="cat__head">
            <h2 class="cat__title">${titleHtml(c.title)}</h2>
            ${inCat.length > PREVIEW_PER_CAT ? `<a class="cat__count" href="/gory-noch-design/category/${c.id}">Все ${inCat.length}</a>` : ''}
          </div>
          <div class="grid"></div>`;
        const grid = section.querySelector('.grid');
        // раздел открывает крупное блюдо на афише (2×2), остальные — вокруг него
        const lead = window.leadDish ? leadDish(inCat) : null;
        const order = lead ? [lead, ...inCat.filter(it => it !== lead)] : inCat;
        const big = !!lead && order.length >= PREVIEW_PER_CAT;
        grid.className = 'grid ' + (big ? 'grid--big' : lead && order.length === 3 ? 'grid--three' : 'grid--row');
        order.slice(0, PREVIEW_PER_CAT).forEach((it, i) =>
          grid.appendChild(itemCard(it, c.title, { feature: i === 0 && (big || (!!lead && order.length === 3)) })));
        list.appendChild(section);
        const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
        const show = big ? (cols === 3 ? 3 : PREVIEW_PER_CAT) : Math.max(cols, Math.floor(PREVIEW_PER_CAT / cols) * cols);
        for (const el of [...grid.children].slice(show)) el.remove();
        const rest = inCat.length - grid.children.length;
        if (rest > 0) section.insertAdjacentHTML('beforeend', `
          <a class="cat__more" href="/gory-noch-design/category/${c.id}">
            Показать ещё ${rest} ${plural(rest, 'позицию', 'позиции', 'позиций')}
            <span class="cat__more-all">из ${inCat.length}</span>
          </a>`);
      }
      return;
    }

    const section = document.createElement('section');
    section.className = 'cat';
    section.innerHTML = `
      <div class="cat__head">
        <h2 class="cat__title">${escapeHtml(st.cat ? catTitle[st.cat] : 'Подборка')}</h2>
        <span class="cat__count">${found.length} ${plural(found.length, 'позиция', 'позиции', 'позиций')}</span>
      </div>
      <div class="grid"></div>`;
    const grid = section.querySelector('.grid');
    for (const it of found) grid.appendChild(itemCard(it, catTitle[it.cat] || ''));
    list.appendChild(section);
  };

  hookFilterBar(bar, st, draw);
  draw();
}

async function renderCategoryPage(slug) {
  const menu = await loadMenu();
  if (window.cutsReady) await cutsReady;
  const cat  = (menu.categories || []).find(c => c.id === slug);
  const all  = (menu.items || []).filter(it => it.cat === slug);

  const head = $('catTitle');
  const cnt  = $('catCount');
  if (!cat) {
    const hallOnly = (menu.hall_only_cats || []).find(c => c.id === slug);
    if (hallOnly) {
      head.textContent = hallOnly.title;
      cnt.innerHTML = 'Этот раздел доступен только в зале — на доставку и '
        + 'самовывоз мы его не отдаём. '
        + '<button class="link-btn" id="catToHall">Посмотреть меню зала</button>';
      document.title = `${hallOnly.title} — только в зале — Gory Noch`;
      document.getElementById('catToHall')?.addEventListener('click',
        () => VisitMode.set('dinein'));
      return;
    }
    head.textContent = 'Категория не найдена';
    cnt.textContent  = 'Проверьте адрес или вернитесь к меню.';
    document.title = 'Категория не найдена — Gory Noch';
    return;
  }
  document.title = `${cat.title} — Gory Noch`;
  head.innerHTML = titleHtml(cat.title);
  const band = document.getElementById('catHead');
  if (band) {
    band.style.setProperty('--band', `url(/gory-noch-design/assets/images/night/band-${cat.id}.webp)`);
    const star = window.leadDish ? leadDish(all) : null;
    band.querySelector('.cat-head__dish')?.remove();
    if (star) band.insertAdjacentHTML('beforeend', `<img class="cat-head__dish" src="${escapeHtml(cutPhoto(star.photo).lg)}" alt="">`);
  }

  const st = readFilterState();
  st.cat = '';
  const groups = (cat.subs || []).map(s => ({ key: 'sub', id: s.id, title: s.title }));

  const host = $('catalog');
  const bar = document.createElement('div');
  bar.innerHTML = renderFilterBar(st, groups, all, menu, '/gory-noch-design/');
  enhanceSelects(bar);
  const grid = document.createElement('div');
  grid.className = 'grid';
  const panel = document.createElement('section');
  panel.className = 'cat';
  panel.appendChild(grid);
  host.replaceChildren(searchDockEl(), bar, panel);

  const draw = () => {
    newCardScope();
    const found = applyFilters(all, st);
    cnt.textContent = found.length === all.length
      ? `${all.length} ${plural(all.length, 'позиция', 'позиции', 'позиций')} в разделе`
      : `Нашли ${found.length} из ${all.length}`;
    grid.replaceChildren();
    if (!found.length) {
      grid.append(emptyResult(() => {
        Object.assign(st, { q: '', sub: '', facets: [] });
        writeFilterState(st); syncFilterBar(bar, st); draw();
      }));
      return;
    }
    for (const it of found) grid.appendChild(itemCard(it, cat.title));
  };

  hookFilterBar(bar, st, draw);
  draw();
  hookSearchDock();
}

function ingredientCard(ing) {
  const names = (ing.allergens || [])
    .map(c => (window.ALLERGEN_TITLES || {})[c] || c);
  const tip = [ing.note, names.length ? 'Аллерген: ' + names.join(', ') : '']
    .filter(Boolean);

  return `
    <div class="ing${tip.length ? ' has-tip' : ''}" tabindex="${tip.length ? 0 : -1}">
      <div class="ing__pic">
        ${ing.photo
          ? `<img src="${escapeHtml(ing.photo)}" alt="${escapeHtml(ing.name)}" loading="lazy">`
          : `<span class="ing__letter">${escapeHtml(ing.name.slice(0, 1).toUpperCase())}</span>`}
        ${names.length ? '<span class="ing__flag" aria-label="Содержит аллерген">!</span>' : ''}
      </div>
      <div class="ing__name">${escapeHtml(ing.name)}</div>
      ${tip.length ? `<span class="ing__tip" role="tooltip">
        ${tip.map(t => `<span>${escapeHtml(t)}</span>`).join('')}
      </span>` : ''}
    </div>`;
}

function goProduct(item, dir) {
  if (!item) return;
  history.pushState({ productId: item.id }, '', '/gory-noch-design/product/' + encodeURIComponent(item.id));
  renderProductPage(item.id, dir);
}

window.addEventListener('popstate', () => {
  const m = gnPath().match(/^\/product\/([\w-]+)\/?$/);
  if (m && $('product')) renderProductPage(decodeURIComponent(m[1]), 0);
});

function hookProductPaging(prev, next, signal) {
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select')) return;
    if (document.querySelector('.modal.open, .cart.open, .drawer.open')) return;
    if (e.key === 'ArrowLeft')  goProduct(prev, -1);
    if (e.key === 'ArrowRight') goProduct(next, 1);
  }, { signal });

  const SWIPE_MIN = 60;
  const SLOPE_MAX = 0.6;
  let x0 = 0, y0 = 0, tracking = false;

  document.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) { tracking = false; return; }
    if (e.target.closest('.ings, .rail, .flt__chips, .cart__upsell-row, .rrow')) {
      tracking = false;
      return;
    }
    x0 = e.touches[0].clientX;
    y0 = e.touches[0].clientY;
    tracking = true;
  }, { passive: true, signal });

  document.addEventListener('touchend', (e) => {
    if (!tracking) return;
    tracking = false;
    const t = e.changedTouches[0];
    const dx = t.clientX - x0;
    const dy = t.clientY - y0;
    if (Math.abs(dx) < SWIPE_MIN) return;
    if (Math.abs(dy) > Math.abs(dx) * SLOPE_MAX) return;
    goProduct(dx < 0 ? next : prev, dx < 0 ? 1 : -1);
  }, { passive: true, signal });
}

let productScope = null;

const TRAITS = [['strength', 'Крепость'], ['sweetness', 'Сладость'], ['richness', 'Насыщенность']];
const SPARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5c.5 5.6 4.9 10 10.5 10.5-5.6.5-10 4.9-10.5 10.5C11.5 16.9 7.1 12.5 1.5 12 7.1 11.5 11.5 7.1 12 1.5z"/></svg>';
function traitsHtml(it) {
  const t = it.traits || {};
  const rows = TRAITS.filter(([k]) => t[k] >= 1 && t[k] <= 5);
  if (!rows.length) return '';
  return `
    <div class="pd__block">
      <h2>Характеристики</h2>
      <div class="traits">
        ${rows.map(([k, title]) => `
          <div class="traits__row" role="img" aria-label="${title}: ${t[k]} из 5">
            <span class="traits__name">${title}</span>
            <span class="traits__stars">${[1, 2, 3, 4, 5].map(n =>
              `<i class="${n <= t[k] ? 'on' : ''}">${SPARK}</i>`).join('')}</span>
          </div>`).join('')}
      </div>
    </div>`;
}

async function renderProductPage(id, dir = 0) {
  productScope?.abort();
  productScope = new AbortController();
  const signal = productScope.signal;

  window.track?.('item');
  const menu = await loadMenu();
  if (window.cutsReady) await cutsReady;
  const host = $('product');
  const it = (menu.items || []).find(x => x.id === id);
  const cat = (menu.categories || []).find(c => c.id === it?.cat);

  if (!it) {
    document.title = 'Блюдо не найдено — Gory Noch';
    host.innerHTML = `
      <div class="flt__empty" style="margin:60px 0">
        <h3>Блюдо не найдено</h3>
        <p>Возможно, позицию убрали из меню.</p>
        <a class="btn btn-primary" href="/gory-noch-design/">Вернуться в меню</a>
      </div>`;
    return;
  }

  document.title = `${it.name} — Gory Noch`;
  const comp = it.composition || [];
  const allergens = (it.allergens || [])
    .map(c => (menu.allergens || {})[c] || c);
  const nut = it.nutrition || {};
  const NUT = { kcal: 'Ккал', protein: 'Белки, г', fat: 'Жиры, г', carbs: 'Углеводы, г' };
  const badges = badgesHtml(it);

  const siblings = (menu.items || [])
    .filter(x => x.cat === it.cat && !x.out_of_stock);
  const pos = Math.max(0, siblings.findIndex(x => x.id === it.id));
  const prev = siblings[(pos - 1 + siblings.length) % siblings.length] || it;
  const next = siblings[(pos + 1) % siblings.length] || it;

  host.innerHTML = `
    <nav class="crumbs">
      <a class="crumbs__back" href="/gory-noch-design/category/${escapeHtml(it.cat)}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        Назад
      </a>
      <a href="/gory-noch-design/">Меню</a>
      <span>/</span>
      <a href="/gory-noch-design/category/${escapeHtml(it.cat)}">${escapeHtml(cat?.title || '')}</a>
      <span>/</span>
      <b>${escapeHtml(it.name)}</b>
    </nav>

    <article class="pd">
      <div class="pd__photo${it.photo ? ' has-photo' : ''}" style="${posterVar(it.cat)}">
        ${it.photo && window.cutPhoto && cutPhoto(it.photo)
          ? `<img class="is-cut" src="${escapeHtml(cutPhoto(it.photo).lg)}" alt="${escapeHtml(it.name)}" onerror="cutFallback(this,'${escapeHtml(it.photo)}','pd__mark')">`
          : it.photo
          ? `<img class="is-raw" src="${escapeHtml(it.photo)}" alt="${escapeHtml(it.name)}" onerror="imgFallback(this,'pd__mark')">`
          : '<img class="pd__mark" src="/gory-noch-design/assets/images/logo-mark.png" alt="">'}
      </div>

      <div class="pd__info">
        <h1 class="pd__name">${escapeHtml(it.name)}${
          badges ? `<span class="pd__badges">${badges}</span>` : ''}</h1>
        ${it.weight ? `<div class="pd__weight">${escapeHtml(it.weight)}</div>` : ''}

        ${traitsHtml(it)}

        ${comp.length ? `
          <div class="pd__block">
            <div class="pd__block-head">
              <h2>Состав</h2>
              <div class="pd__nav">
                <button type="button" data-scroll="-1" aria-label="Влево">‹</button>
                <button type="button" data-scroll="1" aria-label="Вправо">›</button>
              </div>
            </div>
            <div class="ings" id="ingRow">${comp.map(ingredientCard).join('')}</div>
          </div>`
        : it.desc
          ? `<p class="pd__desc">${escapeHtml(it.desc)}</p>`
          : DRINK_CATS.has(it.cat) ? ''
          : '<p class="pd__desc">Состав уточним по телефону.</p>'}

        ${it.extras ? `
        <div class="pd__block">
          <h2>${escapeHtml(it.extras.title)}</h2>
          <ul class="allergen-list">${(it.extras.lines || []).map(l =>
            `<li>${escapeHtml(l.name)}${l.price ? ' — ' + escapeHtml(String(l.price)) + ' ₽' : ''}</li>`).join('')}</ul>
        </div>` : ''}

        <div class="pd__block">
          ${allergens.length ? `
            <h2>Аллергены</h2>
            <ul class="allergen-list">${allergens.map(a => `<li>${escapeHtml(a)}</li>`).join('')}</ul>` : ''}
          <p class="note">${allergens.length ? `Блюда готовятся на общей кухне, следовые количества других
            аллергенов не исключены. ` : ''}Просьба предупреждать сотрудника об имеющейся у вас
            аллергии на определённые продукты.</p>
        </div>

        ${Object.keys(nut).length ? `
          <div class="pd__block">
            <h2>Пищевая ценность <span class="muted" style="font-weight:400">на 100 г</span></h2>
            <div class="nut">
              ${Object.entries(NUT).filter(([k]) => nut[k] !== undefined).map(([k, t]) => `
                <div class="nut__cell"><b>${nut[k]}</b><span>${escapeHtml(t)}</span></div>`).join('')}
            </div>
          </div>` : ''}

        ${(it.mod_groups || []).length ? `
          <div class="pd__block">
            <h2>Выбор</h2>
            <div class="pd__mods">
              ${(it.mod_groups || []).map((g, gi) => `
                <div class="pd__mod" data-mod-row="${gi}">
                  <span class="pd__mod-name">${escapeHtml(g.name)}${
                    g.required ? ' <span class="req">*</span>' : ''}</span>
                  <div class="pd__mod-pick" data-mod="${gi}"></div>
                </div>`).join('')}
            </div>
          </div>` : ''}

        <div class="pd__buy">
          <div class="pd__price">${it.no_price ? 'Цена по выбору' : rub(it.price)}</div>
          <div id="pdAction"></div>
          <button class="pd__fav" type="button" id="pdFav" aria-label="В избранное">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
          </button>
        </div>
      </div>
    </article>

    <section class="cat" id="pdAlso"></section>

    `;

  if (siblings.length > 1) {
    const peek = (x, side) => `
      <a class="pd-nav pd-nav--${side}" href="/gory-noch-design/product/${encodeURIComponent(x.id)}"
         aria-label="${side === 'prev' ? 'Предыдущее' : 'Следующее'} блюдо: ${escapeHtml(x.name)}"
         title="${escapeHtml(x.name)}">
        ${x.photo ? `<img src="${escapeHtml(x.photo_sm || x.photo)}" alt="" loading="lazy">`
                  : '<span class="pd-nav__mark"><img src="/gory-noch-design/assets/images/logo-mark.png" alt=""></span>'}
      </a>`;
    const pd = host.querySelector('.pd');
    pd?.insertAdjacentHTML('afterbegin', peek(prev, 'prev') + peek(next, 'next'));
    const photo = host.querySelector('.pd__photo');
    const placePeeks = () => {
      if (!pd) return;
      if (photo) pd.style.setProperty('--pd-photo-h', photo.offsetHeight + 'px');
      const field = (document.documentElement.clientWidth - pd.getBoundingClientRect().width) / 2;
      const v = Math.min(Math.floor(field - 10), 160);
      pd.style.setProperty('--peek-v', Math.max(v, 0) + 'px');
      pd.style.setProperty('--pd-field', Math.max(field, 0) + 'px');
      pd.querySelectorAll('.pd-nav').forEach(a => { a.hidden = v < 36; });
    };
    placePeeks();
    requestAnimationFrame(placePeeks);
    window.addEventListener('resize', placePeeks, signal ? { signal } : false);
  }

  const slot = $('pdAction');
  const groups = it.mod_groups || [];
  const picks = groups.map((g, gi) => dropdown(
    host.querySelector(`[data-mod="${gi}"]`),
    [{ value: '', label: 'Не выбрано' }]
      .concat((g.options || []).map(o => ({ value: o.id, label: o.name }))), ''));

  const chosen = () => groups.map((g, gi) => {
    const o = (g.options || []).find(x => x.id === picks[gi]?.value);
    return o ? { id: o.id, name: o.name, group: g.id } : null;
  }).filter(Boolean);

  const missing = () => groups
    .map((g, gi) => (g.required && !picks[gi]?.value ? gi : -1))
    .filter(gi => gi >= 0);

  const askToPick = (gis) => {
    const rows = gis.map(gi => host.querySelector(`[data-mod-row="${gi}"]`)).filter(Boolean);
    rows.forEach(r => { r.classList.remove('is-need'); void r.offsetWidth; r.classList.add('is-need'); });
    rows[0]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    rows[0]?.querySelector('select')?.focus({ preventScroll: true });
  };

  const drawAction = () => {
    if (it.out_of_stock) {
      slot.innerHTML = `<span class="dine-in dine-in--lg">Нет в наличии</span>`;
      return;
    }
    if (it.no_price) {
      slot.innerHTML = `<span class="dine-in dine-in--lg">Уточните у официанта</span>`;
      return;
    }
    if (isDineIn(it)) {
      slot.innerHTML = `<span class="dine-in dine-in--lg">${escapeHtml(DINE_IN.note)}</span>`;
      return;
    }
    const picked = groups.length ? chosen() : null;
    const need = missing();
    const key = Cart.key(it.id, picked);
    const inCart = need.length ? null : Cart.items()[key];
    if (!inCart) {
      slot.innerHTML = `<button class="btn btn-primary pd__add" type="button">В корзину</button>
        ${need.length ? `<div class="pd__need">Сначала выберите: ${
          need.map(gi => escapeHtml(groups[gi].name)).join(', ')}</div>` : ''}`;
    } else {
      slot.innerHTML = `<div class="qty qty--lg">
        <button data-a="-" aria-label="Убрать">${SVG.minus}</button>
        <b>${inCart.qty}</b>
        <button data-a="+" aria-label="Добавить">${SVG.plus}</button>
      </div>`;
    }
  };
  slot.addEventListener('click', (e) => {
    if (e.target.closest('.pd__add')) {
      const gis = missing();
      if (gis.length) { askToPick(gis); return; }
      Cart.add(it, chosen());
      return;
    }
    const step = e.target.closest('[data-a]');
    if (!step) return;
    const key = Cart.key(it.id, groups.length ? chosen() : null);
    const line = Cart.items()[key];
    if (line) Cart.set(key, line.qty + (step.dataset.a === '+' ? 1 : -1));
  }, { signal });
  drawAction();
  document.addEventListener('cart:update', drawAction, { signal });
  host.querySelectorAll('[data-mod]').forEach(dd => dd.addEventListener('dd:change', () => {
    drawAction();
    if (!missing().length) {
      document.querySelector('.pd__buy')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }));

  const fav = $('pdFav');
  const drawFav = () => fav.classList.toggle('active', Favs.has(it.id));
  drawFav();
  document.addEventListener('favs:update', drawFav, { signal });
  fav.onclick = () => {
    if (!getAuth()?.phone) { openModal('profile'); return; }
    Favs.toggle(it.id);
  };

  const row = $('ingRow');
  const ingNav = host.querySelector('.pd__nav');
  const syncIngNav = () => {
    if (!row || !ingNav) return;
    ingNav.style.display = (row.scrollWidth > row.clientWidth + 2) ? '' : 'none';
  };
  host.querySelectorAll('[data-scroll]').forEach(b => b.addEventListener('click', () => {
    row?.scrollBy({ left: Number(b.dataset.scroll) * 280, behavior: 'smooth' });
  }));
  syncIngNav();
  requestAnimationFrame(syncIngNav);
  window.addEventListener('resize', syncIngNav, signal ? { signal } : false);

  if (siblings.length > 1) hookProductPaging(prev, next, signal);

  host.querySelectorAll('.pd-nav').forEach(a => a.addEventListener('click', (e) => {
    e.preventDefault();
    goProduct(a.classList.contains('pd-nav--next') ? next : prev,
              a.classList.contains('pd-nav--next') ? 1 : -1);
  }, { signal }));

  if (dir) {
    const art = host.querySelector('.pd');
    art?.classList.add(dir > 0 ? 'pd--in-right' : 'pd--in-left');
  }
  if (dir !== 0) window.scrollTo({ top: 0, behavior: 'smooth' });

  try {
    const by = (menu.recs || {}).by_item || {};
    const have = new Map((menu.items || []).map(x => [x.id, x]));
    const ids = [...(by[it.id] || [])];
    for (const [k, v] of Object.entries(by)) if (v.includes(it.id) && !ids.includes(k)) ids.push(k);
    const pairs = ids.map(i => have.get(i)).filter(x => x && x.id !== it.id && !x.out_of_stock);
    $('pdPair')?.remove();
    if (pairs.length && $('pdAlso')) {
      const box = document.createElement('section');
      box.id = 'pdPair';
      box.className = $('pdAlso').className;
      newCardScope();
      box.innerHTML = `
        <div class="cat__head"><h2 class="cat__title">${it.dine_in ? 'Сочетается с' : 'К этому блюду подойдёт'}</h2></div>
        <div class="rec"><div class="rec__row"></div></div>`;
      const prow = box.querySelector('.rec__row');
      for (const x of pairs.slice(0, 12)) prow.appendChild(itemCard(x, ''));
      $('pdAlso').insertAdjacentElement('beforebegin', box);
    }
  } catch (e) {  }

  const also = (menu.items || [])
    .filter(x => x.cat === it.cat && x.id !== it.id && !x.out_of_stock)
    .sort((a, b) => hitRank(a) - hitRank(b))
    .slice(0, 12);
  if (also.length) {
    newCardScope();
    $('pdAlso').innerHTML = `
      <div class="cat__head">
        <h2 class="cat__title">Рекомендуем</h2>
        <a class="cat__count" href="/gory-noch-design/category/${escapeHtml(it.cat)}">Весь раздел →</a>
      </div>
      <div class="rec">
        <button class="rec__nav rec__nav--prev" type="button" data-dir="-1" aria-label="Назад">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        <div class="rec__row"></div>
        <button class="rec__nav rec__nav--next" type="button" data-dir="1" aria-label="Дальше">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
      </div>`;
    const row = $('pdAlso').querySelector('.rec__row');
    for (const x of also) row.appendChild(itemCard(x, cat?.title || ''));
    const navs = [...$('pdAlso').querySelectorAll('.rec__nav')];
    const sync = () => {
      const max = row.scrollWidth - row.clientWidth - 2;
      navs[0].hidden = row.scrollLeft <= 2;
      navs[1].hidden = row.scrollLeft >= max;
    };
    navs.forEach(b => b.addEventListener('click', () => {
      row.scrollBy({ left: Number(b.dataset.dir) * row.clientWidth * 0.9, behavior: 'smooth' });
    }, { signal }));
    row.addEventListener('scroll', sync, { passive: true, signal });
    window.addEventListener('resize', sync, { signal });
    sync(); requestAnimationFrame(sync);
  }
}

async function boot() {
  let cats = [];
  let activeCat = pageMode.mode === 'category' ? pageMode.slug : '';
  try {
    const menu = await loadMenu();
    cats = (menu.categories || []).slice().sort((a, b) => (a.sort || 0) - (b.sort || 0));
    const onMenu = new Set((menu.items || []).map(x => x.id));
    for (const line of Object.values(Cart.items())) {
      if (!onMenu.has(line.id)) Cart.set(line.key || line.id, 0);
    }
    if (pageMode.mode === 'product') {
      activeCat = (menu.items || []).find(x => x.id === pageMode.slug)?.cat || '';
    }
  } catch (e) {
    console.warn('menu load failed', e);
    window.showNetHint?.();
  }
  Splash.set(55);

  if (window.testModeBar) testModeBar();
  if ($('hdrHost'))    $('hdrHost').outerHTML    = renderHeader('menu');
  if ($('railSlot') && cats.length) $('railSlot').innerHTML = renderRail(cats, activeCat);
  fillDrawerCats(cats, activeCat);
  $('railHost')?.remove();
  if ($('modalHost'))  $('modalHost').outerHTML  = renderModal();
  if ($('cookieHost')) $('cookieHost').outerHTML = renderCookieBanner();
  if ($('footerHost')) $('footerHost').outerHTML = renderFooter();

  hookHeader();
  hookCookie();
  hookBanners();

  Splash.set(80);

  if (pageMode.mode === 'index')    await renderIndexCatalog();
  if (pageMode.mode === 'category') await renderCategoryPage(pageMode.slug);
  if (pageMode.mode === 'product')  await renderProductPage(pageMode.slug);

  Splash.done();
  scrollToHash();
  window.maybeShowRestModal?.();
  askSurveyIfDelivered();
}

function scrollToHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  const el = id && document.getElementById(id);
  if (el) requestAnimationFrame(() => el.scrollIntoView({ block: 'start' }));
}

async function askSurveyIfDelivered() {
  const queue = (window.OrderSurvey?.list() || []).slice(-3);
  if (!queue.length) return;
  if (document.getElementById('visitGate')) return;
  for (const id of queue.reverse()) {
    try {
      const r = await fetch('/api/order/' + encodeURIComponent(id));
      if (!r.ok) {
        if (r.status === 404) window.OrderSurvey.remove(id);
        continue;
      }
      if (window.maybeAskOrderSurvey(await r.json())) return;
    } catch { return; }
  }
}

boot();
