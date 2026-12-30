// Pane — from one part of Steam to another. The page you leave moves aside, the backdrop stays where it is, and the next page comes in
// when it's really ready. Store and community pages are made by Steam from nothing each time. That used to show as a blank or half-finished page:
// now it happens out of sight, and the page you're leaving stays until then. js/pages.js does the web pages' own half.
// Only how it looks: the same page opens, a moment later at most, and if anything is odd it simply opens.
(function begin() {
  if (window.localStorage?.getItem('pane-mend') && import.meta.url.startsWith('http')) { const { url } = import.meta; import(new URL('mended.js', url).href).then((mended) => mended.run(url)); return; } // js/mend.js
  window.__panePassage?.stop();
  const steam = window.opener, root = document.documentElement;
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const history = attempt(() => steam.MainWindowBrowserManager.m_history);
  const view = () => attempt(() => steam.MainWindowBrowserManager.m_browser);
  const PAGE = '.XE0-5ReyAJc-', TABS = '.TeJUR2Ktcfk-';
  if (!document.startViewTransition) return;
  if (!history?.push || !view() || !document.querySelector(PAGE)) { // just after a start Steam hasn't made these yet
    const again = setTimeout(begin, 250);
    window.__panePassage = { stop() { clearTimeout(again); delete window.__panePassage; } };
    return;
  }
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const option = (name) => attempt(() => steam.__paneSettings.get(name));
  const off = () => option('Slide between pages') === 'no' || option('Animations') === 'no' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const partOf = (place = '') => (/^\/(browser|store)\b/.test(place) ? 'web' : place.split('/').slice(1, place.startsWith('/library') && !place.startsWith('/library/downloads') ? 2 : 3).join('/'));
  const here = () => partOf(attempt(() => history.location.pathname, ''));
  const tell = (message) => attempt(() => view().PostMessage('Pane.Move', JSON.stringify(message)));

  // ---------- Which way ----------

  const tabs = () => [...document.querySelectorAll(`${TABS} > div`)];
  let pressed = { at: 0, tab: -1 };
  const press = (event) => { const tab = event.target.closest?.(`${TABS} > div`); if (tab) pressed = { at: performance.now(), tab: tabs().indexOf(tab) }; };
  document.addEventListener('click', press, true);
  const way = () => {
    if (performance.now() - pressed.at > 700) return 1;
    const now = tabs().findIndex((tab) => tab.matches('._1CKlUMeUypQ-') || tab.querySelector('._1CKlUMeUypQ-'));
    return now > pressed.tab ? -1 : 1;
  };

  // ---------- The web page, kept out of sight until it's ready ----------
  // It's put below the window rather than hidden, so it can load its pictures and lay itself out

  const AWAY = 6000;
  let arriving = null; // { dir, at, asked, timer }
  const wrapped = new Map();
  // wherever this left the page, it belongs where Steam last put it. Asked again a little later, so it can't be left out of sight
  function settle(again = true) {
    const page = view(), state = wrapped.get(page);
    if (!arriving && state?.last?.[2] > 0) {
      const now = attempt(() => page.GetBounds());
      if (!now || now.y > AWAY / 2) attempt(() => state.real.apply(page, state.last));
    }
    if (again) for (const later of [300, 1200]) setTimeout(() => attempt(() => settle(false)), later);
  }
  function wrap() {
    const page = view();
    if (!page || wrapped.has(page) || typeof page.SetBounds !== 'function') return;
    const real = page.SetBounds, state = { real, last: null };
    page.SetBounds = function (x, y, w, h) {
      state.last = [x, y, w, h];
      if (state.held) return undefined; // its edge is following a drawer
      return real.call(this, x, arriving && w > 0 ? y + AWAY : y, w, h);
    };
    const asked = (address) => {
      if (/^data:/.test(address)) return;
      if (arriving) arriving.asked = true;
      else if (moving && performance.now() - moving.at < 400) { // store to community, say
        const mine = moving;
        tell({ do: 'leave', dir: mine.dir, load: true });
        setTimeout(() => { if (moving === mine) { tell({ do: 'stay' }); moving = null; } }, 2600); // it never went
      }
    };
    const came = (address) => { if (arriving && /^https?:/.test(address) && !ours(address)) arrive(); }; // not a page this theme dresses
    const heard = (name, data) => { if (name === 'Pane.Page' && attempt(() => JSON.parse(data).ready)) arrive(true); };
    const failed = () => arrive();
    const on = { 'start-request': asked, 'start-loading': came, message: heard, 'load-error': failed };
    for (const [name, fn] of Object.entries(on)) attempt(() => page.on(name, fn));
    state.undo = () => { page.SetBounds = real; for (const [name, fn] of Object.entries(on)) attempt(() => page.off(name, fn)); };
    wrapped.set(page, state);
  }
  const ours = (address) => /^https:\/\/((store|help|partner|support)\.steampowered\.com|steamcommunity\.com|(www\.)?steampowered\.com)\/(?!(checkout|login|join)\b)/.test(address);

  // the page you're leaving stays, a step back, until the next one is ready. Then it makes way
  const PART = '::view-transition-old(pane-page)', OUT = 300;
  let moves = [];
  const move = (frames, options) => attempt(() => { moves.push(root.animate(frames, { fill: 'forwards', ...options, pseudoElement: PART })); });
  const forget = () => { for (const one of moves) attempt(() => one.cancel()); moves = []; }; // or they'd still be there next time
  async function arrive(ready = false) {
    const mine = arriving;
    if (mine) {
      if (mine.leaving) return;
      mine.leaving = true;
      clearTimeout(mine.timer);
      if (ready) tell({ do: 'soon' });
      await mine.back; // it may only just have started stepping back
      if (arriving !== mine) return;
      if (mine.pass) {
        move([{ opacity: STEP.opacity, transform: STEP.transform }, { opacity: 0, transform: `translate3d(${mine.dir > 0 ? -14 : 14}vw, 0, 0) ${STEP.transform}` }], { duration: OUT, easing: 'cubic-bezier(.5, 0, .85, .5)' });
        await wait(OUT - 40);
        if (arriving !== mine) return;
      }
      arriving = null;
      settle();
      setTimeout(() => attempt(() => mine.pass?.skipTransition()), 60);
      if (ready) tell({ do: 'enter', dir: mine.dir });
    } else if (ready) tell({ do: 'enter', dir: moving?.dir ?? 1 });
    moving = null;
  }
  const STEP = { opacity: .5, transform: 'scale(.985)' };
  function expect(dir) {
    arriving = { dir, at: performance.now(), asked: false, pass: null, back: null, leaving: false };
    const mine = arriving;
    mine.timer = setTimeout(() => { if (arriving === mine) arrive(); }, 4000);
    setTimeout(() => { if (arriving === mine && !mine.asked) arrive(true); }, 800); // nothing's loading: it's the page that was there
  }

  // ---------- The change itself ----------

  let moving = null, waiting = null;
  let latest = null;
  const visited = new Set([here()]);
  function turn(go, dir, to) { // two pictures of the page, moved by the graphics card. Everything around it stays live
    let gone = false;
    const once = () => { if (gone) return; gone = true; waiting = null; go(); };
    waiting = once;
    const box = document.querySelector(PAGE), mine = arriving;
    if (!box || document.hidden || 'paneSlide' in root.dataset) { once(); return; }
    root.dataset.panePass = mine ? 'wait' : dir > 0 ? 'on' : 'back';
    box.style.viewTransitionName = 'pane-page';
    forget();
    let pass = null;
    const done = () => { if (latest !== pass) return; latest = null; forget(); delete root.dataset.panePass; box.style.viewTransitionName = ''; };
    try {
      pass = latest = document.startViewTransition(async () => {
        once();
        await wait(45);
        if (to !== 'web' && !visited.has(to)) { visited.add(to); await Promise.race([dressed(), wait(1600)]); } // Steam only fetches its styles the first time
      });
      pass.finished.catch(() => {}).then(done);
      pass.ready.catch(() => {});
      if (mine) {
        mine.pass = pass;
        mine.back = pass.ready.then(() => { move([{ opacity: 1, transform: 'none' }, STEP], { duration: 420, easing: 'cubic-bezier(.3, 0, .2, 1)' }); return wait(420); }).catch(() => { mine.pass = null; });
      }
    } catch { done(); once(); }
    setTimeout(once, 350);
  }
  async function dressed() { // nothing new has turned up for a moment, and everything that did is in the theme's style
    const all = () => [...document.querySelectorAll('link[rel="stylesheet"]')];
    let count = -1, quiet = 0;
    while (quiet < 4) {
      await wait(40);
      const now = all();
      quiet = now.length === count && now.every((link) => link.sheet || link.disabled) && !document.querySelector(`${PAGE} .LoadingThrobber`) ? quiet + 1 : 0;
      count = now.length;
    }
  }
  function change(go, next) {
    const now = here(), to = partOf(next);
    waiting?.(); // you've moved on already
    if (!next || off() || document.hidden || 'paneSlide' in root.dataset || (now === to && to !== 'web')) { go(); return; }
    wrap();
    const dir = way();
    if (now === 'web' && to === 'web') { moving = { at: performance.now(), dir }; go(); return; }
    moving = null;
    const unseen = !!arriving; // the page was still on its way
    if (arriving) { clearTimeout(arriving.timer); arriving = null; setTimeout(settle, 250); }
    if (to === 'web') { expect(dir); turn(go, dir, to); return; }
    if (now !== 'web' || unseen) { turn(go, dir, to); return; }
    tell({ do: 'leave', dir }); // the web page moves aside first
    let left = false;
    const after = () => { if (left) return; left = true; waiting = null; turn(go, dir, to); };
    waiting = () => { if (!left) { left = true; waiting = null; go(); } };
    setTimeout(after, 270);
  }

  // The first store page after a start has nothing ready and takes much longer than the rest. So the store's front page is opened once,
  // out of sight, a little after the start, and closed again
  let warming = null;
  function cool() { if (!warming) return; const page = warming; warming = null; attempt(() => page.SetVisible(false)); attempt(() => steam.SteamClient.BrowserView.Destroy(page)); }
  const warm = steam.__paneWarm ? 0 : setTimeout(() => {
    if (off() || steam.__paneWarm || here() === 'web' || attempt(() => [...steam.SteamUIStore.RunningApps].length, 0)) return;
    steam.__paneWarm = true;
    warming = attempt(() => steam.SteamClient.BrowserView.Create({ parentPopupBrowserID: window.SteamClient.Browser.GetBrowserID(), strUserAgentIdentifier: 'Valve Steam Client', strInitialURL: 'https://store.steampowered.com/', strName: 'Pane store', bOnlyAllowTrustedPopups: true }));
    attempt(() => warming.SetVisible(false));
    setTimeout(cool, 12000);
  }, 6000);

  // a drawer opens or closes beside a web page (js/pane.js): the page's edge goes along with it. by: how much wider it gets
  let edge = 0;
  function letGo() { cancelAnimationFrame(edge); edge = 0; const state = wrapped.get(view()); if (!state?.held) return; state.held = false; if (state.last?.[2] > 0 && !arriving) attempt(() => state.real.apply(view(), state.last)); }
  const hold = () => { wrap(); letGo(); const state = wrapped.get(view()), now = attempt(() => view().GetBounds()); if (!state || arriving || !(now?.width > 0)) return null; state.held = true; state.last ??= [now.x, now.y, now.width, now.height]; state.from = now; return state; };
  function glide(by, time = 0, points = []) {
    if (!by) { letGo(); return; }
    const state = wrapped.get(view())?.held ? wrapped.get(view()) : hold();
    if (!state) return;
    const page = view(), { x, y, width, height } = state.from, began = performance.now();
    cancelAnimationFrame(edge);
    const step = () => {
      const t = Math.min(1, (performance.now() - began) / time), at = t * (points.length - 1), i = Math.min(points.length - 2, Math.floor(at)), s = points[i] + (points[i + 1] - points[i]) * (at - i);
      attempt(() => state.real.call(page, x, y, Math.round(width + by * s), height));
      if (t < 1 && state.held) edge = requestAnimationFrame(step); else letGo();
    };
    step();
  }
  glide.hold = hold;

  const real = {};
  const put = (name, fn) => { if (typeof history[name] !== 'function') return; real[name] = history[name]; history[name] = fn; };
  const placeOf = (to) => (typeof to === 'string' ? to : to?.pathname);
  const step = (n) => attempt(() => history.entries[history.index + n].pathname);
  put('push', function (...rest) { change(() => real.push.apply(history, rest), placeOf(rest[0])); });
  put('go', function (n) { change(() => real.go.call(history, n), step(n)); });
  put('goBack', function () { change(() => real.goBack.call(history), step(-1)); });
  put('goForward', function () { change(() => real.goForward.call(history), step(1)); });
  wrap();

  window.__panePassage = {
    glide,
    get state() { return { arriving, moving }; },
    stop() {
      clearTimeout(warm); cool(); letGo();
      waiting?.();
      for (const [name, fn] of Object.entries(real)) history[name] = fn;
      if (arriving) { arriving = null; settle(false); }
      attempt(() => latest?.skipTransition());
      for (const state of wrapped.values()) state.undo();
      document.removeEventListener('click', press, true);
      delete window.__panePassage;
    },
  };
})();
