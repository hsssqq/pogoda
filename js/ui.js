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

  // --- Почасовой прогноз в стиле WeaWow -------------------------------------------
  // Одна горизонтальная лента: колонки часов (время, дата, картинка, температура,
  // осадки %, ветер со стрелкой) и график под ними едут синхронно при прокрутке.
  // Метрику графика переключают кнопки (температура/осадки/ветер/влажность),
  // а клик по колонке открывает подробный разбор часа под графиком.
  var COLW = 64, HCOUNT = 48;
  var METRICS = [
    { id: 'temp', label: 'Температура', color: '#ffd98a' },
    { id: 'precip', label: 'Осадки', color: '#64b5ff' },
    { id: 'wind', label: 'Ветер', color: '#5ad1c8' },
    { id: 'hum', label: 'Влажность', color: '#c39bff' },
  ];

  function metricSeries(hourly, start, count, metric) {
    var vals = [], fmt = null, unit = '';
    var arr = (hourly && hourly[metric === 'temp' ? 'temperature_2m'
      : metric === 'precip' ? 'precipitation_probability'
      : metric === 'wind' ? 'wind_speed_10m' : 'relative_humidity_2m']) || [];
    for (var i = 0; i < count; i++) {
      var v = arr[start + i];
      if (metric === 'wind' && v != null) v = W.settings.wind === 'kmh' ? v : v / 3.6;
      vals.push(v == null ? null : Math.round(v * 10) / 10);
    }
    if (metric === 'temp') fmt = function (v) { return W.esc(W.tempPlain(v)) + '°'; };
    else if (metric === 'precip') fmt = function (v) { return Math.round(v) + '%'; };
    else if (metric === 'wind') { fmt = function (v) { return String(Math.round(v)); }; unit = W.settings.wind === 'kmh' ? 'км/ч' : 'м/с'; }
    else fmt = function (v) { return Math.round(v) + '%'; };
    var any = vals.some(function (v) { return v != null; });
    return any ? { vals: vals, fmt: fmt, unit: unit } : null;
  }

  function hourlyChartSvg(hourly, start, count, metric) {
    var series = metricSeries(hourly, start, count, metric);
    if (!series) return '<div class="hour-empty">Нет данных этого показателя на ближайшие часы</div>';
    var meta = METRICS.filter(function (m) { return m.id === metric; })[0] || METRICS[0];
    var Wd = COLW * count, Hd = 132, padT = 24, padB = 8;
    var clean = series.vals.filter(function (v) { return v != null; });
    var min = Math.min.apply(null, clean), max = Math.max.apply(null, clean);
    if (metric === 'precip' || metric === 'hum') { min = 0; max = Math.max(max, 10); }
    if (max - min < 4) { max += 2; min -= 2; }
    function x(i) { return i * COLW + COLW / 2; }
    function y(v) { return padT + (Hd - padT - padB) * (1 - (v - min) / (max - min)); }
    var out = '';
    if (min < 0 && max > 0) {
      out += '<line x1="0" y1="' + y(0).toFixed(1) + '" x2="' + Wd + '" y2="' + y(0).toFixed(1) +
        '" stroke="#8fa3c8" stroke-width="1" stroke-dasharray="4 4" opacity=".6"/>';
    }
    if (metric === 'precip') {
      for (var i = 0; i < count; i++) {
        var v = series.vals[i];
        if (v == null || v <= 0) continue;
        var bh = Math.max(2, (Hd - padB) - y(v));
        out += '<rect x="' + (x(i) - 13) + '" y="' + ((Hd - padB) - bh).toFixed(1) +
          '" width="26" height="' + bh.toFixed(1) + '" rx="4" fill="#64b5ff" opacity=".8"/>';
        if (i % 3 === 0) out += '<text x="' + x(i) + '" y="' + (((Hd - padB) - bh) - 6).toFixed(1) +
          '" fill="#bfe1ff" font-size="11" text-anchor="middle">' + series.fmt(v) + '</text>';
      }
    } else {
      var line = '', started = false;
      for (var j = 0; j < count; j++) {
        var val = series.vals[j];
        if (val == null) { started = false; continue; }
        line += (started ? 'L' : 'M') + x(j).toFixed(1) + ' ' + y(val).toFixed(1) + ' ';
        started = true;
      }
      var fill = metric === 'temp' ? 'url(#gArea)' : meta.color;
      var extra = metric === 'temp' ? '' : ' fill-opacity=".16"';
      out += '<path d="' + line + 'L' + x(count - 1) + ' ' + (Hd - padB) + ' L' + x(0) + ' ' + (Hd - padB) + ' Z" fill="' + fill + '"' + extra + '/>';
      out += '<path d="' + line + '" fill="none" stroke="' + meta.color + '" stroke-width="2.5" stroke-linejoin="round"/>';
      for (var k = 0; k < count; k += 3) {
        var lv = series.vals[k];
        if (lv == null) continue;
        out += '<circle cx="' + x(k) + '" cy="' + y(lv).toFixed(1) + '" r="3" fill="' + meta.color + '"/>';
        out += '<text x="' + x(k) + '" y="' + (y(lv) - 8).toFixed(1) + '" fill="#f2f6ff" font-size="12" font-weight="600" text-anchor="middle">' + series.fmt(lv) + '</text>';
      }
    }
    if (series.unit) {
      out += '<text x="' + (Wd - 6) + '" y="14" fill="#8fa3c8" font-size="11" text-anchor="end">' + W.esc(series.unit) + '</text>';
    }
    return '<svg class="hourly-chart" viewBox="0 0 ' + Wd + ' ' + Hd + '" preserveAspectRatio="none" role="img" aria-label="График по часам">' + out + '</svg>';
  }

  function hourColumns(hourly, start, count) {
    var times = hourly.time || [];
    var cols = '';
    for (var i = 0; i < count; i++) {
      var idx = start + i;
      var d = new Date(times[idx]);
      var info = W.codeInfo(hourly.weather_code && hourly.weather_code[idx], hourly.is_day && hourly.is_day[idx]);
      var prob = hourly.precipitation_probability && hourly.precipitation_probability[idx];
      var wspd = hourly.wind_speed_10m && hourly.wind_speed_10m[idx];
      var wdir = hourly.wind_direction_10m && hourly.wind_direction_10m[idx];
      var dateLbl = (i === 0 || d.getHours() === 0)
        ? W.WEEKDAYS_SHORT[d.getDay()] + ' ' + d.getDate() + ' ' + W.MONTHS[d.getMonth()] : '';
      var windTxt = wspd != null
        ? (W.settings.wind === 'kmh' ? Math.round(wspd) : Math.round(wspd / 3.6)) : null;
      var arrow = (windTxt != null && wdir != null)
        ? '<span class="warrow" style="transform:rotate(' + (Math.round(wdir) + 180) % 360 + 'deg)">↑</span>' : '';
      var aria = W.fmtTime(times[idx]) + ', ' + info.label + ', ' + degrees(hourly.temperature_2m && hourly.temperature_2m[idx]);
      cols += '<div class="hcol' + (idx === ui.selHour ? ' sel' : '') + '" data-hour="' + idx + '" role="button" tabindex="0" aria-label="' + W.esc(aria) + '" title="' + W.esc(info.label) + '">' +
        '<div class="hdate">' + W.esc(dateLbl) + '</div>' +
        '<div class="htime">' + W.fmtTime(times[idx]) + '</div>' +
        W.weatherIconByName(info.icon, 36, info.label) +
        '<b>' + degrees(hourly.temperature_2m && hourly.temperature_2m[idx]) + '</b>' +
        '<div class="hprecip">' + (prob != null && prob >= 10 ? prob + '%' : '&nbsp;') + '</div>' +
        '<div class="hwind">' + (windTxt != null ? arrow + windTxt : '&nbsp;') + '</div>' +
        '</div>';
    }
    return '<div class="hour-cols">' + cols + '</div>';
  }

  function hourDetailRow(label, value) {
    if (value == null || value === '') return '';
    return '<div class="hd-item"><span>' + W.esc(label) + '</span><b>' + W.esc(String(value)) + '</b></div>';
  }

  function hourDetailHtml(forecast, idx) {
    var hourly = forecast.hourly || {};
    var times = hourly.time || [];
    if (!times[idx]) return '';
    var at = function (name) { return hourly[name] && hourly[name][idx]; };
    var info = W.codeInfo(at('weather_code'), at('is_day'));
    var prob = at('precipitation_probability');
    var amt = at('precipitation');
    var vis = at('visibility');
    var html = '<div class="hd-head">' + W.weatherIconByName(info.icon, 40, info.label) +
      '<div><b>' + W.esc(W.fmtDay(times[idx])) + ' · ' + W.fmtTime(times[idx]) + '</b>' +
      '<span>' + W.esc(info.label) + ', ' + degrees(at('temperature_2m')) + '</span></div></div>' +
      '<div class="hd-grid">' +
      hourDetailRow('Осадки', prob != null ? prob + '%' + (amt != null ? ' · ' + (Math.round(amt * 10) / 10) + ' мм' : '') : null) +
      hourDetailRow('Ветер', at('wind_speed_10m') != null
        ? W.wind(at('wind_speed_10m')) + (at('wind_direction_10m') != null ? ', ' + W.compass(at('wind_direction_10m')) : '') : null) +
      hourDetailRow('Порывы', at('wind_gusts_10m') != null ? W.wind(at('wind_gusts_10m')) : null) +
      hourDetailRow('Влажность', at('relative_humidity_2m') != null ? at('relative_humidity_2m') + '%' : null) +
      hourDetailRow('Облачность', at('cloud_cover') != null ? at('cloud_cover') + '%' : null) +
      hourDetailRow('УФ-индекс', at('uv_index') != null ? String(Math.round(at('uv_index') * 10) / 10) : null) +
      hourDetailRow('Видимость', vis != null ? (vis >= 1000 ? (Math.round(vis / 100) / 10) + ' км' : Math.round(vis) + ' м') : null) +
      '</div><p class="hd-hint">Нажмите на другой час выше — здесь появятся его подробности.</p>';
    return '<div class="hour-detail">' + html + '</div>';
  }

  function renderHourly(forecast) {
    var hourly = forecast.hourly || {};
    var times = hourly.time || [];
    if (!times.length) { show('#hourly', ''); return; }
    ui._forecast = forecast;
    if (!ui.metric) ui.metric = 'temp';
    var start = nearestHourlyIndex(hourly, forecast.current && forecast.current.time);
    var count = Math.min(HCOUNT, times.length - start);
    if (count < 2) { show('#hourly', ''); return; }
    if (ui.selHour == null || ui.selHour < start || ui.selHour >= start + count) ui.selHour = start;
    var section = el('#hourly');
    var prevScroll = section ? (section.querySelector('.hour-scroll') || {}).scrollLeft || 0 : 0;
    var chips = METRICS.map(function (m) {
      return '<button type="button" class="chip" data-metric="' + m.id + '" aria-pressed="' +
        (ui.metric === m.id ? 'true' : 'false') + '">' + m.label + '</button>';
    }).join('');
    var html = '<h2>' + W.icon('chart') + 'Почасовой прогноз</h2>' +
      '<div class="hour-chips" role="group" aria-label="Показатель графика">' + chips + '</div>' +
      '<div class="hour-scroll"><div class="hour-wide" style="width:' + (COLW * count) + 'px">' +
      hourColumns(hourly, start, count) +
      hourlyChartSvg(hourly, start, count, ui.metric) +
      '</div></div>' +
      hourDetailHtml(forecast, ui.selHour);
    show('#hourly', html);
    if (!section) return;
    var scroller = section.querySelector('.hour-scroll');
    if (scroller && prevScroll) scroller.scrollLeft = prevScroll;
    section.querySelectorAll('[data-metric]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.metric = btn.getAttribute('data-metric');
        renderHourly(forecast);
      });
    });
    section.querySelectorAll('[data-hour]').forEach(function (col) {
      col.addEventListener('click', function () {
        ui.selHour = Number(col.getAttribute('data-hour'));
        section.querySelectorAll('.hcol').forEach(function (c) {
          c.classList.toggle('sel', Number(c.getAttribute('data-hour')) === ui.selHour);
        });
        var det = section.querySelector('.hour-detail');
        if (det) det.outerHTML = hourDetailHtml(forecast, ui.selHour);
      });
    });
    section.addEventListener('keydown', function (e) {
      var col = e.target && e.target.closest ? e.target.closest('[data-hour]') : null;
      if (col && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); col.click(); }
    });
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
