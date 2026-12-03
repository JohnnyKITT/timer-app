/* The Timer App (merge step 2), rebuilt on the Screens core from intake/TimerApp. Same screen and behaviour:
   - one countdown: +1/+5/+20/+60 add to it or start it, End @ counts to a clock time in the chosen timezone, a tap
     pauses it (it blinks while paused), × stops it, and at zero it blinks and rings for 5 s, then goes;
   - the clock in a chosen timezone and one of six positions, shrinking aside while a timer runs; logos top left and
     right; dark backings for clock and timer;
   - backgrounds: one picture, or a tag's pictures in turn, in order or shuffled; built-ins plus uploads kept in this
     browser, grouped by tags.
   Changed: it counts to an end time (it already did) through the core; over an hour reads H:MM:SS; the settings are a
   panel beside the live screen instead of a page with a preview frame and Apply; thumbnails are made in the browser
   (no PHP); nothing comes from a CDN; how often the background changes is a setting (it was 15 s, still the default).
   Settings and uploads from the old app (localStorage `timerSettings`, IndexedDB `timerApp`) are brought over once,
   so people who used it at the same address keep their tags, pictures and logos.
   For professional use: nothing here links to or knows about any other app (Andy, 2026-12-03).
   (Claude Sonnet 5.5, 2026-12-03) */
(function (S) {
  'use strict';
  const $ = function (id) { return document.getElementById(id); };
  const store = S.store('timer');
  const bgUploads = S.pictures.uploads('timer');
  const logoUploads = S.pictures.uploads('timer-logos');
  const POSITIONS = [['middle', 'Centred'], ['top-center', 'Top centre'], ['bottom-center', 'Bottom centre'],
    ['left-middle', 'Left middle'], ['right-middle', 'Right middle'], ['bottom-left', 'Bottom left']];
  const fileName = function (path) { return String(path).split('/').pop(); };

  /* ---- Settings ----
     A picture is named by a key: a built-in by its file name ("Squares_01.png"), an upload by "upload:<id>", the old
     app's scheme, so its tags carry over unchanged. */
  const builtInBackgrounds = (S.bundled || []).map(fileName);
  /* The old app's Default tag: these three if they are in the folder, else the first three there. */
  const OLD_DEFAULT = ['Squares_01.png', 'Squares_02.png', 'Squares_03.png'].filter(function (n) {
    return builtInBackgrounds.indexOf(n) >= 0;
  });
  const DEFAULT_ITEMS = OLD_DEFAULT.length ? OLD_DEFAULT : builtInBackgrounds.slice(0, 3);
  const DEFAULTS = {
    tz: null, clockPos: 'middle', timerPos: 'middle', showClock: true, clockBacking: true, timerBacking: false,
    bgMode: 'single', bgOrder: 'ordered', tag: 'Default', background: null, everySec: 15,
    tags: [{ id: 'Default', items: DEFAULT_ITEMS.slice() }], logoLeft: null, logoRight: null, awake: true,
  };
  let settings = Object.assign({}, DEFAULTS, store.get('settings', {}));
  function save() { store.set('settings', settings); }
  function ensureDefaultTag() {
    if (!settings.tags.some(function (t) { return t.id === 'Default'; })) {
      settings.tags.unshift({ id: 'Default', items: DEFAULT_ITEMS.slice() });
    }
  }
  ensureDefaultTag();

  /* ---- Bringing over the old app's settings and uploads, once ---- */
  function migrate() {
    if (store.get('migrated', false)) return Promise.resolve();
    let old = null;
    try { old = JSON.parse(localStorage.getItem('timerSettings') || 'null'); } catch (e) { old = null; }
    if (old && !store.get('settings', null)) {
      settings = Object.assign({}, DEFAULTS, {
        tz: old.timezone || null, clockPos: old.position || 'middle', timerPos: old.timerPosition || 'middle',
        showClock: old.showClock !== false, clockBacking: old.overlayClock !== false, timerBacking: !!old.overlayTimer,
        bgMode: old.bgMode || 'single', bgOrder: old.bgOrder || 'ordered', tag: old.tag || 'Default',
        background: old.background || null, tags: old.tags || DEFAULTS.tags,
        logoLeft: old.logoLeft || null, logoRight: old.logoRight || null,
      });
      ensureDefaultTag();
      save();
    }
    function copy(storeName, target) {
      return new Promise(function (resolve) {
        let req;
        try { req = indexedDB.open('timerApp'); } catch (e) { resolve(); return; }
        req.onupgradeneeded = function () { req.transaction.abort(); };  // no old database: don't make one
        req.onerror = function () { resolve(); };
        req.onsuccess = function () {
          const db = req.result;
          if (!db.objectStoreNames.contains(storeName)) { db.close(); resolve(); return; }
          const all = db.transaction(storeName, 'readonly').objectStore(storeName).getAll();
          all.onsuccess = function () {
            db.close();
            Promise.all((all.result || []).map(function (r) {
              return target.put({ id: r.id, name: r.name, blob: r.blob, thumb: r.thumb, createdAt: r.createdAt });
            })).then(resolve, resolve);
          };
          all.onerror = function () { db.close(); resolve(); };
        };
      });
    }
    return copy('backgrounds', bgUploads).then(function () { return copy('logos', logoUploads); })
      .then(function () { store.set('migrated', true); });
  }

  /* ---- Clock ---- */
  const clock = $('clock'), countdown = $('countdown');
  function zone() { return settings.tz || S.time.localZone(); }
  function tickClock() {
    const text = S.time.clock(new Date(), { tz: zone(), ampm: true });
    const cut = text.lastIndexOf(' ');
    $('clock-time').textContent = text.slice(0, cut);
    $('clock-ampm').textContent = text.slice(cut + 1);
  }
  function layout() {
    const timerOn = !countdown.hidden;
    document.body.classList.toggle('timer-on', timerOn);
    clock.hidden = !settings.showClock;
    clock.dataset.position = settings.clockPos;
    clock.classList.toggle('small', settings.clockPos !== 'middle' || timerOn);
    clock.classList.toggle('backing', !!settings.clockBacking);
    countdown.dataset.position = settings.timerPos;
    countdown.classList.toggle('small', settings.timerPos !== 'middle');
    countdown.classList.toggle('backing', !!settings.timerBacking);
  }
  tickClock();
  setInterval(tickClock, 1000);

  /* ---- The countdown: the core's countdowns, used one at a time ---- */
  const alarm = S.time.Alarm(S.alarmSound || null, 5000);
  let endTimer = null;
  const countdowns = S.time.Countdowns(store, function (list) {
    const t = list[0];
    countdown.hidden = !t;
    if (t) {
      const label = S.time.countdownLabel(t.leftMs);
      $('countdown-time').textContent = label;
      countdown.classList.toggle('long', label.length > 5);   // H:MM:SS needs a smaller size to fit
      countdown.classList.toggle('blinking', t.ringing || !t.running);
    }
    layout();
  }, function (ringing) {
    if (!ringing) return;
    alarm.start();
    clearTimeout(endTimer);
    endTimer = setTimeout(function () {   // ring for 5 s, then the timer goes
      alarm.stop();
      countdowns.list().forEach(function (t) { if (t.ringing) countdowns.remove(t.id); });
    }, 5000);
  });
  function current() { return countdowns.list()[0] || null; }
  document.querySelectorAll('#buttons .add').forEach(function (b) {
    b.addEventListener('click', function () {
      const ms = (+b.dataset.minutes) * 60000, t = current();
      if (t && !t.ringing) countdowns.addMs(t.id, ms);
      else { stop(); countdowns.add(ms); }
    });
  });
  function stop() {
    clearTimeout(endTimer); alarm.stop();
    countdowns.list().forEach(function (t) { countdowns.remove(t.id); });
  }
  $('countdown-time').addEventListener('click', function () { const t = current(); if (t && !t.ringing) countdowns.toggle(t.id); });
  $('countdown-close').addEventListener('click', stop);

  /* End @: a clock time in the chosen timezone; already past today means tomorrow. */
  $('end-at').addEventListener('click', function () {
    const p = S.time.parts(new Date(), zone());
    $('end-at-time').value = String(p.hour).padStart(2, '0') + ':' + String(p.minute).padStart(2, '0');
    $('end-at-card').hidden = false;
    $('end-at-time').focus();
  });
  $('end-at-cancel').addEventListener('click', function () { $('end-at-card').hidden = true; });
  $('end-at-set').addEventListener('click', function () {
    const v = $('end-at-time').value.split(':');
    $('end-at-card').hidden = true;
    if (v.length < 2) return;
    stop();
    countdowns.add(S.time.untilClock(+v[0], +v[1], zone()));
  });

  /* ---- Backgrounds ---- */
  let uploadsList = [];   // records of this browser's uploads, each with uploadId and thumb
  let playlist = null, engine = null;
  function keyOf(r) { return r.uploadId ? 'upload:' + r.uploadId : fileName(r.url); }
  function library() {
    return S.pictures.bundled(S.bundled || []).concat(uploadsList)
      .sort(function (a, b) { return a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' }); });
  }
  function byKey() { const m = new Map(); library().forEach(function (r) { m.set(keyOf(r), r); }); return m; }
  function tag(id) { return settings.tags.find(function (t) { return t.id === id; }); }
  function backgroundRecords() {
    const all = byKey();
    if (settings.bgMode === 'tag-rotate') {
      const t = tag(settings.tag) || tag('Default');
      const recs = ((t && t.items) || []).map(function (k) { return all.get(k); }).filter(Boolean);
      if (recs.length) return recs;
    }
    const single = all.get(settings.background) || all.get(((tag('Default') || {}).items || [])[0]) || library()[0];
    return single ? [single] : [];
  }
  function applyBackground() {
    if (engine) engine.stop();
    $('stage').textContent = '';
    playlist = S.pictures.Playlist(settings.bgMode === 'tag-rotate' && settings.bgOrder === 'random' ? 'random' : 'sequential');
    playlist.set(backgroundRecords());
    engine = S.engines.single($('stage'), playlist, { everyMs: settings.everySec * 1000 });
    engine.start();
  }

  /* ---- Logos ---- */
  let logoList = [];
  function logoRecords() { return S.pictures.bundled(S.bundledLogos || []).concat(logoList); }
  function applyLogos() {
    const all = new Map(); logoRecords().forEach(function (r) { all.set(keyOf(r), r); });
    [['logo-left', settings.logoLeft], ['logo-right', settings.logoRight]].forEach(function (pair) {
      const img = $(pair[0]), r = pair[1] && all.get(pair[1]);
      img.hidden = !r;
      if (r) img.src = r.url; else img.removeAttribute('src');
    });
  }

  /* ---- Settings panel ---- */
  const selected = new Set();
  function fillSelect(sel, options, value) {
    sel.textContent = '';
    options.forEach(function (o) { sel.appendChild(S.el('option', { value: o[0], text: o[1] })); });
    sel.value = value;
  }
  function thumb(r, opts) {
    const b = S.el('button', { type: 'button', class: 'thumb' + (opts.selected ? ' selected' : '') + (opts.current ? ' current' : ''),
      'aria-pressed': opts.selected ? 'true' : 'false', title: r.title, onclick: opts.onclick }, [
      S.el('img', { src: r.thumb || r.url, alt: '', loading: 'lazy' }),
      S.el('span', { class: 'label', text: r.title }),
      opts.tags !== undefined ? S.el('span', { class: 'tags', text: opts.tags }) : null,
    ]);
    return b;
  }
  function renderLibrary() {
    const box = $('library'); box.textContent = '';
    const onScreen = engine && engine.shown ? keyOf(engine.shown) : null;
    library().forEach(function (r) {
      const k = keyOf(r);
      const tags = settings.tags.filter(function (t) { return (t.items || []).indexOf(k) >= 0; }).map(function (t) { return t.id; });
      box.appendChild(thumb(r, { selected: selected.has(k), current: k === onScreen, tags: tags.join(', ') || ' ',
        onclick: function () { if (selected.has(k)) selected.delete(k); else selected.add(k); renderLibrary(); } }));
    });
  }
  function renderTags() {
    fillSelect($('tag'), settings.tags.map(function (t) { return [t.id, t.id]; }), settings.tag);
    fillSelect($('assign-tag'), settings.tags.map(function (t) { return [t.id, t.id]; }), $('assign-tag').value || 'Default');
    const chips = $('tag-chips'); chips.textContent = '';
    settings.tags.forEach(function (t) {
      chips.appendChild(S.el('span', { class: 'chip' }, [S.el('span', { text: t.id + ' (' + (t.items || []).length + ')' }),
        t.id === 'Default' ? null : S.el('button', { type: 'button', 'aria-label': 'Delete tag ' + t.id, text: '×', onclick: function () {
          settings.tags = settings.tags.filter(function (x) { return x.id !== t.id; });
          if (settings.tag === t.id) settings.tag = 'Default';
          save(); renderTags(); renderLibrary(); applyBackground();
        } })]));
    });
  }
  function renderLogos() {
    ['left', 'right'].forEach(function (side) {
      const box = $('logos-' + side), chosen = side === 'left' ? settings.logoLeft : settings.logoRight;
      box.textContent = '';
      logoRecords().forEach(function (r) {
        const k = keyOf(r);
        box.appendChild(thumb(r, { selected: k === chosen, onclick: function () {
          if (side === 'left') settings.logoLeft = k; else settings.logoRight = k;
          save(); applyLogos(); renderLogos();
        } }));
      });
    });
  }
  function fillSettings() {
    fillSelect($('tz'), S.time.zones().map(function (z) { return [z, z]; }), zone());
    document.querySelectorAll('.positions').forEach(function (sel) { fillSelect(sel, POSITIONS, 'middle'); });
    $('clock-pos').value = settings.clockPos; $('timer-pos').value = settings.timerPos;
    $('show-clock').checked = settings.showClock; $('clock-backing').checked = settings.clockBacking;
    $('timer-backing').checked = settings.timerBacking;
    document.querySelectorAll('input[name="bg-mode"]').forEach(function (r) { r.checked = r.value === settings.bgMode; });
    $('rotate-options').hidden = settings.bgMode !== 'tag-rotate';
    $('bg-order').value = settings.bgOrder; $('bg-every').value = settings.everySec;
    $('awake').checked = settings.awake;
    const b = S.build || {};
    $('build-info').textContent = 'Timer App' + (b.commit ? ', build ' + b.commit + ' of ' + b.built : '') + '.';
    renderTags(); renderLibrary(); renderLogos();
  }
  $('open-settings').addEventListener('click', function () { fillSettings(); $('settings').hidden = false; });
  $('settings-close').addEventListener('click', function () { $('settings').hidden = true; });

  function bind(id, prop, read, then) {
    $(id).addEventListener('change', function (e) { settings[prop] = read(e.target); save(); then(); });
  }
  const value = function (el) { return el.value; }, checked = function (el) { return el.checked; };
  bind('tz', 'tz', value, tickClock);
  bind('clock-pos', 'clockPos', value, layout);
  bind('timer-pos', 'timerPos', value, layout);
  bind('show-clock', 'showClock', checked, layout);
  bind('clock-backing', 'clockBacking', checked, layout);
  bind('timer-backing', 'timerBacking', checked, layout);
  bind('tag', 'tag', value, applyBackground);
  bind('bg-order', 'bgOrder', value, applyBackground);
  $('bg-every').addEventListener('change', function (e) {
    const n = Math.min(3600, Math.max(3, Math.round(+e.target.value || 15)));
    e.target.value = n; settings.everySec = n; save(); engine.setEvery(n * 1000);
  });
  document.querySelectorAll('input[name="bg-mode"]').forEach(function (r) {
    r.addEventListener('change', function () {
      settings.bgMode = r.value; save(); $('rotate-options').hidden = r.value !== 'tag-rotate'; applyBackground();
    });
  });
  $('use-single').addEventListener('click', function () {
    const k = selected.values().next().value;
    if (!k) return;
    settings.background = k; settings.bgMode = 'single'; save();
    selected.clear(); fillSettings(); applyBackground();
  });
  function changeTag(add) {
    const t = tag($('assign-tag').value); if (!t || !selected.size) return;
    const keys = Array.from(selected);
    t.items = add ? Array.from(new Set((t.items || []).concat(keys)))
      : (t.items || []).filter(function (k) { return keys.indexOf(k) < 0; });
    save(); renderTags(); renderLibrary(); applyBackground();
  }
  $('assign').addEventListener('click', function () { changeTag(true); });
  $('unassign').addEventListener('click', function () { changeTag(false); });
  $('select-all').addEventListener('click', function () { library().forEach(function (r) { selected.add(keyOf(r)); }); renderLibrary(); });
  $('select-none').addEventListener('click', function () { selected.clear(); renderLibrary(); });
  $('add-tag').addEventListener('click', function () {
    const name = $('new-tag').value.trim();
    if (!name || tag(name)) return;
    settings.tags.push({ id: name, items: [] }); save();
    $('new-tag').value = ''; renderTags();
  });
  $('new-tag').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('add-tag').click(); });

  function reloadUploads() {
    return Promise.all([bgUploads.list(), logoUploads.list()]).then(function (got) {
      uploadsList = got[0]; logoList = got[1];
    }, function () { uploadsList = []; logoList = []; });
  }
  $('bg-upload').addEventListener('click', function () { $('bg-file').click(); });
  $('bg-file').addEventListener('change', function (e) {
    bgUploads.add(e.target.files).then(function (ids) {
      e.target.value = '';
      /* New uploads join the Default tag, as before. */
      const d = tag('Default');
      ids.forEach(function (id) { d.items.push('upload:' + id); });
      save();
      return reloadUploads();
    }).then(function () { renderTags(); renderLibrary(); applyBackground(); });
  });
  $('bg-delete').addEventListener('click', function () {
    const ids = Array.from(selected).filter(function (k) { return k.indexOf('upload:') === 0; });
    if (!ids.length) return;
    Promise.all(ids.map(function (k) { return bgUploads.remove(k.slice(7)); })).then(function () {
      settings.tags.forEach(function (t) { t.items = (t.items || []).filter(function (k) { return ids.indexOf(k) < 0; }); });
      if (ids.indexOf(settings.background) >= 0) settings.background = null;
      ids.forEach(function (k) { selected.delete(k); });
      save(); return reloadUploads();
    }).then(function () { renderTags(); renderLibrary(); applyBackground(); });
  });
  ['left', 'right'].forEach(function (side) {
    $('logo-' + side + '-upload').addEventListener('click', function () { $('logo-' + side + '-file').click(); });
    $('logo-' + side + '-file').addEventListener('change', function (e) {
      logoUploads.add(e.target.files).then(function () { e.target.value = ''; return reloadUploads(); })
        .then(function () { renderLogos(); });
    });
    $('logo-' + side + '-clear').addEventListener('click', function () {
      if (side === 'left') settings.logoLeft = null; else settings.logoRight = null;
      save(); applyLogos(); renderLogos();
    });
  });

  /* ---- Screen ---- */
  const awake = S.stayAwake();
  document.addEventListener('pointerdown', function () { alarm.unlock(); if (settings.awake) awake.enable(); }, { once: true });
  if (settings.awake) awake.enable();
  $('awake').addEventListener('change', function (e) {
    settings.awake = e.target.checked; save();
    if (settings.awake) awake.enable(); else awake.disable();
  });
  $('fullscreen').addEventListener('click', function () { S.toggleFullscreen(); });

  /* ---- Go ---- */
  layout();
  migrate().then(reloadUploads).then(function () { layout(); tickClock(); applyLogos(); applyBackground(); });

  S.timerApp = { countdowns: countdowns, alarm: alarm, settings: function () { return settings; } };  // for tests
})(window.Screens);
