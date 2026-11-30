/*
 * TPCH News & Updates
 * Reads approved updates from the published "Website" tab of the
 * "TPCH News & Updates" Google Sheet and shows them as cards.
 *
 *   <div class="news-grid" data-news="3"></div>    -> the 3 newest (homepage strip)
 *   <div class="news-grid" data-news="all"></div>  -> every update (news.html)
 *
 * Photo column: one file name, or several separated by commas
 * (e.g. "bijoya-1.jpg, bijoya-2.jpg"). Files live in images/news/.
 * The first photo is the cover. On the News page, the rest show as
 * small thumbnails; any photo opens a full-size viewer.
 *
 * Updates are added through the Google Form and approved by email.
 * Nothing in this file needs changing to add an update.
 */
(function () {
  var FEED_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTg4TUz4uAsegyNEcT5OXN2PnKr1RS8qnUK3XzwhgGn25nTiWbsNYa_wfK2fOHqnyqvgajOCSMaZ3WS/pub?gid=1881872393&single=true&output=csv';
  var PHOTO_FOLDER = 'images/news/';
  var CACHE_KEY = 'tpch-news-cache-v2';
  var MAX_THUMBS = 4;
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
                'August', 'September', 'October', 'November', 'December'];

  var targets = document.querySelectorAll('[data-news]');
  if (!targets.length) return;

  var cached = readCache();
  if (cached) renderAll(cached);

  fetch(FEED_URL, { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
    .then(function (text) {
      var items = toItems(parseCsv(text));
      writeCache(items);
      renderAll(items);
    })
    .catch(function () {
      if (!cached) renderAll(null);
    });

  // ---------- rendering ----------

  function renderAll(items) {
    for (var i = 0; i < targets.length; i++) render(targets[i], items);
  }

  function render(box, items) {
    var limit = box.getAttribute('data-news');
    var full = limit === 'all';
    var max = full ? Infinity : (parseInt(limit, 10) || 3);
    box.textContent = '';

    if (!items) { box.appendChild(message('Updates could not be loaded just now. Please try again later.')); return; }
    if (!items.length) { box.appendChild(message('No updates yet. Check back soon.')); return; }

    var shown = items.slice(0, max);
    // In a row where some cards have a photo, give text-only cards a matching band.
    var anyPhoto = shown.some(function (it) { return it.photos.length > 0; });
    shown.forEach(function (item) { box.appendChild(card(item, full, anyPhoto && !full)); });
  }

  function card(item, full, band) {
    var el = document.createElement('article');
    el.className = 'news-card';

    if (item.photos.length) {
      el.appendChild(full ? photoButton(item, 0, 'news-photo-btn', 'news-photo')
                          : photoImg(item.photos[0], item.title, 'news-photo'));
    } else if (band) {
      var b = document.createElement('div');
      b.className = 'news-band';
      b.textContent = item.category || 'TPCH';
      b.setAttribute('aria-hidden', 'true');
      el.appendChild(b);
    }

    var body = document.createElement('div');
    body.className = 'news-body';

    var meta = document.createElement('div');
    meta.className = 'news-meta';
    if (item.category) {
      var tag = document.createElement('span');
      tag.className = 'news-tag';
      tag.textContent = item.category;
      meta.appendChild(tag);
    }
    var time = document.createElement('time');
    time.dateTime = item.date;
    time.textContent = niceDate(item.date);
    meta.appendChild(time);
    body.appendChild(meta);

    var h3 = document.createElement('h3');
    h3.textContent = item.title;
    body.appendChild(h3);

    if (item.text) {
      var p = document.createElement('p');
      p.textContent = item.text;
      body.appendChild(p);
    }

    if (full && item.photos.length > 1) {
      var row = document.createElement('div');
      row.className = 'news-thumbs';
      var extra = item.photos.length - 1;
      var showN = Math.min(extra, MAX_THUMBS);
      for (var i = 1; i <= showN; i++) {
        var t = photoButton(item, i, 'news-thumb', '');
        if (i === showN && extra > MAX_THUMBS) {
          var more = document.createElement('span');
          more.className = 'news-more';
          more.textContent = '+' + (extra - MAX_THUMBS);
          t.appendChild(more);
          t.setAttribute('aria-label', 'Open photo ' + (i + 1) + ' of ' + item.photos.length + ' (' + (extra - MAX_THUMBS) + ' more)');
        }
        row.appendChild(t);
      }
      body.appendChild(row);
    } else if (!full && item.photos.length > 1) {
      var count = document.createElement('a');
      count.className = 'news-photo-count';
      count.href = 'news.html';
      count.textContent = item.photos.length + ' photos →';
      body.appendChild(count);
    }

    el.appendChild(body);
    return el;
  }

  function photoImg(name, alt, cls) {
    var img = document.createElement('img');
    if (cls) img.className = cls;
    img.src = PHOTO_FOLDER + name;
    img.alt = alt;
    img.loading = 'lazy';
    img.onerror = function () { img.style.visibility = 'hidden'; };
    return img;
  }

  function photoButton(item, index, cls, imgCls) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = cls;
    btn.setAttribute('aria-label', 'Open photo ' + (index + 1) + ' of ' + item.photos.length + ': ' + item.title);
    btn.appendChild(photoImg(item.photos[index], index === 0 ? item.title : '', imgCls));
    btn.addEventListener('click', function () { openViewer(item, index, btn); });
    return btn;
  }

  function message(text) {
    var p = document.createElement('p');
    p.className = 'news-empty';
    p.textContent = text;
    return p;
  }

  // ---------- full-size photo viewer ----------

  var viewer = null;

  function openViewer(item, index, opener) {
    closeViewer();
    var pos = index;

    var box = document.createElement('div');
    box.className = 'news-viewer';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', item.title + ' photos');

    var img = document.createElement('img');
    img.className = 'news-viewer-img';
    var cap = document.createElement('p');
    cap.className = 'news-viewer-cap';

    var close = navBtn('news-viewer-close', 'Close', '×');
    var prev = navBtn('news-viewer-prev', 'Previous photo', '‹');
    var next = navBtn('news-viewer-next', 'Next photo', '›');

    function show(i) {
      pos = (i + item.photos.length) % item.photos.length;
      img.src = PHOTO_FOLDER + item.photos[pos];
      img.alt = item.title + ', photo ' + (pos + 1) + ' of ' + item.photos.length;
      cap.textContent = item.title + '  ·  ' + (pos + 1) + ' of ' + item.photos.length;
    }
    function onKey(e) {
      if (e.key === 'Escape') closeViewer();
      else if (e.key === 'ArrowLeft') show(pos - 1);
      else if (e.key === 'ArrowRight') show(pos + 1);
    }

    close.addEventListener('click', closeViewer);
    prev.addEventListener('click', function () { show(pos - 1); });
    next.addEventListener('click', function () { show(pos + 1); });
    box.addEventListener('click', function (e) { if (e.target === box) closeViewer(); });

    // swipe on phones
    var startX = null;
    box.addEventListener('touchstart', function (e) { startX = e.touches[0].clientX; }, { passive: true });
    box.addEventListener('touchend', function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX;
      if (Math.abs(dx) > 40) show(pos + (dx < 0 ? 1 : -1));
      startX = null;
    });

    box.appendChild(close);
    if (item.photos.length > 1) { box.appendChild(prev); box.appendChild(next); }
    box.appendChild(img);
    box.appendChild(cap);
    document.body.appendChild(box);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    show(pos);
    close.focus();

    viewer = { box: box, onKey: onKey, opener: opener };
  }

  function closeViewer() {
    if (!viewer) return;
    document.removeEventListener('keydown', viewer.onKey);
    viewer.box.remove();
    document.body.style.overflow = '';
    if (viewer.opener) viewer.opener.focus();
    viewer = null;
  }

  function navBtn(cls, label, symbol) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.setAttribute('aria-label', label);
    b.textContent = symbol;
    return b;
  }

  // ---------- data ----------

  function toItems(rows) {
    if (!rows.length) return [];
    var head = rows[0].map(function (h) { return h.trim().toLowerCase(); });
    var col = function (name) { return head.indexOf(name); };
    var c = { date: col('date'), category: col('category'), title: col('title'),
              text: col('text'), photo: col('photo') };
    var get = function (row, i) { return i >= 0 && row[i] ? row[i].trim() : ''; };

    var items = [];
    for (var r = 1; r < rows.length; r++) {
      var row = rows[r];
      var date = get(row, c.date);
      var title = get(row, c.title);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) continue;   // skip incomplete rows
      var photos = get(row, c.photo).split(/[,;\n]/).map(function (s) { return s.trim(); })
        .filter(function (s) { return /^[A-Za-z0-9._-]+\.(jpe?g|png|webp)$/i.test(s); });
      items.push({ date: date, category: get(row, c.category), title: title,
                   text: get(row, c.text), photos: photos });
    }
    items.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    return items;
  }

  function niceDate(iso) {
    var p = iso.split('-');
    return Number(p[2]) + ' ' + MONTHS[Number(p[1]) - 1] + ' ' + p[0];
  }

  // Small CSV reader: handles quoted fields, commas and line breaks inside quotes.
  function parseCsv(text) {
    var rows = [], row = [], field = '', i = 0, q = false;
    text = text.replace(/^﻿/, '');
    while (i < text.length) {
      var ch = text[i];
      if (q) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else { q = false; }
        } else { field += ch; }
      } else if (ch === '"') { q = true; }
      else if (ch === ',') { row.push(field); field = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else { field += ch; }
      i++;
    }
    if (field || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function readCache() {
    try { var v = localStorage.getItem(CACHE_KEY); return v ? JSON.parse(v) : null; }
    catch (e) { return null; }
  }
  function writeCache(items) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(items)); } catch (e) { /* ignore */ }
  }
})();
