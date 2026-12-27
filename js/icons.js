// SVG-иконки (stroke, currentColor). paintIcons() заполняет элементы с data-icon.
(function () {
  'use strict';
  var W = window.W = window.W || {};

  function p(d) { return d; }
  var PATHS = {
    'menu': '<path d="M4 7h16M4 12h16M4 17h16"/>',
    'gear': '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
    'share': '<path d="M12 3v12M7.5 7L12 2.8 16.5 7"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
    'photo': '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M3 17l5-4 4 3 3-2 6 4"/>',
    'heart': '<path d="M12 20.5S3.5 15.4 3.5 9.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.6c0 5.8-8.5 10.9-8.5 10.9z"/>',
    'ban': '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
    'eye': '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    'pin': '<path d="M12 21s-6.5-5.6-6.5-10.3A6.5 6.5 0 0 1 12 4a6.5 6.5 0 0 1 6.5 6.7C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.3"/>',
    'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.3M12 19.2v2.3M2.5 12h2.3M19.2 12h2.3M5 5l1.6 1.6M17.4 17.4L19 19M19 5l-1.6 1.6M6.6 17.4L5 19"/>',
    'moon': '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
    'cloud': '<path d="M6.5 19a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 16.7 8.6 4.3 4.3 0 0 1 17.5 19z"/>',
    'cloud-sun': '<circle cx="8" cy="7.5" r="2.6"/><path d="M8 2.5v1.6M3.6 4.6l1.1 1.1M12.4 4.6l-1.1 1.1M2.8 7.5h1.6"/><path d="M8.5 21a3.3 3.3 0 0 1-.5-6.6A4.6 4.6 0 0 1 16.9 12a3.6 3.6 0 0 1 .9 7.1z"/>',
    'cloud-moon': '<path d="M9 16.5A5.5 5.5 0 1 1 14.5 11a4.5 4.5 0 0 0-5.5 5.5z" transform="translate(-1.5 -4)"/><path d="M8.2 21.5a3.4 3.4 0 0 1-.5-6.8 4.7 4.7 0 0 1 9.3-1.6 3.7 3.7 0 0 1 .8 7.4z"/>',
    'fog': '<path d="M6.5 14a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 16.7 3.6 4.3 4.3 0 0 1 17.5 14z"/><path d="M4 18.5h16M7 21.5h10"/>',
    'rain': '<path d="M6.5 15a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 16.7 4.6 4.3 4.3 0 0 1 17.5 15z"/><path d="M8 18.5l-1 2.5M12.5 18.5l-1 2.5M17 18.5l-1 2.5"/>',
    'drizzle': '<path d="M6.5 15a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 16.7 4.6 4.3 4.3 0 0 1 17.5 15z"/><path d="M8 18.2h.01M12.5 18.2h.01M17 18.2h.01M10.2 21.2h.01M15 21.2h.01"/>',
    'snow': '<path d="M6.5 15a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 16.7 4.6 4.3 4.3 0 0 1 17.5 15z"/><path d="M8 18.5h.01M12.5 19.5h.01M17 18.5h.01M10 21h.01M15 21h.01"/>',
    'storm': '<path d="M6.5 14a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 16.7 3.6 4.3 4.3 0 0 1 17.5 14z"/><path d="M12.5 14.5L10 19h3l-1.8 3.5"/>',
    'wind': '<path d="M3 8h9.5a2.8 2.8 0 1 0-2.8-2.8M3 12.5h13.5a2.8 2.8 0 1 1-2.8 2.8M3 17h6"/>',
    'drop': '<path d="M12 3.5S6 10 6 14a6 6 0 0 0 12 0c0-4-6-10.5-6-10.5z"/>',
    'gauge': '<path d="M4 19a8.5 8.5 0 1 1 16 0"/><path d="M12 15.5L15.5 9"/><circle cx="12" cy="15.5" r="1.2"/>',
    'leaf': '<path d="M5 19C5 11 11 5 20 4c1 9-5 15-13 15"/><path d="M5 19C8 14 12 10 17 7"/>',
    'magnet': '<path d="M6 3v8a6 6 0 0 0 12 0V3"/><path d="M6 3h4v5H6zM14 3h4v5h-4z"/>',
    'eye-off': '<path d="M4 4l16 16"/>',
    'clock': '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
    'thermo': '<path d="M10 4a2 2 0 0 1 4 0v9.3a4.5 4.5 0 1 1-4 0z"/><path d="M12 9v7"/>',
    'alert': '<path d="M12 3.5L22 20H2z"/><path d="M12 10v4.5M12 17.2h.01"/>',
    'shirt': '<path d="M8 4L3.5 7l2 3.5L8 9v10.5h8V9l2.5 1.5 2-3.5L16 4a4 4 0 0 1-8 0z"/>',
    'calendar': '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    'chart': '<path d="M4 4v16h16"/><path d="M7 15l3.5-4 3 2.5L17 9"/>',
    'umbrella': '<path d="M12 3a8 8 0 0 1 8 8H4a8 8 0 0 1 8-8z"/><path d="M12 11v8a2.5 2.5 0 0 0 5 0"/>',
  };

  W.icon = function (name, size) {
    var inner = PATHS[name] || PATHS.cloud;
    var s = size ? ' width="' + size + '" height="' + size + '"' : '';
    return '<svg viewBox="0 0 24 24"' + s + ' fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  };

  W.paintIcons = function (root) {
    (root || document).querySelectorAll('[data-icon]').forEach(function (el) {
      var name = el.getAttribute('data-icon');
      if (PATHS[name]) el.innerHTML = W.icon(name);
    });
  };
  // --- Цветные «картинки» погоды (заполненные SVG со своими градиентами) -------------
  // Раньше везде были тонкие контурные иконки 1.7px одним цветом: на тёмном фоне
  // в почасом прогнозе они почти не читались. Эти наполненные картинки видно сразу,
  // а градиенты лежат внутри самой иконки, поэтому она работает и без общих defs страницы.
  var wuid = 0;

  function wDefs() {
    var n = wuid++;
    return {
      ids: { sun: 'ws' + n, moon: 'wm' + n, cloud: 'wc' + n, dark: 'wd' + n, mask: 'wk' + n },
      svg: '<defs>' +
        '<linearGradient id="ws' + n + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe98a"/><stop offset="1" stop-color="#ff9e1b"/></linearGradient>' +
        '<linearGradient id="wm' + n + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffbe6"/><stop offset="1" stop-color="#d8cf9f"/></linearGradient>' +
        '<linearGradient id="wc' + n + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#b9cbeb"/></linearGradient>' +
        '<linearGradient id="wd' + n + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c7d2e6"/><stop offset="1" stop-color="#66779b"/></linearGradient>' +
        '</defs>'
    };
  }

  function cloudShape(fill, transform) {
    return '<g' + (transform ? ' transform="' + transform + '"' : '') + ' fill="' + fill + '">' +
      '<circle cx="22" cy="40" r="11"/><circle cx="36" cy="31" r="14"/><circle cx="48" cy="40" r="10"/>' +
      '<rect x="13" y="38" width="44" height="13" rx="6.5"/></g>';
  }

  function sunShape(cx, cy, r, grad) {
    var rays = '', outer = r + 9, inner = r + 3.5;
    for (var k = 0; k < 8; k++) {
      var a = Math.PI / 4 * k, ca = Math.cos(a), sa = Math.sin(a);
      rays += '<line x1="' + (cx + inner * ca).toFixed(1) + '" y1="' + (cy + inner * sa).toFixed(1) +
        '" x2="' + (cx + outer * ca).toFixed(1) + '" y2="' + (cy + outer * sa).toFixed(1) + '"/>';
    }
    return '<g stroke="#ffb627" stroke-width="4" stroke-linecap="round">' + rays + '</g>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="url(#' + grad + ')"/>';
  }

  function moonShape(cx, cy, r, grad, mask) {
    return '<mask id="' + mask + '"><rect x="0" y="0" width="64" height="64" fill="#fff"/>' +
      '<circle cx="' + (cx + r * 0.5).toFixed(1) + '" cy="' + (cy - r * 0.38).toFixed(1) + '" r="' + (r * 0.84).toFixed(1) + '" fill="#000"/></mask>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="url(#' + grad + ')" mask="url(#' + mask + ')"/>' +
      '<circle cx="' + (cx + r * 1.15).toFixed(1) + '" cy="' + (cy - r * 0.9).toFixed(1) + '" r="2" fill="#fffbe6"/>';
  }

  function nameForCode(code, isDay) {
    var day = isDay === undefined || isDay === null ? 1 : isDay;
    if (code === 0 || code === 1) return day ? 'sun' : 'moon';
    if (code === 2) return day ? 'cloud-sun' : 'cloud-moon';
    if (code === 45 || code === 48) return 'fog';
    if (code >= 51 && code <= 57) return 'drizzle';
    if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    if (code >= 95) return 'storm';
    return 'cloud';
  }

  W.weatherIconByName = function (name, size, label) {
    var d = wDefs(), inner = '';
    var sz = size || 34;
    switch (name) {
      case 'sun': inner = sunShape(32, 32, 12, d.ids.sun); break;
      case 'moon': inner = moonShape(30, 33, 21, d.ids.moon, d.ids.mask); break;
      case 'cloud-sun':
        inner = sunShape(22, 20, 8.5, d.ids.sun) + cloudShape('url(#' + d.ids.cloud + ')', 'translate(3 11)'); break;
      case 'cloud-moon':
        inner = moonShape(20, 19, 10, d.ids.moon, d.ids.mask) + cloudShape('url(#' + d.ids.cloud + ')', 'translate(3 11)'); break;
      case 'fog':
        inner = cloudShape('url(#' + d.ids.cloud + ')', 'translate(0 -9)') +
          '<g stroke="#d7e5f7" stroke-width="4" stroke-linecap="round"><path d="M16 48h26M21 55h32M16 62h24" fill="none"/></g>'; break;
      case 'rain':
        inner = cloudShape('url(#' + d.ids.cloud + ')', 'translate(0 -11)') +
          '<g stroke="#64b5ff" stroke-width="4" stroke-linecap="round"><path d="M24 47l-3 8M34 49l-3 8M44 47l-3 8" fill="none"/></g>'; break;
      case 'drizzle':
        inner = cloudShape('url(#' + d.ids.cloud + ')', 'translate(0 -11)') +
          '<g fill="#64b5ff"><circle cx="22" cy="48" r="2.4"/><circle cx="32" cy="52" r="2.4"/><circle cx="42" cy="48" r="2.4"/><circle cx="27" cy="58" r="2.4"/><circle cx="37" cy="58" r="2.4"/></g>'; break;
      case 'snow':
        inner = cloudShape('url(#' + d.ids.cloud + ')', 'translate(0 -11)') +
          '<g fill="#ffffff"><circle cx="22" cy="49" r="2.6"/><circle cx="32" cy="53" r="2.6"/><circle cx="42" cy="49" r="2.6"/><circle cx="27" cy="59" r="2.6"/><circle cx="37" cy="59" r="2.6"/></g>'; break;
      case 'storm':
        inner = cloudShape('url(#' + d.ids.dark + ')', 'translate(0 -11)') +
          '<polygon points="34,39 24,56 31,56 27,64 43,47 36,47 40,39" fill="#ffd23e"/>'; break;
      default:
        inner = cloudShape('url(#' + d.ids.cloud + ')'); break;
    }
    return '<svg class="wicon" viewBox="0 0 64 64" width="' + sz + '" height="' + sz + '"' +
      ' role="img" aria-label="' + W.esc(label || name) + '">' + d.svg + inner + '</svg>';
  };

  W.weatherIcon = function (code, isDay, size, label) {
    var info = W.codeInfo ? W.codeInfo(code, isDay) : null;
    return W.weatherIconByName(info ? info.icon : nameForCode(code, isDay), size, label || (info && info.label));
  };
  W.nameForCode = nameForCode;

  void p;
})();
