// Pane — starting a game. Steam goes down to the taskbar while the game's artwork comes up over the screen, and the artwork fades into the game when its window is there.
// Nothing is covered until Steam is really starting the game, so updates, cloud saves and questions show as they always did.
// The artwork sits in a clear window that can't be given the keyboard. It goes when the game is there, when anything goes wrong, when you click it, or after 15 seconds at the very most.
(() => {
  window.__paneTakeoff?.stop();
  const apps = window.SteamClient?.Apps, sessions = window.SteamClient?.GameSessions;
  if (!apps?.RegisterForGameActionStart || !sessions?.RegisterForAppLifetimeNotifications) return;
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const option = (name) => attempt(() => window.PLUGIN_LIST.core.conditionals.Pane[name]);
  const still = () => option('Animations') === 'no' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const main = () => attempt(() => [...window.g_PopupManager.GetPopups()].find((p) => /^SP Desktop_/.test(p.m_strName)).window);
  const LONGEST = 15000, UNSURE = 7000, SHORTEST = 1700; // how long the artwork may stay

  const appOf = (gameid) => attempt(() => window.appStore.GetAppOverviewByGameID(gameid)) ?? attempt(() => window.appStore.GetAppOverviewByAppID(Number(BigInt(gameid) & 0xffffffn)));
  const isGame = (app) => !!app && (app.app_type === 1 || app.app_type === 8 || app.app_type === 1073741824); // games, demos, and games you added yourself
  const heroOf = (app) => attempt(() => window.appDetailsStore.GetHeroImage(app).strHeroURL, '');
  const logoOf = (app) => attempt(() => window.appDetailsStore.GetLogoImages(app).rgLogoImages[0], '');
  const inGame = (app) => attempt(() => [...window.SteamUIStore.WindowStore.OverlayWindows].some((one) => [one.appid, one.m_unAppID, one.params?.appid, one.params?.unAppID, one.params?.nAppID].includes(app.appid)), false); // Steam is drawing inside it

  // ---------- Steam, down and back up ----------

  let lowered = false;
  async function lower() {
    const view = main()?.SteamClient.Window;
    if (!view?.Minimize || main().document.hidden || await Promise.resolve(attempt(() => view.IsWindowMinimized(), false))) return;
    lowered = true;
    view.Minimize();
  }
  async function raise() {
    if (!lowered) return;
    lowered = false;
    const view = main()?.SteamClient.Window;
    if (view && await Promise.resolve(attempt(() => view.IsWindowMinimized(), false))) attempt(() => view.BringToFront()); // you may have opened it yourself since
  }

  // ---------- The artwork ----------

  const CSS = `
    .takeoff { position: absolute; inset: 0; overflow: hidden; opacity: 0; cursor: default; background: #0b0b10; }
    .takeoff-art { position: absolute; inset: -3%; }
    .takeoff-art img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity .35s; } .takeoff-art img.in { opacity: 1; }
    .takeoff::after { content: ""; position: absolute; inset: 0; background: radial-gradient(ellipse at center, rgba(8, 8, 13, .34), rgba(8, 8, 13, .12) 45%, rgba(8, 8, 13, .55)); }
    .takeoff-name { position: absolute; inset: 0; z-index: 1; display: flex; align-items: center; justify-content: center; opacity: 0; }
    .takeoff-name img { max-width: min(36vw, 900px); max-height: 32vh; object-fit: contain; filter: drop-shadow(0 6px 34px rgba(0, 0, 0, .55)); }
    .takeoff-name b { max-width: 70vw; text-align: center; font-size: clamp(34px, 4.4vw, 84px); line-height: 1.1; font-weight: 700; color: #f6f6fb; text-shadow: 0 4px 34px rgba(0, 0, 0, .6); }`;
  const UP = 'cubic-bezier(.2, .8, .25, 1)';

  async function screen() { // the whole of your main screen, in real pixels. Games open there
    const d = await window.SteamClient.Window.GetDefaultMonitorDimensions();
    if (!(d?.nFullWidth > 0 && d.nFullHeight > 0)) throw new Error('no screen');
    return { rect: { x: d.nFullLeft, y: d.nFullTop, w: d.nFullWidth, h: d.nFullHeight }, size: d.flHorizontalScale || 1 };
  }
  function pictureInto(doc, node, sources) { // the first is there at once, and a sharper one takes over when it's ready
    for (const src of sources.filter(Boolean)) { const image = doc.createElement('img'); image.alt = ''; image.onload = () => image.classList.add('in'); image.onerror = () => image.remove(); image.src = src; node.append(image); }
  }
  const sharper = (src) => (/library_hero\.jpg/.test(src) ? src.replace('library_hero.jpg', 'library_hero_2x.jpg') : '');

  async function curtain(app) {
    const hero = heroOf(app), logo = logoOf(app);
    const { rect, size } = await screen();
    const stage = await window.__paneOpening.clearWindow(rect, size, 512); // 512: it can't be given the keyboard
    const { doc } = stage, make = (cls, ...kids) => { const node = doc.createElement('div'); node.className = cls; node.append(...kids); return node; };
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: CSS }));
    const art = make('takeoff-art'), name = make('takeoff-name'), sheet = make('takeoff', art, name), calm = still();
    pictureInto(doc, art, [hero, sharper(hero)]);
    const words = () => name.replaceChildren(Object.assign(doc.createElement('b'), { textContent: app.display_name ?? '' }));
    const mark = logo ? Object.assign(doc.createElement('img'), { alt: '', onerror: words, src: logo }) : null;
    if (mark) name.append(mark); else words();
    doc.body.append(sheet);
    await Promise.race([Promise.all([attempt(() => art.firstChild.decode().catch(() => {})), attempt(() => mark.decode().catch(() => {}))]), wait(500)]);
    let leaving = null;
    return {
      sheet,
      up() {
        stage.view.ShowWindow();
        sheet.animate([{ opacity: 0, ...(calm ? {} : { transform: 'translateY(9%) scale(1.04)' }) }, { opacity: 1, ...(calm ? {} : { transform: 'none' }) }], { duration: calm ? 400 : 850, easing: UP, fill: 'forwards' });
        name.animate([{ opacity: 0, ...(calm ? {} : { transform: 'translateY(46px) scale(.95)' }) }, { opacity: 1, transform: 'none' }], { duration: calm ? 400 : 900, delay: calm ? 0 : 320, easing: UP, fill: 'forwards' });
        if (!calm) art.animate([{ transform: 'scale(1.07)' }, { transform: 'scale(1)' }], { duration: 16000, easing: 'cubic-bezier(.1, .5, .4, 1)', fill: 'forwards' });
      },
      away(time = 1000) {
        return leaving ??= (async () => {
          sheet.style.pointerEvents = 'none';
          name.animate([{ opacity: getComputedStyle(name).opacity }, { opacity: 0, ...(calm ? {} : { transform: 'scale(1.06)' }) }], { duration: time * .6, easing: 'ease-out', fill: 'forwards' });
          sheet.animate([{ opacity: getComputedStyle(sheet).opacity }, { opacity: 0, ...(calm ? {} : { transform: 'scale(1.05)' }) }], { duration: time, easing: 'cubic-bezier(.4, 0, .4, 1)', fill: 'forwards' });
          await wait(time + 40);
          stage.close();
        })();
      },
    };
  }

  // ---------- A launch ----------

  let flight = null; // the one that's on
  async function takeoff(app, { gameid, pretend = false } = {}) {
    if (flight) return;
    const me = flight = { app, over: false, seen: false, done: false };
    const art = option('Artwork as games start') !== 'no', down = option('Minimise Steam for games') !== 'no';
    let picture = null;
    const finish = async (time) => { if (me.over) return; me.over = true; await picture?.away(time); if (flight === me) flight = null; };
    me.cancel = () => { finish(260); raise(); };
    try {
      if (art) picture = await curtain(app);
      if (me.over) { picture?.away(1); if (flight === me) flight = null; return; }
      if (down) lower();
      if (!picture) { me.over = true; flight = null; return; }
      picture.sheet.addEventListener('pointerdown', () => finish(320));
      picture.up();
      const began = Date.now(), up = () => Date.now() - began;
      while (!me.over) {
        await wait(120);
        const there = pretend ? up() > 2300 : inGame(app) || me.done;
        if ((there && up() > SHORTEST) || up() > (me.seen && !me.done ? LONGEST : UNSURE)) break;
      }
      if (me.over) return;
      if (!pretend) attempt(() => Promise.resolve(apps.RaiseWindowForGame(gameid)).catch(() => {})); // the game has the keyboard, not whatever was behind Steam
      await wait(pretend ? 0 : 450); // its first picture
      await finish(1000);
    } catch (error) { console.warn('[Pane]', error); await finish(1); }
    if (pretend) { await wait(500); raise(); }
  }

  const launches = new Map(), running = new Set(), hooks = [];
  const hook = (on, name, fn) => { const one = attempt(() => on[name](fn)); if (one) hooks.push(one); };
  const STARTING = /^(CreatingProcess|WaitingGameWindow)$/;
  hook(apps, 'RegisterForGameActionStart', (id, gameid, action) => {
    const app = action === 'LaunchApp' && appOf(gameid);
    if (!isGame(app)) return;
    launches.set(id, { app, gameid });
    for (const src of [heroOf(app), logoOf(app)]) if (src) new Image().src = src;
  });
  const step = (id, gameid, action, task) => {
    const one = launches.get(id);
    if (one && task === 'Completed' && flight?.app === one.app && flight.seen && Date.now() - flight.seen > 400) flight.done = true; // it waited for the window, which is there now. On most PCs it doesn't wait, so this says nothing
    if (!one || !STARTING.test(task) || !main()) return;
    if (!one.off) { one.off = true; takeoff(one.app, one); }
    if (flight?.app === one.app && task === 'WaitingGameWindow') flight.seen = Date.now();
  };
  hook(apps, 'RegisterForGameActionTaskChange', step);
  const wrong = (id) => { const one = launches.get(id); if (one && flight?.app === one.app) flight.cancel(); };
  hook(apps, 'RegisterForGameActionShowError', wrong);
  hook(apps, 'RegisterForGameActionUserRequest', (id, gameid, action, task) => { if (task === 'CreatingProcess') step(id, gameid, action, task); else wrong(id); }); // Steam has a question. It asks itself this one, every time
  hook(apps, 'RegisterForGameActionEnd', (id) => { const one = launches.get(id); launches.delete(id); if (one) setTimeout(() => { if (!running.size && !flight) raise(); }, 12000); }); // it never started, or you stopped it
  hook(sessions, 'RegisterForAppLifetimeNotifications', (note) => {
    if (note.bRunning) { running.add(note.unAppID); return; } // its other number isn't always the same when it closes
    running.delete(note.unAppID);
    if (option('Steam comes back after') === 'no') { lowered = false; return; }
    setTimeout(() => { if (!running.size && !flight) raise(); }, 1800); // some games start a launcher, which starts the game
  });

  const pretend = () => { const app = attempt(() => window.appStore.allApps, []).filter(isGame).filter((one) => heroOf(one)).sort((a, b) => (b.rt_last_time_played ?? 0) - (a.rt_last_time_played ?? 0))[0]; if (app) takeoff(app, { pretend: true }); };
  const changed = ({ detail }) => { if (detail.changed.includes('Show me a game starting') && detail.before['Show me a game starting'] !== undefined) pretend(); };
  window.addEventListener('pane-settings', changed);

  window.__paneTakeoff = { takeoff, pretend, get flight() { return flight; }, stop() { flight?.cancel(); for (const one of hooks) attempt(() => (one.unregister ?? one.Unregister).call(one)); window.removeEventListener('pane-settings', changed); } };
})();
