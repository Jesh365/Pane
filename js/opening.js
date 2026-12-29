// Pane — how Steam arrives and leaves. It's drawn in a clear window of its own, laid over the screen, so nothing about Steam's own windows moves:
//   starting: Steam's logo turns into you in a small box, the box grows to the size of Steam's window, and the view opens out onto the library
//   closing:  the view closes in on you, you turn back into Steam's logo, and everything shrinks to a circle behind it
// Steam's big window waits, small, behind the box until then. The size and place you gave it are kept: nothing in between is saved.
// If any of this can't be done, or takes too long, the clear window is closed and Steam opens and closes as it always did.
(() => {
  window.__paneOpening?.stop?.();
  const store = window.g_PopupManager;
  if (!store?.GetRestoreDetails || !store.SetRestoreDetails) return;
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const HERE = document.currentScript?.src ?? 'https://millennium.host/v1/themes/Pane/js/opening.js';
  const PLACE = 'Window_SteamDesktop', MAIN = /^SP Desktop_/, SMALL = /^SP DesktopLoginWindow/;
  const option = (name) => attempt(() => window.PLUGIN_LIST.core.conditionals.Pane[name]);
  const still = () => option('Animations') === 'no' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saved = (key, fallback) => attempt(() => JSON.parse(localStorage.getItem(key)), fallback);
  const sound = (name) => attempt(() => window.__paneMusic.sound(name));
  const css = fetch(new URL('../css/main.css', HERE)).then((r) => r.text()).catch(() => '');

  // ---------- What it says ----------

  const HELLO = {
    night: ['Still up?', 'One more game?', 'The night shift', 'It’s quiet at this hour', 'Sleep can wait'],
    morning: ['Good morning', 'Rise and shine', 'Coffee first, then games', 'Early start today', 'New day, new save'],
    day: ['Good afternoon', 'Back for more?', 'Ready when you are', 'Time for a quick one', 'Your games missed you'],
    evening: ['Good evening', 'It’s game night', 'Feet up, controller out', 'That’s the day done', 'Time to unwind'],
  };
  const BYE = {
    night: ['Goodnight', 'Sleep well', 'Get some rest', 'Lights out', 'See you tomorrow'],
    other: ['See you later', 'Good game', 'Until next time', 'Progress saved', 'Take care out there'],
    again: ['Back in a moment'],
  };
  const hours = () => { const hour = new Date().getHours(); return hour < 5 ? 'night' : hour < 12 ? 'morning' : hour < 20 ? 'day' : 'evening'; };
  function pick(list, key) { // a different one each time
    const last = attempt(() => localStorage.getItem(key));
    const rest = list.filter((line) => line !== last), line = rest[Math.floor(Math.random() * rest.length)] ?? list[0];
    attempt(() => localStorage.setItem(key, line));
    return line;
  }
  const hello = () => pick(HELLO[hours()], 'pane-hello-line');
  const goodbye = (again) => pick(again ? BYE.again : BYE[['night', 'evening'].includes(hours()) ? 'night' : 'other'], 'pane-bye-line');

  // you, as Steam knows you. Kept from last time, so it's there straight away
  function you() {
    const persona = attempt(() => window.g_FriendsUIApp.FriendStore.self.persona);
    const now = { name: attempt(() => persona.m_strPlayerName, ''), face: attempt(() => persona.avatar_url_full, '') };
    if (now.name && now.face) { attempt(() => localStorage.setItem('pane-you', JSON.stringify(now))); return now; }
    return saved('pane-you', {});
  }

  // ---------- The picture ----------

  function build(doc, line) {
    const el = (tag, cls, ...inside) => { const node = doc.createElement(tag); if (cls) node.className = cls; node.append(...inside); return node; };
    const view = doc.defaultView;
    attempt(() => view.CSS.registerProperty({ name: '--lit', syntax: '<color>', inherits: true, initialValue: '#c9ccff' })); // so these can change smoothly. They fail the second time, which is fine
    attempt(() => view.CSS.registerProperty({ name: '--pane-hole', syntax: '<length>', inherits: false, initialValue: '0px' }));
    const last = attempt(() => window.__paneEverywhere.now, {}), before = saved('pane-last', {});
    const tiny = last.tiny || before.tiny, accent = last.accent || before.accent || '#c9ccff';

    // Steam's logo: the first frame of the one it starts with, which hasn't got its ring yet
    const logo = el('canvas'), drawing = new view.Image();
    logo.width = logo.height = 210;
    const drawn = new Promise((done) => { drawing.onload = () => { attempt(() => logo.getContext('2d').drawImage(drawing, 0, 0, 210, 210)); done(); }; drawing.onerror = done; });
    drawing.src = 'https://steamloopback.host/images/steam_spinner.png';

    const image = el('img'); image.alt = '';
    const name = el('b');
    const middle = el('div', 'pane-hello-middle', el('div', 'pane-hello-halo'), el('div', 'pane-hello-ring'),
      el('div', 'pane-hello-face', el('div', 'pane-hello-mark', logo), image), el('div', 'pane-hello-words', el('span', '', line), name));
    const sheet = el('div', 'pane-hello', el('div', 'pane-hello-back'), el('div', 'pane-hello-glow'), middle);
    sheet.setAttribute('role', 'status');
    sheet.style.setProperty('--lit', accent);
    if (tiny) sheet.style.setProperty('--tiny', `url("${tiny}")`);
    const fill = () => {
      const me = you();
      if (me.name && name.textContent !== me.name) name.textContent = me.name;
      if (me.face && image.src !== me.face) image.src = me.face;
    };
    image.onerror = () => image.remove();
    fill();
    const filling = setInterval(fill, 250);
    const ready = Promise.race([Promise.all([drawn, image.decode?.().catch(() => {})]), wait(700)]);
    return { sheet, middle, ready, stop: () => clearInterval(filling) };
  }
  // the lights turn by the clock, so two windows showing the same picture are always at the same point
  const inStep = (doc) => { for (const turning of doc.getAnimations()) if (attempt(() => turning.effect.getTiming().iterations) === Infinity) attempt(() => { turning.startTime = doc.timeline.currentTime - Date.now() % 5460000; }); };
  const HOLE = 'cubic-bezier(.7, 0, .2, 1)';
  function openHole({ sheet, middle }, time) {
    const far = Math.hypot(sheet.clientWidth, sheet.clientHeight) / 2 + 160, how = { duration: time, easing: HOLE, fill: 'forwards' };
    sheet.style.pointerEvents = 'none';
    sheet.classList.add('opening');
    middle.animate([{ scale: 1, opacity: 1 }, { opacity: 0, offset: .45 }, { scale: 1.5, opacity: 0 }], how);
    return sheet.animate([{ '--pane-hole': '0px' }, { '--pane-hole': `${far}px` }], how);
  }

  // ---------- Places ----------
  // Steam writes a window's place as 1&x=…&y=…&w=…&h=… with the place it has when maximised after that. They're real pixels

  const read = (text) => {
    const n = Object.fromEntries([...String(text ?? '').matchAll(/(\w+)=(-?\d+)/g)].map(([, name, value]) => [name, Number(value)]));
    if (!(n.w > 0 && n.h > 0)) return null;
    return n.max && n.maxW > 0 ? { x: n.maxX, y: n.maxY, w: n.maxW, h: n.maxH } : { x: n.x, y: n.y, w: n.w, h: n.h };
  };
  const write = (r) => `1&x=${Math.round(r.x)}&y=${Math.round(r.y)}&w=${Math.round(r.w)}&h=${Math.round(r.h)}`;
  const isMax = (text) => /\bmax=1\b/.test(text);
  const swapNormal = (text, rect) => text.replace(/^.*?(?=&max=1)/, write(rect));
  const placeOf = async (view) => Promise.race([Promise.resolve(attempt(() => view.GetWindowRestoreDetails(), '')).catch(() => ''), wait(400)]);

  // ---------- A clear window ----------

  const CLEAR = 4194304 | 256 | 16384 | 262144 | 33554432 | 8192 | 8; // see-through, no shadow, corners or taskbar button, above the rest
  async function clearWindow(rect, size, more = 0) {
    const page = original.open.call(window, `about:blank?createflags=${CLEAR | more}&browserType=4&minwidth=50&minheight=50`, `pane_stage_${Date.now()}_${Math.random()}`,
      `width=${Math.round(rect.w / size)},height=${Math.round(rect.h / size)},left=${Math.round(rect.x / size)},top=${Math.round(rect.y / size)},resizeable,status=0,toolbar=0,menubar=0,location=0`);
    const view = page?.SteamClient?.Window;
    if (!view?.ShowWindow || !view.RestoreWindowSizeAndPosition) { attempt(() => page.close()); throw new Error('no clear window'); }
    const doc = page.document;
    doc.write('<!DOCTYPE html><html data-pane-hello><head><title>Steam</title></head><body></body></html>');
    doc.close();
    for (const link of document.querySelectorAll('head link[rel="stylesheet"]')) doc.head.append(doc.importNode(link, true)); // for Steam's own typeface
    const style = doc.createElement('style');
    style.textContent = `${await css}
      html, body { margin: 0 !important; width: 100%; height: 100%; overflow: hidden !important; background: none transparent !important; }
      html::before, html::after, body::before, body::after { content: none !important; }
      body { font-family: "Motiva Sans", Inter, Helvetica, sans-serif; }
      .pane-stage-box { position: absolute; overflow: hidden; background: #0c0c11; border-radius: 14px; }
      .pane-stage-box .pane-hello { position: absolute; }`;
    doc.head.append(style);
    await Promise.race([new Promise((done) => page.addEventListener('message', (event) => { if (event.data === 'popup-created') done(); })), wait(120)]);
    view.RestoreWindowSizeAndPosition(write(rect));
    let shut = false;
    const close = () => { if (shut) return; shut = true; attempt(() => view.HideWindow()); setTimeout(() => attempt(() => view.Close()), 60); };
    setTimeout(close, 150000); // whatever happens, it never stays
    return { page, doc, view, close, isShut: () => shut };
  }
  function box(stage, rect, outer, size) { // where the picture is inside the clear window
    const node = stage.doc.createElement('div');
    node.className = 'pane-stage-box';
    const at = (r) => ({ left: `${(r.x - outer.x) / size}px`, top: `${(r.y - outer.y) / size}px`, width: `${r.w / size}px`, height: `${r.h / size}px` });
    Object.assign(node.style, at(rect));
    stage.doc.body.append(node);
    return { node, at };
  }

  // ---------- Steam's windows ----------

  const original = { get: store.GetRestoreDetails, set: store.SetRestoreDetails, open: window.open };
  let small = null, seen = 0, size = 1; // the small window's place, when it was last there, and how many real pixels make one
  let real = '', frozen = false, waiting = false, act = null, normal = null;
  function find(what) { for (const popup of store.GetPopups()) if (what.test(popup.GetName?.() ?? popup.m_strName)) return popup; return null; }
  const main = () => find(MAIN);

  store.SetRestoreDetails = function (key, text, ...rest) {
    if (key === PLACE && frozen) return;
    if (key === PLACE && normal && isMax(text)) text = swapNormal(text, normal); // your size when it's not maximised, while Steam doesn't know it yet
    return original.set.call(this, key, text, ...rest);
  };
  store.GetRestoreDetails = function (key) {
    const text = original.get.call(this, key);
    if (key !== PLACE || main() || !act || act.over || !small || Date.now() - seen > 5000 || !read(text)) return text;
    const place = read(text), other = read(text.replace(/&max.*$/, '')); // Steam loses a little of the other size's place each time. It stays on the screen this way
    real = isMax(text) && other ? swapNormal(text, { ...other, x: Math.max(other.x, place.x), y: Math.max(other.y, place.y) }) : text;
    frozen = waiting = true;
    return write({ x: small.x + 20, y: small.y + 20, w: small.w - 40, h: small.h - 40 }); // behind the box
  };
  window.open = function (address, name, ...rest) { // the big window has a smallest size, which is lifted until it's shown
    if (waiting && MAIN.test(name)) address = String(address).replace(/\b(minwidth|minheight)=\d+/g, '$1=200');
    return original.open.call(window, address, name, ...rest);
  };

  // while it's small, its page is laid out at its real size, so everything is ready the moment it's shown
  let holding = null;
  function hold() {
    const page = main()?.window, body = page?.document.getElementById('popup_target'), rect = read(real);
    if (!body || holding || !rect) return;
    const before = body.style.cssText, dpr = page.devicePixelRatio || 1;
    body.style.cssText += `;position:fixed!important;left:0;top:0;width:${rect.w / dpr}px!important;height:${rect.h / dpr}px!important`;
    const quiet = (event) => { if (event.isTrusted) event.stopImmediatePropagation(); };
    page.addEventListener('resize', quiet, true);
    holding = () => { holding = null; page.removeEventListener('resize', quiet, true); body.style.cssText = before; page.dispatchEvent(new page.Event('resize')); };
  }
  async function settle() { // the big window goes to exactly where you had it
    if (!waiting) return;
    waiting = false;
    const page = attempt(() => main().window), view = page?.SteamClient.Window, rect = read(real);
    if (!view) { frozen = false; return; }
    if (isMax(real)) { // your other size is put back the first time you restore it
      normal = read(real.replace(/&max.*$/, ''));
      attempt(() => view.RestoreWindowSizeAndPosition(write(rect)));
      attempt(() => view.ToggleMaximize());
      const restored = async () => {
        await wait(60);
        if (!normal || await view.IsWindowMaximized() || await view.IsWindowMinimized()) return;
        const back = normal;
        normal = null;
        page.removeEventListener('resize', restored);
        view.RestoreWindowSizeAndPosition(write(back));
      };
      setTimeout(() => page.addEventListener('resize', restored), 1500);
    } else attempt(() => view.RestoreWindowSizeAndPosition(real));
    attempt(() => view.SetMinSize(1010, 600));
    for (let i = 0; i < 25 && Math.abs(page.innerWidth - rect.w / page.devicePixelRatio) > 4; i++) await wait(30);
    holding?.();
    setTimeout(() => { frozen = false; attempt(() => original.set.call(store, PLACE, real, false)); }, 700);
  }

  // ---------- Starting ----------

  async function start(popup) {
    if (act || option('Welcome') === 'no' || still()) return;
    const quiet = popup.m_bCreateHidden; // started with -silent, as Steam does when Windows starts: no window at all
    if (quiet && option('Skip the first window') !== 'yes') return;
    const me = act = { over: false };
    let first = null, second = null, picture = null;
    const stop = () => { if (me.over) return; me.over = true; first?.close(); second?.close(); picture?.stop(); settle(); attempt(() => main().window.__paneWelcome.lift()); };
    me.stop = stop;
    const page = () => attempt(() => (popup.window.closed ? null : popup.window));
    (async () => { // the small window: where it is, and whether it needs you (to sign in, or to read something)
      while (!me.over && page()) {
        const w = page();
        size = w.devicePixelRatio || 1;
        if (w.innerWidth > 100) { small = { x: Math.round(w.screenX * size), y: Math.round(w.screenY * size), w: Math.round(w.innerWidth * size), h: Math.round(w.innerHeight * size) }; seen = Date.now(); }
        if (!main() && attempt(() => w.document.querySelector('input, form, .DialogButton'))) return stop();
        await wait(150);
      }
    })();
    try {
      for (let i = 0; i < 40 && !small; i++) await wait(50);
      if (!small) return stop();
      const around = { x: small.x - 2, y: small.y - 2, w: small.w + 4, h: small.h + 4 }; // Steam's own first picture is there. This covers it
      first = await clearWindow(around, size);
      picture = build(first.doc, hello());
      const wall = first.doc.createElement('img');
      wall.className = 'pane-hello-wall';
      wall.alt = '';
      wall.src = 'https://steamloopback.host/images/client_login_bg_grid.jpg';
      picture.sheet.querySelector('.pane-hello-back').after(wall);
      picture.sheet.classList.add('carry', quiet ? 'plain' : 'start');
      box(first, around, around, size).node.append(picture.sheet);
      inStep(first.doc);
      let skip;
      const skipped = new Promise((done) => { skip = () => done(true); });
      picture.sheet.addEventListener('pointerdown', () => skip());
      await picture.ready;
      if (me.over) return;
      first.view.ShowWindow();
      const began = Date.now();
      await wait(120);
      picture.sheet.classList.remove('start'); // the logo comes to the middle, and Steam's picture fades
      sound('hello');
      await wait(520);
      picture.sheet.classList.add('known'); // Steam's logo turns into you

      // the library loads behind it
      const there = async () => {
        while (!me.over && !main()?.window) { await wait(100); if (Date.now() - began > 90000) return stop(); }
        hold();
        for (let i = 0; i < 160 && !me.over; i++) { if (attempt(() => main().window.__paneWelcome.libraryThere())) break; await wait(100); }
        await wait(Math.max(200, 2300 - (Date.now() - began)));
      };
      const hurried = await Promise.race([there(), skipped.then(async () => { while (!me.over && !main()?.window) await wait(60); return true; })]);
      if (me.over) return;
      hold();
      picture.sheet.classList.add('ready'); // the ring closes
      await wait(hurried ? 60 : 380);

      // it grows. This needs a clear window as big as Steam's, which takes over from the small one while they look the same
      const to = read(real) ?? around;
      const outer = { x: Math.min(to.x, around.x), y: Math.min(to.y, around.y) };
      outer.w = Math.max(to.x + to.w, around.x + around.w) - outer.x;
      outer.h = Math.max(to.y + to.h, around.y + around.h) - outer.y;
      second = await clearWindow(outer, size);
      const { node, at } = box(second, around, outer, size);
      const old = picture;
      picture = build(second.doc, '');
      picture.sheet.querySelector('.pane-hello-words span').textContent = old.sheet.querySelector('.pane-hello-words span').textContent;
      picture.sheet.classList.add('carry', 'known', 'ready', 'settled');
      node.append(picture.sheet);
      inStep(second.doc);
      await picture.ready;
      if (me.over) return;
      second.view.ShowWindow();
      await wait(140);
      first.close();
      old.stop();
      sound('open');
      if (quiet) attempt(() => main().window.SteamClient.Window.BringToFront());
      const time = hurried ? 420 : 820;
      await Promise.race([node.animate([{ ...at(around), borderRadius: '14px' }, { ...at(to), borderRadius: '10px' }], { duration: time, easing: 'cubic-bezier(.7, 0, .15, 1)', fill: 'forwards' }).finished, wait(time + 500)]);
      await settle();
      const steam = attempt(() => main().window);
      attempt(() => steam.__paneWelcome.lift());
      await wait(120);
      node.style.background = 'none';
      openHole(picture, 900);
      attempt(() => steam.__paneWelcome.arrive(900));
      await wait(930);
    } catch (error) { console.warn('[Pane]', error); }
    stop();
    attempt(() => main().window.focus());
  }

  // ---------- Closing ----------

  async function leave(again) {
    const steam = main()?.window, view = steam?.SteamClient.Window;
    const place = await placeOf(view), rect = read(place);
    if (!rect) return;
    const dpr = steam.devicePixelRatio || 1;
    const stage = await clearWindow(rect, dpr);
    const picture = build(stage.doc, goodbye(again)), { sheet, middle } = picture;
    sheet.classList.add('known', 'opening', 'settled');
    const { node } = box(stage, rect, rect, dpr);
    node.style.background = 'none';
    node.append(sheet);
    inStep(stage.doc);
    const far = Math.hypot(rect.w, rect.h) / dpr / 2 + 160, time = 780, how = { duration: time, easing: HOLE, fill: 'both' };
    await picture.ready;
    const hole = sheet.animate([{ '--pane-hole': `${far}px` }, { '--pane-hole': '-90px' }], how);
    middle.animate([{ scale: 1.6, opacity: 0 }, { opacity: 0, offset: .4 }, { scale: 1, opacity: 1 }], how);
    stage.view.ShowWindow();
    sound('bye');
    attempt(() => steam.__paneWelcome.depart(time));
    await wait(time + 20);
    sheet.classList.remove('opening'); // it's a plain dark sheet from here
    hole.cancel();
    frozen = true;
    attempt(() => view.HideWindow()); // covered now
    await wait(560);
    sheet.classList.add('leaving-now');
    sheet.classList.remove('known'); // back to Steam's logo
    await wait(420);
    const edge = 88; // just outside the ring
    await sheet.animate([{ clipPath: `circle(${far}px at center)` }, { clipPath: `circle(${edge}px at center)` }], { duration: 620, easing: 'cubic-bezier(.6, 0, .15, 1)', fill: 'forwards' }).finished;
    await wait(480);
    await sheet.animate([{ scale: 1, opacity: 1 }, { scale: 1.07, offset: .35 }, { scale: 0, opacity: .6 }], { duration: 380, easing: 'cubic-bezier(.5, 0, .7, .4)', fill: 'forwards' }).finished;
    stage.close();
    picture.stop();
    setTimeout(() => { frozen = false; attempt(() => { view.ShowWindow(); steam.__paneWelcome.back(); }); }, 9000); // Steam should be gone by now. If you kept it open, it comes back
  }

  const made = (popup) => { if (SMALL.test(popup.GetName?.() ?? popup.m_strName)) start(popup).catch((error) => { console.warn('[Pane]', error); act?.stop?.(); }); };
  const watching = store.AddPopupCreatedCallback(made);
  { const now = find(SMALL); if (now && !main()) made(now); }

  window.__paneOpening = {
    get busy() { return !!act && !act.over; }, // the big window leaves its own welcome to this
    build, hello, openHole, inStep, leave, clearWindow,
    canLeave: () => option('Goodbye') !== 'no' && !still() && attempt(() => !main().window.document.hidden, false),
    stop() { act?.stop?.(); store.GetRestoreDetails = original.get; store.SetRestoreDetails = original.set; window.open = original.open; attempt(() => watching.Unregister?.() ?? watching.unregister?.()); },
  };
})();
