// Фоновые фотографии с Wikimedia Commons: по погоде/сезону, рядом с городом, любимые и свои.
// Под каждой фотографией — автор и лицензия (пишутся в #credit).
(function () {
  'use strict';
  var W = window.W = window.W || {};
  var photos = W.photos = W.photos || {};

  var LS_LIKED = 'moya-pogoda-liked-v1';
  var LS_HIDDEN = 'moya-pogoda-hidden-v1';
  var LS_OWN = 'moya-pogoda-own-v1';

  photos.liked = W.lsGet(LS_LIKED, []);
  photos.hidden = W.lsGet(LS_HIDDEN, []);
  photos.own = W.lsGet(LS_OWN, []);
  photos.saveLiked = function () { W.lsSet(LS_LIKED, photos.liked); };
  photos.saveHidden = function () { W.lsSet(LS_HIDDEN, photos.hidden); };
  photos.saveOwn = function () { W.lsSet(LS_OWN, photos.own); };

  var pools = {}; // ключ пула -> массив фото и текущий индекс (в памяти на сессию)
  var shownUrls = [];

  function seasonWord(date) {
    var m = date.getMonth();
    if (m === 11 || m === 0 || m === 1) return 'winter';
    if (m >= 2 && m <= 4) return 'spring';
    if (m >= 5 && m <= 7) return 'summer';
    return 'autumn';
  }

  function queryFor(info, isDay, date) {
    var season = seasonWord(date || new Date());
    var code = info && info.icon;
    var base;
    switch (code) {
      case 'snow': base = 'snowfall'; break;
      case 'rain': case 'drizzle': base = 'rain weather'; break;
      case 'storm': base = 'thunderstorm'; break;
      case 'fog': base = 'fog landscape'; break;
      case 'sun': base = 'blue sky sunny landscape'; break;
      case 'moon': base = 'night sky stars landscape'; break;
      case 'cloud-sun': base = 'partly cloudy sky'; break;
      case 'cloud-moon': base = 'night clouds moon'; break;
      default: base = isDay ? 'clouds sky landscape' : 'night landscape';
    }
    return base + ' ' + season;
  }

  function commonsSearch(params) {
    var url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*' +
      '&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1600&generator=search&gsrnamespace=6&gsrlimit=24&' + params;
    return W.fetchJSON(url, 15000).then(function (j) {
      var pages = j && j.query && j.query.pages ? Object.values(j.query.pages) : [];
      var out = [];
      pages.forEach(function (page) {
        var ii = page.imageinfo && page.imageinfo[0];
        if (!ii || !ii.thumburl) return;
        var meta = ii.extmetadata || {};
        var artist = meta.Artist ? stripHtml(meta.Artist.value) : '';
        var license = meta.LicenseShortName ? meta.LicenseShortName.value : '';
        var licenseUrl = meta.LicenseUrl ? meta.LicenseUrl.value : '';
        out.push({
          url: ii.thumburl,
          pageUrl: ii.descriptionurl || '',
          title: page.title ? page.title.replace(/^File:/, '').replace(/\.[a-zA-Z0-9]+$/, '') : 'Фото',
          credit: artist,
          license: license,
          licenseUrl: licenseUrl,
        });
      });
      return out;
    });
  }

  function stripHtml(html) {
    var div = document.createElement('div');
    div.innerHTML = html || '';
    return (div.textContent || '').trim();
  }

  function fromPool(key, loader) {
    if (pools[key] && pools[key].items.length) return Promise.resolve(pools[key]);
    return loader().then(function (items) {
      var usable = items.filter(function (p) { return photos.hidden.indexOf(p.url) === -1; });
      pools[key] = { items: usable.length ? usable : items, idx: -1 };
      return pools[key];
    });
  }

  function nextFromPool(pool) {
    if (!pool.items.length) return null;
    for (var tries = 0; tries < pool.items.length; tries++) {
      pool.idx = (pool.idx + 1) % pool.items.length;
      var item = pool.items[pool.idx];
      if (shownUrls.indexOf(item.url) === -1 || tries === pool.items.length - 1) {
        shownUrls.push(item.url);
        if (shownUrls.length > 40) shownUrls.shift();
        return item;
      }
    }
    return pool.items[pool.idx];
  }

  // Основной вход: подобрать следующее фото по настройкам, городу и текущей погоде.
  photos.pick = function (city, forecast) {
    var mode = W.settings.photo;
    var current = forecast && forecast.current;
    var info = current ? W.codeInfo(current.weather_code, current.is_day) : null;

    if (mode === 'off') return Promise.resolve(null);

    if (mode === 'own') {
      if (!photos.own.length) return Promise.resolve(null);
      var own = photos.own[Math.floor(Math.random() * photos.own.length)];
      return Promise.resolve({ url: own.dataUrl, pageUrl: '', title: own.name || 'Моё фото', credit: '', license: '', licenseUrl: '' });
    }

    if (mode === 'liked') {
      var liked = photos.liked.filter(function (p) { return photos.hidden.indexOf(p.url) === -1; });
      if (liked.length) return Promise.resolve(liked[Math.floor(Math.random() * liked.length)]);
      // Любимых ещё нет — покажем обычные по погоде.
      mode = 'weather';
    }

    if (mode === 'city') {
      var key = 'geo:' + city.lat.toFixed(2) + ',' + city.lon.toFixed(2);
      return fromPool(key, function () {
        return commonsSearch('ggscoord=' + city.lat + '|' + city.lon + '&ggsradius=10000&ggslimit=24&gsrsearch=' + encodeURIComponent('landscape'));
      }).then(function (pool) { return nextFromPool(pool); }).catch(function () { return null; });
    }

    var q = queryFor(info, current ? current.is_day : 1, new Date());
    return fromPool('weather:' + q, function () {
      return commonsSearch('gsrsearch=' + encodeURIComponent(q + ' filetype:bitmap'));
    }).then(function (pool) { return nextFromPool(pool); }).catch(function () { return null; });
  };

  var layerToggle = false;
  photos.apply = function (photo) {
    var layers = W.$$('#bg .ph');
    var credit = W.$('#credit');
    var likeBtn = W.$('#like');
    var hideBtn = W.$('#hide');
    if (!photo || !photo.url) {
      layers.forEach(function (l) { l.classList.remove('on'); l.style.backgroundImage = ''; });
      if (credit) credit.innerHTML = '';
      if (likeBtn) likeBtn.hidden = true;
      if (hideBtn) hideBtn.hidden = true;
      return null;
    }
    layerToggle = !layerToggle;
    var active = layers[layerToggle ? 0 : 1];
    var other = layers[layerToggle ? 1 : 0];
    active.style.backgroundImage = 'url("' + photo.url.replace(/"/g, '%22') + '")';
    active.classList.add('on');
    if (other) other.classList.remove('on');

    if (credit) {
      var html = '';
      if (photo.pageUrl) html += '<a href="' + W.esc(photo.pageUrl) + '" target="_blank" rel="noopener">' + W.esc(photo.title) + '</a>';
      else html += W.esc(photo.title);
      if (photo.credit) html += ' · ' + W.esc(photo.credit);
      if (photo.license) {
        html += ' · ' +
          (photo.licenseUrl ? '<a href="' + W.esc(photo.licenseUrl) + '" target="_blank" rel="noopener">' + W.esc(photo.license) + '</a>' : W.esc(photo.license));
      }
      credit.innerHTML = html ? 'Фото: ' + html : '';
    }
    if (likeBtn) likeBtn.hidden = !photo.pageUrl;
    if (hideBtn) hideBtn.hidden = false;
    likeBtn && likeBtn.classList.toggle('liked', photos.liked.some(function (p) { return p.url === photo.url; }));
    // Виджет в стиле WeaWow показывает это же фото фоном: отдаём ему адрес и автора.
    try {
      var ws = W.capPlugin && W.capPlugin('WidgetStore');
      if (ws && ws.set && photo.url && photo.url.indexOf('data:') !== 0) {
        var pp = ws.set({ photoUrl: photo.url, photoCredit: photo.credit || '' });
        if (pp && pp.catch) pp.catch(function () {});
      }
    } catch (e) { /* веб-версия */ }
    return photo;
  };

  photos.current = null;
  photos.showNext = function (city, forecast) {
    return photos.pick(city, forecast).then(function (photo) {
      photos.current = photos.apply(photo);
      return photos.current;
    });
  };

  photos.toggleLike = function () {
    var cur = photos.current;
    if (!cur || !cur.url) return;
    var found = photos.liked.findIndex(function (p) { return p.url === cur.url; });
    if (found >= 0) {
      photos.liked.splice(found, 1);
      W.toast('Убрано из любимых');
    } else {
      photos.liked.push({ url: cur.url, pageUrl: cur.pageUrl, title: cur.title, credit: cur.credit, license: cur.license, licenseUrl: cur.licenseUrl });
      W.toast('Добавлено в любимые');
    }
    photos.saveLiked();
    var likeBtn = W.$('#like');
    if (likeBtn) likeBtn.classList.toggle('liked', found === -1);
  };

  photos.hideCurrent = function () {
    var cur = photos.current;
    if (!cur || !cur.url) return;
    if (photos.hidden.indexOf(cur.url) === -1) {
      photos.hidden.push(cur.url);
      photos.saveHidden();
    }
    // Чистим пулы, чтобы это фото не всплыло снова в этой сессии.
    Object.keys(pools).forEach(function (k) {
      pools[k].items = pools[k].items.filter(function (p) { return p.url !== cur.url; });
    });
    W.toast('Больше не показывать это фото');
  };

  // Свои фотографии: уменьшаем до 1600px и сохраняем как dataURL (может не влезть в localStorage — тогда честно говорим).
  photos.addOwnFiles = function (fileList) {
    var files = Array.prototype.slice.call(fileList || []).filter(function (f) { return f.type.indexOf('image/') === 0; });
    if (!files.length) return Promise.resolve(0);
    var jobs = files.map(function (file) {
      return new Promise(function (resolve) {
        var reader = new FileReader();
        reader.onload = function () {
          var img = new Image();
          img.onload = function () {
            var max = 1600;
            var scale = Math.min(1, max / Math.max(img.width, img.height));
            var canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve({ name: file.name, dataUrl: canvas.toDataURL('image/jpeg', 0.85) });
          };
          img.onerror = function () { resolve(null); };
          img.src = reader.result;
        };
        reader.onerror = function () { resolve(null); };
        reader.readAsDataURL(file);
      });
    });
    return Promise.all(jobs).then(function (items) {
      var ok = items.filter(Boolean);
      photos.own = photos.own.concat(ok);
      photos.saveOwn();
      return ok.length;
    });
  };
})();
