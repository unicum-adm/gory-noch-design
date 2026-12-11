/* ==========================================================================
   Витринная версия GORY NOCH: «сервер» внутри браузера.

   Сайт на github.io — это просто файлы, настоящего сервера за ним нет.
   Этот скрипт отвечает на запросы /api/… прямо на странице по тем же
   правилам, что и сервер ресторана: меню, зоны доставки, упаковка, время,
   вход, бонусы, заказ и его статус. Всё хранится в браузере гостя.

   Ни один заказ, телефон или адрес отсюда не уходит в ресторан, на кассу,
   в доставку, в банк или в СМС. Единственный внешний запрос — поиск дома
   на карте OpenStreetMap, без него не посчитать зону доставки.
   ========================================================================== */
(function () {
  'use strict';
  var BASE = '/gory-noch-design', KEY = 'gorynoch.demo.v1', real = window.fetch.bind(window);

  // путь страницы без папки репозитория и без .html: так его ждут скрипты сайта
  window.gnPath = function () {
    var p = location.pathname;
    if (p.indexOf(BASE) === 0) p = p.slice(BASE.length);
    p = p.replace(/\.html$/, '').replace(/^\/index$/, '/');
    return p || '/';
  };

  /* ---------- память ---------- */
  function db() { try { return Object.assign({ users: {}, orders: {}, me: null }, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return { users: {}, orders: {}, me: null }; } }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
  function user(d) { return d.me ? d.users[d.me] : null; }
  function digits(s) { var n = String(s || '').replace(/\D/g, ''); return n.length === 11 && n[0] === '8' ? '7' + n.slice(1) : n; }

  var cache = {};
  function data(name) { return cache[name] || (cache[name] = real(BASE + '/data/' + name + '.json?v=c15e1ee5').then(function (r) { if (!r.ok) throw new Error(name); return r.json(); })); }

  function out(body, status) { return new Response(JSON.stringify(body), { status: status || 200, headers: { 'Content-Type': 'application/json' } }); }
  function bad(message, code, status) { return out({ error: code || 'validation', message: message }, status || 400); }

  /* ---------- адрес и доставка ---------- */
  function km(a, b) {
    var R = 6371, r = function (x) { return x * Math.PI / 180; }, dy = r(b.lat - a.lat), dx = r(b.lon - a.lon);
    var h = Math.pow(Math.sin(dy / 2), 2) + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.pow(Math.sin(dx / 2), 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function inside(p, ring) {
    for (var i = 0, j = ring.length - 1, yes = false; i < ring.length; j = i++) {
      var a = ring[i], b = ring[j];
      if ((a[0] > p.lat) !== (b[0] > p.lat) && p.lon < a[1] + (p.lat - a[0]) * (b[1] - a[1]) / ((b[0] - a[0]) || 1e-12)) yes = !yes;
    }
    return yes;
  }
  function pointKey(loc) { var s = (loc.address_short + ' ' + loc.address).toLowerCase(); return /ноградск/.test(s) ? 'nogradskaya' : /московск/.test(s) ? 'moskovsky' : ''; }
  function zoneAt(zones, p, key) {
    var hit = zones.filter(function (z) { return (!key || z.point === key) && inside(p, z.ring); });
    hit.sort(function (a, b) { return a.zone - b.zone; });
    return hit[0] || null;
  }
  function kitchen(cfg, zones, p) {
    var best = null;
    cfg.locations.forEach(function (l) {
      if (l.delivery === false) return;
      var z = zoneAt(zones, p, pointKey(l)), k = [z ? z.zone : 99, km(p, l), l.default ? 0 : 1];
      if (!best || k[0] < best.k[0] || (k[0] === best.k[0] && (k[1] < best.k[1] || (k[1] === best.k[1] && k[2] < best.k[2])))) best = { l: l, k: k };
    });
    return best && best.l;
  }
  function quote(p) {
    return Promise.all([data('config'), data('zones')]).then(function (r) {
      var loc = kitchen(r[0], r[1], p), z = zoneAt(r[1], p, pointKey(loc)) || zoneAt(r[1], p, '');
      return { loc: loc, zone: z, km: km(p, loc), eta: r[0].delivery.eta_min || 30 };
    });
  }

  var TYPES = { 'улица': 1, 'проспект': 1, 'переулок': 1, 'бульвар': 1, 'проезд': 1, 'набережная': 1, 'шоссе': 1, 'площадь': 1, 'микрорайон': 1, 'тупик': 1, 'аллея': 1 };
  var SHORT = { 'ул': 'улица', 'пр': 'проспект', 'пр-т': 'проспект', 'пр-кт': 'проспект', 'просп': 'проспект', 'пер': 'переулок', 'б-р': 'бульвар', 'бул': 'бульвар', 'наб': 'набережная', 'ш': 'шоссе', 'пл': 'площадь', 'мкр': 'микрорайон' };
  function words(s) { return (String(s).toLowerCase().replace(/ё/g, 'е').match(/[а-яa-z0-9-]+/g) || []).map(function (w) { return SHORT[w] || w; }).filter(function (w) { return !/^(г|город|кемерово)$/.test(w); }); }
  function streets(q) {
    return data('streets').then(function (list) {
      var all = words(q), kinds = all.filter(function (w) { return TYPES[w]; }), need = all.filter(function (w) { return !TYPES[w]; });
      if (!need.length) need = all;
      if (!need.length) return [];
      return list.map(function (s) {
        var parts = words(s[0]);
        if (!need.every(function (w) { return parts.some(function (p) { return p.indexOf(w) === 0; }); })) return null;
        var main = parts.filter(function (p) { return !TYPES[p]; });
        return [!kinds.length || kinds.some(function (k) { return parts.indexOf(k) >= 0; }) ? 0 : 1, main[0] && main[0].indexOf(need[0]) === 0 ? 0 : 1, -s[1], s[0].length, s[0]];
      }).filter(Boolean).sort(function (a, b) { for (var i = 0; i < 5; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return 0; })
        .slice(0, 6).map(function (x) { return { label: x[4], street: x[4], town: 'Кемерово' }; });
    });
  }
  function osm(params) {
    var q = new URLSearchParams(Object.assign({ format: 'jsonv2', addressdetails: 1, limit: 5, 'accept-language': 'ru', countrycodes: 'ru', viewbox: '85.82,55.61,86.40,55.10', bounded: 1 }, params)).toString();
    var k = 'gorynoch.demo.geo', mem = {};
    try { mem = JSON.parse(sessionStorage.getItem(k) || '{}'); } catch (e) {}
    if (mem[q]) return Promise.resolve(mem[q]);
    var stop = new AbortController(), t = setTimeout(function () { stop.abort(); }, 7000);
    return real('https://nominatim.openstreetmap.org/search?' + q, { signal: stop.signal }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (j) { mem[q] = j.map(function (x) { return { lat: x.lat, lon: x.lon, address: x.address }; }); try { sessionStorage.setItem(k, JSON.stringify(mem)); } catch (e) {} }
      return j;
    }, function () { return null; }).finally(function () { clearTimeout(t); });
  }
  function locate(street, house, town) {
    town = town || 'Кемерово';
    street = String(street || '').trim(); house = String(house || '').trim().toUpperCase().replace(/К(?=\d)/, 'к');
    if (!street || !/^\d/.test(house)) return Promise.resolve({ ok: false, error: 'bad_input' });
    var res = { address: 'г. ' + town + ', ' + street + ', ' + house, street: street, house: house };
    function done(x, exact) {
      var p = { lat: +(+x.lat).toFixed(6), lon: +(+x.lon).toFixed(6) };
      return quote(p).then(function (q) { return Object.assign({ ok: true, exact: exact, location_id: q.loc.id }, res, p); });
    }
    var base = house.split(/\s/)[0], tries = [house, base, base.split('/')[0], base.replace(/[^\d].*$/, '')].filter(function (h, i, a) { return h && a.indexOf(h) === i; });
    return (function next(i, road) {
      // дома на карте нет: берём улицу; карта молчит: точку у ресторана, чтобы заказ можно было пройти
      if (i >= tries.length) return road ? done(road, false) : data('config').then(function (c) { return done(c.locations.find(function (x) { return x.default; }) || c.locations[0], false); });
      return osm({ street: tries[i] + ' ' + street, city: town }).then(function (l) {
        var same = (l || []).filter(function (x) { var a = x.address || {}; return String(a.road || a.pedestrian || '').toLowerCase() === street.toLowerCase(); });
        var hit = same.find(function (x) { return x.address.house_number; });
        if (hit) return done(hit, true);
        return l === null ? next(tries.length, road) : next(i + 1, road || same[0] || l[0]);
      });
    })(0, null);
  }

  /* ---------- упаковка и время: те же правила, что на кухне ---------- */
  function lines(items, menu) {
    var by = {}; menu.items.forEach(function (i) { by[i.id] = i; });
    return (items || []).map(function (l) { return { it: by[l.id], qty: Math.max(1, Math.min(99, parseInt(l.qty, 10) || 1)), mods: l.modifiers || [] }; }).filter(function (l) { return l.it; });
  }
  function packing(ls, rules) {
    var small = rules.bags.small, large = rules.bags.large, sushi = 0, tools = { chopsticks: 0, spoon: 0, forks: 0 };
    var half = { hot: { box: {}, n: 0, g: 0 }, cold: { box: {}, n: 0, g: 0 } };
    ls.forEach(function (l) {
      var r = rules.items[l.it.id]; if (!r) return;
      if (r.soy) sushi += l.qty;
      if (r.tool in tools) tools[r.tool] += l.qty;
      var h = half[r.kind]; if (!h) return;
      h.n += l.qty; h.g += (r.g || 0) * l.qty;
      (r.box || []).forEach(function (b) { if (small[b]) h.box[b] = (h.box[b] || 0) + l.qty; });
    });
    function bags(h) {
      if (!h.n) return 0;
      var w = h.g ? Math.ceil(h.g / (rules.max_weight_kg * 1000)) : 1, k = Object.keys(h.box);
      if (!k.length) return Math.max(1, w);
      var part = function (cap) { return k.reduce(function (s, b) { return s + h.box[b] / (cap[b] || 1); }, 0); };
      return part(small) <= 1 && w <= 1 ? 1 : Math.max(1, Math.ceil(part(large) - 1e-9), w);
    }
    return { bags: bags(half.hot) + bags(half.cold), bags_hot: bags(half.hot), bags_cold: bags(half.cold), soy_portions: sushi, soy_per_item: 30, soy_ml: sushi * 30, ginger: sushi, wasabi: sushi, chopsticks: tools.chopsticks, spoons: tools.spoon, forks: tools.forks };
  }
  function cook(ls) {
    var n = ls.reduce(function (s, l) { return s + l.qty; }, 0);
    return Math.max.apply(null, [0].concat(ls.map(function (l) { return +l.it.cook_time || 0; }))) + Math.min(Math.max(0, n - 1) * 2, 20) || 20;
  }
  function mins(t) { var m = /(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; }
  function within(m, a, b, end) { return b > a ? m >= a && (end ? m <= b : m < b) : m >= a || (end ? m <= b : m < b); }
  function eta(ls, how, cfg, sch) {
    var need = cook(ls) + (how === 'pickup' ? 0 : cfg.delivery.eta_min || 30), now = new Date(), m = now.getHours() * 60 + now.getMinutes();
    var k = how === 'pickup' ? 'order_pickup' : 'order_delivery', a = mins(sch[k + '_from']), b = mins(sch[k + '_to']), open = a == null || within(m, a, b);
    var start = new Date(now); if (!open) { start.setHours(0, a, 0, 0); if (start <= now) start.setDate(start.getDate() + 1); }
    var ready = new Date(+start + need * 6e4), h = how === 'pickup' ? 'pickup' : 'courier', c = mins(sch[h + '_from']), d = mins(sch[h + '_to']);
    if (c != null && !within(ready.getHours() * 60 + ready.getMinutes(), c, d, true)) { var o = new Date(ready); o.setHours(0, c, 0, 0); if (o < ready) o.setDate(o.getDate() + 1); ready = o; }
    var left = Math.round((ready - now) / 6e4);
    return { minutes: left, ready_at: Math.floor(ready / 1000), soon: left <= need + 1, accepting: open,
      message: open ? '' : 'Сейчас ' + (how === 'pickup' ? 'самовывоз' : 'доставку') + ' не принимаем: заказы подтверждаем с ' + sch[k + '_from'] + ' до ' + sch[k + '_to'] + '. Оформить можно уже сейчас.' };
  }

  /* ---------- заказ ---------- */
  // весь путь занимает около двух минут, чтобы его можно было посмотреть целиком
  var WAY = { delivery: [[0, 'awaiting_confirm'], [10, 'created'], [22, 'cooking'], [48, 'awaiting_courier'], [62, 'courier_assigned'], [76, 'on_way'], [112, 'delivered']],
    pickup: [[0, 'awaiting_confirm'], [10, 'created'], [22, 'cooking'], [52, 'ready'], [100, 'delivered']] };
  var LABEL = { awaiting_payment: 'Ждём оплату', awaiting_confirm: 'Отправлен в ресторан', created: 'Заказ принят', cooking: 'Готовим', ready: 'Готов', awaiting_courier: 'Ищем курьера', courier_assigned: 'Курьер назначен', on_way: 'Курьер в пути', delivered: 'Доставлен', cancelled: 'Отменён' };
  function statusOf(o) {
    if (o.cancelled) return 'cancelled';
    if (!o.paid_at) return 'awaiting_payment';
    var s = Date.now() / 1000 - o.paid_at, st = 'awaiting_confirm';
    WAY[o.fulfillment].forEach(function (w) { if (s >= w[0]) st = w[1]; });
    return st;
  }
  function view(o) {
    var st = statusOf(o), v = Object.assign({}, o, { status: st, status_label: LABEL[st], can_repay: false, paid: !!o.paid_at });
    if (st === 'awaiting_payment') v.payment_url = BASE + '/pay?id=' + o.id;
    if (st === 'cancelled') v.cancel_reason = 'по вашей просьбе';
    return v;
  }
  // доставленный заказ приносит бонусы, как в программе ресторана: 50% за первый, дальше 1%
  function settle(d) {
    Object.keys(d.orders).forEach(function (id) {
      var o = d.orders[id], u = d.users[o.phone];
      if (!u || o.settled || statusOf(o) !== 'delivered') return;
      var first = !u.history.some(function (h) { return h.kind === 'Заказ'; }), add = Math.floor((o.total - (o.bonus_spend || 0)) * (first ? 0.5 : 0.01)), when = new Date().toISOString().slice(0, 19);
      u.history.unshift({ kind: first ? 'Подарок за первый заказ' : 'Начисление', when: when, sum: add }, { kind: 'Заказ', when: when, sum: o.grand_total, order_sum: o.grand_total });
      u.bonus += add; o.settled = true;
    });
    save(d);
  }
  function uuid() { return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () { return (Math.random() * 16 | 0).toString(16); }); }

  function place(b) {
    return Promise.all([data('config'), menuFor(b.location_id), data('pages')]).then(function (r) {
      var cfg = r[0], ls = lines(b.items, r[1]), d = db(), c = b.customer || {}, dl = b.delivery || {}, how = b.fulfillment === 'pickup' ? 'pickup' : 'delivery';
      if (!ls.length) return bad('Корзина пуста');
      var gone = ls.filter(function (l) { return l.it.out_of_stock || !(l.it.price > 0) || l.it.dine_in; })[0];
      if (gone) return bad('Нет в наличии: ' + gone.it.name + '. Уберите блюдо из заказа.');
      if (digits(c.phone).length !== 11) return bad('Проверьте номер телефона');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email || '')) return bad('Проверьте адрес почты — на неё придёт кассовый чек.');
      var total = ls.reduce(function (s, l) { return s + l.it.price * l.qty; }, 0);
      if (how === 'delivery' && total < cfg.delivery.min_order) return bad('Минимальный заказ — ' + cfg.delivery.min_order + ' ₽. У вас: ' + total + ' ₽.');
      if (how === 'delivery' && !dl.address) return bad('Не указан адрес доставки');
      var at = b.when_date && b.when_time !== 'asap' ? new Date(b.when_date + 'T' + b.when_time + ':00') : null;
      if (at && at < new Date(Date.now() + 6e4)) return bad('Это время уже прошло — выберите другое.');
      var priced = how === 'delivery' && dl.lat != null ? quote({ lat: +dl.lat, lon: +dl.lon }) : Promise.resolve(null);
      return priced.then(function (q) {
        if (q && !q.zone) return bad('По этому адресу доставка пока недоступна — его нет в зоне развоза. Можно оформить самовывоз.');
        var ship = q ? q.zone.guest : 0, u = user(d), use = u ? Math.min(+b.bonus_spend || 0, u.bonus, Math.floor(total * 0.07)) : 0, id = uuid();
        var o = { id: id, created_at: Date.now() / 1000, phone: u ? d.me : digits(c.phone), fulfillment: how, location_id: q ? q.loc.id : b.location_id,
          customer: { name: (c.name + ' ' + (c.surname || '')).trim(), first_name: c.name, surname: c.surname || '', phone: c.phone }, delivery: dl, payment: { method: 'online' },
          items: ls.map(function (l) {
            var opt = []; (l.it.mod_groups || []).forEach(function (g) { (g.options || []).forEach(function (x) { if (l.mods.some(function (m) { return m.id === x.id; })) opt.push({ id: x.id, name: x.name }); }); });
            return { id: l.it.id, name: l.it.name, qty: l.qty, price: l.it.price, weight: l.it.weight, photo: l.it.photo, modifiers: opt };
          }),
          total: total, shipping: ship, bonus_spend: use, grand_total: total + ship - use, persons: b.persons, notes: b.notes,
          deliver_at: at ? at / 1000 : null, eta_at: at ? at / 1000 : eta(ls, how, cfg, r[2].schedule).ready_at, pin: String(1000 + Math.random() * 9000 | 0) };
        d.orders[id] = o;
        if (u) {
          if (use) { u.bonus -= use; u.history.unshift({ kind: 'Списание', when: new Date().toISOString().slice(0, 19), sum: use }); }
          if (!u.name) { u.name = c.name; u.surname = c.surname || ''; u.email = c.email; }
        }
        save(d);
        return out({ order_id: id, status: 'awaiting_payment', total: total, shipping: ship, grand_total: o.grand_total, payment_url: BASE + '/pay?id=' + id }, 201);
      });
    });
  }

  /* ---------- кабинет ---------- */
  function profile(d) {
    var u = user(d);
    return { phone: u.phone, name: u.name, surname: u.surname, email: u.email, birthday: u.birthday, promo: u.promo, favorites: u.favorites, hidden_addresses: u.hidden,
      loyalty: { found: true, bonus: u.bonus, wallets: [], cards: u.card ? [u.card] : [], categories: [] } };
  }
  function mine(d) { return Object.keys(d.orders).map(function (k) { return d.orders[k]; }).filter(function (o) { return o.phone === d.me; }).sort(function (a, b) { return b.created_at - a.created_at; }); }
  function menuFor() { return data('menu'); }

  /* ---------- маршруты ---------- */
  function route(path, method, q, b) {
    var d = db(), m, u;
    if (path === 'menu') return menuFor(q.get('loc')).then(out);
    if (path === 'config') return data('config').then(out);
    if (path === 'health') return out({ ok: true });
    if (path === 'track' || path === 'client-note' || path === 'site-feedback' || path === 'testmode/off') return out({ ok: true });

    if (path === 'geo/suggest') return q.has('house') ? locate(q.get('street'), q.get('house'), q.get('town')).then(out) : streets(q.get('street') || q.get('q') || '').then(function (i) { return out({ items: i }); });
    if (path === 'delivery/quote') {
      if (b.lat == null || b.lon == null) return bad('Нет координат', 'no_coordinates');
      return quote({ lat: +b.lat, lon: +b.lon }).then(function (x) {
        return x.zone ? out({ price: x.zone.guest, zone: 'зона ' + x.zone.zone, km: +x.km.toFixed(2), location_id: x.loc.id, currency: 'RUB', eta_min: x.eta })
          : bad('По этому адресу доставка пока недоступна — его нет в зоне развоза. Можно оформить самовывоз.', 'out_of_zone', 409);
      });
    }
    if (path === 'packing') return Promise.all([menuFor(), data('packing')]).then(function (r) { return out(packing(lines(b.items, r[0]), r[1])); });
    if (path === 'eta') return Promise.all([menuFor(), data('config'), data('pages')]).then(function (r) { return out(eta(lines(b.items, r[0]), b.fulfillment, r[1], r[2].schedule)); });

    if (path === 'auth/sms/request') return digits(b.phone).length === 11 ? out({ ok: true, test: true, resend_after: 0 }) : bad('Проверьте номер телефона');
    if (path === 'auth/sms/verify') {
      var ph = '+' + digits(b.phone);
      if (!d.users[ph]) d.users[ph] = { phone: ph, name: '', surname: '', email: '', birthday: '', promo: false, favorites: [], hidden: [], bonus: 300, card: '',
        history: [{ kind: 'Приветственные бонусы', when: new Date().toISOString().slice(0, 19), sum: 300 }] };
      // заказы, сделанные до входа с этим же телефоном, появляются в кабинете
      Object.keys(d.orders).forEach(function (k) { if ('+' + digits(d.orders[k].phone) === ph) d.orders[k].phone = ph; });
      d.me = ph; save(d); return out({ ok: true, phone: ph });
    }
    if (path === 'auth/logout') { d.me = null; save(d); return out({ ok: true }); }

    if (path.indexOf('customer/') === 0) {
      settle(d); u = user(d);
      if (!u) return out({ error: 'unauthorized' }, 401);
      if (path === 'customer/me') {
        if (method === 'PATCH') {
          ['name', 'surname', 'email', 'birthday'].forEach(function (k) { if (typeof b[k] === 'string') u[k] = b[k].trim().slice(0, 254); });
          if (u.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(u.email)) return bad('Проверьте адрес почты');
          if ('promo' in b) u.promo = !!b.promo;
          save(d); return out({ ok: true, profile: profile(d), synced: true });
        }
        return out(profile(d));
      }
      if (path === 'customer/bonuses') return out({ history: u.history });
      if (path === 'customer/card') { if (!u.card) u.card = '42' + String(Math.random()).slice(2, 12); save(d); return out({ ok: true, card: u.card, created: true }); }
      if (path === 'customer/favorites') { u.favorites = (b.favorites || []).slice(0, 300); save(d); return out({ favorites: u.favorites }); }
      if (path === 'customer/addresses/hide') { u.hidden.push(b.address); save(d); return out({ ok: true }); }
      if (path === 'customer/offers') return menuFor().then(function (menu) {
        var t = lines(b.items, menu).reduce(function (s, l) { return s + l.it.price * l.qty; }, 0);
        return out({ bonus: u.bonus, found: true, discount: 0, bonus_max: Math.min(u.bonus, Math.floor(t * 0.07)), bonus_blocked: '', staff: false, program: '', programs: [] });
      });
      if (path === 'customer/orders') {
        var seen = {}, addr = [];
        mine(d).forEach(function (o) { var a = o.delivery; if (o.fulfillment === 'delivery' && a.address && !seen[a.address] && u.hidden.indexOf(a.address) < 0) { seen[a.address] = 1; addr.push({ address: a.address, flat: a.flat, entrance: a.entrance, floor: a.floor, lat: a.lat, lon: a.lon }); } });
        return out({ orders: mine(d).map(view), addresses: addr });
      }
    }

    if (path === 'order' && method === 'POST') return place(b);
    if ((m = /^order\/([\w-]+)(?:\/(\w+))?$/.exec(path))) {
      var o = d.orders[m[1]];
      if (!o) return out({ error: 'not_found' }, 404);
      if (m[2] === 'pay') { if (!o.cancelled && !o.paid_at) { o.paid_at = Date.now() / 1000; save(d); } return out({ ok: true }); }
      if (m[2] === 'repay') return out({ ok: true, payment_url: BASE + '/pay?id=' + o.id });
      if (m[2] === 'cancel') {
        if (['awaiting_payment', 'awaiting_confirm'].indexOf(statusOf(o)) < 0) return bad('Заказ уже готовят — отменить можно по телефону ресторана.', 'too_late', 409);
        o.cancelled = true; if (o.bonus_spend && d.users[o.phone]) d.users[o.phone].bonus += o.bonus_spend; save(d); return out({ ok: true, status: 'cancelled' });
      }
      // снимки из отзыва не храним: память браузера маленькая
      if (m[2] === 'feedback') { o.feedback = { rating: b.rating, text: b.text, outcome: b.outcome, aspects: b.aspects }; save(d); return out({ ok: true }); }
      settle(d); return out(view(o));
    }
    return out({ error: 'not_found' }, 404);
  }

  window.fetch = function (input, init) {
    var url = new URL(typeof input === 'string' ? input : input.url || String(input), location.href);
    if (url.origin !== location.origin || url.pathname.indexOf('/api/') !== 0) return real(input, init);
    var body = {}; try { body = JSON.parse((init && init.body) || '{}') || {}; } catch (e) {}
    return Promise.resolve().then(function () { return route(url.pathname.slice(5).replace(/\/$/, ''), ((init && init.method) || 'GET').toUpperCase(), url.searchParams, body); })
      .catch(function (e) { console.error('demo-api', url.pathname, e); return out({ error: 'demo', message: 'Не получилось. Обновите страницу и попробуйте ещё раз.' }, 500); });
  };
  if (navigator.sendBeacon) navigator.sendBeacon = function () { return true; };

  /* ---------- пометка, что это не сам ресторан ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    var pay = document.querySelector('.co-pay .co__agree');
    if (pay) pay.insertAdjacentHTML('afterbegin', '<b class="demo-line">Это витрина дизайна: заказ не уйдёт в ресторан, деньги не спишутся.</b> ');
    // баллы приходят, пока гость смотрит на статус, поэтому кабинет открываем со свежими данными
    var open = window.openModal, sync = window.syncAccount;
    if (open && sync) window.openModal = function (kind, arg) {
      if (kind !== 'profile' || !db().me) return open(kind, arg);
      return Promise.resolve(sync()).catch(function () {}).then(function () { return open(kind, arg); });
    };
    try { if (sessionStorage.getItem('gorynoch.demo.note')) return; } catch (e) {}
    var n = document.createElement('div'); n.className = 'demo-note';
    n.innerHTML = '<span>Витрина дизайна. Заказы не настоящие, заказать еду можно на <a href="https://gorynoch.ru/">gorynoch.ru</a></span><button type="button" aria-label="Скрыть">×</button>';
    function hide() { n.remove(); try { sessionStorage.setItem('gorynoch.demo.note', '1'); } catch (e) {} }
    n.querySelector('button').onclick = hide;
    document.body.appendChild(n);
    // сама уходит, когда её успели прочитать: пока висит окно выбора или cookie, время не идёт
    var left = 9, t = setInterval(function () { if (n.offsetParent === null && getComputedStyle(n).display === 'none') return; if (--left <= 0) { clearInterval(t); hide(); } }, 1000);
  });
})();
