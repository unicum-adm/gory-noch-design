
(function () {

const FCT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
            'stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">';
const END = '</svg>';

// Версия набора иконок категорий. С ?v= сервер отдаёт файлы с долгим кэшем,
// поэтому после замены любого файла в /gory-noch-design/assets/images/cat число нужно поднять —
// иначе гости увидят старые иконки (задача №202: новые «Сезон», «Закуски», «Воки»).
const CAT_ICONS_V = '202';

window.CAT_ICONS = {};
['sezon', 'rolly', 'sushi', 'poke', 'salaty', 'zakuski', 'supy', 'voki', 'osnovnye', 'garniry', 'deserty', 'kofe_chai', 'napitki', 'bar']
  .forEach(function (id) {
    window.CAT_ICONS[id] =
      '<span class="rail__ic" aria-hidden="true">' +
        '<img class="rail__ic-rest" src="/gory-noch-design/assets/images/cat/' + id + '.svg?v=' + CAT_ICONS_V + '" alt="" loading="lazy">' +
        '<img class="rail__ic-on" src="/gory-noch-design/assets/images/cat/' + id + '-on.svg?v=' + CAT_ICONS_V + '" alt="" loading="lazy">' +
      '</span>';
  });

window.FACET_ICONS = {
  spicy: FCT +
    '<path d="M15.6 7.6c1.6 1.8 1.4 4.6-.6 6.6-2.4 2.4-6 3.4-8.6 2.8-.9-.2-1-1.4-.2-1.8 1.1-.5 2.4-.9 3.6-1.5 2-1 3.4-2.4 4.2-4.2.3-.7.5-1.3.6-1.9z"/>' +
    '<path d="M15.4 7.6c.4-1.8 1.6-2.8 3.4-3"/>' + END,

  veg: FCT +
    '<path d="M20 4c.4 7.8-3.9 13.2-10.5 13.9-3.6.4-6-1.4-6.2-4.2C3.1 9.6 8.4 5.4 20 4z"/>' +
    '<path d="M17 7 5.5 18.5"/>' + END,

  salmon: FCT +
    '<path d="M2.8 15c2.4-4.8 7.8-7.4 17.4-7.4.7 0 1.1.5 1 1.2-1.2 4.6-6.6 7.2-17.4 7.2-.7 0-1.2-.5-1-1z"/>' +
    '<path d="M6 13.4c2.6-2.4 6.2-3.9 10.4-4.3"/>' +
    '<path d="M7.6 15.3c2.6-2.2 5.8-3.5 9.6-4"/>' + END,

  eel: FCT +
    '<path d="M2.6 12c2.6-3 6-4.6 10-4.6 3.6 0 6.6 1.5 9 4.6-2.4 3.1-5.4 4.6-9 4.6-4 0-7.4-1.6-10-4.6z"/>' +
    '<path d="M21.6 12c-2 .8-3.6 2.4-4.6 4.6"/><circle cx="7" cy="11" r=".9"/>' + END,

  tuna: FCT +
    '<circle cx="12" cy="12" r="8"/>' +
    '<path d="M8.4 5c2.6 1.4 4.2 4 4.2 7.4"/>' +
    '<path d="M12 4.4c2.6 1.6 4.2 4.4 4.2 8"/>' + END,

  shrimp: FCT +
    '<path d="M18.5 6.5c-5 0-9 2.6-9 6.4 0 2.6 2 4.6 4.8 4.6 2.4 0 4.2-1.4 4.2-3.2 0-1.6-1.4-2.6-3-2.6"/>' +
    '<path d="M9.5 13c-2.4 0-4.2 1.6-4.6 4 2 .4 3.8-.2 4.8-1.6"/>' +
    '<circle cx="17" cy="8.6" r=".9"/>' + END,

  crab: FCT +
    '<path d="M5 14a7 7 0 0 1 14 0z"/>' +
    '<path d="M6 12.5 3 9.5c-.8 1.6-.4 3.4 1 4.4M18 12.5l3-3c.8 1.6.4 3.4-1 4.4"/>' +
    '<path d="M8 14v2.5M12 14v3M16 14v2.5"/>' +
    '<circle cx="9.8" cy="10.4" r=".9"/><circle cx="14.2" cy="10.4" r=".9"/>' + END,

  chicken: FCT +
    '<path d="M19 5c1.8 1.8 1.6 4.8-.6 7-1.8 1.8-4 2.2-5.8 1.4l-2 2c.6 1.6-.2 3.2-1.8 3.6-.4 1.4-1.8 2.2-3.2 1.8-1.4-.4-2.2-1.8-1.8-3.2 1.4-1.4 2.6-1 3.6-1.8.4-1.6 1.4-2.2 2.6-2l1.8-1.8c-.8-1.8-.4-4 1.4-5.8C15.4 3.4 17.2 3.2 19 5z"/>' +
    END,

  beef: FCT +
    '<path d="M3.5 12.5c0-4.4 3.8-7.5 8.5-7.5s8.5 3.1 8.5 7.5-3.8 6.5-8.5 6.5-8.5-2.1-8.5-6.5z"/>' +
    '<path d="M9 9.5c1.8-.8 3.6-.4 4.6 1 .8 1.2.6 2.6-.4 3.4-1.2 1-3 .6-3.8-.8"/>' + END,

  avocado: FCT +
    '<path d="M12 3c3.6 0 6.5 3.4 6.5 7.6 0 5.4-2.9 9.4-6.5 9.4s-6.5-4-6.5-9.4C5.5 6.4 8.4 3 12 3z"/>' +
    '<circle cx="12" cy="13" r="3.2"/>' + END,

  cheese: FCT +
    '<path d="M3 15V10l16-4.5v5z"/>' +
    '<path d="M3 10 19 5.5"/>' +
    '<circle cx="8" cy="12.4" r="1"/><circle cx="14" cy="10.6" r="1"/>' + END,

  mango: FCT +
    '<path d="M15 6.5c3 1.4 4.6 4.6 3.6 7.6-1.2 3.6-5 5.6-8.6 4.6-3.2-.9-5-3.8-4.4-6.8.7-3.4 4.4-6.2 9.4-5.4z"/>' +
    '<path d="M14.6 6.6c.4-2 1.8-3.2 4-3.4.2 2-.8 3.4-2.6 4"/>' + END,
};

})();
