/* Screens core: time. Clocks in any timezone, the keypad's HH:MM:SS entry, countdowns that never drift, and the
   alarm.

   Countdowns count to an end time (Timer App's lesson): a timer stores when it ends, and what is shown is worked out
   from the clock each time, so a dimmed or backgrounded tab can't slow it. Several run at once, each with pause,
   +time and delete, and a finished one rings until it is touched (the multi-timer screen's). They are kept on the device, so
   a reload or a restart of the browser keeps them. (Claude Sonnet 5.5, 2026-12-03; DS-9) */
(function (S) {
  'use strict';
  const T = S.time = {};

  /* The wall-clock parts of `date` in `tz` (the device's zone when tz is empty). */
  T.parts = function (date, tz) {
    const got = {};
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz || undefined, hour12: false,
      year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(date).forEach(function (p) { got[p.type] = p.value; });
    const hour = +got.hour % 24;  // some engines say 24 at midnight
    return { year: +got.year, month: +got.month, day: +got.day, hour: hour, minute: +got.minute, second: +got.second };
  };

  /* "9:05", or "9:05 pm" with ampm, or "21:05" with h24. */
  T.clock = function (date, opts) {
    opts = opts || {};
    const p = T.parts(date, opts.tz);
    const mm = String(p.minute).padStart(2, '0');
    if (opts.h24) return String(p.hour).padStart(2, '0') + ':' + mm;
    const h = p.hour % 12 || 12;
    return h + ':' + mm + (opts.ampm ? (p.hour < 12 ? ' am' : ' pm') : '');
  };

  /* "Sept 16": short month names, September as "Sept". */
  T.MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
  T.dateLabel = function (date, tz) {
    const p = T.parts(date, tz);
    return T.MONTHS[p.month - 1] + ' ' + p.day;
  };

  /* Milliseconds left → "HH:MM:SS", rounding up so a timer shows 00:00:01 until it really ends. */
  T.hms = function (ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    return [h, m, s].map(function (n) { return String(n).padStart(2, '0'); }).join(':');
  };

  /* Time left for a single big countdown: "05:00" under an hour, "1:05:00" from an hour (the Timer App's MM:SS ran
     to "315:20" for an End @ hours away). */
  T.countdownLabel = function (ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    const two = function (n) { return String(n).padStart(2, '0'); };
    return h ? h + ':' + two(m) + ':' + two(s) : two(m) + ':' + two(s);
  };

  /* Milliseconds from `now` until the clock in `tz` next reads hour:minute:00, tomorrow if that has passed today
     (the Timer App's End @). */
  T.untilClock = function (hour, minute, tz, now) {
    now = now || new Date();
    const p = T.parts(now, tz);
    let delta = (hour * 3600 + minute * 60) - (p.hour * 3600 + p.minute * 60 + p.second);
    if (delta <= 0) delta += 24 * 3600;
    return delta * 1000 - now.getMilliseconds();
  };

  /* Every timezone the browser knows, or the common ones where it can't list them. */
  T.zones = function () {
    try { if (Intl.supportedValuesOf) return Intl.supportedValuesOf('timeZone'); } catch (e) { /* old browser */ }
    return ['UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Europe/London'];
  };
  T.localZone = function () { return Intl.DateTimeFormat().resolvedOptions().timeZone; };

  /* ---- The keypad: six digits filled from the right, like a microwave. "90" is 00:00:90 = 1½ minutes. ---- */
  T.keypad = {
    push(digits, d) { return (digits + d).slice(-6).padStart(6, '0'); },
    back(digits) { return digits.slice(0, -1).padStart(6, '0'); },
    clear() { return '000000'; },
    show(digits) { return digits.slice(0, 2) + ':' + digits.slice(2, 4) + ':' + digits.slice(4, 6); },
    ms(digits) { return ((+digits.slice(0, 2)) * 3600 + (+digits.slice(2, 4)) * 60 + (+digits.slice(4, 6))) * 1000; },
  };

  /* ---- Countdowns ----
     Each timer: {id, endAt} while running, {id, leftMs} while paused, `ringing` once it has ended.
     `onChange(list)` after every change and each tick; `onRing(anyRinging)` when the ringing set starts or empties. */
  T.Countdowns = function (store, onChange, onRing) {
    let timers = (store && store.get('timers', [])) || [];
    let wasRinging = false;

    function save() { if (store) store.set('timers', timers); }
    function find(id) { return timers.find(function (t) { return t.id === id; }); }
    function left(t, now) { return t.endAt != null ? Math.max(0, t.endAt - now) : (t.leftMs || 0); }

    function tick() {
      const now = Date.now();
      let changed = false;
      timers.forEach(function (t) {
        if (t.endAt != null && t.endAt <= now && !t.ringing) {
          t.ringing = true; t.leftMs = 0; t.endAt = null; changed = true;
        }
      });
      if (changed) save();
      const ringing = timers.some(function (t) { return t.ringing; });
      if (ringing !== wasRinging) { wasRinging = ringing; if (onRing) onRing(ringing); }
      if (onChange) onChange(api.list(now));
    }

    const api = {
      list(now) {
        now = now || Date.now();
        return timers.map(function (t) {
          return { id: t.id, leftMs: left(t, now), running: t.endAt != null, ringing: !!t.ringing };
        });
      },
      add(ms) {
        const t = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), endAt: Date.now() + ms };
        timers.push(t); save(); tick(); return t.id;
      },
      /* Pause or go on. On a ringing timer it only silences it. */
      toggle(id) {
        const t = find(id); if (!t) return;
        if (t.ringing) { t.ringing = false; }
        else if (t.endAt != null) { t.leftMs = t.endAt - Date.now(); t.endAt = null; }
        else if (t.leftMs > 0) { t.endAt = Date.now() + t.leftMs; delete t.leftMs; }
        save(); tick();
      },
      /* Add time; a ringing timer is silenced and starts again with what was added. */
      addMs(id, ms) {
        const t = find(id); if (!t) return;
        if (t.ringing) { t.ringing = false; t.endAt = Date.now() + ms; delete t.leftMs; }
        else if (t.endAt != null) t.endAt += ms;
        else t.leftMs = (t.leftMs || 0) + ms;
        save(); tick();
      },
      remove(id) { timers = timers.filter(function (t) { return t.id !== id; }); save(); tick(); },
      tick: tick,
    };
    setInterval(tick, 250);
    setTimeout(tick, 0);
    return api;
  };

  /* ---- The alarm ----
     Plays `src` (an mp3 in the app's folder) every `everyMs` while on; without a file, or if it won't play, three
     beeps from the Web Audio API instead, so the alarm never depends on a file being there. Browsers allow sound only
     after the page has been tapped once; `unlock()` from a tap handler makes sure of that. */
  T.Alarm = function (src, everyMs) {
    everyMs = everyMs || 5000;
    let audio = null, ctx = null, timer = null;
    if (src) { audio = new Audio(src); audio.preload = 'auto'; }

    function beep() {
      try {
        ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
        [0, 0.35, 0.7].forEach(function (at) {
          const osc = ctx.createOscillator(), gain = ctx.createGain();
          osc.frequency.value = 880;
          gain.gain.setValueAtTime(0.0001, ctx.currentTime + at);
          gain.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + at + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.25);
          osc.connect(gain).connect(ctx.destination);
          osc.start(ctx.currentTime + at); osc.stop(ctx.currentTime + at + 0.3);
        });
      } catch (e) { /* no sound possible */ }
    }
    function once() {
      if (!audio) { beep(); return; }
      audio.currentTime = 0;
      const p = audio.play();
      if (p && p.catch) p.catch(beep);
    }
    return {
      start() { if (timer) return; once(); timer = setInterval(once, everyMs); },
      stop() {
        clearInterval(timer); timer = null;
        if (audio) { audio.pause(); audio.currentTime = 0; }
      },
      unlock() {
        try {
          ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
          if (ctx.state === 'suspended') ctx.resume();
        } catch (e) { /* no Web Audio */ }
      },
      get on() { return !!timer; },
    };
  };
})(window.Screens = window.Screens || {});
