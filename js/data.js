// Загрузка данных: прогноз и воздух (Open-Meteo), магнитные бури (NOAA SWPC), поиск городов, обратная геокодировка.
(function () {
  'use strict';
  var W = window.W = window.W || {};
  W.data = W.data || {};

  function fetchJSON(url, timeoutMs) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 15000);
    return fetch(url, { signal: ctrl.signal }).then(function (resp) {
      clearTimeout(timer);
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      return resp.json();
    }).catch(function (e) {
      clearTimeout(timer);
      throw e;
    });
  }
  W.fetchJSON = fetchJSON;

  W.data.loadWeather = function (city) {
    var q = 'latitude=' + city.lat + '&longitude=' + city.lon;
    var forecastUrl = 'https://api.open-meteo.com/v1/forecast?' + q +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m' +
      '&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,relative_humidity_2m,cloud_cover,visibility,uv_index,is_day' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max,precipitation_sum,wind_speed_10m_max' +
      '&timezone=auto&forecast_days=16';
    var airUrl = 'https://air-quality-api.open-meteo.com/v1/air-quality?' + q +
      '&current=us_aqi,european_aqi,pm2_5,pm10,ozone' +
      '&hourly=alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen' +
      '&timezone=auto&forecast_days=1';

    var forecastP = fetchJSON(forecastUrl, 20000);
    // Воздух и Kp не критичны: их недоступность не должна ронять прогноз.
    var airP = fetchJSON(airUrl, 12000).catch(function () { return null; });
    var kpP = loadKp().catch(function () { return null; });

    return Promise.all([forecastP, airP, kpP]).then(function (r) {
      return { forecast: r[0], air: r[1], kp: r[2], fetchedAt: Date.now() };
    });
  };

  function loadKp() {
    return fetchJSON('https://services.swpc.noaa.gov/json/planetary_k_index_1m.json', 10000).then(function (arr) {
      if (!arr || !arr.length) return null;
      var last = arr[arr.length - 1];
      var kp = parseFloat(last.kp);
      return isNaN(kp) ? null : { kp: kp, time: last.time_tag || null };
    });
  }

  W.data.searchCities = function (query) {
    var url = 'https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(query) +
      '&count=8&language=ru&format=json';
    return fetchJSON(url, 10000).then(function (j) {
      return (j.results || []).map(function (r) {
        return {
          name: r.name, country: r.country || '', admin1: r.admin1 || '',
          lat: r.latitude, lon: r.longitude,
        };
      });
    });
  };

  // Название места по координатам — только по кнопке «Где я» (см. README).
  W.data.reverseCity = function (lat, lon) {
    var url = 'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat +
      '&longitude=' + lon + '&localityLanguage=ru';
    return fetchJSON(url, 10000).then(function (j) {
      var name = j.city || j.locality || j.principalSubdivision || 'Моё место';
      return { name: name, country: j.countryName || '', lat: lat, lon: lon };
    });
  };
})();
