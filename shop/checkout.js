
const esc = escapeHtml;
let PAY_READY = false;
let LOYALTY_AT = 0, LOYALTY_BUSY = false;
const LOYALTY = { bonus: 0, max: 0, use: 0, staff: false, program: '' };
const loginNeeded = () => {
  const need = document.body?.dataset.orderLogin;
  if (need === 'off') return false;
  if (need === 'on') return !getAuth()?.phone;
  return loginOn() && !getAuth()?.phone;
};

let mode = localStorage.getItem(FULF_KEY) || 'delivery';
let ADDRESS = null;
let SHIPPING = 0;
let NEAREST_ID = null;
let OUT_OF_ZONE = '';


function shippingForCurrentMode() {
  const sub = Cart.total();
  if (mode === 'pickup') return 0;
  if (sub >= FREE_FROM) return 0;
  return SHIPPING;
}

// блюда из заказа стоят в небе над заголовком
function paintMoons() {
  const box = $('coMoons');
  if (!box) return;
  const ph = window.moonPhotos(Object.values(Cart.items())).slice(0, 4);
  if (box.dataset.p === ph.join()) return;
  box.dataset.p = ph.join();
  box.innerHTML = (ph.length ? ph : ['']).map(p => `<span class="sky__moon" style="--p:1">${window.moonDish(p)}</span>`).join('');
}
$('coTitle').innerHTML = capTitle('Оформление') + ' <span class="lock">заказа</span>';
window.cutsReady?.then(() => { $('coMoons')?.removeAttribute('data-p'); fillOrder(); });

function fillOrder() {
  paintMoons();
  const items = Object.values(Cart.items());
  const body = $('coItems');
  if (!items.length) {
    body.innerHTML = '<p class="muted">Корзина пуста. <a href="/gory-noch-design/" style="color:var(--brand)">Вернуться к меню</a></p>';
    $('placeBtn').disabled = true;
    $('coSubtotal').textContent = rub(0);
    $('coTotal').textContent    = rub(0);
    $('coShipping').textContent = mode === 'pickup' ? 'Бесплатно' : 'после указания адреса';
    $('coMobileHint').textContent = rub(0);
    return;
  }
  const gone = new Set((MENU_CACHE?.items || []).filter(x => x.out_of_stock).map(x => x.id));
  const hasGone = items.some(it => gone.has(it.id));
  body.innerHTML = items.map(it => {
    const photo = cartPhoto(it);
    return `
    <div class="cart-line">
      <button class="cart-line__del" data-id="${esc(it.key || it.id)}" data-a="x"
              aria-label="Убрать ${esc(it.name)} из заказа">${SVG.close}</button>
      <div class="cart-line__photo${photo ? ' has-photo' : ''}">
        ${photo
          ? dishImg(photo, 'cart-line__mark')
          : '<img class="cart-line__mark" src="/gory-noch-design/assets/images/logo-mark.png" alt="">'}
      </div>
      <div class="cart-line__body">
        <div class="cart-line__name">${esc(it.name)}</div>
        ${modsLine(it)}
        ${it.weight ? `<div class="cart-line__meta">${esc(it.weight)}</div>` : ''}
        ${gone.has(it.id) ? `<div class="cart-line__oos">Нет в наличии на ${esc(getLocation().address_short)} — уберите из заказа</div>` : ''}
      </div>
      <div class="cart-line__price">${rub(it.qty * it.price)}</div>
      <div class="cart-line__qty">
        <button data-id="${esc(it.key || it.id)}" data-a="-" aria-label="Убрать одну">${SVG.minus}</button>
        <b>${it.qty}</b>
        <button data-id="${esc(it.key || it.id)}" data-a="+" aria-label="Добавить одну">${SVG.plus}</button>
      </div>
    </div>`;
  }).join('');

  body.querySelectorAll('[data-id]').forEach(b => b.onclick = () => {
    const { id, a } = b.dataset;
    if (a === 'x') { Cart.set(id, 0); return; }
    const cur = Cart.items()[id]?.qty || 0;
    Cart.set(id, cur + (a === '+' ? 1 : -1));
  });
  const sub  = Cart.total();
  const ship = shippingForCurrentMode();
  const bonus = Math.min(LOYALTY.use || 0, sub + ship);
  const total = sub + ship - bonus;
  $('coSubtotal').textContent = rub(sub);
  $('coTotal').textContent    = rub(total);
  $('coMobileHint').textContent  = rub(total);
  if ($('coBonusRow')) {
    $('coBonusRow').hidden = !bonus;
    if ($('coBonusSum')) $('coBonusSum').textContent = '−' + rub(bonus);
    if ($('coBonusLabel')) {
      $('coBonusLabel').textContent = LOYALTY.staff
        ? (LOYALTY.program || 'Скидка по программе') : 'Бонусы';
    }
  }
  paintLoyalty();
  updateCartPacking('coPacking');

  const backCount = $('coBackCount');
  if (backCount) {
    const n = Cart.count();
    backCount.textContent = n;
    backCount.hidden = !n;
  }

  const shipEl = $('coShipping');
  if (mode === 'pickup') shipEl.textContent = 'Бесплатно';
  else if (sub >= FREE_FROM)  shipEl.textContent = 'Бесплатно';
  else if (ADDRESS && OUT_OF_ZONE) shipEl.textContent = 'нет доставки';
  else if (ADDRESS && SHIPPING > 0) shipEl.textContent = rub(SHIPPING);
  else if (ADDRESS)      shipEl.textContent = 'уточним по телефону';
  else                   shipEl.textContent = 'после указания адреса';

  const zoneBox = $('coOutOfZone');
  if (zoneBox) {
    const show = mode === 'delivery' && !!OUT_OF_ZONE;
    zoneBox.hidden = !show;
    if (show) zoneBox.textContent = OUT_OF_ZONE;
  }

  $('placeBtn').disabled = (mode === 'delivery' && sub < MIN_ORDER) || hasGone
    || !PAY_READY || (mode === 'delivery' && !!OUT_OF_ZONE);
}

let etaTimer = null;
function refreshEta() {
  clearTimeout(etaTimer);
  etaTimer = setTimeout(async () => {
    const box = $('coEta');
    const items = Object.values(Cart.items()).map(it => ({ id: it.id, qty: it.qty }));
    if (!box || !items.length) { if (box) box.hidden = true; return; }
    try {
      const r = await fetch('/api/eta', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, fulfillment: mode, location_id: (getLocation() || {}).id }),
      });
      const data = await r.json();
      const minutes = data.minutes;
      if (minutes) {
        const fromReady = data.ready_at ? Math.floor((data.ready_at * 1000 - Date.now()) / 60000) : 0;
        const lead = Math.max(15, Number(minutes) || 0, fromReady);
        if (!ETA_LEAD_SET || lead !== ETA_LEAD) {
          ETA_LEAD = lead;
          ETA_LEAD_SET = true;
          initWhen();
        }
      }
      const picked = whenSlot();
      if (picked) {
        const d = new Date(picked.replace(' ', 'T'));
        const hhmm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
        const day = ymd(d) === ymd(new Date()) ? ''
          : (ymd(d) === ymd(new Date(Date.now() + 864e5)) ? ' завтра'
             : ' ' + d.getDate() + '.' + pad2(d.getMonth() + 1));
        box.innerHTML = mode === 'pickup'
          ? `Приготовим к <b>${hhmm}</b>${day} — заказ будет ждать вас на точке.`
          : `Привезём к <b>${hhmm}</b>${day} — курьер выедет заранее.`;
        box.hidden = false;
        return;
      }
      if (!minutes) { box.hidden = true; return; }
      const when = new Date((data.ready_at || 0) * 1000);
      const at = `${String(when.getHours()).padStart(2, '0')}:${
        String(when.getMinutes()).padStart(2, '0')}`;
      const sameDay = when.toDateString() === new Date().toDateString();
      box.innerHTML = data.soon
        ? (mode === 'pickup'
            ? `Если оформить сейчас, заказ будет готов примерно через <b>${minutes} мин</b>.`
            : `Если оформить сейчас, заказ привезём примерно через <b>${minutes} мин</b>.`)
        : (mode === 'pickup'
            ? `Заказ будет готов к <b>${at}</b>${sameDay ? '' : ' завтра'} — раньше выдача не работает.`
            : `Привезём примерно к <b>${at}</b>${sameDay ? '' : ' завтра'} — раньше курьер не выезжает.`)
          + (data.accepting ? '' : `<br><span class="co-hint">${escapeHtml(data.message || '')}</span>`);
      box.hidden = false;
    } catch { box.hidden = true; }
  }, 400);
}

function applyMode() {
  $('deliverySection').style.display = mode === 'delivery' ? '' : 'none';
  $('pickupSection').style.display   = mode === 'pickup'   ? '' : 'none';
  $('coShipLabel').textContent = mode === 'pickup' ? 'Самовывоз' : 'Доставка';

  const loc = getLocation();
  $('coPickupPoint').textContent = 'С точки: ' + loc.address_short;

  if (mode === 'pickup') {
    $('payCashLabel').textContent = 'Наличными в кассе';
    $('payCardLabel').textContent = 'Картой в кассе';
  } else {
    $('payCashLabel').textContent = 'Наличными курьеру';
    $('payCardLabel').textContent = 'Картой курьеру';
  }
  initWhen();
  if (!window.__whenHooked) {
    window.__whenHooked = true;
    $('coTime')?.addEventListener('dd:change', refreshEta);
    $('coDate')?.addEventListener('dd:change', () => setTimeout(refreshEta, 50));
  }
  refreshEta();
}

function distanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371, toRad = d => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function nearestLocation(lat, lon) {
  const able = LOCATIONS.filter(l => l.delivery !== false);
  const pool = able.length ? able : LOCATIONS;
  let best = pool[0], bestD = Infinity;
  for (const l of pool) {
    const d = distanceKm(lat, lon, l.lat, l.lon);
    if (d < bestD) { bestD = d; best = l; }
  }
  return best;
}

function autoPickNearest() {
  if (mode !== 'delivery' || !ADDRESS || ADDRESS.lat == null) return;
  const near = nearestLocation(ADDRESS.lat, ADDRESS.lon);
  NEAREST_ID = near.id;
  if (getLocation().id !== near.id) setLocation(near.id);
}

function renderLocations() {
  let cur = getLocation();
  const pick = mode === 'pickup';
  if (pick && cur && cur.pickup === false) {
    const ok = LOCATIONS.find(l => l.pickup !== false);
    if (ok) { setLocation(ok.id); cur = getLocation(); }
  }
  if (!pick && cur && cur.delivery === false) {
    const ok = (ADDRESS && ADDRESS.lat != null)
      ? nearestLocation(ADDRESS.lat, ADDRESS.lon)
      : LOCATIONS.find(l => l.delivery !== false);
    if (ok) { setLocation(ok.id); cur = getLocation(); }
  }
  $('coLocHint').textContent = pick
    ? 'Отсюда заберёте заказ.'
    : ((ADDRESS && ADDRESS.lat != null)
        ? 'Курьер поедет из ближайшего к вашему адресу ресторана — вот из этого.'
        : 'Курьер поедет из ближайшего к вам ресторана — определим автоматически, как введёте адрес.');

  const shown = pick ? LOCATIONS.filter(l => l.pickup !== false)
                     : LOCATIONS.filter(l => l.id === cur.id);
  $('coLocs').innerHTML = shown.map(l => {
    const dist = (mode === 'delivery' && ADDRESS && ADDRESS.lat != null)
      ? distanceKm(ADDRESS.lat, ADDRESS.lon, l.lat, l.lon) : null;
    const isNear = (mode === 'delivery' && ADDRESS && l.id === NEAREST_ID);
    return `
    <label class="loc${l.id === cur.id ? ' is-active' : ''}${pick ? '' : ' loc--fixed'}">
      <input type="radio" name="coLoc" value="${esc(l.id)}" ${l.id === cur.id ? 'checked' : ''}
             ${pick ? '' : 'disabled'}>
      <span class="loc__body">
        <b>${esc(l.address_short)}${isNear ? '<span class="loc__near">ближайшая</span>' : ''}</b>
        <small>${esc(l.address)}</small>
        <small class="muted">${esc(l.hours)} · <span class="nobr">${esc(l.phone)}</span>${
          dist != null ? ' · ~' + dist.toFixed(1).replace('.', ',') + ' км' : ''}</small>
      </span>
    </label>`;
  }).join('');

  $('coLocs').querySelectorAll('input[name="coLoc"]').forEach(r => {
    r.addEventListener('change', () => {
      setLocation(r.value);
      renderLocations();
      applyMode();
      fillOrder();
    });
  });
}

document.querySelectorAll('input[name="coFulf"]').forEach(r => {
  r.checked = (r.value === mode);
  r.addEventListener('change', () => {
    mode = r.value;
    localStorage.setItem(FULF_KEY, mode);
    autoPickNearest();
    applyMode(); renderLocations(); fillOrder();
  });
});
renderLocations();

(function() {
  const summary = $('summary');
  const toggle  = $('summaryToggle');
  if (!toggle) return;
  toggle.addEventListener('click', () => summary.classList.toggle('expanded'));
})();

applyPhoneMask($('fPhone'));

(function prefillFromProfile() {
  let a = getAuth();
  if (!a?.phone) {
    try { a = JSON.parse(localStorage.getItem('gorynoch.contact.v1') || 'null'); } catch { a = null; }
  }
  if (!a) return;
  const name = $('fName'), phone = $('fPhone'), surname = $('fSurname');
  const email = $('fEmail');
  if (a.name && name && !name.value.trim()) name.value = a.name;
  if (a.surname && surname && !surname.value.trim()) surname.value = a.surname;
  if (a.email && email && !email.value.trim()) email.value = a.email;
  if (a.phone && phone && !phone.value.trim()) {
    phone.value = a.phone;
    phone.dispatchEvent(new Event('input', { bubbles: true }));
  }
})();

function syncLoginGate() {
  const box = $('coLogin');
  if (!box) return;
  const must = loginNeeded();
  box.hidden = !!getAuth()?.phone || (!must && !loginOn());
  const hint = $('coLoginHint');
  if (hint) {
    hint.textContent = must ? 'Заказ оформляется после входа по номеру телефона.' : '';
    hint.hidden = !must;
  }
  if (typeof fillOrder === 'function') fillOrder();
}
$('coLoginBtn')?.addEventListener('click', () => openModal('profile'));
$('coOpenCart')?.addEventListener('click', () => window.openCart?.(true));
document.addEventListener('auth:update', () => {
  syncLoginGate();
  const a = getAuth();
  if (a?.phone && !$('fPhone').value.trim()) {
    $('fPhone').value = a.phone;
    $('fPhone').dispatchEvent(new Event('input', { bubbles: true }));
  }
  if (a?.name && !$('fName').value.trim()) $('fName').value = a.name;
  if (a?.surname && !$('fSurname').value.trim()) $('fSurname').value = a.surname;
  if (a?.email && !$('fEmail').value.trim()) $('fEmail').value = a.email;
});

function customSelect(hostId, options, initialValue) {
  const host = $(hostId);
  if (!host) return { value: initialValue, label: '' };
  let value = initialValue != null ? initialValue : (options[0] && options[0].value);
  host.classList.add('dd');
  host.innerHTML =
    '<button type="button" class="dd__btn">' +
      '<span class="dd__val"></span>' +
      '<svg class="dd__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>' +
    '</button>' +
    '<ul class="dd__list" role="listbox"></ul>';
  const btn  = host.querySelector('.dd__btn');
  const val  = host.querySelector('.dd__val');
  const list = host.querySelector('.dd__list');
  const labelOf = v => { const o = options.find(x => x.value === v); return o ? o.label : ''; };
  const render = () => {
    val.textContent = labelOf(value);
    list.innerHTML = options.map(o =>
      `<li role="option" data-v="${esc(o.value)}" class="dd__opt${o.value === value ? ' is-sel' : ''}">${esc(o.label)}</li>`
    ).join('');
  };
  render();
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = host.classList.toggle('open');
    if (open) { const sel = list.querySelector('.is-sel'); if (sel) sel.scrollIntoView({ block: 'nearest' }); }
  });
  list.addEventListener('click', (e) => {
    const li = e.target.closest('[data-v]'); if (!li) return;
    value = li.dataset.v; render(); host.classList.remove('open');
    host.dispatchEvent(new CustomEvent('dd:change', { detail: value }));
  });
  document.addEventListener('click', (e) => { if (!host.contains(e.target)) host.classList.remove('open'); });
  return { get value() { return value; }, get label() { return labelOf(value); } };
}

const SLOT_STEP = 30;
let ETA_LEAD = SLOT_STEP;
let ETA_LEAD_SET = false;
const PREORDER_LEAD = (() => {
  try {
    const h = (JSON.parse(document.body.dataset.site || '{}') || {}).preorder_min_hours;
    return h === undefined || h === null || h === '' ? 0 : Number(h) * 60;
  } catch { return 0; }
})();
const slotLead = () => Math.max(ETA_LEAD, PREORDER_LEAD);

let dateDD = null, timeDD = null, SLOTS = new Map();

const pad2 = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const hhmm = d => pad2(d.getHours()) + ':' + pad2(d.getMinutes());

const SCHEDULE = (() => {
  try { return (JSON.parse(document.body.dataset.site || '{}') || {}).schedule || {}; }
  catch { return {}; }
})();
const minutesOf = (txt) => {
  const m = String(txt || '').match(/(\d{1,2}):(\d{2})/);
  return m ? +m[1] * 60 + +m[2] : null;
};
function handoverWindow(kind) {
  const a = minutesOf(SCHEDULE[kind === 'pickup' ? 'pickup_from' : 'courier_from']);
  const b = minutesOf(SCHEDULE[kind === 'pickup' ? 'pickup_to' : 'courier_to']);
  return a === null || b === null ? null : { open: a, close: b };
}

function hoursWindow(txt) {
  const m = String(txt || '').match(/(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return { open: +m[1] * 60 + +m[2], close: +m[3] * 60 + +m[4] };
}

function isOpenNow(win, now) {
  if (!win) return true;
  const t = now.getHours() * 60 + now.getMinutes();
  return win.close > win.open
    ? (t >= win.open && t < win.close)
    : (t >= win.open || t < win.close);
}

function shiftSlots(day, win, now) {
  const span = (win.close > win.open ? win.close : win.close + 1440) - win.open;
  const start = new Date(day); start.setHours(0, win.open, 0, 0);
  const key = ymd(start);
  const out = [];
  for (let m = 0; m <= span; m += SLOT_STEP) {
    const t = new Date(start.getTime() + m * 60000);
    if (t - now < slotLead() * 60000) continue;
    out.push({ value: ymd(t) + ' ' + hhmm(t),
               label: hhmm(t) + (ymd(t) === key ? '' : ' ночью'),
               key });
  }
  return out;
}

function initWhen() {
  if (!$('coDate') || !$('coTime')) return;
  const DOW = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  const MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const now = new Date();
  const win = handoverWindow(mode) || hoursWindow((getLocation() || {}).hours);

  SLOTS = new Map();
  if (win) {
    for (let i = -1; i < 8; i++) {
      const day = new Date(now); day.setDate(now.getDate() + i);
      for (const slot of shiftSlots(day, win, now)) {
        const key = slot.key;
        if (!SLOTS.has(key)) SLOTS.set(key, []);
        SLOTS.get(key).push(slot);
      }
    }
  }

  const todayKey = ymd(now);
  const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1);
  const tomorrowKey = ymd(tomorrow);
  const keys = [...SLOTS.keys()].sort();
  const dateOpts = keys.slice(0, 7).map(key => {
    const d = new Date(key + 'T00:00:00');
    return {
      value: key,
      label: key === todayKey ? 'Сегодня' : key === tomorrowKey ? 'Завтра'
        : `${DOW[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}`,
    };
  });
  if (!dateOpts.length) dateOpts.push({ value: todayKey, label: 'Сегодня' });

  const buildTime = (key) => {
    const opts = (SLOTS.get(key) || []).slice();
    if (!opts.length) {
      opts.push({ value: '', label: 'на этот день времени уже нет' });
    }
    timeDD = customSelect('coTime', opts, opts[0].value);
  };

  dateDD = customSelect('coDate', dateOpts, dateOpts[0].value);
  $('coDate').addEventListener('dd:change', e => buildTime(e.detail));
  buildTime(dateOpts[0].value);
}
initWhen();

function whenSlot() {
  const v = timeDD ? timeDD.value : '';
  return v && v !== 'asap' ? v : null;
}

function whenLabel() {
  const dTxt = dateDD ? dateDD.label : '';
  const tTxt = timeDD && timeDD.value ? timeDD.label : '';
  return [dTxt, tTxt].filter(Boolean).join(', ');
}

const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim());

function goToField(el) {
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  if (typeof el.focus === 'function') {
    try { el.focus({ preventScroll: true }); } catch { el.focus(); }
  }
  setTimeout(() => {
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight) el.scrollIntoView({ block: 'center' });
  }, 700);
}

for (const [id, ok] of [['fName', v => validName(v)], ['fSurname', v => validName(v)],
                        ['fPhone', v => validPhone(v)], ['fEmail', v => validEmail(v)]]) {
  $(id)?.addEventListener('input', e => {
    if (e.target.classList.contains('err') && ok(e.target.value)) validateField(e.target, true);
  });
}

function validateField(input, valid, message) {
  if (valid) {
    input.classList.remove('err');
    const err = input.parentElement.querySelector('.err-txt');
    if (err) err.remove();
    return true;
  }
  input.classList.add('err');
  let err = input.parentElement.querySelector('.err-txt');
  if (!err) {
    err = document.createElement('small');
    err.className = 'err-txt';
    input.parentElement.appendChild(err);
  }
  err.textContent = message;
  return false;
}

$('fSurname')?.addEventListener('blur', () => {
  validateField($('fSurname'), validName($('fSurname').value), 'Фамилия минимум 2 символа');
});
$('fName').addEventListener('blur', () => {
  validateField($('fName'), validName($('fName').value), 'Имя минимум 2 символа');
});
$('fPhone').addEventListener('blur', () => {
  validateField($('fPhone'), validPhone($('fPhone').value), 'Полный телефон: +7 (___) ___-__-__');
});

const addrSay = (text, bad) => {
  const n = $('fAddrNote');
  if (!n) return;
  n.hidden = !text;
  n.textContent = text || '';
  n.classList.toggle('is-bad', !!bad);
};
const ADDR_UI = window.bindStreetHouse({
  input: $('fStreet'), house: $('fHouse'), box: $('fSuggest'), itemClass: 's-item',
  say: addrSay,
  onReset: () => {
    ADDRESS = null; SHIPPING = 0; OUT_OF_ZONE = '';
    $('fAddr').value = '';
    fillOrder(); renderSavedAddresses();
  },
  onFound: (a) => {
    ADDRESS = { address: a.address, lat: a.lat, lon: a.lon };
    $('fAddr').value = a.address;
    validateField($('fStreet'), true); validateField($('fHouse'), true);
    try { localStorage.setItem('gorynoch.addr.v1', JSON.stringify(a)); } catch {}
    renderSavedAddresses();
    autoPickNearest();
    renderLocations();
    quoteDelivery();
  },
});
function showAddress(address) {
  const p = window.splitAddress(address);
  ADDR_UI.fill(p.street, p.house);
  $('fAddr').value = address || '';
}

async function quoteDelivery() {
  if (!ADDRESS || mode !== 'delivery') return;
  if (ADDRESS.lat == null || ADDRESS.lon == null) { SHIPPING = 0; fillOrder(); return; }
  try {
    const r = await fetch('/api/delivery/quote', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: ADDRESS.lat, lon: ADDRESS.lon,
                             location_id: getLocation().id }),
    });
    const q = await r.json();
    SHIPPING = (r.ok && q.price) ? Math.round(parseFloat(q.price)) : 0;
    OUT_OF_ZONE = (q.error === 'out_of_zone') ? (q.message || '') : '';
    if (r.ok && q.location_id && q.location_id !== getLocation().id) {
      setLocation(q.location_id);
      NEAREST_ID = q.location_id;
      renderLocations();
    }
  } catch { SHIPPING = 0; }
  fillOrder();
}

let SAVED_ADDRS = [];
function useSavedAddress(a) {
  ADDRESS = { address: a.address, lat: a.lat ?? null, lon: a.lon ?? null };
  showAddress(a.address);
  $('fFlat').value = a.flat || '';
  $('fEntrance').value = a.entrance || '';
  $('fFloor').value = a.floor || '';
  validateField($('fStreet'), true); validateField($('fHouse'), true);
  renderSavedAddresses();
  autoPickNearest();
  renderLocations();
  quoteDelivery();
}
function renderSavedAddresses() {
  const box = $('coSaved');
  if (!box) return;
  box.hidden = !SAVED_ADDRS.length;
  const cur = $('fAddr').value.trim();
  $('coSavedList').innerHTML = SAVED_ADDRS.map((a, i) => {
    const extra = [a.flat && 'кв. ' + a.flat, a.entrance && 'подъезд ' + a.entrance,
                   a.floor && 'этаж ' + a.floor].filter(Boolean).join(' · ');
    return `<button type="button" class="co__saved-btn${a.address === cur ? ' is-active' : ''}"
      data-i="${i}"><b>${esc(a.address)}</b>${extra ? `<small>${esc(extra)}</small>` : ''}</button>`;
  }).join('');
  $('coSavedList').querySelectorAll('[data-i]').forEach(b =>
    b.addEventListener('click', () => useSavedAddress(SAVED_ADDRS[+b.dataset.i])));
}
async function loadSavedAddresses() {
  if (!getAuth()?.phone) { SAVED_ADDRS = []; renderSavedAddresses(); return; }
  try {
    const r = await fetch('/api/customer/orders', { credentials: 'same-origin' });
    if (!r.ok) return;
    SAVED_ADDRS = ((await r.json()).addresses || []).slice(0, 5);
  } catch { return; }
  if (SAVED_ADDRS.length && !$('fAddr').value.trim()) useSavedAddress(SAVED_ADDRS[0]);
  else renderSavedAddresses();
}
document.addEventListener('auth:update', loadSavedAddresses);

$('placeBtn').addEventListener('click', async () => {
  if (loginNeeded()) { openModal('profile'); return; }
  $('coError').textContent = '';
  const bad = [];
  const need = (el, ok, msg) => { if (!validateField(el, ok, msg)) bad.push(el); };
  need($('fName'),    validName($('fName').value),     'Имя минимум 2 символа');
  need($('fSurname'), validName($('fSurname').value),  'Фамилия минимум 2 символа');
  need($('fPhone'),   validPhone($('fPhone').value),   'Полный телефон: +7 (___) ___-__-__');
  need($('fEmail'),   validEmail($('fEmail').value),   'Нужна почта — на неё придёт кассовый чек');
  if (mode === 'delivery' && !ADDRESS) {
    const st = $('fStreet').value.trim(), h = $('fHouse').value.trim();
    if (!st || !ADDR_UI.hasStreet()) need($('fStreet'), false, 'Выберите улицу из списка');
    else need($('fHouse'), false, h ? 'Проверьте номер дома' : 'Укажите номер дома');
  }
  if (bad.length) {
    $('coError').textContent = bad.length > 1 ? 'Заполните выделенные поля' : 'Заполните выделенное поле';
    goToField(bad[0]);
    return;
  }

  const loc = getLocation();
  let deliveryBlock = null;

  const persons = Math.max(1, parseInt($('coPersons').value, 10) || 1);
  const notes = $('coNotes').value.trim();
  const when = whenLabel();
  const extra = [`Когда: ${when}`, `Персон: ${persons}`, notes ? `Примечание: ${notes}` : '']
    .filter(Boolean).join(' · ');

  if (!whenSlot()) {
    $('coError').textContent = 'Выберите время — на выбранный день его не осталось, '
      + 'возьмите ближайший день из списка.';
    goToField($('coDate'));
    return;
  }
  if (mode === 'delivery') {
    const courier = $('fComment').value.trim();
    deliveryBlock = {
      type:     'delivery',
      address:  ADDRESS.address, lat: ADDRESS.lat, lon: ADDRESS.lon,
      flat:     $('fFlat').value.trim(),
      entrance: $('fEntrance').value.trim(),
      floor:    $('fFloor').value.trim(),
      comment:  [courier, extra].filter(Boolean).join(' · '),
      leave_at_door: !!($('fDoor') && $('fDoor').checked && !$('fDoor').disabled),
    };
  } else {
    deliveryBlock = {
      type:     'pickup',
      point_id: loc.id,
      address:  loc.address,
      lat:      loc.lat, lon: loc.lon,
      comment:  extra,
    };
  }

  const cart = {
    items: Object.values(Cart.items()).map(l => ({
      id: l.id,
      qty: l.qty,
      ...((l.mods || []).length
        ? { modifiers: l.mods.map(m => ({ id: m.id })) } : {}),
    })),
    customer: {
      name:  $('fName').value.trim(),
      surname: $('fSurname').value.trim(),
      phone: $('fPhone').value.trim(),
      email: $('fEmail').value.trim(),
    },
    delivery: deliveryBlock,
    payment:  { method: document.querySelector('input[name="pay"]:checked')?.value || 'cash' },
    ...(LOYALTY.use ? { bonus_spend: LOYALTY.use } : {}),
    fulfillment: mode,
    location_id: loc.id,
    when, persons, notes,
    ...(window.VisitSource?.get() ? { source: window.VisitSource.get() } : {}),
    when_date: whenSlot() ? whenSlot().slice(0, 10) : '',
    when_time: whenSlot() ? whenSlot().slice(11, 16) : 'asap',
  };

  $('placeBtn').disabled = true;
  $('placeBtn').textContent = 'Отправляем…';
  window.track?.('pay_click');
  try {
    const r = await fetch('/api/order', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cart),
    });
    const data = await r.json();
    if (!r.ok) {
      $('coError').textContent = data.message || data.error || 'Ошибка';
      if (data.error === 'login_required') { setAuth(null); openModal('profile'); }
      return;
    }
    ActiveOrder.set(data.order_id);
    Cart.clear();
    OrderSurvey.add(data.order_id);
    try {
      localStorage.setItem('gorynoch.contact.v1', JSON.stringify(
        { name: cart.customer.name, surname: cart.customer.surname || '',
          phone: cart.customer.phone, email: cart.customer.email || '' }));
    } catch {}
    if (data.payment_url) {
      try { history.replaceState(null, '', '/gory-noch-design/status?id=' + encodeURIComponent(data.order_id)); } catch {}
      window.scrollTo(0, 0);
      location.href = data.payment_url;
    } else {
      location.href = '/gory-noch-design/status?id=' + encodeURIComponent(data.order_id);
    }
  } catch (e) {
    window.showNetHint?.('Заказ не отправился. Если включён VPN — выключите его и попробуйте ещё раз.');
    $('coError').textContent = 'Сеть недоступна: ' + e.message;
  } finally {
    $('placeBtn').disabled = false;
    $('placeBtn').textContent = 'Оформить заказ';
  }
});

window.addEventListener('pageshow', (e) => {
  if (e.persisted && gnPath().startsWith('/status')) location.reload();
});

window.track?.('checkout');
syncLoginGate();
applyMode();
(() => {
  const saved = savedAddress();
  if (!saved?.address || $('fAddr').value.trim()) return;
  if (saved.street) {
    ADDR_UI.fill(saved.street, saved.house || '');
    $('fAddr').value = saved.address;
  } else showAddress(saved.address);
  ADDRESS = { address: saved.address, lat: saved.lat, lon: saved.lon };
  autoPickNearest();
  quoteDelivery();
})();
loadSavedAddresses();
fillOrder();
loadMenu().then(fillOrder).catch(() => {});
$('coPersons')?.addEventListener('input', () => {
  try { localStorage.setItem('gorynoch.persons',
                             String(Math.max(1, parseInt($('coPersons').value, 10) || 1))); } catch {}
  updateCartPacking('coPacking');
});
document.addEventListener('cart:update', fillOrder);
document.addEventListener('cart:update', refreshEta);
fetch('/api/config').then(r => r.json()).then(cfg => {
  const f = cfg?.features || {};
  const testMode = !!document.body.dataset.testmode;
  const rows = [
    ['payCashRow', testMode || f.cash_enabled !== false],
    ['payCardRow', testMode || f.card_on_delivery_enabled !== false],
  ];
  for (const [id, on] of rows) $(id).hidden = !on;
  if (cfg?.payments?.online_ready) {
    const row = $('payOnlineRow');
    row.style.opacity = '';
    row.querySelector('input').disabled = false;
    const label = $('payOnlineLabel');
    if (label) label.textContent = 'Оплатить онлайн (картой или СБП)';
  }
  const first = [...document.querySelectorAll('input[name="pay"]')]
    .find(i => !i.disabled && !i.closest('label').hidden);
  if (first) first.checked = true;
  PAY_READY = !!first;
  $('payNone').hidden = PAY_READY;
  syncDoorBox();
  fillOrder();
}).catch(() => {});

function syncDoorBox() {
  const box = $('fDoor');
  if (!box) return;
  const online = document.querySelector('input[name="pay"]:checked')?.value === 'online';
  box.disabled = !online;
  const row = box.closest('.co__door');
  if (row) {
    row.classList.toggle('is-off', !online);
    const note = row.querySelector('i');
    if (note) {
      note.textContent = online
        ? 'Курьер не будет звонить в дверь и оставит заказ у двери.'
        : 'Доступно только при оплате на сайте: курьеру у двери некому отдать деньги.';
    }
  }
  if (!online) box.checked = false;
}
document.querySelectorAll('input[name="pay"]').forEach(
  i => i.addEventListener('change', syncDoorBox));
syncDoorBox();

loadMenu().then(fillOrder).catch(() => {});

const drawCoUpsell = () => {
  if (matchMedia('(min-width: 721px)').matches) renderUpsell($('coUpsell'), $('coUpsellRow'));
  else if ($('coUpsell')) $('coUpsell').hidden = true;
};
loadMenu().then(drawCoUpsell).catch(() => {});
document.addEventListener('cart:update', drawCoUpsell);
document.addEventListener('loc:update', () => loadMenu().then(fillOrder).catch(() => {}));

async function paintLoyalty() {
  const box = document.getElementById('coLoyalty');
  if (!box) return;
  const auth = typeof getAuth === 'function' ? getAuth() : null;
  if (!auth || !auth.phone) { box.hidden = true; return; }
  const items = Object.values(Cart.items()).map(i => ({ id: i.id, qty: i.qty }));
  if (!items.length) { box.hidden = true; return; }
  if (LOYALTY_BUSY || Date.now() - LOYALTY_AT < 3000) return;
  LOYALTY_BUSY = true;
  try {
    const r = await fetch('/api/customer/offers', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items, fulfillment: Fulfillment.get() }),
    });
    if (!r.ok) { box.hidden = true; return; }
    const d = await r.json();
    LOYALTY.bonus = d.bonus || 0;
    LOYALTY.max = d.bonus_max || 0;
    LOYALTY.staff = !!d.staff;
    LOYALTY.program = String(d.program || '').trim();
    if (LOYALTY.use > LOYALTY.max) LOYALTY.use = LOYALTY.max;
    const staff = !!d.staff;
    const programName = String(d.program || '').trim();
    const parts = [];
    if (staff) {
      parts.push(`<div class="co-loyalty__row"><span>Ваша программа</span>
        <b>${escapeHtml(programName || 'скидка сотрудника')}</b></div>`);
    } else {
      parts.push(`<div class="co-loyalty__row"><span>Ваши бонусы</span><b>${LOYALTY.bonus}</b></div>`);
    }
    if (d.discount) {
      parts.push(`<div class="co-loyalty__row"><span>Скидка по программе</span><b>−${rub(d.discount)}</b></div>`);
      (d.programs || []).forEach(p => parts.push(
        `<div class="co-loyalty__note">${escapeHtml(p.name || '')}</div>`));
    }
    if (LOYALTY.max > 0) {
      parts.push(`<label class="co-loyalty__use">
        <input type="checkbox" id="coBonusUse"${LOYALTY.use ? ' checked' : ''}>
        <span>${staff ? 'Применить скидку' : 'Списать бонусы'} — <b>${rub(LOYALTY.max)}</b></span>
      </label>`);
    } else if (staff) {
      parts.push('<div class="co-loyalty__note">Скидку по вашей программе касса '
        + 'на этот заказ не даёт — спросите управляющего.</div>');
    } else if (LOYALTY.bonus > 0) {
      const why = { no_payment_type: 'Оплата бонусами пока не подключена на кассе — заказ оплачивается полностью, бонусы остаются на счету.',
                    not_combinable: 'Касса пока не разрешает платить бонусами вместе с оплатой на сайте — настраиваем. Бонусы остаются на счету.' };
      parts.push('<div class="co-loyalty__note">'
        + (why[d.bonus_blocked] || 'Списать бонусы на этот заказ касса не разрешает.') + '</div>');
    } else if (!d.discount) {
      parts.push('<div class="co-loyalty__note">Бонусы копятся с заказов — потратить можно будет позже.</div>');
    }
    box.innerHTML = parts.join('');
    box.hidden = false;
    const use = document.getElementById('coBonusUse');
    if (use) use.addEventListener('change', () => {
      LOYALTY.use = use.checked ? LOYALTY.max : 0;
      LOYALTY_AT = 0;
      fillOrder();
    });
    LOYALTY_AT = Date.now();
  } catch { box.hidden = true; }
  finally { LOYALTY_BUSY = false; }
}
