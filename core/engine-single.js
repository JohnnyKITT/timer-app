/* Screens core: the one-at-a-time engine. Fills a box with one picture after another, cross-fading, behind whatever
   an app lays on top (the timers' backgrounds; later the Review viewer). A picture is loaded before it is shown, so
   the screen never goes blank or shows half a picture; one that won't load is marked bad and the next is tried.
   (Claude Sonnet 5.5, 2026-12-03; DS-9) */
(function (S) {
  'use strict';
  S.engines = S.engines || {};

  /* box: the element to fill. playlist: a Screens.pictures.Playlist. opts.everyMs: how long each picture stays. */
  S.engines.single = function (box, playlist, opts) {
    opts = opts || {};
    let everyMs = opts.everyMs || 15000;
    const layers = [0, 1].map(function () {
      const d = document.createElement('div');
      d.className = 'screens-layer';
      box.appendChild(d);
      return d;
    });
    let front = 0, timer = null, running = false, shown = null;

    function show(record) {
      const back = 1 - front;
      layers[back].style.backgroundImage = 'url("' + record.url.replace(/"/g, '%22') + '")';
      layers[back].classList.add('is-on');
      layers[front].classList.remove('is-on');
      front = back; shown = record;
    }
    /* Tries pictures until one loads, at most as many as the playlist holds. A picture that neither loads nor fails
       within `loadMs` (a stalled network, a missing file that never answers) counts as bad, so the wall never
       stops on it. */
    const loadMs = opts.loadMs || 20000;
    function advance() {
      let tries = playlist.size;
      return new Promise(function (resolve) {
        (function attempt() {
          const r = playlist.next();
          if (!r || tries-- <= 0) { resolve(null); return; }
          const img = new Image();
          let done = false;
          const give = setTimeout(function () { fail(); }, loadMs);
          function fail() { if (done) return; done = true; clearTimeout(give); playlist.markBad(r); attempt(); }
          img.onload = function () { if (done) return; done = true; clearTimeout(give); show(r); resolve(r); };
          img.onerror = fail;
          img.src = r.url;
        })();
      });
    }
    function loop() {
      clearTimeout(timer);
      if (!running) return;
      advance().then(function () { if (running) timer = setTimeout(loop, everyMs); });
    }
    return {
      start() { if (!running) { running = true; loop(); } },
      stop() { running = false; clearTimeout(timer); },
      /* After the playlist has been given a new list: show from it now. */
      refresh() { if (running) loop(); },
      setEvery(ms) { everyMs = ms; },
      get shown() { return shown; },
    };
  };
})(window.Screens = window.Screens || {});
