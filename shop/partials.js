

const CART_KEY   = 'gorynoch.cart.v4';
const FULF_KEY   = 'gorynoch.fulf.v1';
function bonusFmt(value) {
  const n = Math.round((Number(value) || 0) * 10) / 10;
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(n);
}
window.bonusFmt = bonusFmt;

const ACTIVE_KEY = 'gorynoch.active_order.v1';
window.showNetHint = function showNetHint(note) {
  if (document.getElementById('netHint')) return;
  const box = document.createElement('div');
  box.id = 'netHint';
  box.className = 'net-hint';
  box.innerHTML = `
    <div class="net-hint__body">
      <b>Не получилось связаться с сайтом</b>
      <span>${escapeHtml(note || 'Если включён VPN — выключите его и обновите страницу: через него заказ не проходит.')}</span>
    </div>
    <button type="button" class="net-hint__close" aria-label="Закрыть">×</button>`;
  document.body.appendChild(box);
  box.querySelector('.net-hint__close').onclick = () => box.remove();
};

const SRC_KEY = 'gorynoch.src.v1';
const SRC_TTL_MS = 30 * 24 * 3600 * 1000;
window.VisitSource = {
  catch() {
    try {
      const q = new URLSearchParams(location.search);
      const source = (q.get('utm_source') || q.get('from') || '').slice(0, 60);
      if (!source) return;
      const was = this.get();
      if (was && was.source) return;
      localStorage.setItem(SRC_KEY, JSON.stringify({
        source,
        medium: (q.get('utm_medium') || '').slice(0, 60),
        campaign: (q.get('utm_campaign') || '').slice(0, 80),
        at: Date.now(),
      }));
    } catch {}
  },
  get() {
    try {
      const raw = JSON.parse(localStorage.getItem(SRC_KEY) || 'null');
      if (!raw || !raw.source) return null;
      if (Date.now() - (raw.at || 0) > SRC_TTL_MS) return null;
      return raw;
    } catch { return null; }
  },
};
VisitSource.catch();

window.track = function (step) {
  try {
    const k = 'gn_tr_' + step;
    if (sessionStorage.getItem(k)) return;
    sessionStorage.setItem(k, '1');
    let sid = localStorage.getItem('gn_sid');
    if (!sid) {
      sid = Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('gn_sid', sid);
    }
    const body = JSON.stringify({ step, sid });
    if (!(navigator.sendBeacon && navigator.sendBeacon('/api/track', new Blob([body], { type: 'application/json' })))) {
      fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true });
    }
  } catch {}
};

const VISIT_KEY  = 'gorynoch.visit.v1';
const VISIT_SWITCH = 'gorynoch.visit.switch';

const UNLOCK_KEY = 'gorynoch.unlock.v1';
const deliveryOpen = () => {
  if (document.body?.dataset.delivery === 'open') return true;
  try { return localStorage.getItem(UNLOCK_KEY) === '1'; } catch { return false; }
};

const SITE_DELIVERY = (() => {
  try { return (JSON.parse(document.body?.dataset.site || '{}') || {}).delivery || {}; } catch { return {}; }
})();
const MIN_ORDER = Number(SITE_DELIVERY.min_order) || 0;
const FREE_FROM = Number(SITE_DELIVERY.free_from) || Infinity;

const $ = (id) => document.getElementById(id);
const rub = (n) => new Intl.NumberFormat('ru-RU').format(n) + ' ₽';

let MENU_CACHE = null;

function adoptMenu(data) {
  window.ALLERGEN_TITLES = data.allergens || {};
  MENU_CACHE = forVisit(data);
  return MENU_CACHE;
}

function forVisit(data) {
  if (isMenuOnly()) return data;
  const items = (data.items || []).filter(it => !it.dine_in);
  const alive = new Set(items.map(it => it.cat));
  const subs = new Set(items.map(it => it.cat + '|' + it.sub));
  return { ...data, items,
           categories: (data.categories || []).filter(c => alive.has(c.id)).map(c => {
             const left = (c.subs || []).filter(s => subs.has(c.id + '|' + s.id));
             return { ...c, subs: left.length > 1 ? left : [] };
           }),
           hall_only_cats: (data.categories || []).filter(c => !alive.has(c.id))
                             .map(c => ({ id: c.id, title: c.title })) };
}

const menuUrl = () => '/api/menu?loc=' + encodeURIComponent((getLocation() || {}).id || '');

async function loadMenu() {
  if (MENU_CACHE) return MENU_CACHE;
  return adoptMenu(await (await fetch(menuUrl())).json());
}
document.addEventListener('loc:update', () => { MENU_CACHE = null; });

function isEntering() {
  try {
    if (sessionStorage.getItem(VISIT_SWITCH)) {
      sessionStorage.removeItem(VISIT_SWITCH);
      return false;
    }
  } catch {}
  const nav = performance.getEntriesByType('navigation')[0];
  if (nav && nav.type === 'reload') return true;
  const ref = document.referrer;
  if (!ref) return true;
  try { return new URL(ref).origin !== location.origin; } catch { return true; }
}

const SPLASH_MIN_MS = 550;

const Splash = {
  el: null,
  init() {
    this.el = document.getElementById('splash');
    if (!this.el) return;
    if (!isEntering()) { this.el.remove(); this.el = null; return; }
    this._t0 = Date.now();
    this.set(12);
    this._t = setInterval(() => this.set(Math.min(90, this._p + 2)), 220);
    addEventListener('load', () => this.done(), { once: true });
  },
  _p: 0,
  set(p) {
    this._p = Math.max(this._p, Math.round(p));
    this.el?.style.setProperty('--p', this._p + '%');
  },
  done() {
    clearInterval(this._t);
    if (!this.el || this._closing) return;
    this._closing = true;
    const wait = Math.max(0, SPLASH_MIN_MS - (Date.now() - this._t0));
    setTimeout(() => {
      this.set(100);
      setTimeout(() => this.el?.classList.add('is-done'), 220);
      setTimeout(() => { this.el?.remove(); this.el = null; }, 740);
    }, wait);
  },
};
Splash.init();

const DINE_IN = { note: 'Только в зале' };
const isDineIn = (it) => !!it?.dine_in;

function modsLine(it) {
  const names = (it.mods || []).map(m => m && m.name).filter(Boolean);
  return names.length
    ? `<div class="cart-line__mods">${escapeHtml(names.join(' · '))}</div>`
    : '';
}

const PACKING_PHOTOS = [
  [/пакет/i,                      '/gory-noch-design/assets/images/packing/paket.webp?v=3'],
  [/^\s*палочк/i,                 '/gory-noch-design/assets/images/packing/palochki.webp?v=3'],
  [/ложк/i,                       '/gory-noch-design/assets/images/packing/lozhka.webp?v=3'],
  [/вилк|нож/i,                   '/gory-noch-design/assets/images/packing/vilka.webp?v=3'],
  [/соев|бутыл/i,                 '/gory-noch-design/assets/images/menu/sous-soevyy.webp'],
];
function packingPhoto(name) {
  const text = String(name || '');
  for (const [rx, url] of PACKING_PHOTOS) if (rx.test(text)) return url;
  return '';
}

function cartPhoto(it) {
  const fresh = (MENU_CACHE?.items || []).find(x => x.id === it.id)?.photo;
  return packingPhoto(it.name) || fresh || it.photo || '';
}

const Cart = {
  _read()  { try { return JSON.parse(localStorage.getItem(CART_KEY) || '{}'); } catch { return {}; } },
  _write(s){ localStorage.setItem(CART_KEY, JSON.stringify(s)); document.dispatchEvent(new Event('cart:update')); },
  _priceOf(it) {
    const fresh = (MENU_CACHE && MENU_CACHE.items || []).find(x => x.id === it.id);
    return fresh && fresh.price > 0 ? fresh.price : it.price;
  },
  items()  {
    const raw = this._read().items || {};
    const out = {};
    for (const [k, it] of Object.entries(raw)) out[k] = { ...it, price: this._priceOf(it) };
    return out;
  },
  count()  { return Object.values(this.items()).reduce((n, it) => n + it.qty, 0); },
  total()  { return Object.values(this.items()).reduce((n, it) => n + it.qty * it.price, 0); },
  key(id, mods) {
    const ids = (mods || []).map(m => m && m.id).filter(Boolean).sort();
    return ids.length ? id + '#' + ids.join(',') : id;
  },
  add(it, mods)  {
    if (isDineIn(it)) return;
    if (it.no_price || !(it.price > 0)) return;
    if (isMenuOnly()) return;
    window.track?.('cart');
    const s = this._read(); s.items = s.items || {};
    const k = this.key(it.id, mods);
    s.items[k] = s.items[k]
      ? { ...s.items[k], qty: s.items[k].qty + 1 }
      : { key: k, id: it.id, name: it.name, price: it.price, qty: 1,
          iiko_id: it.iiko_id, cat: it.cat, weight: it.weight,
          photo: it.photo || '', mods: mods || [] };
    this._write(s);
  },
  set(key, qty) {
    const s = this._read(); s.items = s.items || {};
    if (!s.items[key]) return;
    if (qty <= 0) delete s.items[key]; else s.items[key].qty = qty;
    this._write(s);
  },
  clear() { this._write({ items: {} }); },
};

const Fulfillment = {
  get() { return localStorage.getItem(FULF_KEY) || 'delivery'; },
  set(v) { localStorage.setItem(FULF_KEY, v); document.dispatchEvent(new Event('cart:update')); },
};

const DINEIN_TTL_MS = 12 * 3600 * 1000;
function visitRead() {
  try {
    const raw = JSON.parse(localStorage.getItem(VISIT_KEY) || 'null');
    if (raw && (raw.v === 'delivery' || raw.v === 'dinein')) {
      if (raw.v === 'dinein' && !(Date.now() - (raw.at || 0) < DINEIN_TTL_MS)) return '';
      return raw.v;
    }
  } catch {}
  try { return sessionStorage.getItem(VISIT_KEY) || ''; } catch { return ''; }
}
function visitWrite(v) {
  try {
    if (v) localStorage.setItem(VISIT_KEY, JSON.stringify({ v, at: Date.now() }));
    else localStorage.removeItem(VISIT_KEY);
  } catch {}
  try { sessionStorage.removeItem(VISIT_KEY); } catch {}
}
const VisitMode = {
  get() { return visitRead(); },
  set(v) {
    if (v === this.get()) return;
    visitWrite(v);
    window.track?.(v === 'dinein' ? 'hall' : 'delivery');
    try { sessionStorage.setItem(VISIT_SWITCH, '1'); } catch {}
    applyVisitMode(); syncVisitLabel();
    location.reload();
  },
  clear() { visitWrite(''); applyVisitMode(); syncVisitLabel(); },
};

const HALL_IN_GATE = false;
const HALL_GATE_KEY = 'gorynoch.hallgate';
(function applyHallLink() {
  let z = '';
  try { z = new URLSearchParams(location.search).get('zal') || ''; } catch {}
  if (!/^[a-z0-9-]{1,40}$/i.test(z)) return;
  try {
    if (z === '1') {
      sessionStorage.setItem(HALL_GATE_KEY, '1');
      if (visitRead() === 'delivery') visitWrite('');
    } else {
      localStorage.setItem('gorynoch.loc.v2', z);
      visitWrite('dinein');
    }
    const u = new URL(location.href);
    u.searchParams.delete('zal');
    history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
  } catch {}
})();
const hallInGate = () => {
  if (HALL_IN_GATE || !deliveryOpen()) return true;
  try { return sessionStorage.getItem(HALL_GATE_KEY) === '1'; } catch { return false; }
};

function applyVisitMode() {
  window.track?.('visit');
  { const m = VisitMode.get(); if (m) window.track?.(m === 'dinein' ? 'hall' : 'delivery'); }
  document.body.classList.toggle('gn-menu-only', VisitMode.get() === 'dinein');
}
const isMenuOnly = () => VisitMode.get() === 'dinein';
const profileOn = () => document.body?.dataset.profile !== 'off';
const deliveryInfoOn = () => document.body.dataset.deliveryInfo !== 'off';

const VISIT_LABEL = { delivery: 'Доставка', dinein: 'В зале' };
function syncVisitLabel() {
  const el = document.getElementById('hdrVisitLabel');
  if (!el) return;
  const mode = VisitMode.get();
  let text = VISIT_LABEL[mode] || 'Способ заказа';
  if (mode === 'dinein' && LOCATIONS.length > 1) {
    const loc = getLocation();
    if (loc?.name) text += ' · ' + loc.name;
  }
  el.textContent = text;
}
document.addEventListener('loc:update', syncVisitLabel);

if (!deliveryOpen() && VisitMode.get() === 'delivery') {
  visitWrite('dinein');
}

if (isMenuOnly() && /^\/checkout(\.html)?\/?$/.test(gnPath())) {
  location.replace('/gory-noch-design/');
}
applyVisitMode();

function gateAddress(addr) {
  return String(addr || '')
    .replace(/^\s*г\.?\s*Кемерово\s*,\s*/i, '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .replace(/,\s+(?=\d)/g, ', ')
    .trim();
}

function gateVenues() {
  const byAddr = new Map();
  for (const l of LOCATIONS) {
    const key = gateAddress(l.address);
    const prev = byAddr.get(key);
    if (!prev || (l.default && !prev.default)) byAddr.set(key, l);
  }
  return [...byAddr.entries()].map(([addr, loc]) => ({ addr, id: loc.id }));
}

function renderVisitGate() {
  if (VisitMode.get()) return '';
  if (/^\/legal\//.test(gnPath())) return '';
  if (/^\/status(\.html)?\/?$/.test(gnPath())) return '';
  if (/^\/bonus(\.html)?\/?$/.test(gnPath())) return '';
  return `
    <div class="gate" id="visitGate" role="dialog" aria-modal="true" aria-label="Как будете есть">
      <div class="gate__card">
        <img class="gate__logo" src="/gory-noch-design/assets/images/logo-primary-vertical.png" alt="Gory Noch">
        <h2 class="gate__title" id="gateTitle">Где будете есть?</h2>
        <p class="gate__sub" id="gateSub">Подскажем меню под ваш случай.</p>
        <div class="gate__opts" id="gateModes">
          ${deliveryOpen() ? `
          <button class="gate__opt" type="button" data-visit="delivery">
            <span class="gate__ico">${SVG.cart}</span>
            <b>Доставка и самовывоз</b>
            <span class="muted">Привезём по Кемерову или подготовим с собой</span>
          </button>` : `
          <div class="gate__opt is-soon" aria-disabled="true">
            <span class="gate__ico">${SVG.cart}</span>
            <b>Доставка и самовывоз <span class="gate__soon">Скоро</span></b>
            <span class="muted">Пока не принимаем заказы — готовим запуск</span>
          </div>`}
          ${hallInGate() ? `<button class="gate__opt" type="button" data-visit="dinein">
            <span class="gate__ico">${SVG.pin}</span>
            <b>В зале</b>
            <span class="muted">Ваш доступ к нашему онлайн меню</span>
          </button>` : ''}
        </div>
        <div class="gate__opts" id="gateLocs" hidden>
          ${gateVenues().map(v => `
            <button class="gate__opt gate__opt--addr" type="button" data-gate-loc="${escapeHtml(v.id)}">
              <span class="gate__ico">${SVG.pin}</span>
              <b>${escapeHtml(v.addr)}</b>
            </button>`).join('')}
        </div>
        <div class="gate__addr" id="gateAddr" hidden>
          <div class="gate__row">
            <input id="gateAddrInput" type="text" autocomplete="off" enterkeyhint="next"
                   placeholder="Улица" aria-label="Улица">
            <input id="gateHouse" type="text" autocomplete="off" inputmode="text" maxlength="12"
                   enterkeyhint="done" placeholder="Дом" aria-label="Номер дома">
          </div>
          <div class="gate__sug hidden" id="gateSug"></div>
          <div class="gate__note" id="gateNote" hidden></div>
          <button class="btn btn-primary gate__go" type="button" id="gateAddrGo" disabled>Показать меню</button>
          <button class="gate__skip" type="button" id="gateAddrPickup">Заберу сам — выбрать точку</button>
        </div>
      </div>
    </div>`;
}

function hookVisitGate() {
  const gate = document.getElementById('visitGate');
  if (!gate) return;
  const locs = gate.querySelector('#gateLocs');
  const title = gate.querySelector('#gateTitle');
  const sub = gate.querySelector('#gateSub');
  let locPurpose = 'dinein';
  hookGateAddress(gate, () => {
    locPurpose = 'pickup';
    gate.querySelector('#gateAddr').hidden = true;
    if (title) title.textContent = 'Откуда заберёте заказ?';
    if (sub) sub.textContent = 'Покажем меню и стоп-лист этой кухни.';
    locs.hidden = false;
  });
  gate.querySelectorAll('[data-visit]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.visit === 'delivery') {
      gate.querySelector('#gateModes')?.setAttribute('hidden', '');
      if (title) title.textContent = 'Куда привезти заказ?';
      if (sub) sub.textContent = 'По адресу подберём ближайшую кухню и покажем её меню.';
      gate.querySelector('#gateAddr').hidden = false;
      gate.querySelector('#gateAddrInput')?.focus();
      return;
    }
    if (b.dataset.visit === 'dinein' && locs && gateVenues().length > 1) {
      gate.querySelector('#gateModes')?.setAttribute('hidden', '');
      locPurpose = 'dinein';
      if (title) title.textContent = 'В каком заведении вы сейчас?';
      if (sub) sub.textContent = 'Покажем меню и стоп-лист этой кухни.';
      locs.hidden = false;
      return;
    }
    VisitMode.set(b.dataset.visit);
    gate.remove();
  }));
  gate.querySelectorAll('[data-gate-loc]').forEach(b => b.addEventListener('click', () => {
    const next = b.dataset.gateLoc;
    const changed = (getLocation() || {}).id !== next;
    setLocation(next);
    if (locPurpose === 'pickup') { try { Fulfillment.set('pickup'); } catch {} }
    VisitMode.set(locPurpose === 'pickup' ? 'delivery' : 'dinein');
    gate.remove();
    if (changed) location.reload();
  }));
}

function phonePretty(raw) {
  const d = String(raw || '').replace(/\D/g, '').replace(/^8/, '7');
  if (d.length !== 11) return String(raw || '');
  return `+7 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7, 9)}-${d.slice(9)}`;
}

let qrLib = null;
function loadQrLib() {
  if (qrLib) return qrLib;
  qrLib = window.qrcode ? Promise.resolve() : new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = '/gory-noch-design/assets/qrcode.min.js';
    s.onload = ok; s.onerror = no;
    document.head.appendChild(s);
  });
  return qrLib;
}

async function drawGuestQr(phone, isCard = false) {
  const box = document.getElementById('pfCardQr');
  if (!box) return;
  const code = String(phone || '').trim();
  const digits = code.replace(/\D/g, '');
  const fail = (why) => {
    box.innerHTML = '<span class="pf-card__noqr">QR не построился</span>';
    try {
      navigator.sendBeacon?.('/api/client-note', new Blob(
        [JSON.stringify({ where: 'guest-qr', why, code_len: digits.length })],
        { type: 'application/json' }));
    } catch {  }
  };
  if (!code || (!(isCard) && digits.length < 6)) { fail('нет номера'); return; }
  try {
    await loadQrLib();
    const q = window.qrcode(0, 'M');
    q.addData(code, /^\d+$/.test(code) ? 'Numeric' : 'Byte');
    q.make();
    const svg = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    if (!svg || svg.indexOf('<svg') !== 0) { fail('пустая картинка'); return; }
    box.innerHTML = svg;
  } catch (e) {
    fail(String(e && e.message || e).slice(0, 120));
  }
}

const SOCIAL_TITLES = {
  vk: 'ВКонтакте · кафе', vk_lounge: 'ВКонтакте · лаунж',
  telegram: 'Telegram', max: 'MAX',
};
function socialsHtml() {
  if (!featOn('show_socials') || !restInfoOn()) return '';
  const soc = SITE.socials || {};
  const rows = Object.keys(SOCIAL_TITLES)
    .filter(k => soc[k])
    .map(k => `<li><a href="${escapeHtml(soc[k])}" target="_blank" rel="noopener">${
      escapeHtml(SOCIAL_TITLES[k])}</a></li>`);
  if (!rows.length) return '';
  return `<div><h4>Мы в сетях</h4><ul>${rows.join('')}</ul></div>`;
}

const GATE_ADDR_KEY = 'gorynoch.addr.v1';
const savedAddress = () => {
  try { return JSON.parse(localStorage.getItem(GATE_ADDR_KEY) || 'null'); }
  catch { return null; }
};

function nearestVenue(lat, lon) {
  const able = LOCATIONS.filter(l => l.delivery !== false);
  const pool = able.length ? able : LOCATIONS;
  let best = pool[0], bestD = Infinity;
  for (const l of pool) {
    if (l.lat == null || l.lon == null) continue;
    const dLat = (l.lat - lat) * Math.PI / 180;
    const dLon = (l.lon - lon) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat * Math.PI / 180)
              * Math.cos(l.lat * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    const d = 12742 * Math.asin(Math.sqrt(a));
    if (d < bestD) { bestD = d; best = l; }
  }
  return best;
}

function cleanHouse(v) {
  return String(v || '')
    .replace(/[^0-9А-Яа-яЁёA-Za-z/ .-]/g, '')
    .replace(/\s*\/\s*/g, '/')
    .replace(/^\s+/, '')
    .replace(/\s{2,}/g, ' ')
    .slice(0, 12);
}

function splitAddress(text) {
  const t = String(text || '').replace(/^\s*г\.?\s*Кемерово\s*,\s*/i, '').trim();
  const m = t.match(/^(.*?)[\s,]+((?:д\.?\s*)?\d[\dА-Яа-яЁёA-Za-z/ .-]*)$/);
  if (!m) return { street: t, house: '' };
  return { street: m[1].replace(/[\s,]+$/, ''), house: cleanHouse(m[2].replace(/^д\.?\s*/i, '')) };
}

function bindStreetHouse(o) {
  const { input, house, box } = o;
  const itemClass = o.itemClass || '';
  const say = o.say || (() => {});
  let street = null, items = [];
  let sTimer = null, hTimer = null, sSeq = 0, hSeq = 0, sBusy = false;
  const lost = () => { o.onReset && o.onReset(); };

  const locate = () => {
    clearTimeout(hTimer);
    lost();
    const h = house.value.trim();
    if (!street || !h) { say(''); return; }
    if (!/^\d/.test(h)) { say('Номер дома начинается с цифры', true); return; }
    hTimer = setTimeout(async () => {
      const my = ++hSeq;
      say('Ищем дом…');
      let d = null;
      try {
        const r = await fetch('/api/geo/suggest?' + new URLSearchParams(
          { street: street.street, house: h, town: street.town || '' }));
        d = r.ok ? await r.json() : null;
      } catch { d = null; }
      if (my !== hSeq) return;
      if (!d || !d.ok) {
        say(d && d.error === 'bad_input'
          ? 'Проверьте номер дома: например 5, 12А, 31/1 или 7 к2'
          : 'Не получилось найти адрес, попробуйте ещё раз', true);
        return;
      }
      say(d.exact ? '' : 'Такого дома нет на карте. Проверьте номер — если всё верно, продолжайте.');
      o.onFound && o.onFound({ address: d.address, lat: d.lat, lon: d.lon,
                               street: d.street, house: d.house, exact: !!d.exact,
                               location_id: d.location_id || '' });
    }, 450);
  };

  const pick = it => {
    street = { street: it.street, town: it.town };
    input.value = it.label;
    box.classList.add('hidden');
    house.focus();
    locate();
  };

  const showStreets = () => {
    box.innerHTML = items.map((it, i) =>
      `<button type="button" class="${itemClass}" data-sug="${i}">${escapeHtml(it.label)}</button>`).join('');
    box.classList.toggle('hidden', !items.length);
    box.querySelectorAll('[data-sug]').forEach(b => b.addEventListener('click',
      () => pick(items[Number(b.dataset.sug)])));
  };

  input.addEventListener('input', () => {
    street = null; lost(); say('');
    const m = input.value.match(/^(.*?[А-Яа-яЁёA-Za-z.])\s*,?\s*(\d[\dА-Яа-яЁёA-Za-z/ .-]*)$/);
    let moved = false;
    if (m && m[1].trim().length >= 2) {
      input.value = m[1].replace(/[\s,]*(?:дом|д)\.?$/i, '').replace(/[\s,]+$/, '');
      house.value = cleanHouse(m[2]);
      moved = true;
    }
    const q = input.value.trim();
    clearTimeout(sTimer);
    if (q.length < 2) { items = []; sBusy = false; showStreets(); return; }
    sBusy = true;
    if (moved) house.focus();
    sTimer = setTimeout(async () => {
      const my = ++sSeq;
      let got = null;
      try {
        const r = await fetch('/api/geo/suggest?street=' + encodeURIComponent(q));
        const d = r.ok ? await r.json() : null;
        got = d && !d.error ? (d.items || []) : null;
      } catch { got = null; }
      if (my !== sSeq) return;
      sBusy = false;
      if (!got) { items = []; showStreets(); say('Подсказки не загрузились, попробуйте ещё раз', true); return; }
      items = got;
      const same = items.find(it => it.label.toLowerCase() === q.toLowerCase());
      if (same || items.length === 1) { pick(same || items[0]); return; }
      showStreets();
      if (!items.length) say('Не нашли такую улицу. Проверьте название — без номера дома.', true);
      else if (moved) { input.focus(); say('Выберите улицу из списка'); }
    }, 250);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && items.length) { e.preventDefault(); pick(items[0]); }
  });
  house.addEventListener('focus', () => {
    if (street || sBusy) return;
    if (items.length === 1) pick(items[0]);
    else if (input.value.trim()) { input.focus(); say('Сначала выберите улицу из списка', true); }
  });
  house.addEventListener('input', () => {
    const v = cleanHouse(house.value);
    if (v !== house.value) house.value = v;
    locate();
  });
  document.addEventListener('click', (e) => {
    if (!box.contains(e.target) && e.target !== input) box.classList.add('hidden');
  });

  return {
    fill(st, h) {
      street = st ? { street: st, town: 'Кемерово' } : null;
      input.value = st || '';
      house.value = cleanHouse(h || '');
      box.classList.add('hidden');
      say('');
    },
    hasStreet: () => !!street,
  };
}
window.bindStreetHouse = bindStreetHouse;
window.splitAddress = splitAddress;

function hookGateAddress(gate, onPickup) {
  const input = gate.querySelector('#gateAddrInput');
  const house = gate.querySelector('#gateHouse');
  const box = gate.querySelector('#gateSug');
  const note = gate.querySelector('#gateNote');
  const go = gate.querySelector('#gateAddrGo');
  if (!input || !house) return;
  let chosen = null;

  const say = (text, bad) => {
    note.hidden = !text;
    note.textContent = text || '';
    note.classList.toggle('is-bad', !!bad);
  };

  const apply = () => {
    if (!chosen) return;
    try { localStorage.setItem(GATE_ADDR_KEY, JSON.stringify(chosen)); } catch {}
    const byZone = chosen.location_id && LOCATIONS.find(l => l.id === chosen.location_id);
    const near = byZone || nearestVenue(chosen.lat, chosen.lon);
    if (near) setLocation(near.id);
    try { Fulfillment.set('delivery'); } catch {}
    VisitMode.set('delivery');
    gate.remove();
  };

  bindStreetHouse({
    input, house, box, say,
    onReset: () => { chosen = null; go.disabled = true; },
    onFound: (found) => { chosen = found; go.disabled = false; },
  });
  house.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !go.disabled) apply(); });
  go.addEventListener('click', apply);
  gate.querySelector('#gateAddrPickup')?.addEventListener('click', onPickup);
}

const ActiveOrder = {
  set(id) {
    if (id) localStorage.setItem(ACTIVE_KEY, JSON.stringify({ id, at: Date.now() }));
  },
  get() {
    try {
      const d = JSON.parse(localStorage.getItem(ACTIVE_KEY) || 'null');
      if (!d?.id) return null;
      if (Date.now() - (d.at || 0) > 24 * 3600 * 1000) { this.clear(); return null; }
      return d;
    } catch { return null; }
  },
  clear() { localStorage.removeItem(ACTIVE_KEY); },
};

window.Cart = Cart;
window.Fulfillment = Fulfillment;
window.ActiveOrder = ActiveOrder;
window.rub = rub;

const plural = (n, one, few, many) => {
  const m = n % 10, m100 = n % 100;
  if (m === 1 && m100 !== 11) return one;
  if (m >= 2 && m <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};

window.SITE = (() => {
  try { return JSON.parse(document.body?.dataset.site || 'null') || {}; } catch { return {}; }
})();
const LOCATIONS_FALLBACK = [
  {
    id: 'nogradskaya-cafe', name: 'Паназия на Ноградской',
    address: 'г. Кемерово, ул. Ноградская, 8', address_short: 'Паназия · Ноградская, 8',
    phone: '+7 (923) 535-40-42', phone_digits: '+79235354042',
    hours: '12:00 — 02:00',
    lat: 55.356838, lon: 86.075598,
    yandex_maps: 'https://yandex.ru/maps/org/gory_noch/131876263993/',
  },
  {
    id: 'moskovsky', name: 'Лаунж на Московском',
    address: 'г. Кемерово, Московский пр-т, 11 (этаж −1)', address_short: 'Лаунж · Московский пр-т, 11',
    phone: '+7 (911) 111-00-42', phone_digits: '+79111110042',
    hours: '12:00 — 02:00',
    lat: 55.353706, lon: 86.146860,
    yandex_maps: 'https://yandex.ru/maps/64/kemerovo/?ll=86.146860%2C55.353706&mode=poi&poi%5Bpoint%5D=86.146860%2C55.353706&poi%5Buri%5D=ymapsbm1%3A%2F%2Forg%3Foid%3D83480765730&z=18.17',
  },
];
window.LOCATIONS = (SITE.locations && SITE.locations.length) ? SITE.locations : LOCATIONS_FALLBACK;

const FEATS = SITE.features || {};
window.featOn = (key) => FEATS[key] !== false;
const restInfoOn = () => featOn('show_restaurant_info');
const phoneLocs = () => restInfoOn() ? LOCATIONS
  : LOCATIONS.filter((l, i) => LOCATIONS.findIndex(x => x.address === l.address) === i);
const phoneLabel = l => restInfoOn() ? l.address_short
  : String(l.address_short || '').split(' · ').pop();

const isAdultLoc = l => l.adult != null ? !!l.adult : /лаунж/i.test(l.name || l.address_short || '');

window.spotCardHtml = function (l) {
  const maps = [
    l.yandex_maps && `<a class="btn btn-primary" href="${escapeHtml(l.yandex_maps)}" target="_blank" rel="noopener">Открыть в Яндекс.Картах</a>`,
    l.twogis && `<a class="btn btn-outline" href="${escapeHtml(l.twogis)}" target="_blank" rel="noopener">Открыть в 2ГИС</a>`,
  ].filter(Boolean).join('');
  return `
    <article class="spot">
      <div class="spot__head">
        <h3 class="spot__name">${escapeHtml(l.address_short)}</h3>
        ${isAdultLoc(l) ? '<span class="spot__age" title="Только для гостей старше 18 лет">18+</span>' : ''}
      </div>
      <ul>
        <li><b>Адрес</b> <span>${escapeHtml(l.address)}</span></li>
        <li><b>Часы</b> <span>${escapeHtml(l.hours)}</span></li>
        <li><b>Телефон</b> <span class="spot__phone"><a href="tel:${escapeHtml(l.phone_digits)}" style="color:var(--brand); font-weight:600">${escapeHtml(l.phone)}</a>${maxLinkHtml(l)}</span></li>
      </ul>
      ${maps ? `<div class="spot__actions">${maps}</div>` : ''}
    </article>`;
};

window.maxLinkHtml = function (l, cls = 'max-link') {
  if (!l.max) return '';
  return `<a class="${cls}" href="${escapeHtml(l.max)}" target="_blank" rel="noopener"
            title="Написать в MAX" aria-label="Написать в MAX: ${escapeHtml(l.address_short || '')}">MAX</a>`;
};

const LOC_KEY = 'gorynoch.loc.v2';
window.getLocation = () => {
  const id = localStorage.getItem(LOC_KEY);
  return LOCATIONS.find(l => l.id === id) || LOCATIONS[0];
};
window.setLocation = (id) => {
  localStorage.setItem(LOC_KEY, id);
  document.dispatchEvent(new Event('loc:update'));
};

const AUTH_KEY = 'gorynoch.auth.v1';
window.getAuth = () => {
  try { return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch { return null; }
};
window.setAuth = (v) => {
  if (v) localStorage.setItem(AUTH_KEY, JSON.stringify(v));
  else localStorage.removeItem(AUTH_KEY);
  document.dispatchEvent(new Event('auth:update'));
};

const FAVS_KEY = 'gorynoch.favs.v1';
window.Favs = {
  _read(){ try { return JSON.parse(localStorage.getItem(FAVS_KEY) || '[]'); } catch { return []; } },
  _write(a){ localStorage.setItem(FAVS_KEY, JSON.stringify(a)); document.dispatchEvent(new Event('favs:update')); },
  has(id){ return this._read().includes(id); },
  toggle(id){
    if (isMenuOnly()) return false;
    const a = this._read();
    const i = a.indexOf(id);
    if (i >= 0) a.splice(i, 1); else a.unshift(id);
    this._write(a);
    return a.includes(id);
  },
  list(){ return this._read(); },
  clear(){ this._write([]); },
};

window.imgFallback = function (img, markClass) {
  img.onerror = null;
  img.src = '/gory-noch-design/assets/images/logo-mark.png';
  img.classList.add(markClass);
  if (img.parentElement) img.parentElement.classList.remove('has-photo');
};

const COMPLAINT_BOOK_URL = 'https://forms.yandex.ru/u/6abce85c068ff03032f2abe3/';

window.SVG = {
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  pin:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 7-8 13-8 13S4 17 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>',
  bell:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  user:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  cart:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
  star:  '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15 8.6 22 9.3 17 14.1 18.2 21 12 17.8 5.8 21 7 14.1 2 9.3 9 8.6"/></svg>',
  chev:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="12" height="12"><polyline points="6 9 12 15 18 9"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="m6 6 12 12M6 18 18 6"/></svg>',
  back:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5m0 0 6-6m-6 6 6 6"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m4 12 5 5L20 6"/></svg>',
  truck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16V6h11v10M14 9h4l3 3.5V16h-2"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/></svg>',
  info:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.4"/></svg>',
  book:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5V5a2 2 0 0 1 2-2h14v15H6.5A2.5 2.5 0 0 0 4 20.5 2.5 2.5 0 0 0 6.5 23H20"/><path d="M9 8h7M9 12h5"/></svg>',
  gift:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>',
  menu:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  plus:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M5 12h14"/></svg>',
};

function testModeBar() {
  const mode = document.body.dataset.testmode;
  if (!mode || document.getElementById('testBar')) return;
  const bar = document.createElement('div');
  bar.id = 'testBar';
  bar.className = 'testbar';
  bar.innerHTML = `<span><b>Проверочный режим.</b> Все блюда по 10 ₽, заказ пометим
      как контрольный${mode === 'courier' ? ', курьер вызывается'
                                          : ', курьер не вызывается'}.</span>
    <button type="button" id="testBarOff">Выключить</button>`;
  document.body.prepend(bar);
  document.getElementById('testBarOff').addEventListener('click', async () => {
    await fetch('/api/testmode/off', { method: 'POST', credentials: 'same-origin' });
    location.reload();
  });
}
window.testModeBar = testModeBar;

function restNoteHtml() {
  if (SITE.accepting !== false) return '';
  const note = SITE.accepting_note
    || 'Сейчас мы отдыхаем. Заказы принимаем в рабочие часы.';
  return `<div class="rest-note" role="status">${escapeHtml(note)}</div>`;
}

function renderHeader(activeSlug = '') {
  const isMenu     = activeSlug === 'menu';
  const isDelivery = activeSlug === 'delivery';
  const isAbout    = activeSlug === 'about';
  return `
    <div class="hdr-shell" id="hdrShell">
    <header class="hdr${featOn('mobile_logo_mark') ? ' hdr--mark' : ''}">
      <div class="wrap"><div class="hdr__bar">
        <div class="hdr__left">
          <a class="hdr__logo" href="/gory-noch-design/" aria-label="Gory Noch">
            <img class="hdr__logo-full" src="/gory-noch-design/assets/images/logo-primary.png" alt="Gory Noch">
            <img class="hdr__logo-mark" src="/gory-noch-design/assets/images/logo-mark.png" alt="Gory Noch">
          </a>
          <button class="hdr__find" type="button" data-modal="search" aria-label="Поиск по меню">
            ${SVG.search}<span>Поиск</span>
          </button>
          <button class="hdr__visit" type="button" id="hdrVisit">
            ${SVG.pin}<span id="hdrVisitLabel"></span>${SVG.chev}
          </button>
        </div>
        <nav class="hdr__nav">
          <a href="/gory-noch-design/" class="${isMenu ? 'active' : ''}">Меню</a>
          ${deliveryInfoOn() ? `<a href="/gory-noch-design/delivery" class="${isDelivery ? 'active' : ''}">О доставке</a>` : ''}
          <a href="/gory-noch-design/bonus" class="${activeSlug === 'bonus' ? 'active' : ''}">Бонусы</a>
          ${restInfoOn() ? `<a href="/gory-noch-design/about" class="${isAbout ? 'active' : ''}">О нас</a>` : ''}
        </nav>
        <div class="hdr__actions">
          <details class="hdr__phone">
            <summary class="hdr__icon" aria-label="Телефоны" title="Телефоны">${SVG.phone}</summary>
            <div class="hdr__phone-menu">
              ${phoneLocs().map(l => `
                <div class="hdr__phone-row">
                  <a href="tel:${l.phone_digits}">
                    <b>${escapeHtml(phoneLabel(l))}</b>
                    <span>${escapeHtml(l.phone)}</span>
                  </a>
                  ${maxLinkHtml(l)}
                </div>`).join('')}
            </div>
          </details>
          <button class="hdr__icon" type="button" data-modal="notify" aria-label="Уведомления">${SVG.bell}</button>
          <button class="hdr__icon" type="button" id="hdrSearch" aria-label="Поиск" title="Поиск">${SVG.search}</button>
          <button class="hdr__icon" type="button" data-modal="favs" aria-label="Избранное">${SVG.heart}</button>
          ${profileOn() ? `<button class="hdr__icon" type="button" data-modal="profile" aria-label="Профиль">${SVG.user}</button>` : ''}
          <button class="cart-btn empty" id="cartBtn" type="button">
            ${SVG.cart}
            <span>Корзина</span>
            <span class="cart-btn__count" id="cartCount">0</span>
          </button>
          <button class="hdr__icon hdr__icon--menu" type="button" id="hdrMenu" aria-label="Меню">${SVG.menu}</button>
        </div>
      </div></div>
    </header>
    <div id="railSlot"></div>
    ${restNoteHtml()}
    <div id="searchSlot"><div class="wrap"></div></div>
    </div>
    <aside class="drawer" id="drawer" aria-hidden="true">
      <div class="drawer__head">
        <a class="hdr__logo" href="/gory-noch-design/"><img src="/gory-noch-design/assets/images/logo-primary.png" alt="Gory Noch"></a>
        <button class="cart__close" id="drawerClose" type="button">${SVG.close}</button>
      </div>
      <div class="drawer__grid" id="drawerCats" hidden></div>
      <div class="drawer__grid drawer__grid--rows">
        <button class="drawer__row" data-modal="favs">${SVG.heart}<span>Избранное</span></button>
        ${profileOn() ? `<button class="drawer__row" data-modal="profile">${SVG.user}<span>Профиль</span></button>` : ''}
        <button class="drawer__row" data-modal="notify">${SVG.bell}<span>Уведомления</span></button>
        <button class="drawer__row" id="drawerVisit">${SVG.pin}<span>Способ заказа</span></button>
        ${deliveryInfoOn() ? `<a class="drawer__row" href="/gory-noch-design/delivery">${SVG.truck}<span>О доставке</span></a>` : ''}
        <a class="drawer__row" href="/gory-noch-design/bonus">${SVG.gift}<span>Бонусы</span></a>
        ${restInfoOn() ? `<a class="drawer__row" href="/gory-noch-design/about">${SVG.info}<span>О нас</span></a>` : ''}
        <a class="drawer__row drawer__row--wide" href="${COMPLAINT_BOOK_URL}" target="_blank" rel="noopener">${SVG.book}<span>Книга жалоб и&nbsp;предложений</span></a>
        <button class="drawer__row drawer__row--wide" data-modal="survey">${SVG.star}<span>Оценить сайт</span></button>
      </div>
      ${phoneLocs().map(l => `
        <div class="drawer__phone-row">
          <a class="drawer__phone" href="tel:${l.phone_digits}">
            <span class="ico">${SVG.phone}</span>
            <span><b>${escapeHtml(phoneLabel(l))}</b>${escapeHtml(l.phone)}</span>
          </a>
          ${maxLinkHtml(l)}
        </div>`).join('')}
    </aside>
    <div class="scrim" id="drawerScrim"></div>`;
}

function fillDrawerCats(cats, activeCat = '') {
  const host = document.getElementById('drawerCats');
  if (!host || !cats.length || host.childElementCount) return;
  host.hidden = false;
  host.insertAdjacentHTML('beforeend', cats.map(c => `
    <a class="drawer__tile${c.id === activeCat ? ' is-active' : ''}"
       href="/gory-noch-design/category/${c.id}">
      ${(window.CAT_ICONS && window.CAT_ICONS[c.id]) || ''}
      <span>${escapeHtml(c.short || c.title)}</span>
    </a>`).join(''));
}

function renderRail(cats, activeCat = '') {
  return `
    <div class="rail-wrap">
      <div class="wrap">
       <div class="rail-card">
        <nav class="rail">
          ${cats.map(c => `
            <a class="rail__item${c.id === activeCat ? ' active' : ''}"
               href="/gory-noch-design/category/${c.id}" data-cat="${c.id}">
              ${(window.CAT_ICONS && window.CAT_ICONS[c.id]) || ''}
              <span>${c.short || c.title}</span>
            </a>`).join('')}
        </nav>
        <button class="rail-cart empty" type="button" aria-label="Корзина">
          ${SVG.cart}
          <span class="rail-cart__count">0</span>
        </button>
       </div>
      </div>
    </div>`;
}

function legalFooter() {
  let L = {};
  try { L = JSON.parse(document.body?.dataset.legal || '{}'); } catch {}
  if (!L.inn) return '';
  const ids = [L.company_name,
               'ИНН ' + L.inn,
               L.kpp && 'КПП ' + L.kpp,
               L.ogrn && 'ОГРН ' + L.ogrn].filter(Boolean).map(escapeHtml).join(' · ');
  const more = [L.address && 'Юридический адрес: ' + escapeHtml(L.address),
                L.email && `<a href="mailto:${escapeHtml(L.email)}">${escapeHtml(L.email)}</a>`]
    .filter(Boolean).join(' · ');
  return `<div class="wrap ftr__legal"><div>${ids}</div>${more ? `<div>${more}</div>` : ''}</div>`;
}

function footerRating() {
  if (!restInfoOn()) return '';
  const b = SITE.brand || {};
  const rating = b.rating != null && b.rating !== '' ? Number(b.rating).toFixed(1) : '5.0';
  const award = b.award || 'Хорошее место 2026';
  const link = (url, inner) => url
    ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${inner}</a>` : `<span>${inner}</span>`;
  return `
          <div class="ftr__rating">
            ${link(b.rating_url, `<span class="stars">${SVG.star}${SVG.star}${SVG.star}${SVG.star}${SVG.star}</span><b>${escapeHtml(rating)}</b>`)}
            <span class="dot">·</span>
            ${link(b.award_url, escapeHtml(award))}
          </div>`;
}

function renderFooter() {
  if (!restInfoOn()) queueMicrotask(() =>
    document.querySelectorAll('a[href="/gory-noch-design/about"]').forEach(a => a.remove()));
  return `
    <footer class="ftr" data-look="foot">
      <div class="ftr__night">
        <p class="ftr__shout">${window.capTitle ? capTitle('До двух ночи') : 'До двух ночи'}</p>
      </div>
      <div class="wrap">
        <div class="ftr__brand">
          <div class="ftr__logo"><img src="/gory-noch-design/assets/images/logo-white.png" alt="Gory Noch"></div>
          <p class="ftr__lead">GORY NOCH — паназиатские блюда для особенных вечеров, встреч с близкими и моментов, когда хочется чего-то особенного. Изучайте меню и оформляйте любимые позиции с доставкой или на самовывоз.</p>
          ${footerRating()}
        </div>
        <div>
          <h4>Меню</h4>
          <ul>
            <li><a href="/gory-noch-design/">Каталог</a></li>
            ${deliveryInfoOn() ? '<li><a href="/gory-noch-design/delivery">Доставка и оплата</a></li>' : ''}
            ${restInfoOn() ? '<li><a href="/gory-noch-design/about">О нас</a></li>' : ''}
            <li><a href="${COMPLAINT_BOOK_URL}" target="_blank" rel="noopener">Книга жалоб и&nbsp;предложений</a></li>
            <li><button class="ftr__link" type="button" data-modal="survey">Оценить сайт</button></li>
          </ul>
        </div>
        ${(restInfoOn() ? LOCATIONS : []).map(l => `
          <div>
            <h4>${escapeHtml(l.address_short)}${isAdultLoc(l) ? ' <span class="ftr__age">18+</span>' : ''}</h4>
            <ul>
              <li>${escapeHtml(l.address)}</li>
              <li class="ftr__phone"><a href="tel:${l.phone_digits}">${escapeHtml(l.phone)}</a>${maxLinkHtml(l, 'max-link max-link--dark')}</li>
              <li>${escapeHtml(l.hours)}</li>
              ${l.yandex_maps ? `<li><a href="${escapeHtml(l.yandex_maps)}" target="_blank" rel="noopener">Открыть в Яндекс.Картах</a></li>` : ''}
              ${!l.yandex_maps && l.twogis ? `<li><a href="${escapeHtml(l.twogis)}" target="_blank" rel="noopener">Открыть в 2ГИС</a></li>` : ''}
            </ul>
          </div>`).join('')}
        <div>
          <h4>Документы</h4>
          <ul>
            <li><a href="/gory-noch-design/legal/privacy">Обработка данных</a></li>
            <li><a href="/gory-noch-design/legal/offer">Публичная оферта</a></li>
            <li><a href="/gory-noch-design/legal/cookie">Cookie</a></li>
            <li><a href="/gory-noch-design/legal/terms">Условия использования</a></li>
            <li><a href="/gory-noch-design/legal/delivery">Условия доставки и возврата</a></li>
            <li><a href="/gory-noch-design/legal/bonus">Программа лояльности</a></li>
            <li><a href="/gory-noch-design/legal/ads">Рекламные рассылки</a></li>
          </ul>
        </div>
        ${socialsHtml()}
      </div>
      <div class="wrap ftr__sub">© 2026 GORY NOCH · Кемерово</div>
      ${legalFooter()}
      <p class="wrap demo-foot">Это витрина дизайна, заказы здесь не настоящие. Заказать еду: <a href="https://gorynoch.ru/">gorynoch.ru</a></p>
    </footer>`;
}

function renderCartDrawer() {
  return `
    <button class="cart-bar btn-go empty" id="cartBar" type="button">
      <span class="cart-bar__left">
        <span id="cartBarCount"></span> · <b id="cartBarSum"></b>
      </span>
      <span class="cart-bar__cta">Корзина ${SVG.cart}</span>
    </button>
    <aside class="cart" id="cart" aria-hidden="true">
      <div class="cart__head sky" id="cartSky">
        <span class="sky__moon" id="cartMoon" aria-hidden="true"></span>
        <span class="sky__peaks" aria-hidden="true"></span>
        <span class="ridge" aria-hidden="true"></span>
        <div class="cart__title">${window.capTitle ? capTitle('Ваш заказ') : 'Ваш заказ'}</div>
        <p class="cart__say" id="cartSay" role="status"></p>
        <button class="cart__close" id="cartClose" type="button" aria-label="Закрыть">${SVG.close}</button>
      </div>
      <div class="cart__scroll">
        <div class="cart__body" id="cartBody"></div>
        <div class="cart__packing" id="cartPacking" hidden></div>
        <div class="cart__upsell" id="cartUpsell" hidden>
          <div class="cart__upsell-title">Рекомендуем</div>
          <div class="rlist" id="cartUpsellRow"></div>
          <a class="rall" href="/gory-noch-design/">Все позиции</a>
        </div>
      </div>
      <div class="cart__foot">
        <div class="cart__sum">
          <div><span class="cart__sum-lbl">Итого</span><b id="cartTotal">0 ₽</b></div>
          <button class="btn btn-go big" id="checkoutBtn" type="button">Оформить заказ</button>
        </div>
      </div>
    </aside>
    <div class="scrim" id="scrim"></div>`;
}

function shippingCost() {
  const total = Cart.total();
  if (Fulfillment.get() === 'pickup') return 0;
  if (total >= FREE_FROM) return 0;
  return null;
}

const UPSELL_SUBS = new Set(['sousy', 'dobavki', 'dopolneniya',
  'odnorazovaya-posuda']);

const ADDONS_BY_CAT = {
  rolly:    [/соус унаги/i, /соус шрирача/i, /соус сладкий чили/i],
  sushi:    [/соус унаги/i, /соус шрирача/i, /соус сладкий чили/i],
  sezon:    [/соус унаги/i, /соус шрирача/i, /соус манго-чили/i],
  poke:     [/соус унаги/i, /соус шрирача/i, /соус ореховый/i],
  supy:     [/набор приборов.*ложк/i, /соус шрирача/i],
  osnovnye: [/набор приборов.*вилк/i, /соус терияки/i, /соус унаги/i, /соус шрирача/i],
  voki:     [/набор приборов.*вилк/i, /соус терияки/i, /соус унаги/i, /соус шрирача/i],
  salaty:   [/набор приборов.*вилк/i, /соус ореховый/i, /соус пикантный/i],
  zakuski:  [/набор приборов.*вилк/i, /соус сладкий чили/i, /соус кетчуп/i],
  garniry:  [/соус кетчуп/i, /набор приборов.*вилк/i],
};

function addonsFor(cat) {
  return (ADDONS_BY_CAT[cat] || [])
    .map(rx => extraItem(rx))
    .filter(Boolean)
    .slice(0, 4);
}

function extraItem(rx) {
  return (MENU_CACHE?.items || []).find(i => rx.test(i.name) && (i.price || 0) > 0
                                             && !i.out_of_stock && !i.dine_in);
}

let PACK_SERVER = null, PACK_KEY = '', PACK_TIMER = null;

function packKey(lines, persons) {
  return persons + '|' + lines.map(l => l.id + 'x' + l.qty).sort().join(',');
}

function askPacking(lines, persons, boxId) {
  const key = packKey(lines, persons);
  if (key === PACK_KEY) return;
  PACK_KEY = key;
  clearTimeout(PACK_TIMER);
  PACK_TIMER = setTimeout(async () => {
    try {
      const r = await fetch('/api/packing', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ persons, items: lines.map(l => ({ id: l.id, qty: l.qty })) }),
      });
      if (!r.ok) return;
      const data = await r.json();
      if (packKey(Object.values(Cart.items()), persons) !== key) return;
      PACK_SERVER = data;
      updateCartPacking(boxId);
    } catch {}
  }, 250);
}

function updateCartPacking(boxId = 'cartPacking') {
  const box = $(boxId);
  if (!box) return;
  const lines = Object.values(Cart.items());
  if (!lines.length) { box.hidden = true; return; }
  if (!MENU_CACHE) { loadMenu().then(() => updateCartPacking(boxId)).catch(() => {}); }
  const field = $('coPersons');
  const persons = Number(field?.value)
    || Number(localStorage.getItem('gorynoch.persons') || 1) || 1;
  askPacking(lines, persons, boxId);
  const pack = (PACK_SERVER && packKey(lines, persons) === PACK_KEY) ? PACK_SERVER : null;
  if (!pack) { if (!box.dataset.ready) box.hidden = true; return; }
  box.dataset.ready = '1';
  const soyItem = extraItem(/соус\s*соев/i);
  const stickItem = extraItem(/^\s*палочки/i);
  const spoonItem = extraItem(/набор приборов.*ложк/i);
  const forkItem = extraItem(/набор приборов.*вилк/i);
  const gingerItem = extraItem(/^имбирь/i);
  const wasabiItem = extraItem(/^васаби/i);

  const PACK_PHOTO = {
    'Пакет': packingPhoto('пакет'),
    'Соевый соус': packingPhoto('соевый'),
    'Палочки для суши': packingPhoto('палочки'),
    'Ложка и салфетка': packingPhoto('ложка'),
    'Вилка, нож и салфетка': packingPhoto('вилка'),
  };
  const row = (name, free, item, meta) => {
    const inCart = item ? Cart.items()[item.id] : null;
    const bought = inCart ? inCart.qty : 0;
    const total = free + bought;
    const photo = PACK_PHOTO[name] || (item ? cartPhoto(item) : '');
    const weight = meta || (item ? (item.weight || '') : '');
    const price = bought && item ? rub(bought * (item.price || 0)) : '';
    return `
    <div class="cart-line cart-line--pack">
      <span class="cart-line__del cart-line__del--none" aria-hidden="true"></span>
      <div class="cart-line__photo${photo ? ' has-photo' : ''}">
        ${photo
          ? `<img src="${escapeHtml(photo)}" alt="" loading="lazy" onerror="imgFallback(this,'cart-line__mark')">`
          : '<img class="cart-line__mark" src="/gory-noch-design/assets/images/logo-mark.png" alt="">'}
      </div>
      <div class="cart-line__body">
        <div class="cart-line__name">${escapeHtml(name)}</div>
        ${weight ? `<div class="cart-line__meta">${escapeHtml(weight)}</div>` : ''}
      </div>
      <div class="cart-line__price${price ? '' : ' cart-line__price--free'}">${
        price || 'бесплатно'}</div>
      ${item ? `<div class="cart-line__qty">
        <button type="button" data-pkless="${escapeHtml(item.id)}"
                aria-label="Убрать одну"${bought ? '' : ' disabled'}>${SVG.minus}</button>
        <b>${total}</b>
        <button type="button" data-pkadd="${escapeHtml(item.id)}"
                aria-label="Добавить одну">${SVG.plus}</button>
      </div>` : `<div class="cart-line__qty cart-line__qty--plain"><b>${total}</b></div>`}
    </div>`;
  };
  box.innerHTML = `
    <div class="cart__upsell-title">Входит в заказ</div>
    ${pack.bags ? row('Пакет', pack.bags, null) : ''}
    ${pack.soy_portions ? row('Соевый соус', pack.soy_portions, soyItem,
                              (pack.soy_per_item || 30) + ' мл к порции') : ''}
    ${pack.ginger ? row('Имбирь', pack.ginger, gingerItem) : ''}
    ${pack.wasabi ? row('Васаби', pack.wasabi, wasabiItem) : ''}
    ${pack.chopsticks ? row('Палочки для суши', pack.chopsticks, stickItem) : ''}
    ${pack.spoons ? row('Ложка и салфетка', pack.spoons, spoonItem) : ''}
    ${pack.forks ? row('Вилка, нож и салфетка', pack.forks, forkItem) : ''}
    ${(!pack.ginger && gingerItem && Cart.items()[gingerItem.id])
        ? row('Имбирь', 0, gingerItem) : ''}
    ${(!pack.wasabi && wasabiItem && Cart.items()[wasabiItem.id])
        ? row('Васаби', 0, wasabiItem) : ''}`;
  box.hidden = false;
  box.querySelectorAll('[data-pkadd]').forEach(b => b.addEventListener('click', () => {
    const it = (MENU_CACHE?.items || []).find(x => x.id === b.dataset.pkadd);
    if (it) Cart.add(it);
  }));
  box.querySelectorAll('[data-pkless]').forEach(b => b.addEventListener('click', () => {
    const line = Cart.items()[b.dataset.pkless];
    if (line) Cart.set(b.dataset.pkless, line.qty - 1);
  }));

}

function updateCartUpsell() {
  renderUpsell($('cartUpsell'), $('cartUpsellRow'));
  updateCartPacking('cartPacking');
}

window.renderUpsell = function renderUpsell(box, row) {
  if (!box || !row || !MENU_CACHE) return;
  const inCart = Cart.items();
  const ids = new Set(Object.values(inCart).map(l => l.id));
  if (!ids.size) { box.hidden = true; return; }
  const all = MENU_CACHE.items || [];
  const byId = new Map(all.map(it => [it.id, it]));
  const cats = [...new Set(Object.values(inCart).map(l => byId.get(l.id)?.cat).filter(Boolean))];
  const catSet = new Set(cats);
  const can = it => it && !ids.has(it.id) && !it.out_of_stock && it.price > 0 && !isDineIn(it);
  const recs = MENU_CACHE.recs || {};
  const picked = [], seen = new Set();
  const push = it => { if (can(it) && !seen.has(it.id)) { seen.add(it.id); picked.push(it); } };
  Object.values(inCart).forEach(l =>
    ((recs.by_item || {})[l.id] || []).forEach(id => push(byId.get(id))));
  cats.forEach(c => ((recs.by_cat || {})[c] || []).forEach(id => push(byId.get(id))));
  (recs.always || []).forEach(id => push(byId.get(id)));
  const manual = picked.length;
  if (recs.auto !== false) {
    const rank = it => (catSet.has(it.cat) ? 0 : 2) + hitRankP(it);
    all.filter(it => it.photo && !UPSELL_SUBS.has(it.sub))
       .sort((a, b) => rank(a) - rank(b))
       .forEach(push);
  }
  const offers = picked.slice(0, Math.max(8, Math.min(manual, 12)));
  if (!offers.length) { box.hidden = true; return; }
  box.hidden = false;
  row.innerHTML = offers.map(it => {
    const pick = (it.mod_groups || []).length;
    return `
      <article class="rcard">
        <a class="rcard__photo" href="/gory-noch-design/product/${encodeURIComponent(it.id)}">
          ${dishImg(it.photo, 'rcard__mark')}
        </a>
        <a class="rcard__name" href="/gory-noch-design/product/${encodeURIComponent(it.id)}">${escapeHtml(it.name)}</a>
        ${it.weight ? `<div class="rcard__weight">${escapeHtml(it.weight)}</div>` : ''}
        ${it.desc ? `<div class="rcard__desc">${escapeHtml(it.desc)}</div>` : ''}
        <div class="rcard__buy">
          <b class="rcard__price">${rub(it.price)}</b>
          ${pick
            ? `<a class="rcard__add" href="/gory-noch-design/product/${encodeURIComponent(it.id)}" aria-label="Выбрать">${SVG.plus}</a>`
            : `<button class="rcard__add" type="button" data-add="${escapeHtml(it.id)}" aria-label="В корзину">${SVG.plus}</button>`}
        </div>
      </article>`;
  }).join('');
  row.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => {
    const it = (MENU_CACHE.items || []).find(x => x.id === b.dataset.add);
    if (it) Cart.add(it);
  }));
  syncRecNav(box);
};

const hitRankP = (it) => ((it.tags || []).includes('hit') ? 0 : (it.tags || []).includes('new') ? 1 : 2) / 3;

function syncRecNav(box) {
  const row = box.querySelector('.rrow');
  const navs = box.querySelectorAll('.rrow-nav');
  if (!row || !navs.length) return;
  const sync = () => {
    const max = row.scrollWidth - row.clientWidth - 2;
    navs[0].hidden = row.scrollLeft <= 2;
    navs[1].hidden = row.scrollLeft >= max;
  };
  if (!row.dataset.hooked) {
    row.dataset.hooked = '1';
    row.addEventListener('scroll', sync, { passive: true });
    navs.forEach(b => b.addEventListener('click', () =>
      row.scrollBy({ left: Number(b.dataset.dir) * row.clientWidth * 0.8, behavior: 'smooth' })));
  }
  sync(); requestAnimationFrame(sync);
}

function updateCartUI() {
  const cnt = Cart.count();
  document.querySelectorAll('.cart-btn__count, .rail-cart__count')
    .forEach(el => { el.textContent = cnt; });
  document.querySelectorAll('.cart-btn, .rail-cart, .cart-bar')
    .forEach(el => el.classList.toggle('empty', cnt === 0));
  if ($('cartBarCount')) $('cartBarCount').textContent =
    `${cnt} ${plural(cnt, 'позиция', 'позиции', 'позиций')}`;

  const sub = Cart.total();
  if ($('cartBarSum')) $('cartBarSum').textContent = rub(sub);
  const ship = shippingCost();
  const total = sub + (ship || 0);

  if ($('cartSubtotal')) $('cartSubtotal').textContent = rub(sub);
  const minNow = Fulfillment.get() === 'pickup' ? 0 : MIN_ORDER;
  // луна над заказом поднимается вместе с суммой и встаёт в полный рост на минимуме доставки
  if ($('cartSky')) {
    $('cartSky').classList.toggle('is-low', !!cnt && !!minNow && sub < minNow);
    $('cartSky').style.setProperty('--p', !cnt ? -.4 : minNow ? Math.min(1, sub / minNow).toFixed(3) : 1);
    if (cnt) window.setMoon?.($('cartMoon'), window.moonPhotos(Object.values(Cart.items()))[0]);
    const n = `${cnt} ${plural(cnt, 'позиция', 'позиции', 'позиций')}`;
    $('cartSay').textContent = !cnt ? ''
      : sub < minNow ? `Доставка от ${rub(minNow)}, осталось ${rub(minNow - sub)}`
      : Fulfillment.get() === 'pickup' ? `${n}, заберёте сами` : `${n}, привезём домой`;
  }
  if ($('cartShipping')) {
    const el = $('cartShipping');
    if (Fulfillment.get() === 'pickup')  el.textContent = 'Самовывоз';
    else if (sub >= FREE_FROM)           el.textContent = 'Бесплатно';
    else                                 el.textContent = 'на чекауте';
  }
  if ($('cartTotal')) $('cartTotal').textContent = rub(total);

  updateCartUpsell();

  const body = $('cartBody');
  if (!body) return;
  const items = Object.values(Cart.items());
  const checkoutBtn = $('checkoutBtn');
  if (!items.length) {
    body.innerHTML = `<div class="cart__empty">
      <h4>Пока пусто</h4>
      <p>Выберите первое блюдо, и оно взойдёт здесь вместо луны.</p>
      <a class="btn btn-primary" href="/gory-noch-design/">Открыть меню</a>
    </div>`;
    if (checkoutBtn) checkoutBtn.disabled = true;
    return;
  }
  if (checkoutBtn) {
    checkoutBtn.disabled = sub < minNow;
    checkoutBtn.textContent = sub < minNow
      ? `До минимума ещё ${rub(minNow - sub)}`
      : 'Оформить заказ';
  }

  body.innerHTML = items.map(it => {
    const photo = cartPhoto(it);
    return `
    <div class="cart-line">
      <button class="cart-line__del" data-id="${escapeHtml(it.key || it.id)}" data-a="x"
              aria-label="Убрать ${escapeHtml(it.name)} из корзины">${SVG.close}</button>
      <div class="cart-line__photo${photo ? ' has-photo' : ''}">
        ${photo
          ? dishImg(photo, 'cart-line__mark')
          : '<img class="cart-line__mark" src="/gory-noch-design/assets/images/logo-mark.png" alt="">'}
      </div>
      <a class="cart-line__body" href="/gory-noch-design/product/${encodeURIComponent(it.id)}">
        <div class="cart-line__name">${escapeHtml(it.name)}</div>
        ${modsLine(it)}
        ${it.weight ? `<div class="cart-line__meta">${escapeHtml(it.weight)}</div>` : ''}
      </a>
      <div class="cart-line__price">${rub(it.qty * it.price)}</div>
      <div class="cart-line__qty">
        <button data-id="${escapeHtml(it.key || it.id)}" data-a="-" aria-label="Убрать одну">${SVG.minus}</button>
        <b>${it.qty}</b>
        <button data-id="${escapeHtml(it.key || it.id)}" data-a="+" aria-label="Добавить одну">${SVG.plus}</button>
      </div>
    </div>`;
  }).join('');

  body.querySelectorAll('[data-id]').forEach(b => b.onclick = () => {
    const { id, a } = b.dataset;
    if (a === 'x') { Cart.set(id, 0); return; }
    const cur = Cart.items()[id]?.qty || 0;
    Cart.set(id, cur + (a === '+' ? 1 : -1));
  });
}

function mountCart() {
  if (document.getElementById('cart')) return;
  const host = document.getElementById('cartHost');
  if (host) host.outerHTML = renderCartDrawer();
  else document.body.insertAdjacentHTML('beforeend', renderCartDrawer());

  if (document.querySelector('.co')) document.getElementById('cartBar')?.remove();

  document.getElementById('cartClose')?.addEventListener('click', () => openCart(false));
  document.getElementById('scrim')?.addEventListener('click', () => openCart(false));
  document.getElementById('checkoutBtn')?.addEventListener('click',
    () => location.href = '/gory-noch-design/checkout');
  document.addEventListener('cart:update', updateCartUI);
  updateCartUI();
  window.cutsReady?.then(updateCartUI);
}

window.openCart = openCart;
function openCart(open) {
  const cart = $('cart');
  cart?.classList.toggle('open', open);
  cart?.setAttribute('aria-hidden', String(!open));
  $('scrim')?.classList.toggle('on', open);
  document.body.style.overflow = open ? 'hidden' : '';
  document.body.classList.toggle('gn-cart-open', !!open);
  if (open) $('cartClose')?.focus();
}

function renderModal() {
  return `
    <div class="modal" id="modal" aria-hidden="true">
      <div class="modal__box">
        <button class="modal__close" id="modalClose" type="button">${SVG.close}</button>
        <div id="modalBody"></div>
      </div>
    </div>`;
}

function renderCookieBanner() {
  if (!featOn('cookie_banner_enabled')) return '';
  return `
    <div class="cookie" id="cookieBanner" aria-hidden="true">
      <div class="wrap cookie__inner">
        <div class="cookie__text">
          Мы используем cookie, чтобы сайт запоминал ваш выбор заведения и корзину.
          Продолжая, вы соглашаетесь с
          <a href="/gory-noch-design/legal/cookie">политикой cookie</a> и
          <a href="/gory-noch-design/legal/privacy">обработкой персональных данных</a>.
        </div>
        <div class="cookie__actions">
          <button class="btn btn-outline" id="cookieDecline" type="button">Только необходимые</button>
          <button class="btn btn-primary"  id="cookieAccept"  type="button">Согласен</button>
        </div>
      </div>
    </div>`;
}

const loginOn = () => document.body?.dataset.login === 'on';

async function syncAccount() {
  if (!getAuth()?.phone) return;
  try {
    const r = await fetch('/api/customer/me', { credentials: 'same-origin' });
    if (r.status === 401) { setAuth(null); return; }
    if (!r.ok) return;
    const me = await r.json();
    ACCOUNT = me;
    setAuth({ phone: me.phone, name: me.name || '', surname: me.surname || '',
              email: me.email || '' });
    const local = Favs.list(), server = me.favorites || [];
    const merged = [...new Set([...local, ...server])];
    if (merged.length !== server.length) pushFavs(merged);
    if (merged.length !== local.length) Favs._write(merged);
  } catch {}
}
let ACCOUNT = null;

function pushFavs(list) {
  if (!getAuth()?.phone) return;
  fetch('/api/customer/favorites', {
    method: 'PUT', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ favorites: list }),
  }).catch(() => {});
}
document.addEventListener('favs:update', () => pushFavs(Favs.list()));

function profileModalHtml() {
  const auth = getAuth();
  if (!loginOn() && !auth?.phone) {
    return `
      <h2>Личный кабинет</h2>
      <p>Скоро здесь можно будет войти по номеру телефона: видеть бонусы программы
        лояльности, историю заказов и сохранённые адреса.</p>
      <button class="btn btn-outline" onclick="closeModal()" style="margin-top:12px">Понятно</button>`;
  }
  if (auth?.phone) {
    const favTab = (isMenuOnly() || !featOn('favorites_enabled'))
      ? '' : '<button class="pf__tab" data-tab="favs">Избранное</button>';
    const bonusTab = featOn('loyalty_enabled')
      ? '<button class="pf__tab active" data-tab="bonus">Бонусы</button>' : '';
    const firstTab = featOn('loyalty_enabled') ? 'bonus' : 'orders';
    return `
      <div class="pf">
        <div class="pf__head">
          <h2>Личный кабинет</h2>
          <div class="pf__head-right">
            <div class="pf__phone">${escapeHtml(auth.phone)}</div>
            <button class="pf__logout" id="pfLogout" type="button">Выйти</button>
          </div>
        </div>
        <nav class="pf__tabs" id="pfTabs" data-first="${firstTab}">
          ${bonusTab}
          <button class="pf__tab${firstTab === 'orders' ? ' active' : ''}" data-tab="orders">Заказы</button>
          <button class="pf__tab" data-tab="addresses">Адреса</button>
          ${favTab}
          <button class="pf__tab" data-tab="me">Профиль</button>
        </nav>
        <div id="pfContent" class="pf__content"><div class="muted">Загружаем…</div></div>
      </div>`;
  }
  return `
    <div class="pf-login">
    <h2>Вход в кабинет</h2>
    <p class="pf-login__sub">Пришлём короткий код — он заменяет пароль.</p>
    <label class="pf-login__field">Телефон
      <input type="tel" id="pfPhone" placeholder="+7 (___) ___-__-__" autocomplete="tel">
    </label>
    <div class="pf__ch" id="pfChannels" hidden></div>
    <div id="pfCodeWrap" hidden>
      <div id="pfMaxHint" class="pf__maxhint" hidden></div>
      <label class="pf-login__field">Код из сообщения
        <input type="text" id="pfCode" placeholder="· · · ·" maxlength="4" inputmode="numeric" autocomplete="one-time-code">
      </label>
      <button class="pf__resend" id="pfResend" type="button" disabled></button>
    </div>
    <label class="pf__agree">
      <input type="checkbox" id="pfConsent">
      <span>Согласен с <a href="/gory-noch-design/legal/privacy" target="_blank" rel="noopener">обработкой данных</a></span>
    </label>
    <label class="pf__agree">
      <input type="checkbox" id="pfConsentTransfer">
      <span>Согласен на <a href="/gory-noch-design/legal/privacy#transfer" target="_blank" rel="noopener">передачу данных</a> кассе и курьеру</span>
    </label>
    <button class="btn btn-primary pf-login__go" id="pfSubmit" disabled>Получить код</button>
    <div id="pfError" class="err" role="alert"></div>
    <p class="pf-login__note">Вход открывает бонусы, историю заказов и сохранённые адреса.</p>
    </div>`;
}

function favsModalHtml() {
  const auth = getAuth();
  if (!auth?.phone) {
    return `
      <h2>Избранное</h2>
      <p>Чтобы сохранять любимые позиции на всех устройствах, войдите в личный кабинет.</p>
      <button class="btn btn-primary big" onclick="openModal('profile')" style="margin-top:12px">Войти</button>`;
  }
  const ids = Favs.list();
  if (!ids.length) {
    return `
      <h2>Избранное</h2>
      <p>Пока пусто. Нажимайте на сердечко на карточке блюда — оно будет здесь, чтобы быстро повторить заказ.</p>
      <button class="btn btn-outline" onclick="closeModal()" style="margin-top:12px">К меню</button>`;
  }
  return `
    <h2>Избранное · ${ids.length}</h2>
    <p class="muted">Список ваших любимых позиций. Клик по строке — открыть блюдо.</p>
    <div id="favsList" style="margin-top:16px"></div>`;
}

window.ALLERGEN_TITLES = window.ALLERGEN_TITLES || {};

window.repeatOrder = async function (o) {
  const menu = await loadMenu();
  const byId = Object.fromEntries((menu.items || []).map(x => [x.id, x]));
  const missed = [];
  for (const line of (o.items || [])) {
    const it = byId[line.id];
    if (!it || it.out_of_stock) { missed.push(line.name); continue; }
    const picks = (it.mod_groups || []).map(g => {
      const pick = (g.options || []).find(x => (line.modifiers || []).some(m => m.id === x.id))
        || (g.options || [])[0];
      return pick ? { id: pick.id, name: pick.name, group: g.id } : null;
    }).filter(Boolean);
    for (let n = 0; n < (line.qty || 1); n++) Cart.add(it, picks.length ? picks : undefined);
  }
  closeModal();
  if (missed.length) alert('Нет в наличии: ' + missed.join(', ') + '. Остальное — в корзине.');
  document.getElementById('cartBtn')?.click();
};

const ORDER_STATUS_RU = {
  created: 'Заказ принят', cooking: 'Готовим', ready: 'Готов',
  awaiting_courier: 'Ищем курьера', courier_assigned: 'Курьер назначен',
  courier_at_pickup: 'Курьер у заведения', on_way: 'Курьер в пути',
  arrived: 'Курьер прибыл', delivered: 'Доставлен', cancelled: 'Отменён',
  failed: 'Ошибка доставки', returning: 'Возврат', returned: 'Возвращён',
  courier_reassigning: 'Ищем другого курьера',
};
const ORDER_DONE = new Set(['delivered', 'cancelled', 'failed', 'returned']);

async function myOrders() {
  const out = [];
  const auth = getAuth();
  if (auth?.phone) {
    try {
      const r = await fetch('/api/customer/orders', { credentials: 'same-origin' });
      if (r.ok) out.push(...((await r.json()).orders || []));
    } catch {}
  }
  const act = ActiveOrder.get();
  if (act?.id && !out.some(o => o.id === act.id)) {
    try {
      const r = await fetch('/api/order/' + encodeURIComponent(act.id));
      if (r.ok) out.push(await r.json());
    } catch {}
  }
  return out.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
}

const fmtOrderTime = (t) => new Date((t || 0) * 1000).toLocaleString('ru-RU',
  { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

async function hookNotify() {
  const box = document.getElementById('ntList');
  if (!box) return;
  const orders = await myOrders();
  if (!orders.length) {
    box.innerHTML = `<p class="muted">Пока тихо. Как только оформите заказ, здесь появятся его стадии — принят, готовим, в пути.</p>`;
    return;
  }
  box.innerHTML = orders.map((o, i) => {
    const done = ORDER_DONE.has(o.status);
    return `
    <div class="nt-row">
      <a class="nt${done ? '' : ' nt--live'}" href="/gory-noch-design/status?id=${encodeURIComponent(o.id)}">
        <span class="nt__dot"></span>
        <span class="nt__body">
          <b>${escapeHtml(ORDER_STATUS_RU[o.status] || 'Обрабатываем')}</b>
          <span class="muted">Заказ № ${escapeHtml(String(o.id).slice(0, 8))} · ${fmtOrderTime(o.created_at)}</span>
        </span>
        <span class="nt__sum">${rub(o.total || 0)}</span>
      </a>
      ${done && !isMenuOnly()
        ? `<button class="btn btn-outline btn-sm nt__again" type="button" data-again="${i}">Повторить заказ</button>`
        : ''}
    </div>`;
  }).join('');
  box.querySelectorAll('[data-again]').forEach(b => b.addEventListener('click',
    () => repeatOrder(orders[+b.dataset.again])));
}

function syncNotifyBadge() {
  const live = !!ActiveOrder.get()?.id;
  document.querySelectorAll('[data-modal="notify"]').forEach(b =>
    b.classList.toggle('has-news', live));
}

const SURVEY_QUESTIONS = [
  { key: 'search',   title: 'Легко ли было найти нужные блюда?',        hint: 'поиск, разделы, фильтры' },
  { key: 'dish',     title: 'Достаточно ли информации в карточке блюда?', hint: 'фото, состав, вес, аллергены, цена' },
  { key: 'cart',     title: 'Удобно ли было собирать заказ?',           hint: 'корзина, количество, добавки и соусы' },
  { key: 'checkout', title: 'Понятным ли было оформление?',             hint: 'адрес, время, оплата, комментарий' },
  { key: 'speed',    title: 'Быстро ли работал сайт?',                  hint: 'загрузка страниц, отклик на нажатия' },
  { key: 'look',     title: 'Как сайт выглядит на вашем устройстве?',   hint: 'читаемость, размер кнопок, фотографии' },
];
const SURVEY_DONE_KEY = 'gorynoch.survey.v1';
const SURVEY_ASK_KEY  = 'gorynoch.survey.ask';
const SURVEY_SILENCE_DAYS = 30;

function surveyModalHtml() {
  return `
    <h2>Как вам наш сайт?</h2>
    <div class="svy" id="svy">
      ${SURVEY_QUESTIONS.map(q => `
        <div class="svy__row" data-key="${q.key}">
          <div class="svy__q"><b>${escapeHtml(q.title)}</b><span>${escapeHtml(q.hint)}</span></div>
          <div class="svy__stars">
            ${[1, 2, 3, 4, 5].map(n => `
              <button type="button" data-n="${n}" aria-label="${n} из 5">☆</button>`).join('')}
          </div>
        </div>`).join('')}
      <label class="svy__note">
        <b>Что улучшить? Чего не хватило?</b>
        <textarea id="svyText" rows="3" placeholder="По желанию"></textarea>
      </label>
      <p class="svy__err" id="svyErr" hidden>Поставьте хотя бы одну оценку или напишите пару слов.</p>
      <button class="btn btn-primary big" id="svySend" type="button">Отправить</button>
    </div>`;
}

function hookSurvey() {
  const box = document.getElementById('svy');
  if (!box) return;
  const answers = {};

  box.querySelectorAll('.svy__row').forEach(row => {
    const key = row.dataset.key;
    const stars = [...row.querySelectorAll('.svy__stars button')];
    const paint = n => stars.forEach((b, i) => b.textContent = i < n ? '★' : '☆');
    stars.forEach(b => {
      b.onmouseenter = () => paint(+b.dataset.n);
      b.onclick = () => { answers[key] = +b.dataset.n; paint(answers[key]); };
    });
    row.querySelector('.svy__stars').onmouseleave = () => paint(answers[key] || 0);
  });

  document.getElementById('svySend').onclick = async () => {
    const send = document.getElementById('svySend');
    const text = document.getElementById('svyText').value.trim();
    const err = document.getElementById('svyErr');
    if (!Object.keys(answers).length && !text) { err.hidden = false; return; }
    err.hidden = true;
    send.disabled = true;
    send.textContent = 'Отправляем…';
    let orderId = '';
    try { orderId = localStorage.getItem(SURVEY_ASK_KEY) || ''; } catch {}
    try {
      await fetch('/api/site-feedback', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers, text, order_id: orderId, source: box.dataset.source || 'menu' }),
      });
      try {
        localStorage.setItem(SURVEY_DONE_KEY, JSON.stringify({ ts: Date.now() }));
        localStorage.removeItem(SURVEY_ASK_KEY);
      } catch {}
      box.innerHTML = '<p class="svy__done">Спасибо за отзыв!</p>';
    } catch {
      send.disabled = false;
      send.textContent = 'Отправить';
      err.textContent = 'Не отправилось — проверьте связь и попробуйте ещё раз.';
      err.hidden = false;
    }
  };
}

const ORDER_SURVEY = {
  outcomes: [
    ['ok',      'Да, всё отлично'],
    ['minor',   'Были небольшие недочёты'],
    ['problem', 'Была проблема'],
  ],
  aspects: [
    ['wait',     'Время ожидания'],
    ['package',  'Упаковка'],
    ['complete', 'Комплектация заказа'],
    ['taste',    'Качество / вкус блюд'],
    ['temp',     'Температура блюд'],
    ['staff',    'Работа сотрудника / курьера'],
    ['site',     'Сайт'],
    ['price',    'Цена'],
    ['other',    'Другое'],
  ],
};
const ORDER_SURVEY_KEY = 'gorynoch.order_survey.v1';
window.OrderSurvey = {
  list() { try { return JSON.parse(localStorage.getItem(ORDER_SURVEY_KEY) || '[]'); } catch { return []; } },
  _save(a) { try { localStorage.setItem(ORDER_SURVEY_KEY, JSON.stringify(a.slice(-10))); } catch {} },
  add(id) { if (id && !this.list().includes(id)) this._save([...this.list(), id]); },
  remove(id) { this._save(this.list().filter(x => x !== id)); },
};

function orderSurveyHtml(data) {
  const o = (data && data.order) || {};
  const chips = (name, list, type) => list.map(([k, t]) => `
    <label class="osv__chip"><input type="${type}" name="${name}" value="${k}"><span>${escapeHtml(t)}</span></label>`).join('');
  return `
    <h2>Как прошёл ваш заказ в GORY NOCH?</h2>
    <p class="muted" style="margin:6px 0 0">Нам важно ваше мнение — опрос займёт меньше минуты</p>
    <div class="svy osv" id="osv" data-order="${escapeHtml(o.id || '')}">
      <div class="osv__q">
        <b>1. Насколько вы довольны заказом в целом?</b>
        <div class="svy__stars osv__stars" id="osvStars">
          ${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}" aria-label="${n} из 5">☆</button>`).join('')}
        </div>
        <span class="osv__scale"><span>1 — совсем не довольны</span><span>5 — полностью довольны</span></span>
      </div>
      <div class="osv__q">
        <b>2. Всё ли прошло хорошо с заказом?</b>
        <div class="osv__chips">${chips('osvOutcome', ORDER_SURVEY.outcomes, 'radio')}</div>
      </div>
      <div class="osv__q" id="osvAspects" hidden>
        <b id="osvAspectsTitle">3. Что вам понравилось больше всего?</b>
        <div class="osv__chips">${chips('osvAspect', ORDER_SURVEY.aspects, 'checkbox')}</div>
        <input class="osv__other" id="osvOther" type="text" maxlength="200" placeholder="Что именно?" hidden>
      </div>
      <label class="svy__note">
        <b id="osvTextTitle">3. Расскажите подробнее о вашем заказе</b>
        <textarea id="osvText" rows="3" maxlength="1000"
          placeholder="Что особенно понравилось? Что нам стоит улучшить? Будем рады любому отзыву."></textarea>
      </label>
      <div class="osv__photos">
        <div class="osv__thumbs" id="osvThumbs"></div>
        <label class="btn btn-outline osv__add" id="osvAdd">
          <input type="file" id="osvFile" accept="image/*" multiple hidden>
          Прикрепить фото
        </label>
        <span class="muted osv__hint">До 3 снимков</span>
      </div>
      <p class="svy__err" id="osvErr" hidden>Поставьте оценку — первый вопрос.</p>
      <button class="btn btn-primary big" id="osvSend" type="button">Отправить</button>
    </div>`;
}

function hookOrderSurvey() {
  const box = document.getElementById('osv');
  if (!box) return;
  let rating = 0;
  const stars = [...box.querySelectorAll('#osvStars button')];
  const paint = n => stars.forEach((b, i) => b.textContent = i < n ? '★' : '☆');
  const aspects = document.getElementById('osvAspects');
  const other = document.getElementById('osvOther');
  stars.forEach(b => {
    b.onmouseenter = () => paint(+b.dataset.n);
    b.onclick = () => {
      const wasGood = rating ? rating >= 4 : null;
      rating = +b.dataset.n; paint(rating);
      const good = rating >= 4;
      if (wasGood !== null && wasGood !== good) {
        box.querySelectorAll('input[name="osvAspect"]').forEach(i => { i.checked = false; });
        other.value = ''; other.hidden = true;
      }
      document.getElementById('osvAspectsTitle').textContent = good
        ? '3. Что вам понравилось больше всего?' : '3. Что именно можно было сделать лучше?';
      document.getElementById('osvText').placeholder = good
        ? 'Что особенно понравилось? Что нам стоит улучшить? Будем рады любому отзыву.'
        : 'Что особенно не понравилось? Что нам стоит улучшить? Будем рады любому отзыву.';
      aspects.hidden = false;
      document.getElementById('osvTextTitle').textContent = '4. Расскажите подробнее о вашем заказе';
      document.getElementById('osvErr').hidden = true;
    };
  });
  box.querySelector('#osvStars').onmouseleave = () => paint(rating);
  box.querySelector('input[value="other"]').onchange = e => {
    other.hidden = !e.target.checked;
    if (e.target.checked) other.focus();
  };

  const PHOTO_MAX = 3;
  const photos = [];
  const thumbs = document.getElementById('osvThumbs');
  const addBtn = document.getElementById('osvAdd');
  const drawThumbs = () => {
    thumbs.innerHTML = photos.map((p, i) => `
      <span class="osv__thumb"><img src="${p}" alt="Фото ${i + 1}">
        <button type="button" data-rm="${i}" aria-label="Убрать фото">×</button></span>`).join('');
    thumbs.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => {
      photos.splice(+b.dataset.rm, 1); drawThumbs();
    });
    addBtn.hidden = photos.length >= PHOTO_MAX;
  };
  const shrinkPhoto = file => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });
  document.getElementById('osvFile').onchange = async e => {
    const files = [...(e.target.files || [])].slice(0, PHOTO_MAX - photos.length);
    e.target.value = '';
    const err = document.getElementById('osvErr');
    for (const f of files) {
      try { photos.push(await shrinkPhoto(f)); }
      catch { err.textContent = 'Не получилось открыть снимок — попробуйте другой.'; err.hidden = false; }
    }
    drawThumbs();
  };

  document.getElementById('osvSend').onclick = async () => {
    const send = document.getElementById('osvSend');
    const err = document.getElementById('osvErr');
    if (!rating) { err.textContent = 'Поставьте оценку — первый вопрос.'; err.hidden = false; return; }
    send.disabled = true; send.textContent = 'Отправляем…';
    const oid = box.dataset.order;
    const body = {
      rating,
      outcome: box.querySelector('input[name="osvOutcome"]:checked')?.value || '',
      aspects: [...box.querySelectorAll('input[name="osvAspect"]:checked')].map(i => i.value),
      aspect_other: other.value.trim(),
      text: document.getElementById('osvText').value.trim(),
      photos,
    };
    try {
      const r = await fetch('/api/order/' + encodeURIComponent(oid) + '/feedback', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(r.status);
      OrderSurvey.remove(oid);
      box.innerHTML = '<p class="svy__done">Спасибо, что помогаете нам становиться лучше 🖤</p>';
      document.dispatchEvent(new CustomEvent('order-survey:done', { detail: { id: oid, rating } }));
    } catch {
      send.disabled = false; send.textContent = 'Отправить';
      err.textContent = 'Не отправилось — проверьте связь и попробуйте ещё раз.';
      err.hidden = false;
    }
  };
}

window.maybeAskOrderSurvey = function (o) {
  if (!o || !o.id) return false;
  if (o.feedback || ['cancelled', 'failed', 'returned'].includes(o.status)) {
    OrderSurvey.remove(o.id);
    return false;
  }
  if (o.status !== 'delivered' || !OrderSurvey.list().includes(o.id)) return false;
  if (document.getElementById('modal')?.classList.contains('open')) return false;
  OrderSurvey.remove(o.id);
  openModal('order_survey', { order: o });
  return true;
};

const MODAL_BODY = {
  notify: () => `
    <h2>Уведомления</h2>
    <p class="muted">Стадии ваших заказов. Нажмите на строку — откроется страница заказа.</p>
    <div id="ntList" style="margin-top:16px"><div class="muted">Загружаем…</div></div>`,
  search:  () => `
    <h2>Поиск</h2>
    <input type="search" id="srchQ" placeholder="Название или состав" autocomplete="off" style="width:100%;margin-top:12px;padding:12px 14px;border:1px solid var(--line, #ddd);border-radius:12px;font:inherit;font-size:16px;box-sizing:border-box">
    <div id="srchList" style="margin-top:16px"></div>`,
  favs:    () => favsModalHtml(),
  profile: () => profileModalHtml(),
  survey:  () => surveyModalHtml(),
  order_survey: (data) => orderSurveyHtml(data),
  rest:    () => restModalHtml(),
};

function restModalHtml() {
  const note = SITE.accepting_note
    || 'Сейчас мы отдыхаем. Заказы принимаем в рабочие часы.';
  return `
    <h2>Сейчас мы отдыхаем</h2>
    <p class="muted" style="margin-top:12px">${escapeHtml(note)}</p>
    <button class="btn btn-primary" type="button" id="restOk" style="margin-top:20px;width:100%"
      onclick="closeModal()">Понятно</button>`;
}
function maybeShowRestModal() {
  if (SITE.accepting !== false) return;
  const KEY = 'gn_rest_seen';
  try { if (sessionStorage.getItem(KEY)) return; } catch {}
  if (document.getElementById('visitGate') || document.getElementById('modal')?.classList.contains('open')) {
    setTimeout(maybeShowRestModal, 600);
    return;
  }
  try { sessionStorage.setItem(KEY, '1'); } catch {}
  openModal('rest');
}
window.maybeShowRestModal = maybeShowRestModal;

async function openModal(kind, data) {
  if (isMenuOnly() && ['favs', 'notify'].includes(kind)) return;
  if (kind === 'favs' && !featOn('favorites_enabled')) return;
  if (kind === 'profile' && !profileOn()) return;
  if (isMenuOnly() && kind === 'profile' && !loginOn() && !getAuth()?.phone) return;
  const m = document.getElementById('modal');
  const b = document.getElementById('modalBody');
  const box = m?.querySelector('.modal__box');
  if (!m || !b || !box) return;
  b.innerHTML = (MODAL_BODY[kind] || (() => `<h2>${kind}</h2>`))(data);
  m.classList.add('open');
  m.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  if (kind === 'profile') hookProfile();
  if (kind === 'search')  hookSearchModal();
  if (kind === 'favs')    await hookFavs();
  if (kind === 'notify')  await hookNotify();
  box.classList.toggle('modal__box--scroll', kind === 'survey' || kind === 'order_survey');
  if (kind === 'order_survey') hookOrderSurvey();
  if (kind === 'survey') {
    const svy = document.getElementById('svy');
    if (svy) svy.dataset.source = (data && data.source) || 'menu';
    hookSurvey();
  }
}
window.openModal = openModal;

function closeModal() {
  const m = document.getElementById('modal');
  if (!m) return;
  m.classList.remove('open');
  m.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}
window.closeModal = closeModal;

async function renderFavRows(box, onChange) {
  if (!box) return;
  const ids = Favs.list();
  if (!ids.length) return;
  try {
    const menu = await (await fetch(menuUrl())).json();
    const catMap = Object.fromEntries((menu.categories || []).map(c => [c.id, c]));
    const map = Object.fromEntries((menu.items || []).map(it => [it.id, it]));
    box.innerHTML = ids.map(id => {
      const it = map[id];
      if (!it) return '';
      const cat = catMap[it.cat];
      const price = new Intl.NumberFormat('ru-RU').format(it.price) + ' ₽';
      const photo = it.photo
        ? `<img src="${escapeHtml(it.photo)}" alt="" onerror="imgFallback(this,'fav-row__mark')">`
        : '<img class="fav-row__mark" src="/gory-noch-design/assets/images/logo-mark.png" alt="">';
      return `<a class="fav-row" href="/gory-noch-design/product/${encodeURIComponent(it.id)}">
        <div class="fav-row__photo${it.photo ? ' has-photo' : ''}">${photo}</div>
        <div class="fav-row__body">
          <div class="fav-row__name">${escapeHtml(it.name)}</div>
          <div class="fav-row__meta">${escapeHtml(cat?.title || '')}${
            it.weight ? ' · ' + escapeHtml(it.weight) : ''}</div>
        </div>
        <div class="fav-row__price">${price}</div>
        <button class="fav-row__remove" data-id="${it.id}" title="Убрать" aria-label="Убрать из избранного">${SVG.close}</button>
      </a>`;
    }).join('');
    box.querySelectorAll('.fav-row__remove').forEach(b => b.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      Favs.toggle(b.dataset.id);
      onChange();
    }));
  } catch (e) { console.warn(e); }
}

async function hookFavs() {
  await renderFavRows(document.getElementById('favsList'), () => openModal('favs'));
}

async function hookSearchModal() {
  const inp = document.getElementById('srchQ');
  const box = document.getElementById('srchList');
  if (!inp || !box) return;
  inp.focus();
  const norm = (t) => String(t || '').trim().toLowerCase().replace(/ё/g, 'е');
  let menu = null;
  try { menu = await (await fetch(menuUrl())).json(); } catch { box.innerHTML = '<p class="muted">Меню не загрузилось, попробуйте ещё раз</p>'; return; }
  const catMap = Object.fromEntries((menu.categories || []).map(c => [c.id, c]));
  const items = menu.items || [];
  const draw = () => {
    const q = norm(inp.value);
    if (q.length < 2) { box.innerHTML = ''; return; }
    const found = items.filter(it => norm([it.name, it.desc, ...(it.ingredients || [])].join(' ')).includes(q)).slice(0, 30);
    if (!found.length) { box.innerHTML = '<p class="muted">Ничего не нашли, попробуйте другое слово</p>'; return; }
    box.innerHTML = found.map(it => {
      const price = new Intl.NumberFormat('ru-RU').format(it.price) + ' ₽';
      const photo = it.photo
        ? `<img src="${escapeHtml(it.photo)}" alt="" onerror="imgFallback(this,'fav-row__mark')">`
        : '<img class="fav-row__mark" src="/gory-noch-design/assets/images/logo-mark.png" alt="">';
      return `<a class="fav-row" href="/gory-noch-design/product/${encodeURIComponent(it.id)}">
        <div class="fav-row__photo${it.photo ? ' has-photo' : ''}">${photo}</div>
        <div class="fav-row__body">
          <div class="fav-row__name">${escapeHtml(it.name)}</div>
          <div class="fav-row__meta">${escapeHtml(catMap[it.cat]?.title || '')}${it.weight ? ' · ' + escapeHtml(it.weight) : ''}</div>
        </div>
        <div class="fav-row__price">${price}</div>
      </a>`;
    }).join('');
  };
  inp.addEventListener('input', draw);
}

function hookProfile() {
  const auth = getAuth();
  if (auth?.phone) { hookProfileTabs(auth); return; }
  const phoneInp = document.getElementById('pfPhone');
  if (!phoneInp) return;
  applyPhoneMask(phoneInp);
  const btn = document.getElementById('pfSubmit');
  const err = document.getElementById('pfError');
  const codeInp = document.getElementById('pfCode');
  const resend = document.getElementById('pfResend');
  const c1 = document.getElementById('pfConsent');
  const c2 = document.getElementById('pfConsentTransfer');
  let stage = 'phone', timer = null, channel = 'sms';

  const syncAgree = () => { btn.disabled = !(c1.checked && c2.checked); };
  [c1, c2].forEach(el => el.addEventListener('change', syncAgree));
  syncAgree();

  (async () => {
    const box = document.getElementById('pfChannels');
    if (!box) return;
    let list = [];
    try {
      const r = await fetch('/api/config', { credentials: 'same-origin' });
      list = ((await r.json()).sms || {}).channels || [];
    } catch { return; }
    if (list.length < 2) return;
    channel = list[0].id;
    box.hidden = false;
    box.innerHTML = '<span class="pf__ch-lbl">Куда прислать код</span>'
      + list.map((c, i) => `<button type="button" class="pf__ch-btn${i ? '' : ' active'}"
          data-ch="${c.id}">${escapeHtml(c.title)}</button>`).join('');
    box.querySelectorAll('.pf__ch-btn').forEach(b => b.addEventListener('click', () => {
      channel = b.dataset.ch;
      box.querySelectorAll('.pf__ch-btn').forEach(x => x.classList.toggle('active', x === b));
    }));
  })();

  const post = async (url, body) => {
    const r = await fetch(url, { method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let data = {};
    try { data = await r.json(); } catch {}
    return { ok: r.ok, status: r.status, data };
  };

  const countdown = (sec) => {
    clearInterval(timer);
    let left = sec;
    const tick = () => {
      if (!document.body.contains(resend)) { clearInterval(timer); return; }
      resend.disabled = left > 0;
      resend.textContent = left > 0 ? `Отправить код ещё раз через ${left} сек.` : 'Отправить код ещё раз';
      left--;
      if (left < -1) clearInterval(timer);
    };
    tick(); timer = setInterval(tick, 1000);
  };

  const sendCode = async () => {
    err.textContent = '';
    btn.disabled = true;
    const { ok, data } = await post('/api/auth/sms/request', {
      phone: phoneInp.value, channel,
      consent: c1.checked, consent_transfer: c2.checked,
    });
    btn.disabled = false;
    if (!ok) { err.textContent = data.message || 'Не удалось отправить код'; return false; }
    if (data.test) {
      const code = document.getElementById('pfCode');
      if (code) { code.value = '0000'; code.readOnly = true; }
      err.textContent = 'Проверочный режим: код не нужен, нажмите «Войти».';
      if (resend) resend.hidden = true;
      return true;
    }
    countdown(data.resend_after || 60);
    const hint = document.getElementById('pfMaxHint');
    if (hint) {
      if (data.deep_link) {
        hint.hidden = false;
        hint.innerHTML = `<a class="btn btn-primary" target="_blank" rel="noopener"
          href="${escapeHtml(data.deep_link)}">Открыть бота в MAX</a>
          <div class="muted">Нажмите «Поделиться номером», бот пришлёт 4 цифры. Введите их ниже</div>`;
      } else { hint.hidden = true; hint.innerHTML = ''; }
    }
    return true;
  };

  resend?.addEventListener('click', sendCode);
  codeInp?.addEventListener('input', () => {
    codeInp.value = codeInp.value.replace(/\D/g, '').slice(0, 4);
    if (codeInp.value.length === 4) btn.click();
  });

  btn?.addEventListener('click', async () => {
    if (stage === 'phone') {
      const digits = (phoneInp.value || '').replace(/\D/g, '');
      if (digits.length !== 11) { err.textContent = 'Введите телефон в формате +7 (___) ___-__-__'; return; }
      if (!(await sendCode())) return;
      document.getElementById('pfCodeWrap').hidden = false;
      phoneInp.readOnly = true;
      stage = 'code'; btn.textContent = 'Войти'; btn.disabled = false;
      [c1, c2].forEach(el => { el.disabled = true; });
      codeInp.focus();
      return;
    }
    if (codeInp.value.length !== 4) { err.textContent = 'Введите 4 цифры из сообщения'; return; }
    btn.disabled = true;
    const { ok, data } = await post('/api/auth/sms/verify', { phone: phoneInp.value, code: codeInp.value });
    btn.disabled = false;
    if (!ok || !data.ok) {
      err.textContent = data.message || 'Неверный код';
      codeInp.value = ''; codeInp.focus();
      return;
    }
    clearInterval(timer);
    setAuth({ phone: data.phone });
    await syncAccount();
    openModal('profile');
  });
}

const PF_STATUS_RU = {
  awaiting_confirm: 'Отправлен', created: 'Принят', cooking: 'Готовим', ready: 'Готов',
  awaiting_courier: 'Ищем курьера', courier_assigned: 'Курьер назначен',
  courier_at_pickup: 'Курьер у заведения', on_way: 'В пути', arrived: 'Курьер на месте',
  delivered: 'Получен', cancelled: 'Отменён', failed: 'Не прошёл',
  returning: 'Возврат', returned: 'Возвращён', courier_reassigning: 'Ищем курьера',
};

function hookProfileTabs(auth) {
  const tabs = document.querySelectorAll('.pf__tab');
  const content = document.getElementById('pfContent');
  const cache = {};
  const get = async (key, url) => {
    if (cache[key]) return cache[key];
    const r = await fetch(url, { credentials: 'same-origin' });
    if (r.status === 401) { setAuth(null); openModal('profile'); throw new Error('unauth'); }
    cache[key] = await r.json();
    return cache[key];
  };
  const fmtDate = t => new Date((t || 0) * 1000).toLocaleString('ru-RU', {
    day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  const empty = (text) => `<div class="muted pf__empty">${text}</div>`;

  const views = {
    async bonus() {
      const me = ACCOUNT || await get('me', '/api/customer/me');
      const L = me.loyalty || {};
      const wallets = (L.wallets || []).map(w => `
        <div class="pf-wallet"><span>${escapeHtml(w.name)}</span><b>${rub(w.balance)}</b></div>`).join('');
      const cats = (L.categories || []).map(c => `<span class="pf-chip">${escapeHtml(c)}</span>`).join('');
      content.innerHTML = `
        <div class="pf-bonus">
          <div class="pf-bonus__label">Бонусов на счёте</div>
          <div class="pf-bonus__sum">${bonusFmt(L.bonus)}</div>
          ${cats && FEATS.show_guest_categories === true
            ? `<div class="pf-bonus__cats">${cats}</div>` : ''}
          ${(L.cards || []).length ? `<div class="pf-bonus__card">Карта № ${escapeHtml(L.cards[0])}</div>` : ''}
        </div>
        ${wallets}
        <div class="pf-card" id="pfCard">
          <div class="pf-card__q" id="pfCardQr"></div>
          <div class="pf-card__side">
            <div class="pf-card__ttl">Карта гостя</div>
            <div class="pf-card__num">${escapeHtml((L.cards || [])[0]
              ? '№ ' + (L.cards || [])[0] : phonePretty(me.phone || ''))}</div>
            ${(L.cards || []).length ? '' : `
            <button class="btn btn-outline btn-sm" id="pfCardMake" type="button">Выпустить карту</button>`}
          </div>
        </div>
        <h3 class="pf__sub">История</h3>
        <div id="pfHistory"><div class="muted">Загружаем…</div></div>`;
      drawGuestQr((L.cards || [])[0] || me.phone || '', !!(L.cards || [])[0]);
      const cardNote = (text) => {
        const side = document.querySelector('#pfCard .pf-card__side');
        if (!side) return;
        let p = side.querySelector('.pf-card__note');
        if (!p) {
          p = document.createElement('p');
          p.className = 'pf-card__hint pf-card__note';
          side.appendChild(p);
        }
        p.textContent = text;
      };
      const mk = document.getElementById('pfCardMake');
      if (mk) mk.addEventListener('click', async () => {
        mk.disabled = true;
        mk.textContent = 'Выпускаем…';
        try {
          const r = await fetch('/api/customer/card', { method: 'POST' });
          const d = await r.json();
          if (d.card) {
            L.cards = [d.card];
            const num = document.querySelector('#pfCard .pf-card__num');
            if (num) num.textContent = '№ ' + d.card;
            drawGuestQr(d.card, true);
          }
          if (d.ok) {
            mk.remove();
          } else {
            mk.disabled = false;
            mk.textContent = 'Повторить';
            cardNote('Карту пока не выпустить. QR с номером телефона на кассе тоже читается.');
          }
        } catch {
          mk.disabled = false;
          mk.textContent = 'Повторить';
          cardNote('Нет связи с сервером — попробуйте ещё раз.');
        }
      });
      try {
        const { history = [] } = await get('bonuses', '/api/customer/bonuses');
        const box = document.getElementById('pfHistory');
        if (!box) return;
        const rows = [];
        for (const h of history) {
          const prev = rows[rows.length - 1];
          const near = prev && Math.abs(new Date(prev.when) - new Date(h.when)) <= 60000;
          if (near && prev.kind === 'Заказ' && h.kind !== 'Заказ') { prev.bonus = h; continue; }
          if (near && h.kind === 'Заказ' && prev.kind !== 'Заказ') {
            rows[rows.length - 1] = { ...h, bonus: prev }; continue;
          }
          rows.push({ ...h });
        }
        box.innerHTML = rows.length ? rows.map(h => {
          const b = h.bonus;
          const minus = (x) => (x.kind || '').startsWith('Списание');
          const chip = (x) => (minus(x) ? '−' : '+') + bonusFmt(Math.abs(x.sum));
          return `
          <div class="pf-tx">
            <div><b>${escapeHtml(h.kind)}</b>
              <span class="muted">${new Date(h.when + 'Z').toLocaleString('ru-RU', {
                day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
              ${b ? `<span class="pf-tx__bonus${minus(b) ? ' is-minus' : ''}">${chip(b)} ${
                minus(b) ? 'бонусов списано' : 'бонусов'}</span>` : ''}</div>
            <b class="pf-tx__sum${minus(h) ? ' is-minus' : ''}">${
              h.kind === 'Заказ' ? rub(h.order_sum ?? h.sum) : chip(h)}</b>
          </div>`; }).join('') : empty('Операций пока нет — они появятся после первого заказа или визита.');
      } catch {}
    },

    async orders() {
      const { orders = [] } = await get('orders', '/api/customer/orders');
      if (!orders.length) {
        content.innerHTML = empty('Заказов пока нет. <a href="/gory-noch-design/">Сделать первый</a>');
        return;
      }
      content.innerHTML = orders.map((o, i) => `
        <div class="pf-order">
          <a class="pf-order__row" href="/gory-noch-design/status?id=${encodeURIComponent(o.id)}">
            <b>№ ${escapeHtml(String(o.id).slice(0, 8))}</b>
            <span class="pf-order__date">${fmtDate(o.created_at)}</span>
          </a>
          <div class="pf-order__items">${(o.items || []).map(it =>
            `${escapeHtml(it.name)}${it.qty > 1 ? ' × ' + it.qty : ''}`).join(', ')}</div>
          <div class="pf-order__row">
            <span class="pf-order__status pf-status--${escapeHtml(o.status)}">${escapeHtml(PF_STATUS_RU[o.status] || 'Обрабатываем')}</span>
            <b>${rub(o.grand_total ?? o.total ?? 0)}</b>
          </div>
          <div class="pf-order__row">
            <span class="muted">${o.fulfillment === 'pickup' ? 'Самовывоз' : 'Доставка'}</span>
            ${isMenuOnly() ? '' : `<button class="btn btn-outline btn-sm" type="button" data-repeat="${i}">Повторить</button>`}
          </div>
        </div>`).join('');
      content.querySelectorAll('[data-repeat]').forEach(b => b.addEventListener('click',
        () => repeatOrder(orders[+b.dataset.repeat])));
    },

    async addresses() {
      const { addresses = [] } = await get('orders', '/api/customer/orders');
      if (!addresses.length) {
        content.innerHTML = empty('Адресов ещё нет. После первого заказа с доставкой они сохранятся здесь.');
        return;
      }
      content.innerHTML = addresses.map((a, i) => `
        <div class="pf-addr">
          <div class="pf-addr__main">
            <b>${escapeHtml(a.address || '—')}</b>
            <div class="muted">${[a.flat && 'кв. ' + escapeHtml(a.flat), a.entrance && 'подъезд ' + escapeHtml(a.entrance),
              a.floor && 'этаж ' + escapeHtml(a.floor)].filter(Boolean).join(' · ')}</div>
          </div>
          <button class="pf-addr__del" type="button" data-del="${i}" aria-label="Убрать адрес">${SVG.close}</button>
        </div>`).join('');
      content.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
        const a = addresses[+b.dataset.del];
        await fetch('/api/customer/addresses/hide', { method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: a.address }) });
        delete cache.orders;
        views.addresses();
      }));
    },

    async favs() {
      const ids = Favs.list();
      if (!ids.length) {
        content.innerHTML = empty('Пока пусто. Нажимайте сердечко на карточке блюда — оно появится здесь.');
        return;
      }
      content.innerHTML = `<div class="muted pf__note">${ids.length} ${plural(ids.length, 'позиция', 'позиции', 'позиций')}
        в избранном — сохраняются на всех ваших устройствах</div><div id="pfFavsList"></div>`;
      renderFavRows(document.getElementById('pfFavsList'), () => views.favs());
    },

    async me() {
      const me = ACCOUNT || await get('me', '/api/customer/me');
      content.innerHTML = `
        <div class="pf-form">
          <label>Имя <input id="pfName" maxlength="60" value="${escapeHtml(me.name || '')}" autocomplete="given-name"></label>
          <label>Фамилия <input id="pfSurname" maxlength="60" value="${escapeHtml(me.surname || '')}" autocomplete="family-name"></label>
          <label>Дата рождения
            <input id="pfBirthday" type="date" value="${escapeHtml(me.birthday || '')}"
                   ${me.birthday ? 'readonly' : ''} max="${new Date().toISOString().slice(0, 10)}"></label>
          ${me.birthday ? '<p class="muted pf__note">Дату рождения изменить можно в ресторане.</p>'
                        : '<p class="muted pf__note">Указывается один раз — к ней привязаны подарки ко дню рождения.</p>'}
          <label>Почта для чеков <input id="pfEmail" type="email" maxlength="254" value="${escapeHtml(me.email || '')}" autocomplete="email"></label>
          <label class="pf-check"><input id="pfPromo" type="checkbox" ${me.promo ? 'checked' : ''}>
            <span>Получать сообщения об акциях и новинках —
              <a href="/gory-noch-design/legal/ads" target="_blank" rel="noopener">согласие на рассылки</a></span></label>
          <button class="btn btn-primary big" id="pfSave" type="button">Сохранить</button>
          <div id="pfSaveMsg" class="muted" role="status"></div>
        </div>`;
      document.getElementById('pfSave').addEventListener('click', async () => {
        const body = {
          name: document.getElementById('pfName').value,
          surname: document.getElementById('pfSurname').value,
          email: document.getElementById('pfEmail').value,
          promo: document.getElementById('pfPromo').checked,
        };
        if (!me.birthday && document.getElementById('pfBirthday').value) {
          body.birthday = document.getElementById('pfBirthday').value;
        }
        const msg = document.getElementById('pfSaveMsg');
        const r = await fetch('/api/customer/me', { method: 'PATCH', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) { msg.textContent = data.message || 'Не удалось сохранить'; return; }
        ACCOUNT = null; delete cache.me;
        setAuth({ phone: auth.phone, name: data.profile?.name || '',
                  surname: data.profile?.surname || '',
                  email: data.profile?.email || '' });
        msg.textContent = 'Сохранено';
        await syncAccount();
      });
    },
  };

  const render = async (tab) => {
    tabs.forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    content.innerHTML = '<div class="muted">Загружаем…</div>';
    try { await views[tab](); }
    catch (e) { if (e.message !== 'unauth') content.innerHTML = empty('Не удалось загрузить. Попробуйте ещё раз.'); }
  };
  tabs.forEach(t => t.addEventListener('click', () => render(t.dataset.tab)));
  document.getElementById('pfLogout')?.addEventListener('click', async () => {
    if (!confirm('Выйти из личного кабинета?')) return;
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    ACCOUNT = null;
    setAuth(null);
    Favs.clear();
    openModal('profile');
  });
  render(document.getElementById('pfTabs')?.dataset.first || 'bonus');
}

function hookHeader() {
  if (!document.getElementById('modal')) {
    document.body.insertAdjacentHTML('beforeend', renderModal());
  }
  document.querySelectorAll('[data-modal]').forEach(b => {
    b.addEventListener('click', () => {
      closeDrawer();
      openModal(b.dataset.modal);
    });
  });
  document.getElementById('modalClose')?.addEventListener('click', closeModal);
  document.getElementById('modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal') closeModal();
  });

  document.addEventListener('click', (e) => {
    const menu = document.querySelector('.hdr__phone[open]');
    if (menu && !e.target.closest('.hdr__phone')) menu.removeAttribute('open');
  });

  document.querySelectorAll('.cart-btn, .rail-cart, .cart-bar').forEach(b =>
    b.addEventListener('click', () => openCart(true)));
  updateCartUI();

  const askVisitAgain = () => {
    document.getElementById('visitGate')?.remove();
    if (VisitMode.get() === 'dinein') { try { sessionStorage.setItem(HALL_GATE_KEY, '1'); } catch {} }
    VisitMode.clear();
    document.body.insertAdjacentHTML('beforeend', renderVisitGate());
    hookVisitGate();
    closeDrawer?.();
  };
  document.getElementById('drawerVisit')?.addEventListener('click', askVisitAgain);
  document.getElementById('hdrVisit')?.addEventListener('click', askVisitAgain);
  syncVisitLabel();

  const drawerScrim = document.getElementById('drawerScrim');
  document.getElementById('hdrMenu')?.addEventListener('click', () => openDrawer());
  document.getElementById('hdrSearch')?.addEventListener('click', () => openModal('search'));
  document.getElementById('drawerClose')?.addEventListener('click', closeDrawer);
  drawerScrim?.addEventListener('click', closeDrawer);

  hookEscape();

  syncCartBadge();
  document.addEventListener('cart:update', syncCartBadge);
  syncNotifyBadge();
  syncAccount();

  hookStickyHeader();
}

function syncCartBadge() {
  const cnt = Cart.count();
  document.querySelectorAll('.cart-btn__count, .rail-cart__count')
    .forEach(el => { el.textContent = cnt; });
  document.querySelectorAll('.cart-btn, .rail-cart')
    .forEach(el => el.classList.toggle('empty', cnt === 0));
}

function hookStickyHeader() {
  const shell = document.getElementById('hdrShell');
  if (!shell) return;
  const bar = shell.querySelector('.hdr');

  const measure = () => {
    const barH = bar ? bar.offsetHeight : 0;
    document.documentElement.style.setProperty('--hdr-h', barH + 'px');
    if (!shell.classList.contains('is-collapsed')) {
      const shellH = shell.offsetHeight;
      document.body.style.paddingTop = shellH + 'px';
      document.documentElement.style.setProperty('--shell-h', shellH + 'px');
    }
  };
  measure();
  document.fonts?.ready.then(measure);
  window.addEventListener('resize', measure);

  let last = window.scrollY;
  let ticking = false;

  const update = () => {
    ticking = false;
    const y = Math.max(0, window.scrollY);
    const barH = bar ? bar.offsetHeight : 0;
    const delta = y - last;

    if (Math.abs(delta) < 6) return;
    last = y;

    shell.classList.toggle('is-collapsed', delta > 0 && y > barH + 40);
  };

  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }, { passive: true });
}
window.hookStickyHeader = hookStickyHeader;

function enhanceSelects(root = document) {
  root.querySelectorAll('select:not([data-gns])').forEach(sel => {
    if (sel.multiple || sel.size > 1) return;
    sel.setAttribute('data-gns', '1');

    const wrap = document.createElement('div');
    wrap.className = 'gns';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gns__btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    if (sel.getAttribute('aria-label')) btn.setAttribute('aria-label', sel.getAttribute('aria-label'));
    btn.innerHTML = '<span class="gns__label"></span>' +
      '<svg class="gns__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
    const menu = document.createElement('div');
    menu.className = 'gns__menu';
    menu.setAttribute('role', 'listbox');

    sel.parentNode.insertBefore(wrap, sel);
    wrap.append(btn, menu, sel);

    const opts = () => [...menu.querySelectorAll('.gns__opt')];
    const render = () => {
      btn.querySelector('.gns__label').textContent =
        sel.options[sel.selectedIndex]?.textContent || '';
      menu.innerHTML = [...sel.options].map((o, i) => `
        <button type="button" role="option" class="gns__opt${i === sel.selectedIndex ? ' is-active' : ''}"
                aria-selected="${i === sel.selectedIndex}" data-i="${i}"
                ${o.disabled ? 'disabled' : ''}>${escapeHtml(o.textContent)}</button>`).join('');
      opts().forEach(el => el.addEventListener('click', () => {
        sel.selectedIndex = Number(el.dataset.i);
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        render();
        close({ focus: true });
      }));
    };

    const outside = (e) => { if (!wrap.contains(e.target)) close(); };
    const open = () => {
      wrap.classList.add('is-open');
      btn.setAttribute('aria-expanded', 'true');
      document.addEventListener('click', outside, true);
      opts()[sel.selectedIndex]?.focus();
    };
    const close = ({ focus = false } = {}) => {
      wrap.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
      document.removeEventListener('click', outside, true);
      if (focus) btn.focus();
    };

    btn.addEventListener('click', () => wrap.classList.contains('is-open') ? close() : open());
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && wrap.classList.contains('is-open')) {
        e.stopPropagation();
        close({ focus: true });
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!wrap.classList.contains('is-open')) { open(); return; }
        const list = opts();
        const cur = list.indexOf(document.activeElement);
        const next = e.key === 'ArrowDown' ? cur + 1 : cur - 1;
        list[Math.max(0, Math.min(list.length - 1, next))]?.focus();
      }
    });
    sel.addEventListener('change', render);
    render();
  });
}
window.enhanceSelects = enhanceSelects;

function hookEscape() {
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const isOpen = (id) => document.getElementById(id)?.classList.contains('open');
    if (isOpen('modal'))  { closeModal(); return; }
    if (isOpen('cart'))   { window.openCart?.(false); return; }
    if (isOpen('drawer')) closeDrawer();
  });
}

function openDrawer() {
  const drawer = document.getElementById('drawer');
  drawer?.classList.add('open');
  drawer?.setAttribute('aria-hidden', 'false');
  document.getElementById('drawerScrim')?.classList.add('on');
  document.body.style.overflow = 'hidden';
  document.getElementById('drawerClose')?.focus();
  const cats = document.getElementById('drawerCats');
  if (cats && !cats.childElementCount) {
    loadMenu().then(menu => fillDrawerCats((menu.categories || []).slice()
      .sort((a, b) => (a.sort || 0) - (b.sort || 0)))).catch(() => {});
  }
}
function closeDrawer() {
  const drawer = document.getElementById('drawer');
  drawer?.classList.remove('open');
  drawer?.setAttribute('aria-hidden', 'true');
  document.getElementById('drawerScrim')?.classList.remove('on');
  document.body.style.overflow = '';
}

const COOKIE_KEY = 'gorynoch.cookie.v1';
function hookCookie() {
  const banner = document.getElementById('cookieBanner');
  if (!banner) return;
  if (localStorage.getItem(COOKIE_KEY)) return;
  requestAnimationFrame(() => banner.classList.add('open'));
  document.getElementById('cookieAccept')?.addEventListener('click', () => {
    localStorage.setItem(COOKIE_KEY, 'accepted');
    banner.classList.remove('open');
  });
  document.getElementById('cookieDecline')?.addEventListener('click', () => {
    localStorage.setItem(COOKIE_KEY, 'declined');
    banner.classList.remove('open');
  });
}

window.applyPhoneMask = function(input) {
  const format = (digits) => {
    if (!digits) return '';
    if (digits[0] === '8') digits = '7' + digits.slice(1);
    if (digits[0] !== '7') digits = '7' + digits;
    digits = digits.slice(0, 11);
    let out = '+7';
    if (digits.length > 1) out += ' (' + digits.slice(1, 4);
    if (digits.length >= 4) out += ')';
    if (digits.length > 4) out += ' ' + digits.slice(4, 7);
    if (digits.length > 7) out += '-' + digits.slice(7, 9);
    if (digits.length > 9) out += '-' + digits.slice(9, 11);
    return out;
  };
  const setEnd = () => input.setSelectionRange(input.value.length, input.value.length);
  const digitsOf = () => (input.value || '').replace(/\D/g, '');

  input.addEventListener('focus', () => {
    if (!input.value) input.value = '+7 ';
    setTimeout(setEnd, 0);
  });
  input.addEventListener('click', setEnd);

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const d = digitsOf();
      const rest = d.slice(0, -1);
      input.value = rest ? format(rest) : '';
      setEnd();
      input.dispatchEvent(new Event('change'));
    } else if (e.key === 'Delete') {
      e.preventDefault();
      const d = digitsOf();
      const rest = d.slice(0, -1);
      input.value = rest ? format(rest) : '';
      setEnd();
      input.dispatchEvent(new Event('change'));
    }
  });
  input.addEventListener('input', () => {
    input.value = format(digitsOf());
    setEnd();
  });
};

window.validPhone = (v) => (v || '').replace(/\D/g, '').length === 11;
window.validName  = (v) => (v || '').trim().length >= 2;

function escapeHtml(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#039;');
}
window.escapeHtml = escapeHtml;

window.dropdown = function (host, options, value) {
  if (!host) return null;
  host.classList.add('dd');
  host.innerHTML =
    '<button type="button" class="dd__btn">' +
      '<span class="dd__val"></span>' +
      '<svg class="dd__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>' +
    '</button><ul class="dd__list" role="listbox"></ul>';
  const btn = host.querySelector('.dd__btn');
  const val = host.querySelector('.dd__val');
  const list = host.querySelector('.dd__list');
  const labelOf = v => (options.find(o => o.value === v) || {}).label || '';
  const render = () => {
    val.textContent = labelOf(value);
    host.classList.toggle('dd--empty', !value);
    list.innerHTML = options.map(o =>
      `<li role="option" data-v="${escapeHtml(o.value)}" class="dd__opt${
        o.value === value ? ' is-sel' : ''}">${escapeHtml(o.label)}</li>`).join('');
  };
  render();
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('.dd.open').forEach(d => { if (d !== host) d.classList.remove('open'); });
    host.classList.toggle('open');
  });
  list.addEventListener('click', (e) => {
    const li = e.target.closest('[data-v]');
    if (!li) return;
    value = li.dataset.v;
    render();
    host.classList.remove('open');
    host.dispatchEvent(new CustomEvent('dd:change', { detail: value }));
  });
  document.addEventListener('click', (e) => { if (!host.contains(e.target)) host.classList.remove('open'); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') host.classList.remove('open'); });
  return { get value() { return value; } };
};

(function mountShared() {
  mountCart();
  const html = renderVisitGate();
  if (!html) return;
  document.body.insertAdjacentHTML('beforeend', html);
  hookVisitGate();
})();
