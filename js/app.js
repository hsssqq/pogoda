// Инициализация приложения: загрузка погоды, фото, эффекты, города, настройки, уведомления, виджет.
(function () {
  'use strict';
  var W = window.W = window.W || {};
  W.currentBundle = null;

  var rotateTimer = 0;
  var loading = false;
  var lastLoadAt = 0;

  function setStatus(text) {
    var el = W.$('#status');
    if (el) el.textContent = text || '';
  }
  function setUpdated(text) {
    var el = W.$('#hero-updated');
    if (el) el.textContent = text || '';
  }

  function fmtClock(ts) {
    var d = new Date(ts);
    return W.pad2(d.getHours()) + ':' + W.pad2(d.getMinutes());
  }

  function applyBundle(city, bundle, stale) {
    W.currentBundle = bundle;
    W.ui.renderAll(city, bundle);
    W.$('#city').textContent = city.name;
    setStatus(city.country && city.country !== city.name ? city.country : '');
    setUpdated(stale
      ? 'Нет сети · сохранённые данные от ' + fmtClock(bundle.fetchedAt)
      : 'Обновлено в ' + fmtClock(bundle.fetchedAt));
    W.photos.showNext(city, bundle.forecast);
    var cur = bundle.forecast.current || {};
    W.fx.start(W.fx.modeFor(cur.weather_code, cur.is_day));
    scheduleMorning(bundle);
    syncWidget(city, bundle);
    renderDots();
    renderFavs();
  }

  function load(force) {
    if (loading && !force) return Promise.resolve();
    loading = true;
    var city = W.city();
    W.$('#city').textContent = city.name;
    setStatus('Обновляю…');
    return W.data.loadWeather(city).then(function (bundle) {
      W.cache[W.cacheKey(city)] = bundle;
      W.saveCache();
      lastLoadAt = Date.now();
      applyBundle(city, bundle, false);
    }).catch(function (err) {
      console.error('loadWeather', err);
      var cached = W.cache[W.cacheKey(city)];
      if (cached) {
        applyBundle(city, cached, true);
        W.toast('Нет сети — показаны последние сохранённые данные');
      } else {
        setStatus('Ошибка загрузки');
        var hero = W.$('#hero');
        if (hero) {
          hero.innerHTML = '<div class="desc">Не удалось загрузить погоду</div>' +
            '<div class="feels">Проверьте интернет и потяните вниз или нажмите ⟳ ещё раз.</div>';
        }
        W.toast('Не удалось загрузить погоду');
      }
    }).then(function () { loading = false; });
  }

  function renderDots() {
    var dots = W.$('#dots');
    if (!dots) return;
    dots.innerHTML = W.cities.map(function (c, i) {
      return '<button data-city-idx="' + i + '" aria-label="' + W.esc(c.name) + '"' +
        (i === W.currentIdx ? ' class="on"' : '') + '></button>';
    }).join('');
    if (W.cities.length <= 1) dots.innerHTML = '';
  }

  function citySub(c) {
    return [c.admin1, c.country].filter(Boolean).join(', ');
  }

  function renderFavs() {
    var list = W.$('#favs');
    if (!list) return;
    list.innerHTML = W.cities.map(function (c, i) {
      return '<li><button class="fav-open" data-city-idx="' + i + '" style="text-align:left;flex:1">' +
        W.esc(c.name) + (i === W.currentIdx ? ' · сейчас' : '') +
        '<span class="sub">' + W.esc(citySub(c)) + '</span></button>' +
        (W.cities.length > 1 ? '<button class="del" data-del-idx="' + i + '">Удалить</button>' : '') + '</li>';
    }).join('');
  }

  function selectCity(idx, closeSheets) {
    if (idx < 0 || idx >= W.cities.length) return;
    W.currentIdx = idx;
    W.saveCities();
    if (closeSheets) closeAllSheets();
    load(false);
  }

  function addOrSelectCity(city) {
    var key = function (c) { return c.lat.toFixed(3) + ',' + c.lon.toFixed(3); };
    for (var i = 0; i < W.cities.length; i++) {
      if (key(W.cities[i]) === key(city)) { selectCity(i, true); return; }
    }
    W.cities.push(city);
    selectCity(W.cities.length - 1, true);
  }

  function openSheet(id) {
    closeAllSheets();
    var s = W.$(id);
    if (s) s.hidden = false;
  }
  function closeAllSheets() {
    W.$$('.sheet').forEach(function (s) { s.hidden = true; });
  }
  function anySheetOpen() {
    return W.$$('.sheet').some(function (s) { return !s.hidden; });
  }

  // --- Уведомления по утрам (только APK) ------------------------------------------
  function scheduleMorning(bundle) {
    var plugin = W.capPlugin('LocalNotifications');
    if (!plugin || !W.settings.notify) return;
    var parts = String(W.settings.notifyAt || '08:00').split(':');
    var at = new Date();
    at.setHours(Number(parts[0]) || 8, Number(parts[1]) || 0, 0, 0);
    if (at <= new Date()) at.setDate(at.getDate() + 1);

    var city = W.city();
    var body = 'Прогноз для ' + city.name + ' на сегодня уже в приложении.';
    if (bundle && bundle.forecast && bundle.forecast.current) {
      var cur = bundle.forecast.current;
      var info = W.codeInfo(cur.weather_code, cur.is_day);
      var daily = bundle.forecast.daily || {};
      body = city.name + ': ' + W.temp(cur.temperature_2m) + ', ' + info.label.toLowerCase() +
        (daily.temperature_2m_max ? ', днём до ' + W.temp(daily.temperature_2m_max[0]) : '') + '.';
    }
    var notifications = [{
      id: 77001,
      title: 'Моя погода — утро',
      body: body,
      schedule: { at: at, repeats: true, allowWhileIdle: true },
    }];
    var trySchedule = function () {
      try {
        var p = plugin.schedule({ notifications: notifications });
        if (p && p.catch) p.catch(function () {});
      } catch (e) { /* плагин недоступен */ }
    };
    try {
      var perm = plugin.requestPermissions ? plugin.requestPermissions() : null;
      if (perm && perm.then) perm.then(trySchedule).catch(trySchedule);
      else trySchedule();
    } catch (e) { trySchedule(); }
  }

  function cancelMorning() {
    var plugin = W.capPlugin('LocalNotifications');
    if (!plugin || !plugin.cancel) return;
    try {
      var p = plugin.cancel({ notifications: [{ id: 77001 }] });
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* noop */ }
  }

  function syncWidget(city, bundle) {
    var plugin = W.capPlugin('WidgetStore');
    if (!plugin || !plugin.set || !bundle || !bundle.forecast) return;
    var cur = bundle.forecast.current || {};
    var info = W.codeInfo(cur.weather_code, cur.is_day);
    var daily = bundle.forecast.daily || {};
    var hilo = null;
    if (daily.temperature_2m_max && daily.temperature_2m_max[0] != null &&
        daily.temperature_2m_min && daily.temperature_2m_min[0] != null) {
      hilo = W.temp(daily.temperature_2m_max[0]) + '/' + W.temp(daily.temperature_2m_min[0]);
    }
    var precipMm = daily.precipitation_sum && daily.precipitation_sum[0];
    var payload = {
      city: city.name,
      lat: city.lat, lon: city.lon,
      temp: W.temp(cur.temperature_2m),
      desc: info.label,
      icon: info.icon,
      hilo: hilo,
      feels: cur.apparent_temperature != null ? 'ощущается ' + W.temp(cur.apparent_temperature) : null,
      precip: precipMm != null
        ? 'осадки ' + (Math.round(precipMm) === precipMm ? String(Math.round(precipMm)) : (Math.round(precipMm * 10) / 10)) + ' мм'
        : null,
      today: daily.weather_code && daily.weather_code[0] != null
        ? 'Сегодня: ' + W.codeInfo(daily.weather_code[0], 1).label : null,
    };
    try {
      var p = plugin.set(payload);
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* виджета может не быть на экране */ }
  }

  function applyRotateTimer() {
    clearInterval(rotateTimer);
    var mins = Number(W.settings.rotate || 0);
    if (mins > 0) {
      rotateTimer = setInterval(function () {
        W.photos.showNext(W.city(), W.currentBundle && W.currentBundle.forecast);
      }, mins * 60000);
    }
  }

  // --- Настройки --------------------------------------------------------------------
  function fillSettingsForm() {
    var form = W.$('#cfg');
    if (!form) return;
    var s = W.settings;
    ['temp', 'wind', 'press', 'photo', 'rotate'].forEach(function (name) {
      var elx = form.elements[name];
      if (elx) elx.value = String(s[name]);
    });
    if (form.elements.fx) form.elements.fx.checked = !!s.fx;
    if (form.elements.from) form.elements.from.value = s.from;
    if (form.elements.to) form.elements.to.value = s.to;
    if (form.elements.notify) form.elements.notify.checked = !!s.notify;
    if (form.elements.notifyAt) form.elements.notifyAt.value = s.notifyAt;
    W.$$('input[name="day"]', form).forEach(function (cb) {
      cb.checked = (s.days || []).indexOf(Number(cb.value)) !== -1;
    });
  }

  function readSettingsForm() {
    var form = W.$('#cfg');
    var s = W.settings;
    ['temp', 'wind', 'press', 'photo'].forEach(function (name) {
      var elx = form.elements[name];
      if (elx && elx.value) s[name] = elx.value;
    });
    if (form.elements.rotate) s.rotate = Number(form.elements.rotate.value || 0);
    if (form.elements.fx) s.fx = !!form.elements.fx.checked;
    if (form.elements.from && form.elements.from.value) s.from = form.elements.from.value;
    if (form.elements.to && form.elements.to.value) s.to = form.elements.to.value;
    s.days = W.$$('input[name="day"]:checked', form).map(function (cb) { return Number(cb.value); });
    if (form.elements.notify) s.notify = !!form.elements.notify.checked;
    if (form.elements.notifyAt && form.elements.notifyAt.value) s.notifyAt = form.elements.notifyAt.value;
  }

  function onSettingsChanged() {
    readSettingsForm();
    W.saveSettings();
    applyRotateTimer();
    if (W.currentBundle) {
      W.ui.renderAll(W.city(), W.currentBundle);
      var cur = W.currentBundle.forecast.current || {};
      W.fx.start(W.fx.modeFor(cur.weather_code, cur.is_day));
      syncWidget(W.city(), W.currentBundle);
    }
    if (W.settings.notify) scheduleMorning(W.currentBundle);
    else cancelMorning();
  }

  function shareForecast() {
    var city = W.city();
    var text = city.name + ': ';
    if (W.currentBundle && W.currentBundle.forecast) {
      var cur = W.currentBundle.forecast.current || {};
      var info = W.codeInfo(cur.weather_code, cur.is_day);
      text += W.temp(cur.temperature_2m) + ', ' + info.label.toLowerCase();
    } else {
      text += 'погода в приложении «Моя погода»';
    }
    var plugin = W.capPlugin('Share');
    if (plugin && plugin.share) {
      try {
        var p = plugin.share({ title: 'Моя погода', text: text });
        if (p && p.catch) p.catch(function () { fallbackShare(text); });
        return;
      } catch (e) { /* ниже */ }
    }
    fallbackShare(text);
  }

  function fallbackShare(text) {
    if (navigator.share) {
      navigator.share({ title: 'Моя погода', text: text }).catch(function () {});
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { W.toast('Прогноз скопирован'); }).catch(function () { W.toast(text); });
    } else {
      W.toast(text);
    }
  }

  function locateMe() {
    if (!navigator.geolocation) { W.toast('Геолокация недоступна'); return; }
    setStatus('Определяю место…');
    navigator.geolocation.getCurrentPosition(function (pos) {
      var lat = pos.coords.latitude, lon = pos.coords.longitude;
      W.data.reverseCity(lat, lon).then(function (city) {
        addOrSelectCity(city);
      }).catch(function () {
        addOrSelectCity({ name: 'Моё место', country: '', lat: lat, lon: lon });
      });
    }, function () {
      setStatus('');
      W.toast('Не удалось определить место');
    }, { timeout: 12000, maximumAge: 300000 });
  }

  function bindEvents() {
    document.addEventListener('click', function (e) {
      var go = e.target.closest('[data-go]');
      if (go) { openSheet('#' + go.getAttribute('data-go')); return; }
      if (e.target.closest('[data-close]')) { closeAllSheets(); return; }
      var dot = e.target.closest('[data-city-idx]');
      if (dot) { selectCity(Number(dot.getAttribute('data-city-idx')), true); return; }
      var del = e.target.closest('[data-del-idx]');
      if (del) {
        var idx = Number(del.getAttribute('data-del-idx'));
        if (W.cities.length <= 1) return;
        W.cities.splice(idx, 1);
        if (W.currentIdx >= idx) W.currentIdx = Math.max(0, Math.min(W.currentIdx - 1, W.cities.length - 1));
        W.saveCities();
        renderFavs(); renderDots();
        load(false);
        return;
      }
    });

    var cfg = W.$('#cfg');
    if (cfg) cfg.addEventListener('change', onSettingsChanged);

    var find = W.$('#find');
    if (find) find.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = (W.$('#q') || {}).value || '';
      q = q.trim();
      if (!q) return;
      W.data.searchCities(q).then(function (results) {
        var list = W.$('#found');
        list.innerHTML = results.length ? '' : '<li>Ничего не нашлось</li>';
        results.forEach(function (c) {
          var li = document.createElement('li');
          var b = document.createElement('button');
          b.style.cssText = 'text-align:left;flex:1';
          b.innerHTML = W.esc(c.name) + '<span class="sub">' + W.esc(citySub(c)) + '</span>';
          b.addEventListener('click', function () { addOrSelectCity(c); });
          li.appendChild(b);
          list.appendChild(li);
        });
      }).catch(function () { W.toast('Поиск временно недоступен'); });
    });

    var geo = W.$('#geo');
    if (geo) geo.addEventListener('click', locateMe);

    var next = W.$('#next');
    if (next) next.addEventListener('click', function () {
      W.photos.showNext(W.city(), W.currentBundle && W.currentBundle.forecast);
    });
    var like = W.$('#like');
    if (like) like.addEventListener('click', function () { W.photos.toggleLike(); });
    var hide = W.$('#hide');
    if (hide) hide.addEventListener('click', function () {
      W.photos.hideCurrent();
      W.photos.showNext(W.city(), W.currentBundle && W.currentBundle.forecast);
    });
    var view = W.$('#view');
    if (view) view.addEventListener('click', function () {
      document.body.classList.toggle('photo-only');
    });
    var share = W.$('#share');
    if (share) share.addEventListener('click', shareForecast);

    var own = W.$('#own');
    if (own) own.addEventListener('change', function () {
      W.photos.addOwnFiles(own.files).then(function (n) {
        W.toast(n ? 'Добавлено фото: ' + n : 'Не удалось добавить фото');
        if (n && W.settings.photo === 'own') W.photos.showNext(W.city(), W.currentBundle && W.currentBundle.forecast);
      });
      own.value = '';
    });
    var ownClear = W.$('#ownClear');
    if (ownClear) ownClear.addEventListener('click', function () {
      W.photos.own = [];
      W.photos.saveOwn();
      W.toast('Свои фото удалены');
    });

    var pin = W.$('#pin');
    if (pin) pin.addEventListener('click', function () {
      var plugin = W.capPlugin('WidgetStore');
      if (!plugin || !plugin.pinWidget) {
        W.toast('Нажмите и удерживайте экран — «Виджеты» — «Моя погода»');
        return;
      }
      try {
        var p = plugin.pinWidget();
        Promise.resolve(p).then(function (res) {
          if (res && res.supported === false) W.toast('Удерживайте экран — «Виджеты» — «Моя погода»');
          else if (res && res.requested === false) W.toast('Откройте виджеты: удерживайте экран — «Моя погода»');
        }).catch(function () { W.toast('Удерживайте экран — «Виджеты» — «Моя погода»'); });
      } catch (e) {
        W.toast('Удерживайте экран — «Виджеты» — «Моя погода»');
      }
    });

    // Потянуть вниз — обновить.
    var startY = null, pulling = false;
    var pullEl = W.$('#pull');
    document.addEventListener('touchstart', function (e) {
      if (window.scrollY <= 0 && e.touches.length === 1) { startY = e.touches[0].clientY; pulling = false; }
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (startY == null || window.scrollY > 0) return;
      var dy = e.touches[0].clientY - startY;
      if (dy > 70) { pulling = true; if (pullEl) pullEl.classList.add('show'); }
    }, { passive: true });
    document.addEventListener('touchend', function () {
      if (pullEl) pullEl.classList.remove('show');
      if (pulling) load(true);
      startY = null; pulling = false;
    }, { passive: true });

    // Кнопка «Назад» в APK: сначала закрываем шторки и режим фото, потом по умолчанию.
    var appPlugin = W.capPlugin('App');
    if (appPlugin && appPlugin.addListener) {
      try {
        var lp = appPlugin.addListener('backButton', function () {
          if (anySheetOpen()) { closeAllSheets(); return; }
          if (document.body.classList.contains('photo-only')) {
            document.body.classList.remove('photo-only');
            return;
          }
          if (appPlugin.exitApp) appPlugin.exitApp();
        });
        if (lp && lp.catch) lp.catch(function () {});
      } catch (e) { /* веб-версия */ }
    }

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && lastLoadAt && Date.now() - lastLoadAt > 30 * 60000) load(false);
    });
  }

  function init() {
    W.paintIcons(document);
    fillSettingsForm();
    bindEvents();
    applyRotateTimer();
    renderDots();
    renderFavs();

    var city = W.city();
    var cached = W.cache[W.cacheKey(city)];
    if (cached) {
      try { applyBundle(city, cached, true); } catch (e) { console.error(e); }
    } else {
      W.$('#city').textContent = city.name;
    }
    load(false);

    if (!W.isNative() && 'serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
