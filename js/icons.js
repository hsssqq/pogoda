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
  void p;
})();
