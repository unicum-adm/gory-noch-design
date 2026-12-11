/* Учебная оплата витринной версии: вместо банка одна кнопка. */
(function () {
  var id = new URLSearchParams(location.search).get('id'), url = '/api/order/' + encodeURIComponent(id || ''), next = '/gory-noch-design/status?id=' + encodeURIComponent(id || '');
  document.getElementById('payTitle').innerHTML = capTitle('Оплата');
  document.getElementById('payLater').href = next;
  fetch(url).then(function (r) { return r.ok ? r.json() : null; }).then(function (o) {
    if (!o) return location.replace('/gory-noch-design/');
    if (o.status !== 'awaiting_payment') return location.replace(next);
    document.getElementById('paySum').textContent = 'Заказ № ' + o.id.slice(0, 8) + ' на ' + Number(o.grand_total).toLocaleString('ru-RU') + ' ₽';
    cutsReady.then(function () { setMoon(document.getElementById('payMoon'), moonPhotos(o.items)[0] || ''); });
  });
  document.getElementById('payBtn').onclick = function () {
    this.disabled = true;
    document.getElementById('paySky').style.setProperty('--p', '.5');
    fetch(url + '/pay', { method: 'POST' }).then(function () { setTimeout(function () { location.href = next; }, 900); });
  };
})();
