// Pane — more for the library. Runs in Steam's main window.
//   Hover card: rest on a cover for your hours, achievements, which friends play it, and a Play button.
//   Covers open: click a cover and it grows into the artwork at the top of its page.
//   What should I play: your covers spin past and stop at one.
//   Collections are stacks of covers that fan out.
(() => {
  if (window.localStorage?.getItem('pane-mend') && import.meta.url.startsWith('http')) { const { url } = import.meta; import(new URL('mended.js', url).href).then((mended) => mended.run(url)); return; } // js/mend.js
  window.__paneMore?.stop();
  const steam = window.opener ?? window, root = document.documentElement;
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const setting = (name, fallback) => attempt(() => steam.__paneSettings.get(name, fallback), fallback);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => calm.matches || 'paneStill' in root.dataset;
  const pane = () => window.__pane;
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = text; return node; };
  const button = (cls, text, press) => { const node = el('button', cls, text); node.type = 'button'; node.addEventListener('click', press); return node; };
  const COVER = '.gk1GWMw9Zas-';
  const SVG = 'http://www.w3.org/2000/svg';
  const icon = (d) => { const svg = document.createElementNS(SVG, 'svg'), line = document.createElementNS(SVG, 'path'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); line.setAttribute('d', d); svg.append(line); return svg; };
  const DICE = 'M4 7h3.500c2 0 3.200 1 4.300 2.700l2.400 4.600c1 1.700 2.200 2.700 4.200 2.700H20M4 17h3.500c1.200 0 2.200-.4 3-1.100M20 7h-1.600c-1.300 0-2.300.4-3.100 1.200M17.500 4.500L20 7l-2.500 2.500M17.500 14.500L20 17l-2.500 2.500';

  const store = () => steam.appStore;
  const isGame = (app) => app && (app.app_type & 1 || app.app_type === 1073741824);
  const coverOf = (app) => attempt(() => store().GetCustomVerticalCapsuleURLs(app)[0]) || attempt(() => store().GetVerticalCapsuleURLForApp(app)) || `/assets/${app.appid}/library_600x900.jpg`;
  const heroOf = (app) => attempt(() => steam.appDetailsStore.GetHeroImage(app).strHeroURL, '');
  const go = (app) => attempt(() => steam.MainWindowBrowserManager.m_history.push(`/library/app/${app.appid}`));
  const play = (app) => pane().steamDo(`steam://rungameid/${app.GetGameID()}`);
  const installed = (app) => attempt(() => app.installed, false) || app.app_type === 1073741824;
  function hours(minutes) {
    if (!minutes) return '';
    if (minutes < 60) return `${minutes} min`;
    const n = minutes / 60;
    return `${n < 10 ? n.toFixed(1).replace('.0', '') : Math.round(n).toLocaleString()} ${n >= 1 && n < 1.05 ? 'hour' : 'hours'}`;
  }
  function lastTime(app) {
    if (!app.rt_last_time_played) return 'Never played';
    const days = Math.ceil((new Date().setHours(0, 0, 0, 0) - app.rt_last_time_played * 1000) / 86400000);
    if (days <= 0) return 'Played today';
    if (days === 1) return 'Played yesterday';
    if (days < 14) return `Played ${days} days ago`;
    return `Played ${new Date(app.rt_last_time_played * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}`;
  }

  // ---------- Hover card ----------

  let card = null, over = null, timer = 0, asked = 0;
  const hush = (on) => root.toggleAttribute('data-pane-peek', on); // Steam's own small card would sit on top of this one (css/more.css)
  function put(away) {
    clearTimeout(timer);
    asked++;
    over = null;
    hush(false);
    if (!card) return;
    const old = card;
    card = null;
    if (away || still()) { old.remove(); return; }
    old.classList.add('off');
    setTimeout(() => old.remove(), 170);
  }
  function friendsWho(ids) {
    const all = attempt(() => steam.g_FriendsUIApp.FriendStore.all_friends, []), known = new Map(all.map((friend) => [String(friend.accountid), friend]));
    return ids.map((id) => known.get(attempt(() => String(BigInt(id) - 76561197960265728n), ''))).filter(Boolean);
  }
  async function show(cover, app) {
    const mine = ++asked, box = cover.getBoundingClientRect(), old = card;
    const next = el('section', 'pane-peek');
    next.setAttribute('aria-label', app.display_name);
    const art = el('div', 'pane-peek-art'), hero = heroOf(app);
    art.style.backgroundImage = `url("${hero || coverOf(app)}")`;
    const name = el('h4'), facts = el('div', 'pane-peek-facts');
    const fact = (label, value) => { const line = el('p'); line.append(el('b', '', value), el('span', '', label)); facts.append(line); return line; };
    if (app.minutes_playtime_forever) fact('played', hours(app.minutes_playtime_forever));
    if (app.minutes_playtime_last_two_weeks) fact('in two weeks', hours(app.minutes_playtime_last_two_weeks));
    const row = el('div', 'pane-peek-row');
    row.append(button('pane-peek-play', installed(app) ? 'Play' : 'Install', () => { put(true); play(app); }), button('pane-peek-more', 'See its page', () => { put(true); go(app); }));
    const body = el('div', 'pane-peek-body'), people = el('div', 'pane-peek-people');
    body.append(name, el('p', 'pane-peek-when', lastTime(app)), facts, people, row);
    next.append(art, body);
    if (!attempt(() => { window.__pane.nameInto(name, app, () => name.isConnected || mine === asked); return true; })) name.textContent = app.display_name;
    const got = attempt(() => steam.appAchievementProgressCache.GetAchievementProgress(app.appid), 0);
    if (got > 0) { const bar = el('div', 'pane-peek-bar'), line = el('i'); line.style.width = `${Math.min(100, got)}%`; bar.append(line); facts.after(el('p', 'pane-peek-got', got >= 100 ? 'Every achievement' : `${Math.round(got)}% of achievements`), bar); }
    // beside the cover, on whichever side has room
    const wide = 306, right = box.right + 14 + wide < innerWidth - 12;
    next.style.left = `${right ? box.right + 14 : Math.max(12, box.left - wide - 14)}px`;
    next.classList.add(right ? 'right' : 'left');
    old?.remove();
    document.body.append(next);
    next.style.top = `${Math.max(54, Math.min(innerHeight - next.offsetHeight - 40, box.top + box.height / 2 - next.offsetHeight / 2))}px`;
    card = next;
    next.addEventListener('pointerleave', () => leaveSoon());
    next.addEventListener('pointerenter', () => clearTimeout(timer));
    const ids = await Promise.race([Promise.resolve(attempt(() => steam.SteamClient.Apps.GetFriendsWhoPlay(app.appid), [])), new Promise((done) => setTimeout(done, 1500, []))]).catch(() => []);
    if (mine !== asked || !next.isConnected) return;
    const who = friendsWho(ids ?? []);
    if (!who.length) return;
    for (const friend of who.slice(0, 5)) { const face = el('img'); face.src = attempt(() => friend.persona.avatar_url_medium, '') || attempt(() => friend.persona.avatar_url, ''); face.alt = ''; face.title = attempt(() => friend.display_name, ''); people.append(face); }
    people.append(el('span', '', who.length === 1 ? `${attempt(() => who[0].display_name, 'A friend')} plays this` : `${who.length} friends play this`));
    const low = innerHeight - 40 - next.offsetHeight;
    if (parseFloat(next.style.top) > low) next.style.top = `${Math.max(54, low)}px`;
  }
  const leaveSoon = () => { clearTimeout(timer); timer = setTimeout(() => put(), 170); };
  const pointed = (event) => {
    if (event.pointerType === 'touch' || setting('Hover card', 'yes') === 'no') return;
    if (event.target.closest?.('.pane-peek')) { clearTimeout(timer); return; }
    const cover = event.target.closest?.(COVER);
    if (cover === over && cover) { clearTimeout(timer); if (!card) wait(cover); return; }
    if (!cover) { if (over || card) { over = null; if (!card) hush(false); leaveSoon(); } return; }
    over = cover;
    clearTimeout(timer);
    { const box = cover.getBoundingClientRect(); hush(box.width <= box.height * 1.3); }
    wait(cover);
  };
  function wait(cover) {
    timer = setTimeout(() => {
      if (over !== cover || !cover.isConnected || busy()) return;
      const box = cover.getBoundingClientRect(), app = attempt(() => pane().gameAt(cover));
      if (!app || box.width > box.height * 1.3) { put(); return; } // the wide one already says all this
      show(cover, app);
    }, card ? 90 : 520);
  }
  const busy = () => document.hidden || !!document.querySelector('.pane-launch, .pane-reel, .pane-setup');

  // ---------- A cover opens into its page ----------

  let flight = null;
  function takeOff(event) {
    const cover = event.target.closest?.(COVER);
    put(true);
    if (event.button || !cover || event.target.closest('svg, button, input') || still() || setting('Games open out', 'yes') === 'no') return;
    const image = [...cover.querySelectorAll('img')].sort((a, b) => b.offsetWidth * b.offsetHeight - a.offsetWidth * a.offsetHeight)[0], app = attempt(() => pane().gameAt(cover));
    if (!image?.offsetWidth || !app) return;
    const box = image.getBoundingClientRect();
    flight = { at: performance.now(), id: app.appid, src: image.currentSrc || image.src, hero: heroOf(app), box, round: getComputedStyle(cover.querySelector('[role=link]') ?? image).borderTopLeftRadius };
  }
  function land(location) {
    const id = Number((location?.pathname ?? '').match(/^\/library\/(?:app|collection\/[^/]+\/app)\/(\d+)/)?.[1]), from = flight;
    flight = null;
    if (!from || from.id !== id || performance.now() - from.at > 1200) return;
    const list = document.querySelector('.uht8-6ZJUF0-')?.getBoundingClientRect(), dock = document.querySelector('.pane-friends')?.getBoundingClientRect();
    const left = list?.width ? list.right + 8 : 0, right = dock?.width && dock.left > innerWidth / 2 ? dock.left - 8 : innerWidth;
    const to = { left, top: 0, width: right - left, height: Math.min(innerHeight * .62, (right - left) * .36) };
    const ghost = el('div', 'pane-flight'), cover = el('img'), hero = from.hero && el('img', 'wide');
    cover.src = from.src; ghost.append(cover);
    if (hero) { hero.src = from.hero; ghost.append(hero); }
    document.body.append(ghost);
    const px = ({ left: l, top, width, height }) => ({ left: `${l}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    const time = 620;
    ghost.animate([{ ...px(from.box), borderRadius: from.round, opacity: 1 }, { opacity: 1, offset: .62 }, { ...px(to), borderRadius: '0px', opacity: 0 }], { duration: time, easing: 'cubic-bezier(.3, .8, .2, 1)', fill: 'forwards' }).finished.catch(() => {}).then(() => ghost.remove());
    hero?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: time * .5, easing: 'ease-out', fill: 'forwards' });
  }

  // ---------- What should I play ----------

  const POOLS = {
    'Never played': (app) => app.minutes_playtime_forever < 20,
    Installed: (app) => installed(app),
    Anything: () => true,
  };
  let reel = null, spinning = null;
  function pool(name) {
    const hidden = attempt(() => steam.collectionStore.hiddenAppsCollection, null) ?? attempt(() => steam.collectionStore.GetCollection('hidden'), null);
    const all = attempt(() => store().allApps, []).filter((app) => isGame(app) && !(app.app_type & 8) && attempt(() => app.visible_in_game_list, true) !== false && !attempt(() => hidden.apps.has(app.appid), false) && !/\b(demo|playtest|beta|test server|dedicated server|test branch|public test|public testing|testlive|benchmark)\b/i.test(app.display_name));
    return all.filter(POOLS[name]);
  }
  function closeReel() {
    if (!reel) return;
    const old = reel;
    reel = null; spinning?.cancel();
    old.classList.add('off');
    setTimeout(() => old.remove(), still() ? 0 : 220);
  }
  function openReel() {
    closeReel(); put(true);
    let choice = attempt(() => localStorage.getItem('pane-reel'));
    if (!POOLS[choice]) choice = 'Never played';
    reel = el('div', 'pane-reel');
    reel.setAttribute('role', 'dialog'); reel.setAttribute('aria-modal', 'true'); reel.setAttribute('aria-label', 'What should I play?');
    const inside = el('div', 'pane-reel-in'), tabs = el('div', 'pane-reel-tabs'), track = el('div', 'pane-reel-track'), view = el('div', 'pane-reel-view'), say = el('div', 'pane-reel-say');
    view.append(track, el('i'));
    inside.append(el('h2', '', 'What should I play?'), tabs, view, say);
    reel.append(inside);
    reel.addEventListener('pointerdown', (event) => { if (event.target === reel || event.target === inside) closeReel(); });
    const draw = () => tabs.replaceChildren(...Object.keys(POOLS).map((name) => { const one = button(name === choice ? 'on' : '', name, () => { choice = name; attempt(() => localStorage.setItem('pane-reel', name)); draw(); spin(); }); one.setAttribute('aria-pressed', name === choice); return one; }));
    async function spin() {
      const games = pool(choice);
      say.replaceChildren(el('h3', '', ' '), el('p', '', ' '));
      say.classList.remove('on');
      if (!games.length) { track.replaceChildren(); say.replaceChildren(el('h3', '', choice === 'Installed' ? 'No games are installed' : 'Nothing here'), el('p', '', 'Try one of the others above.')); say.classList.add('on'); return; }
      const some = Array.from({ length: 30 }, () => games[Math.floor(Math.random() * games.length)]), stop = 25;
      if (games.length > 1) for (let i = 1; i < some.length; i++) for (let n = 0; n < 6 && some[i] === some[i - 1]; n++) some[i] = games[Math.floor(Math.random() * games.length)];
      const picked = some[stop];
      track.replaceChildren(...some.map((app) => { const face = el('img'); face.alt = ''; const others = [...attempt(() => steam.appDetailsStore.GetHeaderImages(app), []), heroOf(app)].filter(Boolean); face.onerror = () => { const next = others.shift(); if (next) face.src = next; else { const name = el('b', '', app.display_name); name.className = face.className; face.replaceWith(name); } }; face.src = coverOf(app); return face; }));
      const step = track.children[1].offsetLeft - track.children[0].offsetLeft, at = track.children[stop].getBoundingClientRect(), end = track.getBoundingClientRect().left - at.left - at.width / 2;
      spinning?.cancel();
      spinning = track.animate([{ transform: `translateX(${-2 * step}px)` }, { transform: `translateX(${end - step * .16}px)`, offset: .9, easing: 'cubic-bezier(.4, 0, .4, 1)' }, { transform: `translateX(${end}px)` }], { duration: still() ? 1 : 3400, easing: 'cubic-bezier(.12, .7, .1, 1)', fill: 'forwards' });
      const mine = spinning;
      await mine.finished.catch(() => {});
      if (mine !== spinning || !reel || mine.playState !== 'finished') return;
      track.children[stop].classList.add('picked');
      const row = el('div'), first = button('main', installed(picked) ? 'Play' : 'Install', () => { closeReel(); play(picked); });
      row.append(first, button('', 'See its page', () => { closeReel(); go(picked); }), button('', 'Spin again', spin));
      say.replaceChildren(el('h3', '', picked.display_name), el('p', '', picked.minutes_playtime_forever ? `${hours(picked.minutes_playtime_forever)} so far` : 'You own this and have never played it'), row);
      say.classList.add('on');
      first.focus({ preventScroll: true });
    }
    draw();
    document.body.append(reel);
    spin();
  }
  const ask = button('pane-home-ask', '', openReel);
  ask.append(icon(DICE), 'What should I play?');

  // ---------- Collections are stacks ----------

  const TILE = '.wtOWS2NgsTY-';
  function stacks() {
    const on = setting('Collections as stacks', 'yes') !== 'no';
    for (const tile of document.querySelectorAll(TILE)) {
      const mine = tile.querySelector(':scope > .pane-stack'), faces = on ? [...new Set([...tile.querySelectorAll('img')].filter((one) => !one.closest('.pane-stack')).map((one) => one.currentSrc || one.src))].filter(Boolean).slice(0, 5) : [];
      const key = faces.join(' ');
      if (mine?.dataset.key === key && (mine || !key)) continue;
      mine?.remove();
      tile.classList.toggle('pane-stacked', faces.length > 1);
      if (faces.length < 2) continue;
      const stack = el('div', 'pane-stack');
      stack.dataset.key = key;
      faces.forEach((src, i) => { const face = el('img'); face.src = src; face.alt = ''; face.style.setProperty('--i', i - (faces.length - 1) / 2); face.style.setProperty('--z', faces.length - Math.abs(i - (faces.length - 1) / 2)); stack.append(face); });
      tile.append(stack);
    }
  }

  // ---------- Start ----------

  function look() {
    if (document.hidden) return;
    const row = document.querySelector('.pane-home > div');
    if (row && ask.parentElement !== row) row.append(ask);
    if (document.querySelector(TILE)) stacks();
    for (const image of document.querySelectorAll(`${COVER} img:not([data-pane-wait])`)) { // a shimmer until it's here
      if (image.complete || !image.src) continue;
      image.dataset.paneWait = '';
      const done = () => { delete image.dataset.paneWait; };
      for (const name of ['load', 'error']) image.addEventListener(name, done, { once: true });
      setTimeout(done, 12000);
    }
  }
  const keys = (event) => { if (event.key === 'Escape' && (reel || card)) { event.stopPropagation(); closeReel(); put(); } };
  const away = () => put(true);
  document.addEventListener('pointerover', pointed, { passive: true });
  document.addEventListener('click', takeOff, true);
  document.addEventListener('contextmenu', away, true);
  document.addEventListener('scroll', away, { passive: true, capture: true });
  document.addEventListener('keydown', keys, true);
  document.addEventListener('mouseleave', leaveSoon);
  window.addEventListener('blur', leaveSoon);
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
  const unlisten = travels((location) => { attempt(() => land(location?.location ?? location)); put(); setTimeout(() => attempt(look), 120); setTimeout(() => attempt(look), 600); });
  const timerLook = setInterval(() => attempt(look), 1200);
  attempt(look);

  window.__paneMore = {
    openReel, closeReel, show, put, coverOf, heroOf, play, go, installed, isGame,
    stop() {
      clearInterval(timerLook); put(true); closeReel(); ask.remove(); attempt(() => unlisten?.());
      for (const one of document.querySelectorAll('.pane-stack')) one.remove();
      document.removeEventListener('pointerover', pointed); document.removeEventListener('click', takeOff, true); document.removeEventListener('contextmenu', away, true);
      document.removeEventListener('scroll', away, { capture: true }); document.removeEventListener('keydown', keys, true); document.removeEventListener('mouseleave', leaveSoon); window.removeEventListener('blur', leaveSoon);
    },
  };
})();
