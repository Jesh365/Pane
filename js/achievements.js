// Pane — the achievement pop-up. Runs in Steam's hidden page, once.
// Steam still decides when a pop-up appears, in a game or on the desktop. This makes room in that window and draws its own card there:
// a round badge drops in, opens into a card, tells you the name and then the description, and folds away again.
// It reads what Steam already has in memory, and loads artwork from Steam. It sends nothing anywhere.
(() => {
  window.__paneAchievements?.stop();
  const settings = window.__paneSettings;
  const store = window.NotificationStore;
  if (!settings || !store) return;

  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const on = () => settings.get('Achievement pop-up', 'Pane') === 'Pane';
  const undo = [];

  const styles = fetch(`${settings.theme}css/achievements.css`).then((answer) => (answer.ok ? answer.text() : '')).catch(() => '');
  let css = '';
  styles.then((text) => { css = text; });

  // ---------- Which pop-ups are ours ----------

  const waiting = new Map(); // by Steam's number for the pop-up: { note, appid }
  const cards = new Map();
  const ours = (note) => on() && note?.eType === 5 && !!attempt(() => note.data.achieved());

  function wrap(name, make) {
    const own = Object.getOwnPropertyDescriptor(store, name), old = store[name];
    if (typeof old !== 'function') return;
    store[name] = make(old.bind(store));
    undo.push(() => { if (own) Object.defineProperty(store, name, own); else delete store[name]; });
  }

  const life = () => settings.number('Time on screen', 9) * 1000;

  // Steam takes the next pop-up from its queue, then opens a window for it
  wrap('PopNextToastNotification', (old) => (appid) => {
    const note = old(appid);
    if (ours(note)) {
      note.nToastDurationMS = life() - 600; // Steam adds .3 s to each end
      waiting.set(String(note.notificationID), { note, appid });
    }
    return note;
  });
  // asked just before the window is shown
  wrap('BReadyToShowToast', (old) => (note) => {
    const ready = old(note);
    if (ready) cards.get(String(note.notificationID))?.start();
    return ready;
  });
  wrap('PlayNotificationSound', (old) => (note) => {
    if (!ours(note)) return old(note);
    const sound = settings.get('Sound', BY_RARITY);
    if (sound === "Steam's") return old(note);
    if (sound === BY_RARITY) steamSound().then((clip) => fanfare(clip, tierOf(rarity(note)).level)).catch(() => old(note));
    if (sound === 'Soft chime') attempt(() => chime(tierOf(rarity(note)).level));
  });

  // ---------- Sound ----------

  const BY_RARITY = 'Changes with rarity';
  let audio = null, clip = null, quiet = 0;
  function speaker() {
    audio ??= new AudioContext();
    audio.resume();
    clearTimeout(quiet);
    quiet = setTimeout(() => audio.suspend(), 12000); // nothing left running between achievements
    return audio;
  }
  // Steam's own achievement sound, read from Steam's folder on this PC
  function steamSound() {
    clip ??= fetch(new URL('/sounds/deck_ui_achievement_toast.wav', window.location.href))
      .then((answer) => { if (!answer.ok) throw new Error('no sound'); return answer.arrayBuffer(); })
      .then((bytes) => speaker().decodeAudioData(bytes));
    clip.catch(() => { clip = null; });
    return clip;
  }
  async function fanfare(buffer, level) {
    const out = speaker();
    await Promise.race([out.resume(), new Promise((_, no) => setTimeout(no, 700, new Error('no speaker')))]); // then Steam's sound plays instead
    compose(out, buffer, level, out.currentTime + .05, settings.number('Sound volume', 50) / 50);
  }
  // A common achievement is Steam's sound as it is. Each rarer one builds on it: bells, then a warm chord, then a rising shimmer.
  // Steam's sound settles on F major about .3 s in, so everything here is in F.
  const F = 349.23, NOTE = { f: 1, g: 9 / 8, a: 5 / 4, c: 3 / 2 };
  const pitch = (name, octave = 0) => F * NOTE[name] * 2 ** octave;
  function compose(ctx, buffer, level, at, volume) {
    const main = ctx.createGain();
    main.gain.value = volume;
    main.connect(ctx.destination);
    const play = (speed, loud, start, to) => {
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = buffer; source.playbackRate.value = speed; gain.gain.value = loud;
      source.connect(gain).connect(to); source.start(start);
    };
    play(1, 1, at, main);
    if (!level) return;

    // a room for it to ring in, bigger for rarer ones
    const seconds = [0, 1.3, 2.1, 3.2][level], size = Math.round(ctx.sampleRate * seconds);
    const hall = ctx.createBuffer(2, size, ctx.sampleRate);
    for (const side of [0, 1]) {
      const data = hall.getChannelData(side);
      let soft = 0;
      for (let i = 0; i < size; i++) { soft += ((Math.random() * 2 - 1) - soft) * .45; data[i] = soft * (1 - i / size) ** 3.2; }
    }
    const room = ctx.createConvolver(), wet = ctx.createGain();
    room.buffer = hall; wet.gain.value = [0, .32, .42, .5][level];
    room.connect(wet).connect(main);
    play(1, .5, at, room);

    const bell = (tone, start, loud, pan = 0, ring = 1.1) => {
      const place = ctx.createStereoPanner();
      place.pan.value = pan;
      place.connect(main); place.connect(room);
      for (const [times, part, fade] of [[1, 1, 1], [2, .28, .6], [3.01, .1, .35], [5.4, .045, .16]]) { // a struck glass bar
        const wave = ctx.createOscillator(), gain = ctx.createGain();
        wave.frequency.value = tone * times;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(loud * part, start + .006);
        gain.gain.exponentialRampToValueAtTime(.0001, start + ring * fade);
        wave.connect(gain).connect(place); wave.start(start); wave.stop(start + ring * fade + .05);
      }
    };
    const chord = (tones, start, loud, swell, hold, bright) => {
      const filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(300, start);
      filter.frequency.exponentialRampToValueAtTime(bright, start + swell);
      filter.frequency.exponentialRampToValueAtTime(350, start + swell + hold);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(loud, start + swell);
      gain.gain.setTargetAtTime(0, start + swell + hold * .3, hold * .3);
      filter.connect(gain); gain.connect(main); gain.connect(room);
      for (const tone of tones) for (const drift of [-6, 5]) {
        const wave = ctx.createOscillator();
        wave.type = 'sawtooth'; wave.frequency.value = tone; wave.detune.value = drift;
        wave.connect(filter); wave.start(start); wave.stop(start + swell + hold * 2.200);
      }
    };
    const land = at + .3; // where Steam's sound opens up

    if (level === 1) { // silver: three clear bells on top
      bell(pitch('c', 1), land, .085, -.25);
      bell(pitch('f', 2), land + .12, .095, .25, 1.3);
      bell(pitch('a', 2), land + .24, .06, 0, 1.6);
      return;
    }
    if (level === 2) { // gold: four bells climbing over a warm chord
      chord([pitch('f', -1), pitch('c', -1), pitch('a'), pitch('c')], land - .1, .022, .28, 1, 2600);
      [['f', 1], ['a', 1], ['c', 1], ['f', 2]].forEach(([name, octave], i) => bell(pitch(name, octave), land + i * .105, .08 + i * .012, -.35 + i * .23, 1.2 + i * .2));
      bell(pitch('f', -1), land, .12, 0, 1.5);
      return;
    }
    // ultra rare: a rush upwards, a longer climb, then it lands a second time, higher
    const air = ctx.createBufferSource(), sweep = ctx.createBiquadFilter(), rush = ctx.createGain();
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), grain = noise.getChannelData(0);
    for (let i = 0; i < grain.length; i++) grain[i] = Math.random() * 2 - 1;
    air.buffer = noise; sweep.type = 'bandpass'; sweep.Q.value = 1.6;
    sweep.frequency.setValueAtTime(700, land); sweep.frequency.exponentialRampToValueAtTime(7500, land + .75);
    rush.gain.setValueAtTime(.0001, land); rush.gain.exponentialRampToValueAtTime(.06, land + .7); rush.gain.exponentialRampToValueAtTime(.0001, land + .98);
    air.connect(sweep).connect(rush); rush.connect(main); rush.connect(room); air.start(land); air.stop(land + 1);
    chord([pitch('f', -1), pitch('c', -1), pitch('a'), pitch('c')], land - .1, .02, .8, .5, 2400);
    [['f', 1], ['a', 1], ['c', 1], ['f', 2], ['a', 2], ['c', 2]].forEach(([name, octave], i) => bell(pitch(name, octave), land + i * .115, .07 + i * .005, i % 2 ? .4 : -.4, 1.1));
    const top = land + .8;
    chord([pitch('f', -2), pitch('f', -1), pitch('c', -1), pitch('a'), pitch('c'), pitch('g', 1)], top, .03, .05, 1.700, 4200);
    bell(pitch('f', -1), top, .16, 0, 2);
    [['f', 2], ['c', 2], ['f', 3]].forEach(([name, octave], i) => bell(pitch(name, octave), top + i * .03, .1 - i * .022, [-.3, .3, 0][i], 2.200));
    for (let i = 0; i < 9; i++) bell(pitch(['c', 'f', 'a', 'g'][i % 4], i % 4 === 1 ? 4 : 3), top + .22 + i * .085, .02 * (1 - i / 11), i % 2 ? .7 : -.7, .5); // the shimmer, left and right
  }
  function chime(level) {
    speaker();
    const at = audio.currentTime + .25, volume = settings.number('Sound volume', 50) / 100 * .3;
    // two soft bells, and one more for each step of rarity
    [659.26, 987.77, 1318.51, 1567.98, 1975.53].slice(0, 2 + level).forEach((pitch, i) => {
      for (const [times, loud] of [[1, 1], [2.76, .18]]) {
        const tone = audio.createOscillator(), gain = audio.createGain(), start = at + i * .11;
        tone.frequency.value = pitch * times;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(volume * loud, start + .008);
        gain.gain.exponentialRampToValueAtTime(.0001, start + 1.3 / times);
        tone.connect(gain).connect(audio.destination);
        tone.start(start); tone.stop(start + 1.4);
      }
    });
  }

  // ---------- Rarity ----------

  const TIERS = [
    { level: 0, title: 'Achievement unlocked', colour: ['--pane-colour-3-common', '#d2966a'] },
    { level: 1, title: 'Uncommon achievement unlocked', colour: ['--pane-colour-4-uncommon', '#cdd5e0'] },
    { level: 2, title: 'Rare achievement unlocked', colour: ['--pane-colour-5-rare', '#f3c55a'] },
    { level: 3, title: 'Ultra rare achievement unlocked', colour: ['--pane-colour-6-ultra', '#8fdcff'] },
  ];
  const tierOf = (percent) => TIERS[percent === null || percent > 50 ? 0 : percent > 20 ? 1 : percent > 5 ? 2 : 3];
  function rarity(note) {
    const id = attempt(() => note.data.achievement_id()), appid = attempt(() => note.data.appid());
    const known = attempt(() => {
      const { vecHighlight = [], vecUnachieved = [], vecAchievedHidden = [] } = window.appDetailsStore.GetAppDetails(appid).achievements;
      return [...vecHighlight, ...vecUnachieved, ...vecAchievedHidden].find((one) => one.strID === id)?.flAchieved;
    });
    const percent = known || attempt(() => note.data.global_achieved_pct());
    return percent > 0 && percent <= 100 ? percent : null;
  }

  // ---------- Where it goes ----------

  const CARD = [430, 92], ROOM = 26; // the card, and room around it for its glow
  function screenFor(appid) {
    if (appid) {
      const overlays = attempt(() => [...window.SteamUIStore.WindowStore.OverlayWindows], []);
      const mine = overlays.find((one) => [one.appid, one.m_unAppID, one.params?.appid, one.params?.unAppID, one.params?.nAppID].includes(appid)) ?? overlays[0];
      const { nScreenWidth: width, nScreenHeight: height } = mine?.params ?? {};
      return width && height ? { left: 0, top: 0, width, height } : null;
    }
    const box = attempt(() => window.FocusedAppWindowStore.GetDefaultMonitorDimensions().m_usable);
    return box?.m_nWidth ? { left: box.m_nLeft, top: box.m_nTop, width: box.m_nWidth, height: box.m_nHeight } : null;
  }
  function spot(appid, steams) {
    const scale = settings.number('Size', 120) / 100;
    const width = Math.round((CARD[0] + ROOM * 2) * scale), height = Math.round((CARD[1] + ROOM * 2) * scale);
    const box = screenFor(appid);
    const where = settings.get('Position', 'Top centre');
    let x, y;
    if (where === "Steam's corner" || !box) {
      // Steam says where its own small card would go: keep to that corner
      [x, y] = steams ?? [0, 0];
      const right = box ? x > box.left + box.width / 2 : true, low = box ? y > box.top + box.height / 2 : true;
      if (right) x -= width - 283 - ROOM * scale; else x -= ROOM * scale;
      if (low) y -= height - 70 - ROOM * scale; else y -= ROOM * scale;
    } else {
      const edge = settings.number('Gap from the edge', 24) - ROOM * scale;
      x = /left/.test(where) ? box.left + edge : /right/.test(where) ? box.left + box.width - width - edge : box.left + (box.width - width) / 2;
      y = /Bottom/.test(where) ? box.top + box.height - height - edge : box.top + edge;
    }
    return { x: Math.round(x), y: Math.round(y), width, height, scale };
  }

  // ---------- The card ----------

  const picture = (url) => {
    if (!url) return '';
    return attempt(() => new URL(url, window.location.href).href.replace(/["\\\n]/g, encodeURIComponent), '');
  };
  const TROPHY = 'M7 4h10v2h3v2.500a4.500 4.500 0 01-4 4.470A5 5 0 0113 15.900V18h3v2H8v-2h3v-2.100a5 5 0 01-3-2.930A4.500 4.500 0 014 8.500V6h3zm0 4H6v.5c0 1 .4 1.800 1 2.300zm10 0v2.800c.6-.5 1-1.300 1-2.300V8z';

  function build(popup, { note, appid }) {
    const win = popup.window, doc = win.document;
    const make = (tag, cls, text) => {
      const node = doc.createElement(tag);
      if (cls) node.className = cls;
      if (text) node.textContent = text;
      return node;
    };
    const game = attempt(() => note.data.appid(), 0);
    const app = attempt(() => window.appStore.GetAppOverviewByAppID(game));
    const percent = rarity(note);
    const tier = tierOf(settings.on('Colour by rarity') ? percent : null);
    const story = attempt(() => note.data.description(), '');
    const telling = settings.get('Description', 'After the name');

    const host = make('div');
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483000';
    const shade = host.attachShadow({ mode: 'open' });
    shade.append(Object.assign(make('style'), { textContent: css }));

    const stage = make('div', 'stage');
    const card = make('div', 'card');
    card.dataset.level = tier.level;
    card.dataset.back = settings.get('Background', 'Game art') === 'Game art' ? 'art' : 'glass';
    card.style.setProperty('--tier', settings.colour(...tier.colour));
    const back = make('div', 'back');
    const hero = picture(app && attempt(() => window.appDetailsStore.GetHeroImage(app).strHeroURL));
    const image = picture(attempt(() => note.data.image_url()));
    if (hero || image) back.style.backgroundImage = `url("${hero || image}")`;
    if (!hero) card.dataset.back = 'glass';

    const face = make('div', 'face');
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', TROPHY); path.setAttribute('fill-rule', 'evenodd');
    svg.append(path);
    face.append(svg);
    if (image) { const img = make('img'); img.alt = ''; img.src = image; face.append(img); }
    const holder = make('div', 'holder');
    holder.append(face);
    if (percent !== null && settings.on('Show how rare it is')) holder.append(make('span', 'percent', `${percent < 10 ? percent.toFixed(1) : Math.round(percent)}%`));

    const words = make('div', 'words');
    const first = make('div', 'part first');
    first.append(make('small', '', tier.title), make('b', '', attempt(() => note.data.name(), '')));
    words.append(first);
    if (story && telling === 'Under the name') { first.classList.add('three'); first.append(make('span', '', story)); }
    const second = story && telling === 'After the name' ? make('div', 'part second') : null;
    if (second) { second.append(make('p', '', story)); words.append(second); }

    card.append(back, make('div', 'veil'), holder, words, make('div', 'rim'));
    stage.append(make('div', 'glow'), card);
    stage.firstChild.style.setProperty('--tier', settings.colour(...tier.colour));
    shade.append(stage);
    host.setAttribute('role', 'alert');

    // a click does what it does on Steam's own card: opens the game's achievements
    card.addEventListener('click', () => attempt(() => (doc.querySelector('.PqHuV1F7Sv8-') ?? doc.querySelector('.TGHZjszXouA-')).click()));

    // Steam keeps placing its small card: place this one instead
    let steams = null, timers = [], started = false;
    const steamWindow = attempt(() => win.SteamClient.Window);
    const move = steamWindow?.MoveTo?.bind(steamWindow), size = steamWindow?.ResizeTo?.bind(steamWindow);
    let dpi;
    const place = () => {
      if (!move || !size) return;
      const at = spot(appid, steams);
      stage.style.zoom = at.scale;
      move(at.x, at.y, ...(dpi === undefined ? [] : [dpi]));
      size(at.width, at.height, ...(dpi === undefined ? [] : [dpi]));
    };
    let wrapped = false;
    attempt(() => {
      steamWindow.MoveTo = (x, y, scale) => { steams = [x, y]; dpi = scale; place(); };
      steamWindow.ResizeTo = () => {};
      wrapped = steamWindow.MoveTo !== move && String(steamWindow.ResizeTo).includes('=>');
    });

    const later = (ms, fn) => timers.push(win.setTimeout(fn, ms));
    return {
      start() {
        if (started) return;
        started = true;
        doc.documentElement.style.background = 'transparent';
        for (const child of doc.body.children) child.style.setProperty('visibility', 'hidden', 'important'); // Steam's card stays, unseen
        doc.body.append(host);
        dpi ??= attempt(() => window.FocusedAppWindowStore.GetDefaultMonitorDimensions().m_flDPI) || undefined;
        place();
        if (!wrapped) for (let t = 16; t < life(); t += t < 700 ? 16 : 250) later(t, place); // couldn't take over: move it back each time
        const quick = settings.get('Opening', 'Badge first') !== 'Badge first';
        const end = life() - 80, open = quick ? 120 : 1450;
        stage.dataset.opening = quick ? 'slide' : 'badge';
        stage.dataset.edge = /Bottom/.test(settings.get('Position', 'Top centre')) ? 'low' : 'high';
        later(60, () => { stage.dataset.now = 'badge'; });
        later(open, () => { stage.dataset.now = 'card'; });
        const shut = end - (quick ? 420 : 900);
        if (second) later(open + (shut - open) * .48, () => { stage.dataset.now = 'story'; });
        later(shut, () => { stage.dataset.now = 'close'; });
        if (!quick) later(end - 360, () => { stage.dataset.now = 'gone'; });
      },
      stop() { timers.forEach((id) => attempt(() => win.clearTimeout(id))); host.remove(); },
    };
  }

  // ---------- Steam's pop-up windows ----------

  const numberOf = (popup) => String(attempt(() => popup.m_strName, '') || attempt(() => popup.window.document.title, '')).match(/^notificationtoasts_(?:uid\d+-)?(.+?)(?:_desktop)?$/)?.[1];
  function opened(popup) {
    const id = numberOf(popup), found = id && waiting.get(id);
    if (!found) return;
    waiting.delete(id);
    const card = attempt(() => build(popup, found));
    if (card) cards.set(id, card);
    setTimeout(() => cards.delete(id), life() + 5000);
  }
  const created = attempt(() => window.g_PopupManager.AddPopupCreatedCallback((popup) => attempt(() => opened(popup))));
  undo.push(() => (created?.Unregister ?? created?.unregister)?.call(created));

  // ---------- Try it ----------

  let tries = 0;
  async function tryIt() {
    let app = null;
    for (const one of attempt(() => window.appStore.allApps, [])) {
      if (one.rt_last_time_played && one.app_type & 1 && !(app?.rt_last_time_played > one.rt_last_time_played)
        && attempt(() => window.appDetailsStore.GetAppDetails(one.appid).achievements.vecHighlight.length)) app = one;
    }
    const all = attempt(() => window.appDetailsStore.GetAppDetails(app.appid).achievements.vecHighlight, []);
    const level = tries % 4; // a different rarity each time, so you see every colour
    const one = all.length ? all[Math.floor(Math.random() * all.length)] : { strID: '', strName: 'First of many', strDescription: 'See what an achievement looks like', strImage: '' };
    const values = { appid: app?.appid ?? 0, achievement_id: '', name: one.strName, description: one.strDescription, image_url: one.strImage, achieved: true,
      rtime_unlocked: Math.floor(Date.now() / 1000), global_achieved_pct: [63, 34, 12, 2.4][level], current_progress: 0, min_progress: 0, max_progress: 0 };
    tries++;
    const data = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, () => value]));
    store.m_rgNotificationToasts.push({ notificationID: 910000 + tries, rtCreated: values.rtime_unlocked, eType: 5, nToastDurationMS: 5000, eSource: 1, data, bNewIndicator: true });
    if (store.m_rgNotificationToasts.length === 1) store.DispatchNextToast();
  }
  const changed = ({ detail }) => { if (detail.changed.includes('Show me one now') && detail.before['Show me one now'] !== undefined) tryIt().catch((error) => console.warn('[Pane]', error)); };
  window.addEventListener('pane-settings', changed);
  undo.push(() => window.removeEventListener('pane-settings', changed));

  window.__paneAchievements = { tryIt, spot, compose, stop() { undo.forEach((fn) => attempt(fn)); cards.forEach((card) => card.stop()); cards.clear(); } };
})();
