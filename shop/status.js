
const esc = escapeHtml;

const FINAL_STATUSES = new Set(['delivered', 'cancelled', 'failed', 'returned']);

function finalizeIfDone(o) {
  if (!o || !FINAL_STATUSES.has(o.status)) return false;
  const active = ActiveOrder.get();
  if (!active || active.id === o.id) ActiveOrder.clear();
  return true;
}

const STEPS_DELIVERY = [
  { key: 'awaiting_confirm',  n: '01', label: 'Отправлен' },
  { key: 'created',           n: '02', label: 'Принят' },
  { key: 'cooking',           n: '03', label: 'Готовим' },
  { key: 'awaiting_courier',  n: '04', label: 'Ищем курьера' },
  { key: 'courier_assigned',  n: '05', label: 'Курьер найден' },
  { key: 'on_way',            n: '06', label: 'В пути' },
  { key: 'delivered',         n: '07', label: 'Доставлен' },
];
const STEPS_PICKUP = [
  { key: 'awaiting_confirm', n: '01', label: 'Отправлен' },
  { key: 'created',   n: '02', label: 'Принят' },
  { key: 'cooking',   n: '03', label: 'Готовим' },
  { key: 'ready',     n: '04', label: 'Готов' },
  { key: 'delivered', n: '05', label: 'Выдан' },
];
const STATUS_LABELS = {
  awaiting_payment: 'Ждём оплату',
  awaiting_confirm: 'Отправлен в ресторан, ждём подтверждения',
  created: 'Заказ принят', cooking: 'Готовим',
  ready: 'Готов', awaiting_courier: 'Ищем курьера',
  courier_assigned: 'Курьер назначен', courier_at_pickup: 'Курьер у заведения',
  on_way: 'Курьер в пути', arrived: 'Курьер прибыл',
  delivered: 'Доставлен', cancelled: 'Отменён',
  failed: 'Ошибка доставки', returning: 'Возврат', returned: 'Возвращён',
  courier_reassigning: 'Ищем другого курьера',
};

const params = new URLSearchParams(location.search);
const orderId = params.get('id');
if (!orderId) location.replace('/gory-noch-design/');
$('oId').textContent = '№ ' + (orderId || '').slice(0, 8);

async function refresh() {
  if (!orderId) return;
  try {
    const r = await fetch('/api/order/' + encodeURIComponent(orderId));
    if (r.status === 404) { $('oStatus').textContent = 'Заказ не найден'; return; }
    const o = await r.json();
    renderOrder(o);
    if (finalizeIfDone(o)) return;
    if (o.status === 'awaiting_payment') { setTimeout(refresh, 4000); return; }
  } catch (e) { console.warn(e); }
  setTimeout(refresh, 8000);
}

function renderOrder(o) {
  const isPickup = o.fulfillment === 'pickup' || o.delivery?.type === 'pickup';
  const steps = isPickup ? STEPS_PICKUP : STEPS_DELIVERY;
  $('oDeliveryTitle').textContent = isPickup ? 'Самовывоз' : 'Доставка';

  const PICKUP_LABELS = { ready: 'Готов к выдаче', delivered: 'Выдан' };
  const title = (isPickup && PICKUP_LABELS[o.status])
    || (o.status === 'awaiting_confirm' ? 'Отправлен' : STATUS_LABELS[o.status])
    || o.status_label || 'Обрабатываем';
  if ($('oStatus').dataset.t !== title) {
    $('oStatus').dataset.t = title;
    $('oStatus').innerHTML = window.capTitle ? capTitle(title) : esc(title);
  }
  const SUB = {
    awaiting_payment: 'Заказ уйдёт на кухню сразу после оплаты',
    awaiting_confirm: 'Передали в ресторан — ждём подтверждения',
    cooking: 'Повара взялись за заказ',
    ready: isPickup ? 'Можно забирать' : 'Ждём курьера',
    on_way: 'Курьер уже едет к вам',
    arrived: 'Курьер на месте',
    delivered: isPickup ? 'Заказ выдан. Спасибо!' : 'Заказ доставлен. Спасибо!',
  };
  $('oSub').textContent = o.status === 'cancelled'
    ? (o.cancel_reason ? 'Отменён ' + o.cancel_reason : 'Заказ отменён')
    : (SUB[o.status] || '');
  if (o.held_until && o.status === 'awaiting_confirm') {
    const open = new Date(o.held_until * 1000);
    const same = open.toDateString() === new Date().toDateString();
    $('oSub').textContent = 'Заказ принят. Ресторан откроется '
      + (same ? 'в ' : 'завтра в ')
      + open.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
      + ' — тогда подтвердим его и начнём готовить к нужному времени.';
  }

  let etaBox = $('oEta');
  if (!etaBox) {
    etaBox = document.createElement('div');
    etaBox.id = 'oEta';
    etaBox.className = 'st-eta';
    $('oSub').after(etaBox);
  }
  const live = !['delivered', 'cancelled', 'failed', 'returned', 'awaiting_payment'].includes(o.status)
    && !(isPickup && o.status === 'ready');
  if (live && o.eta_at) {
    const at = new Date(o.eta_at * 1000);
    const hm = at.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    const left = Math.round((at - Date.now()) / 60000);
    etaBox.innerHTML = (isPickup ? 'Будет готов примерно к ' : 'Привезём примерно к ')
      + `<b>${hm}</b>` + (left > 0 ? ` <span class="muted">· через ${left} мин</span>` : '');
    etaBox.hidden = false;
  } else {
    etaBox.hidden = true;
  }

  let payBox = $('oPay');
  if (!payBox) {
    payBox = document.createElement('div');
    payBox.id = 'oPay';
    $('oSub').after(payBox);
  }
  const canRepay = !!o.can_repay && o.status !== 'awaiting_payment';
  const sum = rub(o.grand_total ?? o.total ?? 0);
  payBox.innerHTML = (o.status === 'awaiting_payment' && o.payment_url)
    ? `<p class="muted" style="margin:10px 0 12px">Если уже оплатили, статус обновится сам через несколько секунд.</p>
       <div class="st-pay"><a class="btn btn-primary big" href="${esc(o.payment_url)}">Оплатить ${sum}</a>
       <button class="btn btn-outline" id="payAgain" type="button">Выдать новую ссылку</button></div>`
    : canRepay
    ? `<p class="muted" style="margin:10px 0 12px">Оплата не прошла: ссылка на оплату живёт
         20 минут. Заказ мы сохранили — можно оплатить его, не собирая корзину заново.</p>
       <button class="btn btn-primary big" id="payAgain" type="button">Оплатить ${sum}</button>`
    : (o.refunded_amount ? `<p class="muted" style="margin-top:10px">Деньги возвращены: ${rub(o.refunded_amount)}.
         Срок зачисления на карту зависит от банка.</p>` : '');

  const again = $('payAgain');
  if (again) again.onclick = async () => {
    again.disabled = true;
    const was = again.textContent;
    again.textContent = 'Готовим ссылку…';
    try {
      const r = await fetch('/api/order/' + encodeURIComponent(orderId) + '/repay',
                            { method: 'POST' });
      const d = await r.json().catch(() => ({}));
      if (d.payment_url) { location.href = d.payment_url; return; }
      alert(d.error || 'Не получилось выдать ссылку. Попробуйте оформить заказ заново.');
    } catch {
      alert('Нет связи с сервером. Попробуйте ещё раз.');
    }
    again.disabled = false;
    again.textContent = was;
  };

  const stepsBox = $('steps');
  const MID = { courier_at_pickup: 'courier_assigned', courier_reassigning: 'awaiting_courier', ready: 'awaiting_courier', arrived: 'on_way' };
  let idx = steps.findIndex(s => s.key === o.status);
  if (idx < 0) idx = steps.findIndex(s => s.key === MID[o.status]);
  // луна встаёт на высоту текущего шага; отменили — заходит за горы
  const down = ['cancelled', 'failed', 'returning', 'returned'].includes(o.status);
  const sky = $('stSky');
  if (sky) {
    sky.classList.toggle('is-down', down);
    sky.classList.toggle('is-wait', o.status === 'awaiting_payment' || canRepay);
    sky.style.setProperty('--p', down ? -.7 : idx < 0 ? -.2 : (idx / (steps.length - 1)).toFixed(3));
    window.cutsReady?.then(() => setMoon($('stMoon'), window.moonPhotos(o.items || [])[0]));
  }
  stepsBox.innerHTML = steps.map((s, i) => {
    let cls = '';
    if (down || idx < 0) cls = '';
    else if (i < idx) cls = 'done';
    else if (i === idx) cls = 'now';
    return `<li class="step ${cls}" style="--i:${(i / (steps.length - 1)).toFixed(3)}"${
      cls === 'now' ? ' aria-current="step"' : ''}>${s.label}</li>`;
  }).join('');

  $('oItems').innerHTML = (o.items || []).map(it => `
    <div class="cart-line cart-line--static">
      <div class="cart-line__photo${cartPhoto(it) ? ' has-photo' : ''}">
        ${cartPhoto(it)
          ? dishImg(cartPhoto(it), 'cart-line__mark')
          : '<img class="cart-line__mark" src="/gory-noch-design/assets/images/logo-mark.png" alt="">'}
      </div>
      <div class="cart-line__body">
        <div class="cart-line__name">${esc(it.name)}</div>
        <div class="cart-line__meta">${esc([it.weight, it.qty + ' шт.'].filter(Boolean).join(', '))}</div>
        ${(it.modifiers || []).filter(m => m.name).length
          ? '<div class="cart-line__meta">' + esc((it.modifiers || [])
              .map(m => (m.name || '').trim()).filter(Boolean).join(' · ')) + '</div>'
          : ''}
      </div>
      <div class="cart-line__price">${rub(it.qty * it.price)}</div>
    </div>`).join('');
  const grand = o.grand_total == null ? o.total : o.grand_total;
  $('oTotal').textContent = rub(grand || 0);

  const pinBox = $('oPin');
  if (pinBox) {
    pinBox.innerHTML = (isPickup && o.pin && !['cancelled', 'awaiting_payment'].includes(o.status))
      ? `<div class="pin-card">
           <div class="pin-card__lbl">Назовите код на кассе</div>
           <div class="pin-card__val">${esc(o.pin)}</div>
         </div>`
      : '';
  }
  renderRating(o);

  const d = o.delivery || {}; const c = o.customer || {};
  if (isPickup) {
    $('oDelivery').innerHTML = `
      <p><b>${esc(c.name || '')}</b> · <a href="tel:${esc(c.phone || '')}" style="color:var(--brand)">${esc(c.phone || '')}</a></p>
      <p>Забрать по адресу: <b>${esc(d.address || '')}</b>${d.pickup_time ? '<br>Время: ' + esc(d.pickup_time) : ''}</p>
      ${d.comment ? '<p class="muted">' + esc(d.comment) + '</p>' : ''}
    `;
  } else {
    $('oDelivery').innerHTML = `
      <p><b>${esc(c.name || '')}</b> · <a href="tel:${esc(c.phone || '')}" style="color:var(--brand)">${esc(c.phone || '')}</a></p>
      <p>${esc([d.address, d.flat && 'кв. ' + d.flat, d.entrance && 'подъезд ' + d.entrance,
                d.floor && 'этаж ' + d.floor].filter(Boolean).join(', '))}</p>
      ${d.comment ? '<p class="muted">' + esc(d.comment) + '</p>' : ''}
    `;
  }

  const cancelBtn = $('cancelBtn');
  if (!['awaiting_payment', 'awaiting_confirm'].includes(o.status)) {
    cancelBtn.style.display = 'none';
  } else {
    cancelBtn.style.display = '';
    cancelBtn.onclick = async () => {
      if (!confirm('Точно отменить заказ?')) return;
      const r = await fetch('/api/order/' + encodeURIComponent(orderId) + '/cancel', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'client_request' }),
      });
      if (!r.ok) {
        const e = await r.json().catch(() => ({}));
        alert(e.message || 'Отменить не получилось. Свяжитесь с заведением.');
      }
      refresh();
    };
  }
}

refresh();
loadMenu().then(() => window.cutsReady).then(refresh).catch(() => {});

function renderRating(o) {
  const card = $('oRateCard'), box = $('oRate');
  if (!card || !box) return;
  if (o.status !== 'delivered') { card.hidden = true; return; }
  card.hidden = false;

  const loc = ((window.SITE || {}).locations || [])
    .find(l => l.id === o.location_id) || ((window.SITE || {}).locations || [])[0];
  const help = loc && loc.phone
    ? `<p class="muted o-help">Что-то не так с заказом? Книга жалоб и предложений —
         позвоните нам: <a href="tel:${esc((loc.phone_digits || loc.phone).replace(/[^+\d]/g, ''))}"
         class="o-help__tel">${esc(loc.phone)}</a></p>`
    : '';
  if (o.feedback) {
    box.innerHTML = `<p class="muted">Спасибо! Вы поставили
      ${'★'.repeat(o.feedback.rating)}${'☆'.repeat(5 - o.feedback.rating)}.</p>${help}`;
    return;
  }
  box.innerHTML = `
    <p class="muted" style="margin:0 0 12px">Расскажите, как всё прошло, — опрос займёт меньше минуты.</p>
    <button class="btn btn-primary" id="rateOpen" type="button">Оценить заказ</button>${help}`;
  $('rateOpen').onclick = () => openModal('order_survey', { order: o });
}
document.addEventListener('order-survey:done', e => {
  if (e.detail?.id === orderId) refresh();
});

