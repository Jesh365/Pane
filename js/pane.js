// Pane — runs inside Steam's main window.
// Four jobs: pick the backdrop art, put the last played game on Home, dock friends on the right, and minimise either column.
// It reads what Steam already has in memory, and loads artwork from Steam. It sends nothing anywhere.
(() => {
  if (window.localStorage?.getItem('pane-mend') && import.meta.url.startsWith('http')) { const { url } = import.meta; import(new URL('mended.js', url).href).then((mended) => mended.run(url)); return; } // js/mend.js
  window.__pane?.stop();

  const steam = window.opener ?? window; // Steam keeps its data in the window that opened this one
  const root = document.documentElement;
  const timers = [];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  // only Steam's hidden page is sure to have this. Its windows get a smaller SteamClient
  const steamDo = (url) => { for (const one of [steam.SteamClient, window.SteamClient]) if (typeof one?.URL?.ExecuteSteamURL === 'function') { one.URL.ExecuteSteamURL(url); return; } console.warn('[Pane]', 'no way to open', url); };
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const SVG = 'http://www.w3.org/2000/svg';
  const make = (tag, attributes, ...children) => {
    const node = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    node.append(...children);
    return node;
  };
  const setting = (name, fallback) => attempt(() => steam.__paneSettings.get(name, fallback), fallback);
  const still = () => calm.matches || 'paneStill' in root.dataset || document.hidden;

  // ---------- Which page and which game ----------

  const path = () => attempt(() => steam.MainWindowBrowserManager.m_lastLocation.pathname, '');

  let recentApp = null, recentAt = -Infinity;
  function lastPlayed() {
    if (performance.now() - recentAt < 20000) return recentApp; // big libraries: don't re-read this constantly
    recentAt = performance.now();
    const apps = attempt(() => steam.appStore.allApps, []);
    let best = null;
    for (const app of apps) {
      if (!(app.app_type & 1) && app.app_type !== 1073741824) continue; // games, and games added from outside Steam
      if (!app.rt_last_time_played) continue;
      if (!best || app.rt_last_time_played > best.rt_last_time_played) best = app;
    }
    return (recentApp = best);
  }

  // ---------- Backdrop ----------

  // Two layers behind everything: the soft one is a tiny picture made once by js/colour.js, so nothing is blurred while you use Steam,
  // and the sharp one shows on Home and a game's page. A new game brings a pair of its own, and the old pair fades out under it.
  let watch = null, artFor = 0, artShown = '', artWanted = '', scene = null, mixedAs = '';
  const stage = el('div', 'pane-stage');
  stage.setAttribute('aria-hidden', 'true');
  const absolute = (url) => new URL(url, location.href).href.replace(/"/g, '%22');

  // having the picture ready before it's needed is what makes changing game feel instant
  const readied = new Map();
  function ready(url) {
    url = absolute(url);
    const key = `${attempt(() => steam.__paneColour.key(), '')} ${url}`;
    if (!readied.has(key)) {
      const image = new Image();
      image.decoding = 'async';
      image.src = url;
      const job = Promise.all([image.decode().then(() => true, () => false), Promise.resolve(attempt(() => steam.__paneColour.mix(url))).catch(() => null)])
        .then(([loaded, mixed]) => (loaded ? { url, image, mixed } : null));
      readied.set(key, job);
      if (readied.size > 10) readied.delete(readied.keys().next().value);
    }
    return readied.get(key);
  }

  // which way you're going: down the list, up it, or from somewhere else. The artwork and the page move the same way
  let turn = { way: 0, at: -Infinity };
  const EASE = 'cubic-bezier(.16, 1, .3, 1)';
  const smooth = () => setting('Games open out', 'yes') !== 'no' && !still();

  let showing = null;
  function show(found) {
    const old = scene, picture = found?.url ?? '';
    scene = el('div', 'pane-scene');
    const soft = el('div', 'pane-soft-art'), sharp = el('div', 'pane-sharp-art'), wide = el('i');
    if (found?.mixed) soft.style.backgroundImage = `url("${found.mixed.tiny}")`;
    else if (picture) { soft.classList.add('live'); soft.style.backgroundImage = `url("${picture}")`; }
    if (picture) wide.style.backgroundImage = `url("${picture}")`;
    sharp.append(wide);
    scene.append(soft, sharp);
    scene.dataset.empty = picture ? '' : 'yes';
    stage.append(scene);
    fadeArt();
    showing = { scene, found, appid: Number.isInteger(artFor) ? artFor : 0 };
    attempt(() => window.__paneLiving.dress(scene, found, showing.appid)); // js/living.js
    footArt(soft);
    if (found?.mixed) root.style.setProperty('--pane-soft-art', `url("${found.mixed.tiny}")`); else root.style.removeProperty('--pane-soft-art');
    const past = [...stage.children].filter((node) => node !== scene);
    if (!old || still()) { past.forEach((node) => node.remove()); return; }
    const recent = smooth() && performance.now() - turn.at < 2500, way = recent ? turn.way : 0;
    soft.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 620, easing: 'ease' });
    // it dissolves in place, already nearly there, and settles the way you were heading. No edges and no box
    sharp.animate([{ opacity: 0 }, { opacity: getComputedStyle(sharp).opacity }], { duration: recent ? 440 : 620, easing: 'cubic-bezier(.3, 0, .3, 1)' });
    if (recent) wide.animate([{ transform: `translate3d(0, ${way * 2.2}%, 0) scale(1.075)` }, { transform: 'none' }], { duration: 1100, easing: EASE });
    if (recent && way) for (const node of past) node.querySelector('i')?.animate([{ transform: 'none' }, { transform: `translate3d(0, ${way * -1.4}%, 0) scale(1.03)` }], { duration: 640, easing: EASE, fill: 'forwards' });
    setTimeout(() => past.forEach((node) => node.remove()), 660);
  }
  // the page fades into the backdrop at the bottom too: a strip of the same picture, over its last few lines
  const foot = el('div', 'pane-foot'), footRoom = el('div');
  foot.append(footRoom); foot.hidden = true; foot.setAttribute('aria-hidden', 'true');
  function footArt(soft) {
    const copy = soft.cloneNode(), past = [...footRoom.children];
    footRoom.append(copy);
    if (!past.length || still()) { past.forEach((node) => node.remove()); return; }
    copy.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 620, easing: 'ease' });
    setTimeout(() => past.forEach((node) => node.remove()), 660);
  }
  let footOf = null;
  function placeFoot() {
    const page = footOf, frame = foot.parentElement;
    const on = !!page?.isConnected && page.offsetParent !== null;
    if (foot.hidden === on) foot.hidden = !on;
    if (!on || !frame) return;
    const box = page.getBoundingClientRect(), all = frame.getBoundingClientRect(), tall = Math.min(84, box.height);
    const spot = [box.left - all.left, box.bottom - all.top - tall, page.clientWidth, tall, all.width, all.height].map(Math.round).join();
    if (foot.dataset.spot === spot) return;
    foot.dataset.spot = spot;
    const [x, y, w, h, fw, fh] = spot.split(',');
    Object.assign(foot.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    Object.assign(footRoom.style, { left: `${-x}px`, top: `${-y}px`, width: `${fw}px`, height: `${fh}px` });
  }
  const footSize = new ResizeObserver(() => placeFoot());
  function footFor(page) { if (page !== footOf) { footSize.disconnect(); footOf = page; foot.classList.remove('end'); if (page) footSize.observe(page); } placeFoot(); }
  const fadeArt = (amount) => { if (amount !== undefined) fadeArt.now = amount; const sharp = scene?.lastElementChild; if (sharp) sharp.style.opacity = fadeArt.now === undefined || fadeArt.now === 1 ? '' : fadeArt.now; };

  function showArt(url) {
    const picked = setting('Backdrop', 'Last played');
    if (picked === 'Plain') url = '';
    else if (picked === 'A picture') url = `${attempt(() => steam.__paneSettings.theme, '')}images/picture.jpg`;
    const colours = attempt(() => steam.__paneColour.key(), '');
    if (url === artWanted && colours === mixedAs) return;
    artWanted = url; mixedAs = colours;
    const put = (found) => {
      if (url !== artWanted || colours !== mixedAs) return; // something newer is on its way
      artShown = found ? url : '';
      if (found) root.style.setProperty('--pane-art', `url("${found.url}")`); else root.style.removeProperty('--pane-art');
      show(found); // without artwork: plain, rather than another game's
      attempt(() => steam.__paneEverywhere.follow()); // the other windows take the same colours
    };
    if (url) ready(url).then(put).catch(() => put(null)); else put(null);
  }
  const redraw = () => { const url = lastAsked; artWanted = null; if (url !== undefined) ask(url); root.style.setProperty('--pane-base-now', attempt(() => steam.__paneColour.plain().base, '#101015')); };
  let lastAsked;
  const ask = (url) => { lastAsked = url; showArt(url); };
  const changed = () => { again(); attempt(drawFriends); };
  attempt(() => steam.addEventListener('pane-settings', changed));

  // pointing at a game gets its artwork ready
  let near = 0, names = null;
  const heroOf = (app) => attempt(() => steam.appDetailsStore.GetHeroImage(app).strHeroURL);
  function gameAt(node) {
    const id = Number(node.querySelector('img[src*="/assets/"], img[src*="/customimages/"]')?.src.match(/\/(?:assets|customimages)\/(\d+)/)?.[1]) || 0;
    if (id) return attempt(() => steam.appStore.GetAppOverviewByAppID(id));
    if (!names) { names = new Map(); for (const app of attempt(() => steam.appStore.allApps, [])) if (!names.has(app.display_name)) names.set(app.display_name, app); setTimeout(() => { names = null; }, 60000); }
    return names.get(node.textContent.trim());
  }
  const GAMES = '.gk1GWMw9Zas-, .-RwMs73Mz64-';
  const pointed = (event) => {
    const node = event.target.closest?.(GAMES);
    if (!node || node === pointed.last) return;
    pointed.last = node;
    clearTimeout(near);
    near = setTimeout(() => {
      const app = attempt(() => gameAt(node)), url = app && heroOf(app);
      if (url) ready(url);
      else if (app) { let hold = attempt(() => steam.appDetailsStore.RegisterForAppData(app.appid, () => { const found = heroOf(app); if (found) ready(found); })); setTimeout(() => { attempt(() => hold?.unregister()); hold = null; }, 4000); }
    }, 70);
  };
  const pressed = (event) => {
    if (event.button) return;
    const row = event.target.closest?.('.-RwMs73Mz64-');
    if (row) {
      const now = document.querySelector('[data-pane-pill]');
      turn = { way: !now || now === row ? 1 : Math.sign(row.getBoundingClientRect().top - now.getBoundingClientRect().top) || 1, at: performance.now() };
    } else if (event.target.closest?.('.gk1GWMw9Zas-')) turn = { way: 0, at: performance.now() };
  };
  document.addEventListener('pointerover', pointed, { passive: true });
  document.addEventListener('pointerdown', pressed, true);

  function followArt(app) {
    if (!app || app.appid === artFor) return;
    artFor = app.appid;
    attempt(() => watch?.unregister());
    // called now, and again when Steam finishes loading the game's details
    watch = attempt(() => steam.appDetailsStore.RegisterForAppData(app.appid, () => {
      if (artFor !== app.appid) return;
      const url = attempt(() => steam.appDetailsStore.GetHeroImage(app).strHeroURL);
      if (url) ask(url);
      else if (attempt(() => steam.appDetailsStore.GetAppDetails(app.appid).libraryAssets)) {
        ask(''); // this game has no artwork, so don't leave another game's behind it
      }
    }));
  }

  // ---------- Talking to Steam's web pages (js/web.js) ----------
  // A game's page or a profile says which artwork it shows, so the window can carry it on behind the title bar and friends.

  const address = (text) => attempt(() => { const url = new URL(text); return url.origin + url.pathname; }, '');
  const fromSteam = (text) => attempt(() => { const url = new URL(text); return url.protocol === 'https:' && /(^|\.)steamstatic\.com$/.test(url.hostname); }, false);
  let browser = null, pageArt = null, logoWatch = null;

  // Steam knows every game's logo, also for games you don't have and ones the store doesn't mention. It may need a moment to look it up
  const LOGOS = 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/';
  function sendLogo(id) {
    attempt(() => logoWatch?.unregister());
    let said = null;
    logoWatch = attempt(() => steam.SteamClient.Apps.RegisterForAppDetails(id, (details) => {
      if (!details?.libraryAssets) return; // not looked up yet
      const own = attempt(() => steam.appDetailsStore.GetLogoImages(steam.appStore.GetAppOverviewByAppID(id)).rgLogoImages.find(fromSteam), ''), file = String(details.libraryAssets.strLogoImage ?? '');
      const url = own || (/^[\w/-]+\.png$/.test(file) ? `${LOGOS}${id}/${file}` : '');
      if (url === said) return;
      said = url;
      attempt(() => browser.PostMessage('Pane.Logo', JSON.stringify({ appid: id, url })));
    }));
  }

  // pages without artwork of their own (js/pages.js) blur the same picture as this window
  let pageSize = null;
  function sendArt() {
    const { tiny = '', solid = '', ratio = 0 } = attempt(() => steam.__paneEverywhere.now, {});
    // and where the page sits in this window, so the picture carries straight on from one to the other
    const dpr = window.devicePixelRatio;
    const spot = pageSize && [...document.querySelectorAll('.AG1LMhd36Ls- div')].map((node) => node.getBoundingClientRect())
      .find((box) => Math.abs(box.width * dpr - pageSize[0]) < 4 && Math.abs(box.height * dpr - pageSize[1]) < 4);
    const at = spot ? [spot.x, spot.y, innerWidth, innerHeight].map((n) => Math.round(n * dpr)) : null;
    attempt(() => browser.PostMessage('Pane.Art', JSON.stringify({ tiny, solid, ratio, at, ...attempt(() => steam.__paneCare.web(), {}) })));
  }
  window.addEventListener('pane-art', sendArt);

  function hearPage(name, data) {
    if (name !== 'Pane.Page') return;
    const message = attempt(() => JSON.parse(data));
    if (Array.isArray(message?.size)) attempt(() => steam.__paneEffects.greet(Number(message.air) || 0)); // the music button's effects go on over the page
    if (!message || !/^https:\/\/([\w-]+\.steampowered|steamcommunity)\.com\//.test(message.page)) return;
    if (message.launch === true) { window.dispatchEvent(new Event('pane-launch')); return; }
    if (message.ready) return; // js/passage.js
    if (typeof message.sound === 'boolean') { attempt(() => steam.__paneMusic.duck('page', message.sound)); return; }
    if (fromSteam(message.art)) pageArt = { page: message.page, art: message.art };
    if (Number.isInteger(message.appid) && message.appid > 0) sendLogo(message.appid);
    if (Array.isArray(message.size)) { pageSize = message.size.map(Number); sendArt(); }
    safely(tick)();
  }
  // Steam makes its history a little after its window, so just after a start there's nothing to listen to yet
  const travels = (fn) => {
    let from = null, leave = null, timer = 0, tries = 0;
    const look = () => {
      const now = attempt(() => steam.MainWindowBrowserManager.m_history);
      if (now?.listen && now !== from) { attempt(() => leave?.()); from = now; leave = now.listen(fn); }
      timer = setTimeout(look, tries++ < 200 ? 150 : 3000);
    };
    look();
    return () => { clearTimeout(timer); attempt(() => leave?.()); };
  };
  const setPlace = (where = path()) => { const place = /^\/(pane|millennium)\/settings/.test(where ?? '') ? 'settings' : ''; if ((root.dataset.panePlace ?? '') !== place) root.dataset.panePlace = place; return place; };
  const unfollow = travels((to) => { setPlace((to?.location ?? to)?.pathname);  setTimeout(safely(tick), 0); if (onDownloads(path())) setTimeout(safely(tick), 220); }); // straight away when you change page

  function connect() {
    const now = attempt(() => steam.MainWindowBrowserManager.m_browser);
    if (!now || now === browser || typeof now.on !== 'function') return;
    attempt(() => browser?.off?.('message', hearPage));
    browser = now;
    attempt(() => now.on('message', hearPage));
  }

  function followPage() {
    const page = address(attempt(() => steam.MainWindowBrowserManager.DisplayURL, ''));
    const id = page.match(/^https:\/\/(?:store\.steampowered|steamcommunity)\.com\/app\/(\d+)/)?.[1];
    const art = pageArt?.page === page ? pageArt.art : id ? `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/library_hero.jpg` : null;
    if (!art) return false;
    if (artFor !== art) {
      artFor = art;
      attempt(() => watch?.unregister());
      watch = null;
      ask(art);
    }
    return true;
  }

  // ---------- Downloads ----------
  // The window takes the colours and artwork of what's downloading: the one at the top, or the next one up
  const onDownloads = (where) => /^\/(library\/)?downloads/.test(where);
  function downloading() {
    const top = document.querySelector('.-XITyBpX2sc-'), rows = [top, document.querySelector('.PROq4LY5wsU-')];
    const id = Number(attempt(() => steam.downloadsStore.LocalDownloadOverview.update_appid)) || rows.map((node) => Number(node?.querySelector('img[src*="/assets/"], img[src*="/customimages/"]')?.src.match(/\/(?:assets|customimages)\/(\d+)/)?.[1])).find(Boolean);
    return id ? attempt(() => steam.appStore.GetAppOverviewByAppID(id)) : null;
  }

  // ---------- Last played game on Home ----------

  const home = el('section', 'pane-home');
  const title = el('h1');
  const row = el('div');
  const play = el('button', '', 'Play');
  const when = el('span');
  row.append(play, when);
  home.append(title, row);
  let homeApp = null;
  play.addEventListener('click', () => {
    if (homeApp) steamDo(`steam://rungameid/${homeApp.GetGameID()}`);
  });

  // the game's logo in place of its name. Until it's here there's only its space, and a game without one gets its name after all
  const pictured = (image) => { // some games have an empty picture, or a plain box
    if (image.naturalWidth < 24) return false;
    return attempt(() => {
      const paper = Object.assign(document.createElement('canvas'), { width: 48, height: 24 }), ink = paper.getContext('2d', { willReadFrequently: true });
      ink.drawImage(image, 0, 0, 48, 24);
      const dots = ink.getImageData(0, 0, 48, 24).data, seen = new Set();
      for (let i = 0; i < dots.length; i += 4) seen.add(dots[i + 3] < 24 ? 'clear' : `${dots[i] >> 4} ${dots[i + 1] >> 4} ${dots[i + 2] >> 4} ${dots[i + 3] >> 5}`);
      return seen.size > 2;
    }, true);
  };
  function logosOf(app) { // just after a start Steam may still have to look it up
    const known = () => attempt(() => [...steam.appDetailsStore.GetLogoImages(app).rgLogoImages], []);
    if (known().length) return known();
    return new Promise((done) => {
      let watch = null, over = false;
      const end = (found) => { if (over) return; over = true; done(found); setTimeout(() => attempt(() => watch.unregister()), 0); };
      watch = attempt(() => steam.SteamClient.Apps.RegisterForAppDetails(app.appid, (details) => {
        if (!details?.libraryAssets) return;
        const file = String(details.libraryAssets.strLogoImage ?? '');
        end([...known(), ...(/^[\w/-]+\.png$/.test(file) ? [`${LOGOS}${app.appid}/${file}`] : [])]);
      }));
      setTimeout(() => end(known()), watch ? 4000 : 0);
    });
  }
  async function logoFor(app) { // a picture that's ready to show, or nothing
    for (const url of await logosOf(app)) {
      const image = Object.assign(new Image(), { alt: '', draggable: false, src: url });
      if (await image.decode().then(() => pictured(image), () => false)) return image;
    }
    return null;
  }
  // puts it where the name goes, in two and a half seconds at most
  async function nameInto(node, app, still) {
    node.textContent = '';
    node.className = 'waiting';
    node.setAttribute('aria-label', app.display_name);
    const asText = () => { node.className = ''; node.textContent = app.display_name; };
    const late = setTimeout(() => { if (still()) asText(); }, 2500), image = await logoFor(app).catch(() => null);
    clearTimeout(late);
    if (!still()) return;
    if (!image) { asText(); return; }
    node.className = 'logo';
    node.replaceChildren(image);
  }

  function ago(seconds) {
    const midnight = new Date().setHours(0, 0, 0, 0);
    const days = Math.ceil((midnight - seconds * 1000) / 86400000);
    if (days <= 0) return 'Last played today';
    if (days === 1) return 'Last played yesterday';
    if (days < 14) return `Last played ${days} days ago`;
    return 'Last played ' + new Date(seconds * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  }

  // the sharp artwork fades out as you scroll, leaving only the blur behind the page
  function fadeWithScroll(scroller) {
    if (!scroller || scroller.dataset.pane) return;
    scroller.dataset.pane = '1';
    let waiting = false;
    // the page melts away at the top. A game's page waits for its artwork to go first, as the Play bar is glass over it
    const melt = () => { const on = scroller.scrollTop > 6 && (root.dataset.paneView !== 'game' || (fadeArt.now ?? 1) < .3); if ('paneMelt' in scroller.dataset !== on) scroller.toggleAttribute('data-pane-melt', on); };
    const fade = () => { waiting = false; const next = Math.round(Math.max(0, 1 - scroller.scrollTop / Math.max(320, innerHeight * .4)) * 50) / 50; if (next !== fadeArt.now && scroller.isConnected) fadeArt(next); melt(); if (scroller === footOf) { const end = scroller.scrollTop > 40 && scroller.scrollTop + scroller.clientHeight > scroller.scrollHeight - 12; if (foot.classList.contains('end') !== end) foot.classList.toggle('end', end); } };
    scroller.addEventListener('scroll', () => { if (!waiting) { waiting = true; requestAnimationFrame(fade); } }, { passive: true });
    fade();
  }

  function drawHome(app) {
    const scroller = document.querySelector('.td8i5i5b0Hw-');
    if (!scroller) return;
    if (scroller.firstElementChild !== home) scroller.prepend(home);
    fadeWithScroll(scroller);
    const wanted = attempt(() => steam.__paneSettings.on('Last played game on Home'), true);
    if (!wanted) app = null;
    home.hidden = !app;
    if (!app) return;
    const text = ago(app.rt_last_time_played);
    if (homeApp !== app || when.textContent !== text) {
      const other = homeApp !== app;
      homeApp = app;
      if (other) nameInto(title, app, () => homeApp === app);
      when.textContent = text;
    }
  }

  // ---------- Minimised columns ----------
  // The round arrows on the friends list and the game list. Your choice is kept in Steam's own storage on this PC.

  const icon = (d) => make('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, make('path', { d }));
  const store = () => steam.localStorage ?? window.localStorage;
  const slim = { friends: undefined, games: undefined, setting: false, ...attempt(() => JSON.parse(store().getItem('pane-columns')), {}) };
  const startedAt = performance.now();

  function round(name, d, press) {
    const button = el('button', `pane-round pane-${name}`);
    button.type = 'button';
    button.append(icon(d));
    button.addEventListener('click', press);
    return button;
  }
  const startsSlim = () => getComputedStyle(root).getPropertyValue('--pane-friends-start').trim() === 'slim'; // the theme's own setting
  // They open like a drawer on a spring: a little too far, and back. Closing, the names go first and the pictures bounce as it shuts.
  // The page beside it moves with the drawer's edge. Steam lays the page out again at once, so what you see meanwhile are pictures of it:
  // the page's own, uncovered or covered from its edge, and one of each cover, on its way from its old place to its new one
  const BOUNCE = [0, .037, .131, .258, .4, .542, .675, .791, .888, .965, 1.021, 1.06, 1.083, 1.093, 1.094, 1.088, 1.078, 1.065, 1.051, 1.038, 1.026, 1.016, 1.007, 1.001, .996, .993, .992, .991, .991, .992, 1];
  const EASED = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return Number((t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2).toFixed(4)); });
  const linear = (points) => `linear(${points.join(', ')})`;
  const OPEN = 760, SHUT = 380, THIN = 60;
  let drawer = null; // the one that's moving
  const visible = (nodes) => [...nodes].filter((node) => { const box = node.getBoundingClientRect(); return box.width && box.bottom > 0 && box.top < innerHeight; }).slice(0, 44);
  const onWeb = () => !!document.querySelector('.AG1LMhd36Ls-')?.offsetWidth;
  const rest = (ms) => new Promise((done) => setTimeout(done, ms));

  function gridCovers(page) { // the covers that change places. In a shelf that scrolls sideways they stay where they are
    const { top, bottom, left, right } = page.getBoundingClientRect(), shelves = new Map(), seen = new Map(), found = [];
    const inShelf = (node) => {
      const passed = [];
      let answer = false;
      for (let up = node.parentElement; up && up !== page; up = up.parentElement) {
        if (shelves.has(up)) { answer = shelves.get(up); break; }
        passed.push(up);
        if (up.scrollWidth > up.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(up).overflowX) && up.scrollHeight <= up.clientHeight + 4) { answer = true; break; }
      }
      for (const one of passed) shelves.set(one, answer);
      return answer;
    };
    for (const node of page.querySelectorAll('.gk1GWMw9Zas-')) {
      const box = node.getBoundingClientRect();
      if (!box.width || box.bottom < top || box.top > bottom || box.right < left || box.left > right || inShelf(node)) continue;
      const picture = node.querySelector('img')?.src ?? node.textContent, times = seen.get(picture) ?? 0;
      seen.set(picture, times + 1);
      found.push([node, `${picture}#${times}`]);
      if (found.length >= 90) break;
    }
    return found;
  }

  // change() puts everything in its new place. Afterwards go() starts the drawer, at the same moment the pictures start to move
  async function together(change, go, time, points, ended) {
    const page = pageBox('/library'), names = new Map();
    if (!page || !document.startViewTransition || document.hidden || 'panePass' in root.dataset || 'paneSlide' in root.dataset) { change(); go(); return null; }
    let marked = [], count = 0;
    const mark = (at) => {
      for (const node of marked) node.style.viewTransitionName = '';
      marked = [];
      const put = (node, name) => { node.style.viewTransitionName = name; marked.push(node); };
      put(page, 'pane-rest');
      if (!foot.hidden && foot.offsetWidth) put(foot, 'pane-foot');
      for (const [node, key] of gridCovers(page)) {
        const { top, height } = node.getBoundingClientRect(), known = names.get(key);
        if (at === before) names.set(key, { name: `pane-cover-${count++}`, top });
        // one that's new, or ends up in another row, fades in with the page rather than flying over the others. Steam may
        // also make it again meanwhile, and Chrome would give up on everything
        else if (!known || Math.abs(known.top - top) > height * .5) continue;
        put(node, names.get(key).name);
      }
      at.box = page.getBoundingClientRect();
    };
    const before = {}, after = {}, runs = [];
    root.dataset.paneDrawer = '';
    root.style.setProperty('--drawer-time', `${time}ms`);
    root.style.setProperty('--drawer-ease', linear(points));
    mark(before);
    let changed = false;
    const pass = document.startViewTransition(async () => {
      changed = true;
      change();
      for (let i = 0, last = ''; i < 8; i++) { // until Steam has put the covers in their new places
        await rest(12);
        const now = gridCovers(page).map(([node]) => { const box = node.getBoundingClientRect(); return `${Math.round(box.left)},${Math.round(box.top)}`; }).join(' ');
        if (i > 1 && now === last) break;
        last = now;
      }
      mark(after);
    });
    const done = () => { for (const node of marked) node.style.viewTransitionName = ''; for (const one of runs) one.cancel(); if (current === pass) { delete root.dataset.paneDrawer; root.style.removeProperty('--drawer-time'); root.style.removeProperty('--drawer-ease'); } ended?.(); };
    current = pass;
    pass.finished.catch(() => {}).then(done);
    try {
      await pass.ready;
      const clip = ({ box }) => `inset(${Math.max(0, box.top)}px ${Math.max(0, innerWidth - box.right)}px ${Math.max(0, innerHeight - box.bottom)}px ${Math.max(0, box.left)}px)`;
      runs.push(root.animate([{ clipPath: clip(before) }, { clipPath: clip(after) }], { duration: time, easing: linear(points), fill: 'both', pseudoElement: '::view-transition' }));
    } catch { if (!changed) change(); }
    go();
    return pass;
  }
  let current = null;

  async function minimise(which, on) {
    drawer?.();
    const games = which === 'games', panel = games ? document.querySelector('.uht8-6ZJUF0-') : dock, now = !!root.dataset[games ? 'paneGames' : 'paneFriends'];
    if (still() || now === on || !panel?.offsetWidth || !panel.animate) { foldColumn(which, on); return; }
    const runs = [], run = (node, frames, options) => { if (!node) return null; const one = node.animate(frames, options); runs.push(one); return one; };
    const ROUND = `round ${getComputedStyle(panel).borderTopLeftRadius}`, web = onWeb(), page = () => attempt(() => window.__panePassage.glide);
    const side = () => parseFloat(getComputedStyle(document.querySelector('.XE0-5ReyAJc-')).marginRight) || 0;
    let stopped = false, pending = on, pass = null;
    const loose = () => { panel.style.marginRight = ''; if (!games) root.style.removeProperty('--pane-side'); };
    const finish = () => { if (stopped) return; stopped = true; for (const one of runs) one.cancel(); if (pending) { pending = false; loose(); foldColumn(which, true); } if (drawer === stop) drawer = null; };
    const stop = () => { finish(); attempt(() => pass?.skipTransition()); attempt(() => page()?.(0)); };
    drawer = stop;
    if (games) panel.style.transformOrigin = '0 50%';

    if (on) {
      const wide = panel.offsetWidth, gap = wide - THIN, easing = linear(EASED);
      const go = async () => {
        if (stopped) return;
        if (games) run(panel, [{ clipPath: `inset(0 0 0 0 ${ROUND})` }, { clipPath: `inset(0 ${gap}px 0 0 ${ROUND})` }], { duration: SHUT, easing, fill: 'forwards' });
        else {
          for (const name of visible(panel.querySelectorAll('.pane-who, h2, .pane-head > span'))) run(name, [{ opacity: 1 }, { opacity: 0 }], { duration: SHUT * .55, fill: 'forwards' });
          run(panel, [{ width: `${wide}px` }, { width: `${THIN}px` }], { duration: SHUT, easing, fill: 'forwards' });
        }
        await rest(SHUT);
        if (stopped) return;
        pending = false;
        foldColumn(which, true);
        loose();
        for (const one of runs.splice(0)) one.cancel();
        const last = games ? run(panel, [{ transform: 'none' }, { transform: 'scaleX(.9)', offset: .22 }, { transform: 'scaleX(1.06)', offset: .52 }, { transform: 'scaleX(.985)', offset: .78 }, { transform: 'none' }], { duration: 520, easing: 'ease-in-out' })
          : run(panel, [{ width: `${THIN}px` }, { width: `${THIN - 8}px`, offset: .22 }, { width: `${THIN + 5}px`, offset: .52 }, { width: `${THIN - 1}px`, offset: .78 }, { width: `${THIN}px` }], { duration: 520, easing: 'ease-in-out' });
        visible(panel.querySelectorAll(games ? '.-RwMs73Mz64- .GGW11AtKLLk-' : '.pane-face')).forEach((face, i) => run(face, [{ scale: .72 }, { scale: 1.14, offset: .45 }, { scale: .97, offset: .75 }, { scale: 1 }], { duration: 460, delay: Math.min(260, i * 13), easing: 'ease-out', fill: 'backwards' }));
        last.finished.catch(() => {}).then(finish);
      };
      // the page takes the room it's about to have, while the drawer still looks open
      const make = () => { if (games) panel.style.marginRight = `${-gap}px`; else root.style.setProperty('--pane-side', `${side() - gap}px`); window.dispatchEvent(new Event('resize')); };
      if (web) { if (!games) page()?.(gap, SHUT, EASED); make(); go(); } else pass = await together(make, go, SHUT, EASED);
      return;
    }
    let wide = 0;
    const go = () => {
      if (stopped) return;
      const gap = wide - THIN, timing = { duration: OPEN, easing: 'linear' };
      const main = games
        ? run(panel, BOUNCE.map((s) => ({ clipPath: `inset(0 ${Math.max(0, gap * (1 - s)).toFixed(1)}px 0 0 ${ROUND})`, transform: `scaleX(${Math.max(1, 1 + gap * (s - 1) / wide).toFixed(4)})` })), timing)
        : run(panel, [{ width: `${THIN}px` }, { width: `${wide}px` }], { duration: OPEN, easing: linear(BOUNCE) });
      visible(panel.querySelectorAll(games ? '.-RwMs73Mz64-' : '.pane-who, h2, .pane-head > span')).forEach((name, i) => run(name, [{ opacity: 0, translate: `${games ? -22 : 22}px 0` }, { opacity: 1, translate: '0 0' }], { duration: 430, delay: 90 + Math.min(300, i * 15), easing: 'cubic-bezier(.2, 1.5, .4, 1)', fill: 'backwards' }));
      main.finished.catch(() => {}).then(finish);
    };
    const make = () => { foldColumn(which, false); wide = panel.offsetWidth; };
    if (web) { page()?.hold(); make(); if (!games) page()?.(-(wide - THIN), OPEN, BOUNCE); go(); } else pass = await together(make, go, OPEN, BOUNCE);
  }
  function foldColumn(which, on) {
    slim[which] = on;
    slim.setting = startsSlim();
    attempt(() => store().setItem('pane-columns', JSON.stringify(slim)));
    showColumns();
    window.dispatchEvent(new Event('resize')); // Steam lays covers out again to fill the space
  }
  const tuckFriends = round('tuck', 'M9 5l7 7-7 7', () => { if (!finder.hidden) openSearch(false); minimise('friends', !root.dataset.paneFriends); });
  const tuckGames = round('tuck', 'M15 5l-7 7 7 7', () => minimise('games', !root.dataset.paneGames));
  const findGame = round('find', 'M17.500 11a6.500 6.500 0 11-13 0 6.500 6.500 0 0113 0zM16 16l4.500 4.500', () => {
    minimise('games', false);
    setTimeout(() => document.querySelector('.jMO7czlJARs- input')?.focus(), 60);
  });
  findGame.title = 'Search your games';
  findGame.setAttribute('aria-label', findGame.title);
  const tools = el('div', 'pane-tools');
  tools.append(tuckGames, findGame);

  function mark(button, name, on, less, more) {
    if (on) root.dataset[name] = 'slim';
    else delete root.dataset[name];
    button.title = on ? more : less;
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-expanded', String(!on));
  }
  function showColumns() {
    // the setting decides until you use the arrow, and again whenever you change it
    const setting = startsSlim();
    if (setting !== slim.setting && performance.now() - startedAt > 3000) { // settings can arrive a moment late
      Object.assign(slim, { setting, friends: undefined });
      attempt(() => store().setItem('pane-columns', JSON.stringify(slim)));
    }
    mark(tuckFriends, 'paneFriends', slim.friends ?? setting, 'Minimise friends', 'Show names');
    mark(tuckGames, 'paneGames', !!slim.games, 'Minimise games', 'Show game names');
  }
  function drawColumns() {
    showColumns();
    const list = document.querySelector('.uht8-6ZJUF0-');
    if (list && tools.parentElement !== list) list.append(tools);
    if (list) findGame.toggleAttribute('data-on', !!list.querySelector('.jMO7czlJARs- input')?.value); // a search is still narrowing the list
  }

  // ---------- Friends dock ----------

  const dock = el('aside', 'pane-friends');
  dock.setAttribute('aria-label', 'Friends');
  const head = el('div', 'pane-head');
  const friendsOut = round('out', 'M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 01-2 2H6a2 2 0 01-2-2V8a2 2 0 012-2h4', () => steamDo('steam://open/friends'));
  friendsOut.title = 'Open friends in their own window';
  friendsOut.setAttribute('aria-label', friendsOut.title);
  const seek = round('seek', 'M17.500 11a6.500 6.500 0 11-13 0 6.500 6.500 0 0113 0zM16 16l4.500 4.500', () => openSearch(finder.hidden));
  seek.title = 'Search your friends, or add someone';
  seek.setAttribute('aria-label', seek.title);
  head.append(el('span', '', 'Friends'), seek, friendsOut, tuckFriends);
  const finder = el('div', 'pane-finder-row');
  finder.hidden = true;
  const query = el('input');
  Object.assign(query, { type: 'text', placeholder: 'Name, friend code or link', maxLength: 200, spellcheck: false, autocomplete: 'off' });
  query.dataset.panePlain = '';
  query.setAttribute('aria-label', 'Search your friends, or find someone to add by name, friend code or profile link');
  finder.append(query);
  const people = el('div', 'pane-people');
  dock.append(head, finder, people);
  let drawn = '';

  function openChat(friend) {
    attempt(() => {
      const ui = steam.g_FriendsUIApp;
      ui.ShowFriendChatDialog(ui.GetDefaultBrowserContext(), friend.accountid, true);
    });
  }

  // which lists are folded. The offline one is, until you open it
  const folds = { offline: true, ...attempt(() => JSON.parse(store().getItem('pane-folds')), {}) };
  function fold(id) {
    folds[id] = !folds[id];
    attempt(() => store().setItem('pane-folds', JSON.stringify(folds)));
    safely(drawFriends)();
  }
  function ago(time) {
    const gone = Date.now() / 1000 - time;
    if (!(time > 0) || gone < 0) return '';
    const [size, unit] = [[31536000, 'year'], [2592000, 'month'], [604800, 'week'], [86400, 'day'], [3600, 'hour'], [60, 'minute']].find(([one]) => gone >= one) ?? [60, 'minute'];
    const count = Math.max(1, Math.floor(gone / size));
    return `${count} ${unit}${count === 1 ? '' : 's'} ago`;
  }

  // Favourites and your own groups come from Steam's friends list. Everyone is shown once, in the first list they belong to
  function readFriends() {
    const app = steam.g_FriendsUIApp;
    const hidden = attempt(() => app.ParentalStore.BIsFriendsBlocked()); // Family View
    if (hidden) return { locked: true, lists: [], offline: [] };
    const everyone = new Map();
    for (const friend of attempt(() => app.FriendStore.all_friends, [])) {
      const p = attempt(() => friend.persona);
      if (!p) continue;
      const away = !!attempt(() => p.is_awayOrSnooze, false);
      const game = p.is_ingame ? attempt(() => p.GetCurrentGameName(), '') || 'In a game' : '';
      const seen = p.is_online ? 0 : attempt(() => p.last_seen_online, 0);
      everyone.set(friend.accountid, {
        friend, name: attempt(() => friend.display_name, ''), face: attempt(() => p.avatar_url_medium, ''), seen,
        state: !p.is_online ? 'offline' : away ? 'away' : game ? 'playing' : 'online', line: game || (away ? 'Away' : p.is_online ? '' : ago(seen)),
        unread: attempt(() => app.ChatStore.GetFriendChat(friend.accountid, false).unread_message_count, 0),
      });
    }
    const RANK = { playing: 0, online: 1, away: 2, offline: 3 };
    const sorted = (list) => list.sort((a, b) => RANK[a.state] - RANK[b.state] || (a.state === 'offline' ? b.seen - a.seen : 0) || a.name.localeCompare(b.name));
    const take = (fits) => { const list = []; for (const [id, f] of everyone) if (fits(f, id)) { list.push(f); everyone.delete(id); } return sorted(list); };
    const lists = [];
    const add = (id, title, list) => { if (list.length) lists.push({ id, title, list }); };
    const total = everyone.size;
    add('new', 'New messages', take((f) => f.unread));
    const liked = attempt(() => [...app.FriendStore.m_FavoritesStore.favorites], []);
    const favourites = new Set(liked.map((f) => attempt(() => f.friend.accountid)).filter(Boolean));
    add('favourites', 'Favourites', take((f, id) => favourites.has(id)));
    for (const group of attempt(() => app.FriendStore.FriendGroupStore.user_groups, [])) {
      const members = new Set(attempt(() => [...group.member_list].map((m) => m.accountid), []));
      add(`group-${attempt(() => group.id, group.name)}`, attempt(() => group.name, 'Group'), take((f, id) => members.has(id) && f.state !== 'offline'));
    }
    add('playing', 'Playing', take((f) => f.state === 'playing'));
    add('online', 'Online', take((f) => f.state !== 'offline'));
    const offline = take(() => true);
    const chats = attempt(() => [...app.ChatStore.currentChatRoomGroups], []).map((chat) => ({
      chat, id: attempt(() => chat.GetGroupID(), chat.m_ulGroupID), name: attempt(() => chat.name, '') || 'Group chat', face: attempt(() => chat.avatar_url_medium, '').replace(/^.*\/_\w+\.jpg$/, ''), // no picture of its own
      unread: attempt(() => chat.HasUnreadMention) ? 2 : attempt(() => chat.hasUnreadChatMessage) ? 1 : 0,
    })).sort((a, b) => b.unread - a.unread || a.name.localeCompare(b.name));
    return { locked: false, lists, offline, chats, total };
  }
  function openGroup({ chat, id }) { // the way Steam's friends list opens one, which js/chat.js steps in for
    const app = steam.g_FriendsUIApp, where = attempt(() => app.GetDefaultBrowserContext()), group = attempt(() => app.ChatStore.GetChatRoomGroup(id)) ?? chat;
    const ways = [[app.UIStore, 'ShowAndOrActivateChatRoomGroup', group, true], [app.UIStore, 'ShowChatRoomGroupDialog', id], [app.m_DesktopApp, 'ShowChatRoomGroupDialog', id], [app, 'ShowChatRoomGroupDialog', id]];
    for (const [owner, name, ...rest] of ways) {
      if (typeof owner?.[name] !== 'function') continue;
      try { owner[name](where, ...rest); return; } catch (error) { console.warn('[Pane]', name, error); }
    }
    steamDo('steam://open/friends');
  }
  // a picture, or a drawn one if there isn't one or it won't load
  const PERSON = 'M12 12.200a4.300 4.300 0 100-8.600 4.300 4.300 0 000 8.600zM3.800 20.400c0-4 3.700-6.400 8.200-6.400s8.200 2.400 8.200 6.400z';
  const GROUP = 'M8.700 11.700a3.700 3.700 0 100-7.400 3.700 3.700 0 000 7.400zM1.700 19.500c0-3.500 3.100-5.700 7-5.700s7 2.200 7 5.700zM16.300 11.400a3.100 3.100 0 100-6.200c-.5 0-1 .1-1.400.3a5.600 5.600 0 010 5.600c.4.200.9.300 1.400.300zM17.500 19.500h4.900c0-3-2.500-5-5.700-5-.5 0-1 .1-1.400.2 1.400 1.200 2.200 2.900 2.200 4.800z';
  function portrait(face, source, drawing) {
    const blank = () => { const node = el('span', 'pane-blank'); node.append(icon(drawing)); return node; };
    if (!source) { face.append(blank()); return; }
    const image = el('img');
    image.alt = '';
    image.onerror = () => image.replaceWith(blank());
    image.src = source;
    face.append(image);
  }
  function groupRow(g) {
    const button = el('button', 'pane-group');
    button.type = 'button';
    button.dataset.who = `g${g.id}`;
    if (root.dataset.paneChat === `g${g.id}`) button.setAttribute('aria-current', 'true');
    button.title = `${g.name}, group chat`;
    const face = el('span', 'pane-face');
    portrait(face, g.face, GROUP);
    const who = el('span', 'pane-who'); who.append(el('span', '', g.name));
    button.append(face, who);
    if (g.unread) { const count = el('span', 'pane-count pane-dot'); count.setAttribute('aria-label', g.unread > 1 ? 'You were mentioned' : 'New messages'); button.append(count); }
    button.addEventListener('click', () => openGroup(g));
    return button;
  }
  function heading(id, title, count) {
    const button = el('button', 'pane-fold');
    button.type = 'button';
    button.dataset.who = `h-${id}`;
    button.dataset.short = id === 'offline' ? `${folds[id] ? '+' : '−'}${count}` : '';
    button.setAttribute('aria-expanded', String(!folds[id]));
    button.append(el('span', '', title), el('i', '', String(count)), icon('M7 10l5 5 5-5'));
    button.title = `${folds[id] ? 'Show' : 'Hide'} ${title.toLowerCase()}`;
    button.addEventListener('click', () => fold(id));
    return button;
  }

  // Steam's own menu for a friend, the one its friends list opens: chat, profile, invite, nickname, favourites, notifications and the rest
  function friendMenu(friend, event) {
    const hover = attempt(() => steam.g_FriendsUIApp.m_DesktopApp.FriendHoverStore.GetHover(friend));
    if (typeof hover?.OnContextMenu !== 'function') return; // this Steam keeps it somewhere else
    event.preventDefault(); event.stopPropagation();
    hover.OnContextMenu({ chatContext: 'friendslist' }, event);
  }

  function friendRow(f) {
    const button = el('button');
    button.type = 'button';
    button.dataset.state = f.state;
    button.dataset.who = f.friend.accountid;
    if (root.dataset.paneChat === `f${f.friend.accountid}`) button.setAttribute('aria-current', 'true'); // their chat is open
    button.title = `${f.name}, ${f.state === 'offline' ? f.line && `last online ${f.line}` || 'Offline' : f.line || 'Online'}`;
    const face = el('span', 'pane-face');
    portrait(face, f.face, PERSON);
    const who = el('span', 'pane-who');
    who.append(el('span', '', f.name));
    if (f.line) who.append(el('span', '', f.line));
    button.append(face, who);
    if (f.unread) {
      const count = el('span', 'pane-count', f.unread > 99 ? '99+' : String(f.unread));
      count.setAttribute('aria-label', `${f.unread} unread`);
      button.append(count);
    }
    button.addEventListener('click', () => openChat(f.friend));
    button.addEventListener('contextmenu', (event) => friendMenu(f.friend, event));
    return button;
  }

  // ---------- Searching, and adding people (js/find.js) ----------

  const finding = () => !finder.hidden;
  let outside = { key: '', state: '', list: [] }; // people who aren't in your list
  const sent = new Map(); // what became of each request
  function openSearch(on) {
    if (on && root.dataset.paneFriends) minimise('friends', false);
    finder.hidden = !on;
    seek.setAttribute('aria-pressed', String(on));
    seek.classList.toggle('on', on);
    if (on) query.focus({ preventScroll: true });
    else { query.value = ''; outside = { key: '', state: '', list: [] }; sent.clear(); }
    drawn = '';
    safely(drawFriends)();
  }
  const repaint = () => { drawn = ''; safely(drawFriends)(); };
  async function lookFor(what, key) {
    outside = { key, state: 'looking', list: [] };
    repaint();
    let next;
    try {
      const list = await (what.id ? window.__paneFind.details([what.id]) : window.__paneFind.search(what));
      next = { key, state: list.length ? 'found' : 'none', list };
    } catch (error) { console.warn('[Pane]', error); next = { key, state: 'failed', list: [] }; }
    if (outside.key !== key) return; // you've typed something else since
    outside = next;
    repaint();
  }
  let pause = 0;
  query.addEventListener('input', () => {
    clearTimeout(pause);
    const typed = query.value, what = attempt(() => window.__paneFind.read(typed), {});
    if (outside.key !== typed) outside = { key: '', state: '', list: [] };
    repaint();
    if (what.id || what.address) pause = setTimeout(() => lookFor(what.id ? { id: what.id } : what, typed), 450); // a code or a link is only ever one person
  });
  query.addEventListener('keydown', (event) => {
    event.stopPropagation(); // typing here shouldn't trigger Steam's shortcuts
    if (event.key === 'Escape') { event.preventDefault(); openSearch(false); seek.focus({ preventScroll: true }); }
    if (event.key === 'ArrowDown') { event.preventDefault(); people.querySelector('button')?.focus(); }
    if (event.key !== 'Enter' || !query.value.trim()) return;
    event.preventDefault();
    clearTimeout(pause);
    const what = attempt(() => window.__paneFind.read(query.value), { text: query.value.trim() });
    if (outside.key === query.value && outside.state !== 'failed') return;
    if (what.id || what.address || what.text.length > 1) lookFor(what.id ? { id: what.id } : what, query.value);
  });

  const inGroup = (group, id) => attempt(() => steam.g_FriendsUIApp.FriendStore.FriendGroupStore[group].member_list.some((one) => one.accountid === id), false);
  const PROBLEM = { 15: 'They aren’t taking friend requests', 24: 'Steam lets new accounts add friends after a first purchase', 25: 'Your friends list is full, or theirs is', 40: 'One of you has blocked the other', 11: 'They aren’t taking friend requests', 84: 'Too many requests. Try again later' };
  async function addFriend(person) {
    sent.set(person.id, { state: 'busy' }); repaint();
    try {
      const { eResult, eFriendRelationship } = await steam.g_FriendsUIApp.FriendStore.SendFriendInviteBySteamID(window.__paneFind.steamID(person.id));
      sent.set(person.id, eFriendRelationship === 4 ? { state: 'sent' } : eFriendRelationship === 3 ? { state: 'friends' } : { state: 'failed', why: PROBLEM[eResult] ?? 'Steam didn’t send it. Try from their profile' });
    } catch (error) { console.warn('[Pane]', error); sent.set(person.id, { state: 'failed', why: 'Steam didn’t send it. Try again' }); }
    repaint();
  }
  async function takeBack(person) {
    sent.set(person.id, { state: 'busy' }); repaint();
    try { await steam.g_FriendsUIApp.FriendStore.RemoveFriendBySteamID(window.__paneFind.steamID(person.id)); sent.delete(person.id); }
    catch (error) { console.warn('[Pane]', error); sent.set(person.id, { state: 'sent' }); }
    repaint();
  }
  const showPage = (address) => attempt(() => steam.g_FriendsUIApp.OpenURLInBrowser(address, steam.g_FriendsUIApp.GetDefaultBrowserContext()));
  function personRow(p, me) {
    const row = el('div', 'pane-person'), open = el('button', 'pane-person-open');
    open.type = 'button'; open.dataset.key = `p${p.id}`;
    const face = el('span', 'pane-face'), who = el('span', 'pane-who');
    portrait(face, p.face, PERSON);
    const friend = attempt(() => steam.g_FriendsUIApp.FriendStore.all_friends.some((f) => f.accountid === p.id), false), request = sent.get(p.id);
    const waiting = request?.state === 'sent' || (!request && inGroup('outgoing_invites_group', p.id)), asking = !friend && inGroup('incoming_invites_group', p.id);
    const line = p.id === me ? 'This is you' : friend || request?.state === 'friends' ? 'On your friends list' : request?.state === 'failed' ? request.why : waiting ? 'Request sent' : asking ? 'Wants to be your friend'
      : p.shared ? `${p.shared} shared ${p.shared === 1 ? 'friend' : 'friends'}` : p.real || (p.address ? `/id/${p.address}` : '');
    who.append(el('span', '', p.name));
    if (line) who.append(el('span', '', line));
    open.append(face, who);
    open.title = `See ${p.name}’s profile${p.real ? ` (${p.real})` : ''}`;
    open.addEventListener('click', () => showPage(window.__paneFind.profile(p.id)));
    row.append(open);
    if (p.id === me) return row;
    const act = el('button', 'pane-add', friend || request?.state === 'friends' ? 'Chat' : request?.state === 'busy' ? '…' : waiting ? 'Undo' : asking ? 'Accept' : 'Add');
    act.type = 'button'; act.dataset.key = `a${p.id}`; act.disabled = request?.state === 'busy';
    act.setAttribute('aria-label', `${act.textContent}: ${p.name}`);
    if (waiting || friend) act.classList.add('quiet');
    act.addEventListener('click', () => (friend || request?.state === 'friends' ? openChat({ accountid: p.id }) : waiting ? takeBack(p) : addFriend(p)));
    row.append(act);
    return row;
  }
  function myCode(me) {
    const box = el('div', 'pane-code'), words = el('span', 'pane-who'), copy = el('button', 'pane-add', 'Copy');
    words.append(el('span', '', String(me)), el('span', '', 'Your friend code'));
    copy.type = 'button'; copy.dataset.key = 'code';
    copy.addEventListener('click', async () => {
      let done = false;
      try { await navigator.clipboard.writeText(String(me)); done = true; } catch { const spare = el('textarea'); spare.value = String(me); document.body.append(spare); spare.select(); done = attempt(() => document.execCommand('copy'), false); spare.remove(); }
      copy.textContent = done ? 'Copied' : 'Not copied';
      setTimeout(() => { copy.textContent = 'Copy'; }, 1600);
    });
    box.append(words, copy);
    return box;
  }
  function drawSearch(g) {
    const typed = query.value, word = typed.trim().toLowerCase(), what = attempt(() => window.__paneFind.read(typed), {}), me = attempt(() => steam.g_FriendsUIApp.FriendStore.self.accountid, 0);
    const everyone = [...g.lists.flatMap((l) => l.list), ...g.offline];
    const known = (f) => [f.name, attempt(() => f.friend.persona.m_strPlayerName, '')].some((one) => one.toLowerCase().includes(word));
    const friends = word ? everyone.filter((f) => known(f) || f.friend.accountid === what.id) : [], groups = word ? g.chats.filter((c) => c.name.toLowerCase().includes(word)) : [];
    const state = JSON.stringify(['search', typed, friends.map((f) => [f.friend.accountid, f.name, f.face, f.state, f.line, f.unread]), groups.map((c) => [c.id, c.name, c.unread]), outside, [...sent], outside.list.map((p) => [inGroup('outgoing_invites_group', p.id), inGroup('incoming_invites_group', p.id)]), everyone.length, root.dataset.paneChat]);
    if (state === drawn) return;
    drawn = state;
    const parts = [], title = (text) => parts.push(el('h2', '', text)), note = (text) => parts.push(el('p', 'pane-note', text));
    if (!word) {
      note('Find a friend, or add someone new. A friend code, profile link or custom profile name works too.');
      if (me) parts.push(myCode(me));
    } else {
      if (friends.length) { title(friends.length === 1 ? '1 friend' : `${friends.length} friends`); parts.push(...friends.map(friendRow)); }
      if (groups.length) { title('Group chats'); parts.push(...groups.map(groupRow)); }
      const { state: how, list } = outside, here = outside.key === typed;
      if (here && how === 'found') {
        const others = list.filter((p) => !friends.some((f) => f.friend.accountid === p.id));
        if (others.length) { title(what.id || what.address ? 'Found' : 'On Steam'); parts.push(...others.map((p) => personRow(p, me))); }
      }
      if (here && how === 'looking') note('Looking');
      if (here && how === 'none') note(what.id ? 'Nobody has that code.' : what.address ? 'Nobody has that profile address.' : 'Nobody on Steam goes by that name.');
      if (here && how === 'failed') note('Steam didn’t answer.');
      const ask = (label, press) => { const button = el('button', 'pane-ask'); button.type = 'button'; button.dataset.key = 'ask'; button.append(icon('M17.500 11a6.500 6.500 0 11-13 0 6.500 6.500 0 0113 0zM16 16l4.500 4.500'), el('span', '', label)); button.addEventListener('click', press); parts.push(button); };
      if (here && how === 'failed') { ask('Try again', () => lookFor(what.id ? { id: what.id } : what, typed)); ask('Search on Steam’s own page', () => showPage(window.__paneFind.link(typed.trim()))); }
      else if (!what.address && what.text?.length > 1 && !(here && how && (!what.id || how === 'looking'))) ask(`Search all of Steam for “${what.text}”`, () => lookFor({ text: what.text }, typed));
      else if (here && how === 'found' && !what.id && !what.address && list.length >= 20) ask('More on Steam’s own page', () => showPage(window.__paneFind.link(typed.trim())));
      else if (!friends.length && !groups.length && !parts.length) note('No friends by that name.');
    }
    const held = document.activeElement?.closest?.('.pane-people') && document.activeElement.dataset.key, scroll = people.scrollTop;
    people.replaceChildren(...parts);
    people.scrollTop = scroll;
    if (held) people.querySelector(`[data-key="${held}"]`)?.focus({ preventScroll: true });
  }

  function drawFriends() {
    const frame = document.querySelector('.sVA9AvgOey4-');
    if (!frame) return;
    if (dock.parentElement !== frame) frame.append(dock);
    const g = readFriends();
    seek.hidden = g.locked;
    if (g.locked && finding()) finder.hidden = true;
    if (finding()) { drawSearch(g); return; }
    const state = JSON.stringify([g.locked, setting('Group chats'), setting('Offline friends'), folds, root.dataset.paneChat ?? '', g.lists.map((l) => [l.id, l.title, l.list.map((f) => [f.friend.accountid, f.name, f.face, f.state, f.line, f.unread])]),
      folds.offline ? g.offline.length : g.offline.map((f) => [f.friend.accountid, f.name, f.face, f.line]), g.chats?.map((c) => [c.id, c.name, c.face, c.unread])]);
    if (state === drawn) return; // nothing changed, so leave the list alone
    drawn = state;
    const parts = [];
    const put = (id, title, rows) => { parts.push(heading(id, title, rows.length)); if (!folds[id]) parts.push(...rows.map((row) => row())); };
    if (g.locked) parts.push(el('h2', '', 'Friends are locked'));
    else if (!g.lists.some((l) => l.list.some((f) => f.state !== 'offline'))) parts.push(el('h2', '', g.total ? 'No friends online' : 'No friends yet'));
    for (const { id, title, list } of g.lists) put(id, title, list.map((f) => () => friendRow(f)));
    if (g.chats?.length && setting('Group chats', 'yes') !== 'no') put('chats', 'Group chats', g.chats.map((c) => () => groupRow(c)));
    if (g.offline.length && setting('Offline friends', 'yes') !== 'no') put('offline', 'Offline', g.offline.map((f) => () => friendRow(f)));
    const scroll = people.scrollTop;
    const places = new Map([...people.children].map((node) => [node.dataset.who, node.getBoundingClientRect().top]));
    people.replaceChildren(...parts);
    people.scrollTop = scroll;
    if (places.size && !calm.matches && !('paneStill' in root.dataset) && !document.hidden) {
      for (const node of people.children) { // whoever moved slides there, and whoever is new comes in from the side
        const who = node.dataset.who;
        if (!who) continue;
        const was = places.get(who), now = node.getBoundingClientRect().top;
        if (was === undefined) node.animate([{ opacity: 0, translate: '26px 0' }, { opacity: 1, translate: '0 0' }], { duration: 380, easing: 'cubic-bezier(.25, 1.2, .4, 1)' });
        else if (Math.abs(was - now) > 1) node.animate([{ translate: `0 ${was - now}px` }, { translate: '0 0' }], { duration: 380, easing: 'cubic-bezier(.25, 1.1, .4, 1)' });
      }
    }
  }

  // ---------- Pages arrive softly ----------
  // Each part fades in and rises a little, one just after the other. Only the parts themselves fade, never a parent of
  // frosted glass, which would lose its blur while it did.

  const ARRIVE = ['.pane-home', '.i9KcRmbfbvg- .hNHwGI-JZlg-', '.dK5e9X-GnA8-', '.kfyQ13Ys17s-', '._55I3oyLe33U-', '.LcjeGTqjtIs-', '.HXrEg6CEJKI-[data-pane-arranged]', '.td8i5i5b0Hw- > :not(.pane-home)'];
  const BAR = '.Aq5NYlWgszU- > .nXL8r1X8zLo-';
  let shown = '', arriving = 0;
  function arrive(change) {
    if (still()) return;
    if (change && smooth()) { // from one game to the next: everything moves as one, the way you went. The Play bar stays where it is and only its words change
      const way = turn.way || 1;
      const rise = (part, far, time, from = 0) => { for (const node of [...document.querySelectorAll(part)].slice(0, 2)) if (node.offsetHeight) node.animate([{ opacity: from, transform: `translate3d(0, ${far * way}px, 0)` }, { opacity: 1, transform: 'none' }], { duration: time, easing: EASE, fill: 'backwards' }); };
      rise('.i9KcRmbfbvg- .hNHwGI-JZlg-', 34, 820);
      rise(`${BAR} > *`, 10, 520, .15);
      rise('.dK5e9X-GnA8-', 20, 700);
      for (const part of ['.kfyQ13Ys17s-', '._55I3oyLe33U-', '.LcjeGTqjtIs-', '.HXrEg6CEJKI-[data-pane-arranged]']) rise(part, 28, 860);
      return;
    }
    let delay = 0;
    for (const part of [...ARRIVE.slice(0, 2), BAR, ...ARRIVE.slice(2)]) {
      for (const node of [...document.querySelectorAll(part)].slice(0, 2)) {
        if (!node.offsetHeight) continue;
        node.animate([{ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, { opacity: 1, transform: 'none' }], { duration: 560, delay, easing: EASE, fill: 'backwards' });
        delay += 28;
      }
    }
    // covers follow, one by one
    const covers = [...document.querySelectorAll('.td8i5i5b0Hw- .gk1GWMw9Zas-')].slice(0, 40).filter((node) => { const box = node.getBoundingClientRect(); return box.width && box.top < innerHeight && box.right > 0 && box.left < innerWidth; }).slice(0, 24);
    covers.forEach((node, i) => node.animate([{ opacity: 0, scale: .94 }, { opacity: 1, scale: 1 }], { duration: 420, delay: 40 + i * 14, easing: EASE, fill: 'backwards' }));
    for (const bar of document.querySelectorAll('.kEXFYX9Rzf8-')) bar.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 900, delay: 200, easing: EASE, fill: 'backwards' });
  }
  // the last game's logo leaves as the next one arrives
  function leave() {
    const logo = document.querySelector('.i9KcRmbfbvg- .hNHwGI-JZlg- img'), frame = stage.parentElement;
    if (!logo?.offsetWidth || !frame || !smooth()) return;
    const box = logo.getBoundingClientRect(), at = frame.getBoundingClientRect(), copy = el('img', 'pane-leaving');
    copy.src = logo.currentSrc || logo.src;
    Object.assign(copy.style, { left: `${box.left - at.left}px`, top: `${box.top - at.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    frame.append(copy);
    copy.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translate3d(0, ${-26 * (turn.way || 1)}px, 0)` }], { duration: 300, easing: 'cubic-bezier(.4, 0, .8, .6)', fill: 'forwards' }).finished.catch(() => {}).then(() => copy.remove());
  }
  const GAME = /^\/library\/(app|collection\/[^/]+\/app)\/\d+/;
  let sliding = false;
  function moved(location) {
    const page = location?.pathname ?? path();
    if (page === shown) return;
    const change = GAME.test(page) && GAME.test(shown);
    shown = page;
    if (!/^\/library/.test(page)) return;
    if (change && performance.now() - turn.at < 2500 && !sliding) attempt(leave); // Steam hasn't drawn the new page yet
    cancelAnimationFrame(arriving);
    if (sliding) { setTimeout(safely(tick), 0); return; } // the slide is the animation
    arriving = requestAnimationFrame(() => { attempt(tick); attempt(() => arrive(change)); }); // once Steam has drawn the new page
  }

  // ---------- Back and forward ----------
  // The page slides over, the way you're going. Pages from the store and community do the same themselves (js/open.js).

  const ARROWS = '.qMSrq2IijdQ-';
  const inLibrary = (place) => /^\/library/.test(place);
  const inPage = (place) => /^\/(library|downloads|pane|millennium|console)/.test(place ?? '');
  function pageBox(place) { // in the library only the page moves, not your list of games
    const list = document.querySelector('.uht8-6ZJUF0-');
    if (list?.offsetWidth && /^\/library/.test(place)) {
      let node = list;
      while (node.parentElement && node.parentElement.offsetWidth < list.offsetWidth + 60) node = node.parentElement;
      const page = [...(node.parentElement?.children ?? [])].filter((one) => one !== node).sort((a, b) => b.offsetWidth - a.offsetWidth)[0];
      if (page?.offsetWidth > 300) return page;
    }
    return document.querySelector('.XE0-5ReyAJc-') ?? document.querySelector('.DzHIT5Uwdts-');
  }
  function slide(event) {
    const arrow = event.target.closest?.(ARROWS);
    if (!arrow || sliding === 'press' || event.button || !document.startViewTransition || still() || setting('Slide between pages', 'yes') === 'no') return;
    const history = attempt(() => steam.MainWindowBrowserManager.m_history), forward = !arrow.matches(':first-child');
    const next = attempt(() => history.entries[history.index + (forward ? 1 : -1)].pathname);
    if (!inPage(path()) || !inPage(next) || arrow.classList.contains('bCgE577BMXA-')) return;
    event.stopImmediatePropagation(); event.preventDefault();
    const both = inLibrary(path()) && inLibrary(next), box = pageBox(both ? '/library' : '');
    let named = box;
    if (sliding || !box) return;
    sliding = true;
    root.dataset.paneSlide = forward ? 'on' : 'back';
    box.style.viewTransitionName = 'pane-page';
    const pass = document.startViewTransition(async () => {
      sliding = 'press';
      attempt(() => arrow.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })));
      sliding = true;
      await new Promise((done) => setTimeout(done, 50));
      const now = pageBox(both ? '/library' : '');
      if (now && now !== box) { box.style.viewTransitionName = ''; now.style.viewTransitionName = 'pane-page'; named = now; }
    });
    pass.finished.catch(() => {}).then(() => { sliding = false; delete root.dataset.paneSlide; for (const one of [box, named]) one.style.viewTransitionName = ''; });
  }
  document.addEventListener('click', slide, true);
  const unlisten = travels((location) => moved(location?.location ?? location));

  // ---------- Settings, beside Store and Library ----------

  function tab(name, title, d, press) {
    const button = el('button', `pane-tab pane-tab-${name}`);
    button.type = 'button';
    button.title = title;
    button.append(icon(d), el('span', '', name === 'steam' ? 'Settings' : 'Millennium'));
    button.addEventListener('click', press);
    return button;
  }
  const steamTab = tab('steam', 'Steam settings', 'M10.300 3h3.400l.5 2.600 1.700 1 2.500-.9 1.700 3-2 1.700v2l2 1.700-1.700 3-2.500-.9-1.700 1-.5 2.600h-3.400l-.5-2.600-1.700-1-2.500.9-1.700-3 2-1.700v-2l-2-1.700 1.700-3 2.500.9 1.700-1zM15 11.900a3 3 0 11-6 0 3 3 0 016 0z',
    () => steamDo('steam://settings'));
  const modTab = tab('millennium', 'Millennium settings', 'M4 7h9M17 7h3M4 17h3M11 17h9M17 7a2 2 0 11-4 0 2 2 0 014 0zM11 17a2 2 0 11-4 0 2 2 0 014 0z', () => {
    if (/^\/millennium\/settings/.test(path())) return;
    const history = attempt(() => steam.MainWindowBrowserManager.m_history);
    if (history?.push) history.push('/millennium/settings'); // what Millennium's own menu item does
    else steamDo('steam://millennium/settings/general');
  });
  function drawTabs() {
    const bar = document.querySelector('.TeJUR2Ktcfk-');
    if (!bar) return;
    if (bar.classList.contains('pane-tabs')) { steamTab.remove(); modTab.remove(); return; } // js/tabs.js has put in real ones
    if (bar.lastElementChild !== modTab || steamTab.parentElement !== bar) bar.append(steamTab, modTab);
    const here = /^\/millennium\/settings/.test(path());
    if (modTab.classList.contains('on') !== here) { modTab.classList.toggle('on', here); bar.classList.toggle('pane-tab-on', here); }
  }

  // a trailer with sound: the ambient music makes room for it (js/music.js)
  function hearVideos(doc, say) {
    const loudOnes = new Set();
    let timer = 0;
    const loud = (video) => video.isConnected && !video.paused && !video.ended && !video.muted && video.volume > 0 && video.readyState > 1;
    const look = () => { for (const video of loudOnes) if (!loud(video)) loudOnes.delete(video); say(loudOnes.size > 0); if (!loudOnes.size) { clearInterval(timer); timer = 0; } };
    const heard = (event) => { const video = event.composedPath?.()[0] ?? event.target; if (!/^(VIDEO|AUDIO)$/.test(video?.tagName)) return; if (loud(video)) loudOnes.add(video); else if (!loudOnes.has(video)) return; look(); if (loudOnes.size) timer ||= setInterval(look, 1000); };
    for (const name of ['playing', 'pause', 'ended', 'volumechange', 'emptied']) doc.addEventListener(name, heard, true);
  }
  hearVideos(document, (on) => attempt(() => steam.__paneMusic.duck('window', on)));

  // ---------- Keep it all up to date ----------

  function tick() {
    if (document.hidden) return;
    const frame = document.querySelector('.sVA9AvgOey4-');
    if (frame && stage.parentElement !== frame) frame.prepend(stage);
    if (frame && foot.parentElement !== frame) frame.append(foot);
    drawColumns();
    drawTabs();
    const where = path();
    const place = setPlace(where);
    const onHome = !place && !!document.querySelector('.td8i5i5b0Hw-') && !/^\/(browser|downloads|console)/.test(where);
    const id = Number(where.match(/^\/library\/app\/(\d+)/)?.[1]);
    const view = onHome ? 'home' : id ? 'game' : !place && onDownloads(where) ? 'downloads' : 'other';
    if (root.dataset.paneView !== view) {
      root.dataset.paneView = view;
      fadeArt(1);
    }
    if (view === 'game') fadeWithScroll(document.querySelector('.shMQ9aPAAXY-'));
    footFor(view === 'game' ? document.querySelector('.shMQ9aPAAXY-') : onHome ? document.querySelector('.td8i5i5b0Hw-') : null);
    const recent = lastPlayed();
    const inBrowser = /^\/(browser|store)/.test(where) || !!document.querySelector('.AG1LMhd36Ls-');
    connect();
    const address = attempt(() => steam.MainWindowBrowserManager.DisplayURL, '');
    if (/^https?:/.test(address)) { const site = /^https:\/\/((store|help)\.steampowered\.com|steamcommunity\.com)(\/|$)/.test(address) ? 'steam' : 'other'; if (root.dataset.paneSite !== site) root.dataset.paneSite = site; }
    if (!inBrowser || !followPage()) followArt((id && attempt(() => steam.appStore.GetAppOverviewByAppID(id))) || (view === 'downloads' && downloading()) || recent);
    if (onHome) drawHome(recent);
  }

  const safely = (fn) => () => { try { fn(); } catch (error) { console.warn('[Pane]', error); } };
  // page changes are heard straight away, so this only catches what Steam does by itself
  let beat = 0;
  timers.push(setInterval(safely(() => {
    if (document.hidden) return;
    beat++;
    if (document.hasFocus() || beat % 3 === 0) { tick(); drawFriends(); }
  }), 1000));
  root.style.setProperty('--pane-base-now', attempt(() => steam.__paneColour.plain().base, '#101015'));
  safely(tick)();
  safely(drawFriends)();

  window.__pane = { nameInto,
    drawFriends: safely(drawFriends),
    now: () => showing,
    gameAt, heroOf, openChat, steamDo, path,
    stop() {
      timers.forEach(clearInterval);
      attempt(() => unfollow());
      delete root.dataset.panePlace;
      attempt(() => unlisten?.());
      attempt(() => steam.removeEventListener('pane-settings', changed));
      document.removeEventListener('pointerover', pointed);
      document.removeEventListener('click', slide, true);
      stage.remove(); foot.remove(); footSize.disconnect(); clearTimeout(near);
      attempt(() => watch?.unregister());
      attempt(() => logoWatch?.unregister());
      attempt(() => browser?.off?.('message', hearPage));
      window.removeEventListener('pane-art', sendArt);
      document.removeEventListener('pointerdown', pressed, true);
      home.remove();
      dock.remove();
      tools.remove(); steamTab.remove(); modTab.remove();
      delete root.dataset.paneFriends;
      delete root.dataset.paneGames;
      root.style.removeProperty('--pane-art');
      delete root.dataset.paneView;
    },
  };
})();
