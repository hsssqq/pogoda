// Базовые helpers, настройки, города, кэш и перевод кодов погоды Open-Meteo (WMO).
(function () {
  'use strict';
  var W = window.W = window.W || {};

  W.$ = function (sel, root) { return (root || document).querySelector(sel); };
  W.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  W.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  W.clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
  W.pad2 = function (n) { return String(n).padStart(2, '0'); };

  var LS_SET = 'moya-pogoda-settings-v1';
  var LS_CITIES = 'moya-pogoda-cities-v1';
  var LS_CUR = 'moya-pogoda-current-v1';
  var LS_CACHE = 'moya-pogoda-cache-v1';

  W.DEFAULT_SETTINGS = {
    temp: 'c', wind: 'ms', press: 'mm',
    photo: 'weather', rotate: 0, fx: true,
    days: [1, 2, 3, 4, 5], from: '09:00', to: '21:00',
    notify: false, notifyAt: '08:00',
  };

  function lsGet(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function lsSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* переполнен localStorage */ }
  }
  W.lsGet = lsGet; W.lsSet = lsSet;

  W.settings = Object.assign({}, W.DEFAULT_SETTINGS, lsGet(LS_SET, {}));
  W.saveSettings = function () { lsSet(LS_SET, W.settings); };

  W.cities = lsGet(LS_CITIES, null);
  if (!W.cities || !W.cities.length) {
    W.cities = [{ name: 'Москва', country: 'Россия', lat: 55.7558, lon: 37.6173 }];
  }
  var cur = lsGet(LS_CUR, 0);
  W.currentIdx = (cur >= 0 && cur < W.cities.length) ? cur : 0;
  W.saveCities = function () { lsSet(LS_CITIES, W.cities); lsSet(LS_CUR, W.currentIdx); };
  W.city = function () { return W.cities[W.currentIdx]; };

  W.cache = lsGet(LS_CACHE, {}); // { "<lat>,<lon>": {at, forecast, air, kp} }
  W.saveCache = function () { lsSet(LS_CACHE, W.cache); };
  W.cacheKey = function (c) { return c.lat.toFixed(3) + ',' + c.lon.toFixed(3); };

  var toastTimer = null;
  W.toast = function (msg) {
    var el = W.$('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  };

  // Единицы из настроек.
  W.temp = function (celsius) {
    if (celsius == null || isNaN(celsius)) return '--°';
    var v = W.settings.temp === 'f' ? celsius * 9 / 5 + 32 : celsius;
    var r = Math.round(v);
    return (r > 0 ? '+' : '') + r + '°';
  };
  W.tempPlain = function (celsius) {
    if (celsius == null || isNaN(celsius)) return '--';
    var v = W.settings.temp === 'f' ? celsius * 9 / 5 + 32 : celsius;
    return String(Math.round(v));
  };
  W.wind = function (kmh) {
    if (kmh == null || isNaN(kmh)) return '--';
    return W.settings.wind === 'kmh' ? Math.round(kmh) + ' км/ч' : Math.round(kmh / 3.6) + ' м/с';
  };
  W.pressure = function (hpa) {
    if (hpa == null || isNaN(hpa)) return '--';
    return W.settings.press === 'hpa' ? Math.round(hpa) + ' гПа' : Math.round(hpa * 0.75006) + ' мм';
  };

  var COMPASS = ['северный', 'северо-восточный', 'восточный', 'юго-восточный', 'южный', 'юго-западный', 'западный', 'северо-западный'];
  W.compass = function (deg) {
    if (deg == null || isNaN(deg)) return '';
    return COMPASS[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
  };

  // Коды WMO: подпись и название иконки.
  W.codeInfo = function (code, isDay) {
    var day = isDay === undefined || isDay === null ? 1 : isDay;
    switch (code) {
      case 0: return day ? { label: 'Ясно', icon: 'sun' } : { label: 'Ясно', icon: 'moon' };
      case 1: return { label: 'Преимущественно ясно', icon: day ? 'sun' : 'moon' };
      case 2: return { label: 'Переменная облачность', icon: day ? 'cloud-sun' : 'cloud-moon' };
      case 3: return { label: 'Пасмурно', icon: 'cloud' };
      case 45: case 48: return { label: 'Туман', icon: 'fog' };
      case 51: case 53: case 55: return { label: 'Морось', icon: 'drizzle' };
      case 56: case 57: return { label: 'Ледяная морось', icon: 'drizzle' };
      case 61: case 63: case 65: return { label: 'Дождь', icon: 'rain' };
      case 66: case 67: return { label: 'Ледяной дождь', icon: 'rain' };
      case 71: case 73: case 75: return { label: 'Снег', icon: 'snow' };
      case 77: return { label: 'Снежные зёрна', icon: 'snow' };
      case 80: case 81: case 82: return { label: 'Ливень', icon: 'rain' };
      case 85: case 86: return { label: 'Снегопад', icon: 'snow' };
      case 95: return { label: 'Гроза', icon: 'storm' };
      case 96: case 99: return { label: 'Гроза с градом', icon: 'storm' };
      default: return { label: '—', icon: 'cloud' };
    }
  };

  W.isPrecipCode = function (code) {
    return (code >= 51 && code <= 67) || (code >= 71 && code <= 82) || (code >= 85 && code <= 86) || code >= 95;
  };

  var WEEKDAYS = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
  var WEEKDAYS_SHORT = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  W.WEEKDAYS = WEEKDAYS; W.WEEKDAYS_SHORT = WEEKDAYS_SHORT; W.MONTHS = MONTHS;

  W.fmtTime = function (iso) {
    var d = new Date(iso);
    return isNaN(d) ? '' : W.pad2(d.getHours()) + ':' + W.pad2(d.getMinutes());
  };
  W.fmtDay = function (iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    return WEEKDAYS_SHORT[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
  };

  // Фаза луны по синодическому месяцу от новолуния 2000-01-06.
  W.moon = function (date) {
    var synodic = 29.530588853;
    var known = Date.UTC(2000, 0, 6, 18, 14) / 86400000;
    var age = ((date.getTime() / 86400000) - known) % synodic;
    if (age < 0) age += synodic;
    var illum = Math.round((1 - Math.cos(2 * Math.PI * age / synodic)) / 2 * 100);
    var name;
    if (age < 1.8 || age > synodic - 1.8) name = 'новолуние';
    else if (age < 5.5) name = 'молодой месяц';
    else if (age < 9.2) name = 'первая четверть';
    else if (age < 13) name = 'прибывающая луна';
    else if (age < 16.6) name = 'полнолуние';
    else if (age < 20.4) name = 'убывающая луна';
    else if (age < 24.1) name = 'последняя четверть';
    else name = 'старый месяц';
    return { age: age, illum: illum, name: name };
  };

  W.isNative = function () {
    try {
      return !!(window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform() !== 'web');
    } catch (e) { return false; }
  };
  W.capPlugin = function (name) {
    try { return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins[name]) || null; }
    catch (e) { return null; }
  };

  if (W.isNative()) document.body.classList.add('native');
})();
