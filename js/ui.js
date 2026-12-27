// Отрисовка: hero, предупреждения, совет, график 48 часов, план занятий, дни, плитки показателей.
(function () {
  'use strict';
  var W = window.W = window.W || {};
  var ui = W.ui = W.ui || {};

  function el(id) { return W.$(id); }
  function show(section, html) {
    var s = el(section);
    if (!s) return;
    if (html) { s.innerHTML = html; s.hidden = false; }
    else { s.innerHTML = ''; s.hidden = true; }
  }
  function degrees(c) { return W.temp(c); }

  function nearestHourlyIndex(hourly, isoCurrent) {
    var t = hourly.time || [];
    var now = isoCurrent ? new Date(isoCurrent).getTime() : Date.now();
    var best = 0, bestDiff = Infinity;
    for (var i = 0; i < t.length; i++) {
      var diff = Math.abs(new Date(t[i]).getTime() - now);
      if (diff < bestDiff) { bestDiff = diff; best = i; }
    }
    return best;
  }

  function precipInfo(forecast) {
    var hourly = forecast.hourly || {};
    var times = hourly.time || [];
    var probs = hourly.precipitation_probability || [];
    var amounts = hourly.precipitation || [];
    var codes = hourly.weather_code || [];
    var isWet = function (i) {
      return (probs[i] != null && probs[i] >= 30) || (amounts[i] != null && amounts[i] > 0.05) || W.isPrecipCode(codes[i]);
    };
    var startIdx = nearestHourlyIndex(hourly, forecast.current && forecast.current.time);
    var wetNow = isWet(startIdx);
    var result = { wetNow: wetNow, startsAt: null, endsAt: null, maxProb: 0 };
    for (var i = startIdx; i < Math.min(times.length, startIdx + 48); i++) {
      if (probs[i] != null) result.maxProb = Math.max(result.maxProb, probs[i]);
      if (!wetNow && !result.startsAt && isWet(i) && i > startIdx) result.startsAt = times[i];
      if (wetNow && !result.endsAt && !isWet(i) && i > startIdx) result.endsAt = times[i];
      if (!wetNow && result.startsAt && !result.endsAt && !isWet(i)) result.endsAt = times[i];
    }
    return result;
  }

  function renderHero(city, forecast) {
    var cur = forecast.current || {};
    var info = W.codeInfo(cur.weather_code, cur.is_day);
    var daily = forecast.daily || {};
    var todayMax = daily.temperature_2m_max && daily.temperature_2m_max[0];
    var todayMin = daily.temperature_2m_min && daily.temperature_2m_min[0];
    var hero = el('#hero');
    hero.innerHTML =
      '<div class="hero-ico">' + W.weatherIconByName(info.icon, 84, info.label) + '</div>' +
      '<div class="big-temp">' + degrees(cur.temperature_2m) + '</div>' +
      '<div class="desc">' + W.esc(info.label) + '</div>' +
      '<div class="hi-lo">Днём ' + degrees(todayMax) + ' · ночью ' + degrees(todayMin) + '</div>' +
      '<div class="feels">Ощущается как ' + degrees(cur.apparent_temperature) + '</div>' +
      '<div class="updated" id="hero-updated"></div>';
  }

  function renderAlerts(forecast) {
    var html = '';
    var cur = forecast.current || {};
    var hourly = forecast.hourly || {};
    var pp = precipInfo(forecast);

    if (pp.wetNow && pp.endsAt) {
      html += warn('umbrella', 'Осадки сейчас', 'По прогнозу осадки закончатся примерно в ' + W.fmtTime(pp.endsAt) + '.');
    } else if (!pp.wetNow && pp.startsAt) {
      html += warn('umbrella', 'Осадки начнутся', 'Примерно в ' + W.fmtTime(pp.startsAt) + ' ' + W.fmtDay(pp.startsAt).toLowerCase() + ' (вероятность до ' + pp.maxProb + '%).');
      if (pp.endsAt) html += warn('clock', 'Потом прояснится', 'Осадки закончатся примерно в ' + W.fmtTime(pp.endsAt) + '.');
    }

    var startIdx = nearestHourlyIndex(hourly, cur.time);
    var gusts = hourly.wind_gusts_10m || [];
    var maxGust = 0;
    for (var i = startIdx; i < Math.min(gusts.length, startIdx + 48); i++) maxGust = Math.max(maxGust, gusts[i] || 0);
    if (maxGust >= 54) {
      html += warn('wind', 'Сильный ветер', 'Порывы до ' + W.wind(maxGust) + ' в ближайшие двое суток.');
    }
    if (cur.weather_code >= 95) {
      html += warn('storm', 'Гроза', 'Гроза сейчас. В помещении безопаснее, чем на улице.');
    }
    if (cur.temperature_2m != null && cur.temperature_2m >= 30) {
      html += warn('sun', 'Жара', 'Сейчас ' + degrees(cur.temperature_2m) + '. Пейте воду и избегайте солнца в полуденные часы.');
    }
    if (cur.temperature_2m != null && cur.temperature_2m <= -20) {
      html += warn('snow', 'Сильный мороз', 'Сейчас ' + degrees(cur.temperature_2m) + '. Одевайтесь теплее, на ветру сильно холоднее.');
    }
    show('#alerts', html ? '<h2>' + W.icon('alert') + 'Скоро и предупреждения</h2>' + html : '');
  }

  function warn(icon, title, text) {
    return '<div class="warn"><div><b>' + W.esc(title) + '</b><p>' + W.esc(text) + '</p></div></div>';
  }

  function clothingAdvice(forecast) {
    var cur = forecast.current || {};
    var t = cur.temperature_2m;
    if (t == null) return '';
    var items = [];
    if (t >= 25) items.push('лёгкая одежда и головной убор');
    else if (t >= 17) items.push('лёгкая куртка вечером не помешает');
    else if (t >= 10) items.push('куртка');
    else if (t >= 3) items.push('тёплая куртка');
    else if (t >= -8) items.push('зимняя куртка, шапка и перчатки');
    else items.push('тёплая зимняя одежда, шапка, перчатки и шарф');

    var pp = precipInfo(forecast);
    if (pp.wetNow || pp.startsAt) items.push('возьмите зонт');
    if ((cur.wind_gusts_10m || 0) >= 40) items.push('на ветру будет заметно холоднее');
    if ((cur.weather_code || 0) >= 71 && (cur.weather_code || 0) <= 86) items.push('осторожно на скользких дорогах');

    var hourly = forecast.hourly || {};
    var idx = nearestHourlyIndex(hourly, cur.time);
    var uv = hourly.uv_index && hourly.uv_index[idx];
    if (uv != null && uv >= 6) items.push('не забудьте солнцезащитный крем');

    return '<h2>' + W.icon('shirt') + 'Что надеть</h2><p style="margin:0;color:var(--muted);line-height:1.55">Сейчас ' +
      W.esc(W.codeInfo(cur.weather_code, cur.is_day).label.toLowerCase()) + ', ' + degrees(t) + '. ' +
      W.esc(items.join('; ').replace(/^./, function (c) { return c.toUpperCase(); })) + '.</p>';
  }

  function chartSvg(forecast) {
    var hourly = forecast.hourly || {};
    var times = hourly.time || [];
    var temps = hourly.temperature_2m || [];
    var probs = hourly.precipitation_probability || [];
    var start = nearestHourlyIndex(hourly, forecast.current && forecast.current.time);
    var count = Math.min(48, times.length - start);
    if (count < 2) return '';
    var Wd = 640, Hd = 170, padL = 8, padR = 8, padT = 26, padB = 22;
    var slice = temps.slice(start, start + count);
    var min = Math.min.apply(null, slice), max = Math.max.apply(null, slice);
    if (max - min < 4) { max += 2; min -= 2; }
    function x(i) { return padL + (Wd - padL - padR) * i / (count - 1); }
    function y(v) { return padT + (Hd - padT - padB) * (1 - (v - min) / (max - min)); }
    var line = '', area = '', labels = '', dots = '';
    for (var i = 0; i < count; i++) {
      line += (i === 0 ? 'M' : 'L') + x(i).toFixed(1) + ' ' + y(slice[i]).toFixed(1) + ' ';
      if (i % 6 === 0) {
        labels += '<text x="' + x(i).toFixed(1) + '" y="' + (Hd - 6) + '" fill="#a9bce0" font-size="12" text-anchor="middle">' +
          W.fmtTime(times[start + i]) + '</text>';
        labels += '<text x="' + x(i).toFixed(1) + '" y="' + (y(slice[i]) - 8).toFixed(1) + '" fill="#f2f6ff" font-size="13" font-weight="600" text-anchor="middle">' +
          W.esc(W.tempPlain(slice[i])) + '°</text>';
        dots += '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(slice[i]).toFixed(1) + '" r="3" fill="#ffd98a"/>';
      }
    }
    area = line + 'L' + x(count - 1).toFixed(1) + ' ' + (Hd - padB) + ' L' + x(0).toFixed(1) + ' ' + (Hd - padB) + ' Z';
    var precip = '';
    for (var j = 0; j < count; j += 6) {
      var p = probs[start + j];
      if (p != null && p >= 20) precip += '<text x="' + x(j).toFixed(1) + '" y="' + (Hd - padB - 4) + '" fill="#8ecbff" font-size="11" text-anchor="middle">' + p + '%</text>';
    }
    return '<svg class="hourly-chart" viewBox="0 0 ' + Wd + ' ' + Hd + '" role="img" aria-label="Температура по часам">' +
      '<path d="' + area + '" fill="url(#gArea)"/>' +
      '<path d="' + line + '" fill="none" stroke="#ffd98a" stroke-width="2.5" stroke-linejoin="round"/>' +
      dots + labels + precip + '</svg>';
  }

  function hourlyStrip(forecast) {
    var hourly = forecast.hourly || {};
    var times = hourly.time || [];
    var start = nearestHourlyIndex(hourly, forecast.current && forecast.current.time);
    var items = '';
    for (var i = start; i < Math.min(times.length, start + 48); i++) {
      var info = W.codeInfo(hourly.weather_code[i], hourly.is_day[i]);
      items += '<div class="hour-item" title="' + W.esc(info.label) + '">' + W.fmtTime(times[i]) +
        W.weatherIconByName(info.icon, 34, info.label) +
        '<b>' + degrees(hourly.temperature_2m[i]) + '</b>' +
        (hourly.precipitation_probability && hourly.precipitation_probability[i] >= 20
          ? hourly.precipitation_probability[i] + '%' : '') + '</div>';
    }
    return items ? '<div class="hourly-scroll"><div class="hourly-row">' + items + '</div></div>' : '';
  }

  function renderHourly(forecast) {
    var chart = chartSvg(forecast);
    var strip = hourlyStrip(forecast);
    show('#hourly', chart || strip ? '<h2>' + W.icon('chart') + 'Ближайшие 48 часов</h2>' + chart + strip : '');
  }

  function minutesOfDay(s) {
    var m = String(s || '').match(/^(\d{1,2}):(\d{2})/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
  }

  function renderPlan(forecast) {
    var s = W.settings;
    if (!s.days || !s.days.length) { show('#plan', ''); return; }
    var hourly = forecast.hourly || {};
    var times = hourly.time || [];
    var fromMin = minutesOfDay(s.from), toMin = minutesOfDay(s.to);
    var byDay = {};
    var order = [];
    for (var i = 0; i < times.length; i++) {
      var d = new Date(times[i]);
      if (s.days.indexOf(d.getDay()) === -1) continue;
      var mins = d.getHours() * 60 + d.getMinutes();
      var inWindow = toMin >= fromMin ? (mins >= fromMin && mins < toMin) : (mins >= fromMin || mins < toMin);
      if (!inWindow) continue;
      var key = d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
      if (!byDay[key]) { byDay[key] = { date: d, temps: [], probs: [], codes: [] }; order.push(key); }
      if (hourly.temperature_2m[i] != null) byDay[key].temps.push(hourly.temperature_2m[i]);
      if (hourly.precipitation_probability[i] != null) byDay[key].probs.push(hourly.precipitation_probability[i]);
      byDay[key].codes.push(hourly.weather_code[i]);
    }
    var rows = '';
    var shown = 0;
    order.slice(0, 7).forEach(function (key) {
      if (shown >= 5) return;
      var day = byDay[key];
      if (!day.temps.length) return;
      shown++;
      var avg = day.temps.reduce(function (a, b) { return a + b; }, 0) / day.temps.length;
      var maxProb = day.probs.length ? Math.max.apply(null, day.probs) : null;
      var midCode = day.codes[Math.floor(day.codes.length / 2)];
      var info = W.codeInfo(midCode, 1);
      rows += '<div class="daily-row"><div>' + W.esc(W.WEEKDAYS_SHORT[day.date.getDay()]) + '<small>' + day.date.getDate() + ' ' + W.esc(W.MONTHS[day.date.getMonth()]) + '</small></div>' +
        W.weatherIconByName(info.icon, 34, info.label) +
        '<div>' + W.esc(info.label) + (maxProb != null && maxProb >= 20 ? '<small>осадки до ' + maxProb + '%</small>' : '') + '</div>' +
        '<b>' + degrees(avg) + '</b></div>';
    });
    show('#plan', rows ? '<h2>' + W.icon('calendar') + 'Мои занятия и прогулки</h2>' +
      '<p style="margin:0 0 6px;color:var(--muted);font-size:13px">В выбранные дни с ' + W.esc(s.from) + ' до ' + W.esc(s.to) + ':</p>' + rows : '');
  }

  function renderDaily(forecast) {
    var daily = forecast.daily || {};
    var times = daily.time || [];
    if (!times.length) { show('#daily', ''); return; }
    var allMin = Math.min.apply(null, (daily.temperature_2m_min || []).filter(function (v) { return v != null; }));
    var allMax = Math.max.apply(null, (daily.temperature_2m_max || []).filter(function (v) { return v != null; }));
    var span = Math.max(1, allMax - allMin);
    var rows = '';
    for (var i = 0; i < times.length; i++) {
      var info = W.codeInfo(daily.weather_code[i], 1);
      var lo = daily.temperature_2m_min[i], hi = daily.temperature_2m_max[i];
      var left = lo != null ? (lo - allMin) / span * 100 : 0;
      var width = lo != null && hi != null ? Math.max(4, (hi - lo) / span * 100) : 0;
      rows += '<div class="daily-row"><div>' + (i === 0 ? 'Сегодня' : W.fmtDay(times[i]).split(',')[0]) +
        '<small>' + W.fmtDay(times[i]).split(', ')[1] + '</small></div>' +
        W.weatherIconByName(info.icon, 34, info.label) +
        '<div>' + W.esc(info.label) +
        (daily.precipitation_probability_max && daily.precipitation_probability_max[i] >= 20
          ? '<small>осадки до ' + daily.precipitation_probability_max[i] + '%</small>' : '') +
        '<div class="rng-bar"><div class="rng-fill" style="left:' + left.toFixed(1) + '%;width:' + width.toFixed(1) + '%"></div></div></div>' +
        '<div class="range">' + degrees(lo) + ' … ' + degrees(hi) + '</div></div>';
    }
    show('#daily', '<h2>' + W.icon('calendar') + 'По дням</h2>' + rows);
  }

  function aqiLabel(aqi) {
    if (aqi == null) return null;
    if (aqi <= 50) return 'хороший';
    if (aqi <= 100) return 'средний';
    if (aqi <= 150) return 'плохой для чувствительных';
    if (aqi <= 200) return 'плохой';
    if (aqi <= 300) return 'очень плохой';
    return 'опасный';
  }

  function pollenNow(air) {
    if (!air || !air.hourly) return null;
    var names = [
      ['alder_pollen', 'ольха'], ['birch_pollen', 'берёза'], ['grass_pollen', 'злаки'],
      ['mugwort_pollen', 'полынь'], ['olive_pollen', 'маслина'], ['ragweed_pollen', 'амброзия'],
    ];
    var nowHour = new Date();
    var target = nowHour.getFullYear() + '-' + W.pad2(nowHour.getMonth() + 1) + '-' + W.pad2(nowHour.getDate()) + 'T' + W.pad2(nowHour.getHours()) + ':00';
    var idx = (air.hourly.time || []).indexOf(target);
    var best = null;
    names.forEach(function (pair) {
      var arr = air.hourly[pair[0]];
      if (!arr) return;
      var v = idx >= 0 ? arr[idx] : null;
      if (v != null && (!best || v > best.value)) best = { value: v, name: pair[1] };
    });
    return best;
  }

  function kpLabel(kp) {
    if (kp == null) return '';
    if (kp < 2) return 'спокойно';
    if (kp < 4) return 'слабая активность';
    if (kp < 5) return 'умеренная буря';
    if (kp < 7) return 'геомагнитная буря';
    return 'сильная буря';
  }

  function renderTiles(city, bundle) {
    var forecast = bundle.forecast;
    var cur = forecast.current || {};
    var hourly = forecast.hourly || {};
    var daily = forecast.daily || {};
    var idx = nearestHourlyIndex(hourly, cur.time);
    var visibility = hourly.visibility && hourly.visibility[idx];
    var uvNow = hourly.uv_index && hourly.uv_index[idx];
    var moon = W.moon(new Date());
    var air = bundle.air;
    var aqi = air && air.current ? (air.current.us_aqi != null ? air.current.us_aqi : air.current.european_aqi) : null;
    var pollen = pollenNow(air);
    var kp = bundle.kp ? bundle.kp.kp : null;

    var tiles = [
      { icon: 'wind', label: 'Ветер', value: W.wind(cur.wind_speed_10m), sub: cur.wind_direction_10m != null ? W.compass(cur.wind_direction_10m) : '' },
      { icon: 'gauge', label: 'Давление', value: W.pressure(cur.pressure_msl || cur.surface_pressure), sub: '' },
      { icon: 'drop', label: 'Влажность', value: cur.relative_humidity_2m != null ? cur.relative_humidity_2m + '%' : '--', sub: '' },
      { icon: 'thermo', label: 'Ощущается', value: degrees(cur.apparent_temperature), sub: '' },
      { icon: 'cloud', label: 'Облачность', value: cur.cloud_cover != null ? cur.cloud_cover + '%' : '--', sub: '' },
      { icon: 'eye', label: 'Видимость', value: visibility != null ? (visibility >= 1000 ? Math.round(visibility / 1000 * 10) / 10 + ' км' : Math.round(visibility) + ' м') : '--', sub: visibility != null && visibility < 1000 ? 'туман или дымка' : '' },
      { icon: 'sun', label: 'УФ', value: uvNow != null ? Math.round(uvNow * 10) / 10 + '' : '--', sub: uvNow == null ? '' : (uvNow < 3 ? 'низкий' : uvNow < 6 ? 'средний' : uvNow < 8 ? 'высокий' : 'очень высокий') },
      { icon: 'clock', label: 'Солнце', value: (daily.sunrise && W.fmtTime(daily.sunrise[0])) + ' · ' + (daily.sunset && W.fmtTime(daily.sunset[0])), sub: 'восход · закат' },
      { icon: 'moon', label: 'Луна', value: moon.illum + '%', sub: moon.name },
      { icon: 'leaf', label: 'Пыльца', value: pollen ? Math.round(pollen.value) + ' /м³' : '--', sub: pollen ? pollen.name : 'нет данных' },
      { icon: 'magnet', label: 'Магнитные бури', value: kp != null ? 'Kp ' + Math.round(kp * 10) / 10 + '' : '--', sub: kpLabel(kp) },
      { icon: 'chart', label: 'Воздух', value: aqi != null ? 'AQI ' + Math.round(aqi) : '--', sub: aqiLabel(aqi) || 'нет данных' },
    ];

    el('#tiles').innerHTML = tiles.map(function (t) {
      return '<div class="tile"><div class="t-head">' + W.icon(t.icon) + W.esc(t.label) + '</div>' +
        '<div class="t-val">' + W.esc(t.value) + '</div>' +
        (t.sub ? '<div class="t-sub">' + W.esc(t.sub) + '</div>' : '') + '</div>';
    }).join('');
  }

  ui.renderAll = function (city, bundle) {
    var forecast = bundle.forecast;
    renderHero(city, forecast);
    renderAlerts(forecast);
    show('#advice', clothingAdvice(forecast) ? '<div>' + clothingAdvice(forecast) + '</div>' : '');
    renderHourly(forecast);
    renderPlan(forecast);
    renderDaily(forecast);
    renderTiles(city, bundle);
  };

  ui.pollenNow = pollenNow;
  ui.precipInfo = precipInfo;
})();
