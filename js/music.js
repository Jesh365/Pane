// Pane — sound: the start-up and closing sounds, the ambient music behind the button at the top.
// This runs in Steam's hidden page, so music carries on whichever window you're in. The button and its menu are in js/tabs.js.
// The seven recordings in sounds/ were made for this theme.
(() => {
  window.__paneMusic?.stop?.();
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const HERE = document.currentScript?.src ?? 'https://millennium.host/v1/themes/Pane/js/music.js';
  const option = (name) => attempt(() => window.PLUGIN_LIST.core.conditionals.Pane[name]);
  const TRACKS = [
    { id: 'save-room', name: 'Save Room', about: 'Electric piano and tape strings' },
    { id: 'night-drive', name: 'Night Drive', about: 'A slow pulse under wide chords' },
    { id: 'deep-space', name: 'Deep Space', about: 'Long, drifting, nothing in a hurry' },
    { id: 'rainy-window', name: 'Rainy Window', about: 'Piano, and the weather' },
  ];
  let context = null;
  const audio = () => { context ??= new AudioContext({ latencyHint: 'playback' }); if (context.state === 'suspended') context.resume(); return context; };
  const files = new Map();
  function load(name) {
    if (!files.has(name)) {
      const file = fetch(new URL(`../sounds/${name}.ogg.txt`, HERE)).then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.text(); }) // Millennium can only pass sound on as text
        .then((text) => fetch(`data:audio/ogg;base64,${text.trim()}`)).then((r) => r.arrayBuffer()).then((data) => audio().decodeAudioData(data));
      file.catch(() => files.delete(name));
      files.set(name, file);
    }
    return files.get(name);
  }

  // ---------- Start-up and closing ----------

  const cuesOn = () => option('Start-up and closing sounds') !== 'no';
  async function sound(name) {
    if (!cuesOn()) return;
    const asked = performance.now(), buffer = await load(name);
    const late = (performance.now() - asked) / 1000;
    if (late > 1.2) return; // the moment has gone
    const source = audio().createBufferSource(), level = audio().createGain();
    source.buffer = buffer;
    level.gain.value = Number(option('Their volume') ?? 60) / 100 * 1.5;
    source.connect(level).connect(audio().destination);
    source.start(0, Math.max(0, late - .05));
    dip(name === 'bye');
  }
  if (cuesOn()) for (const name of ['hello', 'open', 'bye']) load(name).catch(() => {});

  // ---------- Ambient music ----------

  const kept = attempt(() => JSON.parse(localStorage.getItem('pane-music')), {});
  const state = { on: false, track: Math.min(TRACKS.length - 1, kept.track ?? 0), volume: kept.volume ?? .5, held: false, loading: false, auto: !!kept.auto };
  let now = null, asked = 0; // what's sounding
  const listeners = new Set();
  function tell() { attempt(() => localStorage.setItem('pane-music', JSON.stringify({ on: state.on, track: state.track, volume: state.volume, auto: state.auto }))); for (const one of listeners) attempt(one); }
  let ear = null, heard = null; // how loud it is just now, for js/effects.js
  function level() {
    if (!ear || !now) return 0;
    ear.getFloatTimeDomainData(heard);
    let sum = 0;
    for (let i = 0; i < heard.length; i += 4) sum += heard[i] * heard[i];
    return Math.min(1, Math.sqrt(sum / (heard.length / 4)) * 5.500);
  }
  const loud = () => state.volume ** 1.7 * 1.9; // so the slider feels even
  function fadeOut(one, time) {
    const at = audio().currentTime;
    one.level.gain.cancelScheduledValues(at);
    one.level.gain.setValueAtTime(one.level.gain.value, at);
    one.level.gain.linearRampToValueAtTime(0, at + time);
    one.source.stop(at + time + .1);
  }
  // changing by itself: a different track every three to six minutes, never one of the last two
  let changing = 0, before = -1;
  function later(wait = (180 + Math.random() * 180) * 1000) {
    clearTimeout(changing);
    if (!state.auto || !state.on) return;
    changing = setTimeout(() => {
      if (!now || state.held || state.loading || ducked) { later(20000); return; } // in a game or under a trailer: not now
      const others = TRACKS.map((_, i) => i).filter((i) => i !== state.track && i !== before);
      before = state.track;
      state.track = others[Math.floor(Math.random() * others.length)];
      begin(7);
    }, wait);
  }
  function setAuto(on) { state.auto = on; later(); tell(); }
  async function begin(time = 1.6) {
    const mine = ++asked, { id } = TRACKS[state.track];
    state.loading = true; tell();
    let buffer = null;
    try { buffer = await load(id); } catch (error) { console.warn('[Pane]', error); }
    if (mine !== asked) return;
    state.loading = false;
    if (!buffer) { state.on = false; tell(); return; }
    if (now) fadeOut(now, time);
    const source = audio().createBufferSource(), volume = audio().createGain(), at = audio().currentTime;
    source.buffer = buffer; // there's a second to spare at both ends, so the turn is never heard
    source.loop = true; source.loopStart = .5; source.loopEnd = buffer.duration - 1.5;
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(ducked ? 0 : loud(), at + time);
    if (!ear) { ear = audio().createAnalyser(); ear.fftSize = 2048; heard = new Float32Array(2048); }
    source.connect(ear); // before the volume, so the effects don't depend on it
    source.connect(volume).connect(audio().destination);
    source.start(0, .5);
    now = { id, source, level: volume };
    later();
    for (const { id: other } of TRACKS) if (other !== id) files.delete(other); // one at a time in memory
    tell();
  }
  function hush(time = .9) { asked++; clearTimeout(changing); state.loading = false; if (now) { fadeOut(now, time); now = null; } }
  function play(track = state.track) { const change = track !== state.track || !now; state.track = track; state.on = true; state.held = false; if (change) begin(); else tell(); }
  function pause() { state.on = false; hush(); tell(); }
  const toggle = () => (state.on ? pause() : play());
  function setVolume(value) {
    state.volume = Math.min(1, Math.max(0, value));
    if (now && !ducked) now.level.gain.setTargetAtTime(loud(), audio().currentTime, .06);
    tell();
  }
  // a trailer with sound: fades down while it plays, and back up after. Whoever is playing says so every second, so it can't get stuck down
  const talking = new Map();
  let ducked = false, ducking = 0;
  function duck(who, on) {
    if (on) talking.set(who, performance.now()); else talking.delete(who);
    const look = () => {
      for (const [one, at] of talking) if (performance.now() - at > 3200) talking.delete(one);
      const down = talking.size > 0 && option('Fade for trailers') !== 'no';
      if (down !== ducked) {
        ducked = down;
        if (now) { const at = audio().currentTime, { gain } = now.level; gain.cancelScheduledValues(at); gain.setValueAtTime(gain.value, at); gain.linearRampToValueAtTime(down ? 0 : loud(), at + (down ? 1.1 : 2.8)); }
        tell();
      }
      if (!talking.size && ducking) { clearInterval(ducking); ducking = 0; }
    };
    look();
    if (talking.size) ducking ||= setInterval(look, 700);
  }
  function dip(forGood) { if (!now) return; if (forGood) hush(1.2); }

  // it stops for a game, and carries on after
  const running = new Set();
  const games = attempt(() => window.SteamClient.GameSessions.RegisterForAppLifetimeNotifications((note) => {
    if (note.bRunning) running.add(note.nInstanceID || note.unAppID); else running.delete(note.nInstanceID || note.unAppID);
    const quiet = running.size > 0 && option('Stop the music in games') !== 'no';
    if (quiet && state.on && !state.held) { state.held = true; hush(2); tell(); } else if (!quiet && state.held) { state.held = false; if (state.on) begin(3); }
  }));

  // it was on when Steam closed, so it comes back once Steam's window is there
  if (kept.on && option('Music button') !== 'no') {
    state.on = true;
    const waiting = setInterval(() => {
      if (!state.on || now) { clearInterval(waiting); return; }
      const main = attempt(() => [...window.g_PopupManager.GetPopups()].find((p) => /^SP Desktop_/.test(p.m_strName)).window);
      if (!main || main.document.hidden || window.__paneOpening?.busy) return;
      clearInterval(waiting);
      setTimeout(() => { if (state.on && !now && !state.held) begin(5); }, 3500);
    }, 1000);
  }

  window.__paneMusic = {
    TRACKS, state, sound, play, pause, toggle, setVolume, setAuto, level, duck, get ducked() { return ducked; },
    listen: (one) => { listeners.add(one); return () => listeners.delete(one); },
    stop() { hush(.1); attempt(() => games.unregister()); listeners.clear(); },
  };
})();
