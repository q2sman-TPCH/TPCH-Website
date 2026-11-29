/*
 * TPCH News & Updates
 * Reads approved updates from the published "Website" tab of the
 * "TPCH News & Updates" Google Sheet and shows them as cards.
 *
 *   <div class="news-grid" data-news="3"></div>    -> the 3 newest (homepage strip)
 *   <div class="news-grid" data-news="all"></div>  -> every update (news.html)
 *
 * Updates are added through the Google Form and approved by email.
 * Nothing in this file needs changing to add an update.
 */
(function () {
  var FEED_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTg4TUz4uAsegyNEcT5OXN2PnKr1RS8qnUK3XzwhgGn25nTiWbsNYa_wfK2fOHqnyqvgajOCSMaZ3WS/pub?gid=1881872393&single=true&output=csv';
  var PHOTO_FOLDER = 'images/news/';
  var CACHE_KEY = 'tpch-news-cache-v1';
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
                'August', 'September', 'October', 'November', 'December'];

  var targets = document.querySelectorAll('[data-news]');
  if (!targets.length) return;

  // Show the last good copy straight away (if this browser has one), then refresh.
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
    var max = limit === 'all' ? Infinity : (parseInt(limit, 10) || 3);
    box.textContent = '';

    if (!items) {
      box.appendChild(message('Updates could not be loaded just now. Please try again later.'));
      return;
    }
    if (!items.length) {
      box.appendChild(message('No updates yet. Check back soon.'));
      return;
    }
    items.slice(0, max).forEach(function (item) { box.appendChild(card(item)); });
  }

  function card(item) {
    var el = document.createElement('article');
    el.className = 'news-card';

    if (item.photo) {
      var img = document.createElement('img');
      img.className = 'news-photo';
      img.src = PHOTO_FOLDER + item.photo;
      img.alt = item.title;
      img.loading = 'lazy';
      img.onerror = function () { img.remove(); };
      el.appendChild(img);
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

    el.appendChild(body);
    return el;
  }

  function message(text) {
    var p = document.createElement('p');
    p.className = 'news-empty';
    p.textContent = text;
    return p;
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
      var photo = get(row, c.photo);
      if (!/^[A-Za-z0-9._-]+\.(jpe?g|png|webp)$/i.test(photo)) photo = '';
      items.push({ date: date, category: get(row, c.category), title: title,
                   text: get(row, c.text), photo: photo });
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
