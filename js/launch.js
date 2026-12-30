// Pane — the quick launcher. Ctrl+K or Ctrl+Space anywhere in Steam: type a game, a friend, a setting or a page.
// Enter opens it, and Ctrl+Enter plays the game. It only searches what Steam already has in memory.
(() => {
  if (window.localStorage?.getItem('pane-mend') && import.meta.url.startsWith('http')) { const { url } = import.meta; import(new URL('mended.js', url).href).then((mended) => mended.run(url)); return; } // js/mend.js
  window.__paneLaunch?.stop();
  const steam = window.opener ?? window, root = document.documentElement;
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const setting = (name, fallback) => attempt(() => steam.__paneSettings.get(name, fallback), fallback);
  const pane = () => window.__pane, more = () => window.__paneMore, tabs = () => steam.__paneTabs;
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = text; return node; };
  const SVG = 'http://www.w3.org/2000/svg';
  const icon = (d) => { const svg = document.createElementNS(SVG, 'svg'), line = document.createElementNS(SVG, 'path'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); line.setAttribute('d', d); svg.append(line); return svg; };
  const LOOK = 'M17.500 11a6.500 6.500 0 11-13 0 6.500 6.500 0 0113 0zM16 16l4 4', PAGE = 'M6 3.500h8l4 4v13H6zM14 3.500v4h4', GEAR = 'M4 7h9M17 7h3M4 17h3M11 17h9M17 7a2 2 0 11-4 0 2 2 0 014 0zM11 17a2 2 0 11-4 0 2 2 0 014 0z', SPARK = 'M12 4v4M12 16v4M4 12h4M16 12h4M7 7l2 2M15 15l2 2M17 7l-2 2M9 15l-2 2', PERSON = 'M12 11.500a4 4 0 100-8 4 4 0 000 8zM4.500 20.500c.6-4 3.600-6 7.500-6s6.900 2 7.500 6';

  // ---------- What there is to find ----------

  const push = (path) => attempt(() => steam.MainWindowBrowserManager.m_history.push(path));
  const web = (url) => () => pane().steamDo(`steam://openurl/${url}`);
  const STORE = 'https://store.steampowered.com', HUB = 'https://steamcommunity.com';
  const mine = (part) => () => web(`${HUB}/my/${part}`)();
  const PAGES = [
    ['Library', 'home games', () => push('/library/home')], ['Collections', 'library categories', () => push('/library/collections')], ['Downloads', 'updates queue', () => push('/library/downloads')],
    ['Store', 'shop front page', web(`${STORE}/`)], ['Wishlist', 'store want', web(`${STORE}/wishlist/`)], ['Basket', 'cart checkout store', web(`${STORE}/cart/`)], ['Discovery queue', 'store explore recommended', web(`${STORE}/explore/`)],
    ['Your calendar', 'store releases coming soon', web(`${STORE}/personalcalendar/`)], ['Charts', 'top sellers most played stats', web(`${STORE}/charts/`)], ['News', 'updates announcements', web(`${STORE}/news/`)], ['Points Shop', 'backgrounds frames emoticons', web(`${STORE}/points/shop/`)], ['Steam Replay', 'year review stats', web(`${STORE}/replay/`)], ['Special offers', 'sale deals discounts', web(`${STORE}/specials/`)],
    ['Account details', 'store purchase history family', web(`${STORE}/account/`)],
    ['Community', 'hub front page', web(`${HUB}/`)], ['Workshop', 'mods community', web(`${HUB}/workshop/`)], ['Market', 'sell cards community', web(`${HUB}/market/`)], ['Broadcasts', 'streams watch', web(`${HUB}/?subsection=broadcasts`)],
    ['Your profile', 'me community', mine('')], ['Friends', 'people list manage', mine('friends/')], ['Activity', 'friends feed', mine('home/')], ['Badges', 'cards level xp', mine('badges/')], ['Inventory', 'items trade', mine('inventory/')], ['Screenshots', 'pictures captures', mine('screenshots/')], ['Groups', 'community', mine('groups/')],
  ];
  const STEAM = ['Account', 'Friends', 'Family', 'Security', 'Notifications', 'Interface', 'Store', 'Library', 'Downloads', 'Storage', 'Cloud', 'InGame', 'Accessibility', 'Controller', 'GameRecording', 'Voice', 'RemotePlay', 'Broadcast', 'Music'];
  const NAMED = { Friends: 'Friends & Chat', InGame: 'In game', GameRecording: 'Game recording', RemotePlay: 'Remote Play' };
  function things() {
    const list = [];
    const hidden = attempt(() => steam.collectionStore.GetCollection('hidden').apps);
    for (const app of attempt(() => steam.appStore.allApps, [])) {
      if (!more()?.isGame(app) || attempt(() => app.visible_in_game_list, true) === false || attempt(() => hidden.has(app.appid), false)) continue;
      list.push({ kind: 'Game', name: app.display_name, app, last: app.rt_last_time_played || 0, weight: 3 });
    }
    for (const friend of attempt(() => steam.g_FriendsUIApp.ParentalStore.BIsFriendsBlocked()) ? [] : attempt(() => steam.g_FriendsUIApp.FriendStore.all_friends, [])) {
      const p = attempt(() => friend.persona), name = attempt(() => friend.display_name, '');
      if (name) list.push({ kind: 'Friend', name, also: attempt(() => p.m_strPlayerName, ''), face: attempt(() => p.avatar_url_medium, ''), about: attempt(() => (p.is_ingame ? p.GetCurrentGameName() : ''), '') || (attempt(() => p.is_online) ? 'Online' : 'Offline'), last: attempt(() => p.is_online) ? 1 : 0, weight: 2, go: () => pane().openChat(friend) });
    }
    for (const [name, also, go] of PAGES) list.push({ kind: 'Page', name, also, go, draw: PAGE, weight: 1 });
    for (const [name, item] of Object.entries(attempt(() => steam.__paneConfig.conditions(), {}))) list.push({ kind: 'Pane setting', name, also: `${item.tab ?? ''} ${item.section ?? ''} pane theme`, draw: GEAR, weight: 0, go: () => tabs().configure({ theme: steam.__paneSettings.name }) });
    for (const page of STEAM) list.push({ kind: 'Steam setting', name: NAMED[page] ?? page, also: 'steam settings options', draw: GEAR, weight: 0, go: () => pane().steamDo(`steam://settings/${page.toLowerCase()}`) });
    const music = attempt(() => steam.__paneMusic);
    list.push({ kind: 'Do', name: 'What should I play?', also: 'random surprise shuffle spin', draw: SPARK, weight: 2, go: () => more().openReel() },
      { kind: 'Do', name: 'Change how Pane looks', also: 'theme settings colours', draw: SPARK, weight: 2, go: () => tabs().configure({ theme: steam.__paneSettings.name }) },
      { kind: 'Do', name: 'Add a game that isn\'t from Steam', also: 'non-steam shortcut', draw: SPARK, weight: 1, go: () => pane().steamDo('steam://AddNonSteamGame') });
    if (music?.toggle) list.push({ kind: 'Do', name: attempt(() => music.state.on) ? 'Stop the music' : 'Play some music', also: 'ambient sound', draw: SPARK, weight: 1, go: () => music.toggle() });
    return list;
  }
  const plain = (text) => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f™®©]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  function score(thing, typed) {
    const name = (thing.plain ??= plain(thing.name)), tight = typed.replace(/ /g, '');
    let points = 0;
    if (name === typed) points = 100;
    else if (name.startsWith(typed)) points = 80;
    else if (name.includes(` ${typed}`)) points = 64;
    else if (name.split(' ').map((word) => (/^\d+$/.test(word) ? word : word[0])).join('').startsWith(tight) && tight.length > 1) points = 58; // rdr2
    else if (typed.split(' ').every((word) => ` ${name}`.includes(` ${word}`))) points = 52;
    else if (name.includes(typed) && typed.length > 2) points = 36;
    else if (thing.also && typed.length > 1 && typed.split(' ').every((word) => ` ${(thing.other ??= plain(thing.also))} ${name}`.includes(` ${word}`))) points = 28;
    return points && points + thing.weight * 2 + (thing.last ? 4 : 0) - Math.min(6, name.length / 12);
  }

  // ---------- The box ----------

  let box = null, all = [], shown = [], at = 0, wasBrowser = false;
  const browser = () => attempt(() => steam.MainWindowBrowserManager.m_browser);
  const inBrowser = () => !!document.querySelector('.AG1LMhd36Ls-')?.offsetWidth; // it stays behind, with no size, when you leave
  function pick(i) {
    if (!box) return;
    at = Math.max(0, Math.min(shown.length - 1, i));
    box.list.querySelectorAll('button').forEach((node, n) => { node.classList.toggle('on', n === at); node.setAttribute('aria-selected', n === at); if (n === at) node.scrollIntoView({ block: 'nearest' }); });
    box.input.setAttribute('aria-activedescendant', shown.length ? `pane-launch-${at}` : '');
  }
  function run(i = at, playIt = false) {
    const thing = shown[i];
    if (!thing) return;
    close(true);
    if (thing.app) { if (playIt) more().play(thing.app); else more().go(thing.app); } else attempt(() => thing.go());
  }
  function draw() {
    const typed = plain(box.input.value);
    if (typed) shown = all.map((thing) => ({ thing, points: score(thing, typed) })).filter((one) => one.points > 0).sort((a, b) => b.points - a.points || (b.thing.last || 0) - (a.thing.last || 0) || a.thing.name.localeCompare(b.thing.name)).slice(0, 6).map((one) => one.thing);
    else shown = [...all.filter((thing) => thing.app && thing.last).sort((a, b) => b.last - a.last).slice(0, 5), ...all.filter((thing) => thing.kind === 'Do').slice(0, 2)];
    const words = box.input.value.trim();
    if (typed.length > 1) shown.push({ kind: 'Store', name: `Search the store for "${words}"`, draw: LOOK, go: web(`${STORE}/search/?term=${encodeURIComponent(words)}`) });
    box.list.replaceChildren(...(typed ? [] : [el('h4', '', 'Played lately')]), ...shown.map((thing, i) => {
      const row = el('button', thing.app ? 'game' : thing.face ? 'friend' : '');
      row.type = 'button'; row.id = `pane-launch-${i}`; row.tabIndex = -1; row.setAttribute('role', 'option');
      const face = el('span', 'face');
      if (thing.app || thing.face) { const image = el('img'); image.alt = ''; const other = thing.app && attempt(() => steam.appDetailsStore.GetHeaderImages(thing.app)[0]); image.onerror = () => { if (other && image.dataset.tried === undefined) { image.dataset.tried = ''; image.src = other; } else image.replaceWith(icon(thing.app ? SPARK : PERSON)); }; image.src = thing.app ? more().coverOf(thing.app) : thing.face; face.append(image); } else face.append(icon(thing.draw));
      const text = el('span', 'text'), about = thing.app ? (more().installed(thing.app) ? 'Installed' : 'Not installed') : thing.about ?? '';
      text.append(el('b', '', thing.name)); if (about) text.append(el('small', '', about));
      row.append(face, text, el('em', '', thing.kind));
      if (thing.app) { const play = el('i', 'play', more().installed(thing.app) ? 'Play' : 'Install'); play.addEventListener('click', (event) => { event.stopPropagation(); run(i, true); }); row.append(play); }
      row.addEventListener('click', () => run(i));
      row.addEventListener('pointermove', () => { if (at !== i) pick(i); });
      return row;
    }));
    pick(0);
  }
  function open() {
    if (setting('Quick launcher', 'yes') === 'no' || !more() || document.querySelector('.pane-hello, .pane-setup')) return;
    if (box) { close(); return; }
    more().put(true); more().closeReel();
    all = things();
    box = el('div', 'pane-launch');
    const sheet = el('section'), top = el('label'), foot = el('footer');
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Quick launcher');
    box.input = el('input'); box.list = el('div', 'list');
    Object.assign(box.input, { type: 'text', placeholder: 'Games, friends, settings, pages', spellcheck: false, autocomplete: 'off' });
    box.input.setAttribute('role', 'combobox'); box.input.setAttribute('aria-expanded', 'true'); box.input.setAttribute('aria-controls', 'pane-launch-list'); box.input.setAttribute('aria-label', 'Search Steam'); box.input.dataset.panePlain = '';
    box.list.id = 'pane-launch-list'; box.list.setAttribute('role', 'listbox');
    top.append(icon(LOOK), box.input);
    for (const [key, what] of [['Enter', 'open'], ['Ctrl Enter', 'play'], ['Esc', 'close']]) { const one = el('span'); one.append(el('kbd', '', key), what); foot.append(one); }
    sheet.append(top, box.list, foot);
    box.append(sheet);
    box.addEventListener('pointerdown', (event) => { if (event.target === box) close(); });
    box.input.addEventListener('input', draw);
    // a store page is drawn over the window, so it steps back while this is open
    wasBrowser = inBrowser();
    if (wasBrowser) { attempt(() => browser().SetVisible(false)); root.dataset.paneBehind = ''; }
    document.body.append(box);
    draw();
    attempt(() => window.SteamClient.Window.BringToFront());
    attempt(() => browser().SetFocus(false));
    window.focus();
    box.input.focus();
    setTimeout(() => box?.input.focus(), 60);
  }
  function close(quick) {
    if (!box) return;
    const old = box;
    box = null;
    old.classList.add('off');
    if (wasBrowser) { delete root.dataset.paneBehind; attempt(() => browser().SetVisible(inBrowser())); }
    wasBrowser = false;
    setTimeout(() => old.remove(), quick ? 90 : 170);
  }

  const wants = (event) => (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && (event.code === 'KeyK' || event.code === 'Space');
  function keys(event) {
    if (wants(event)) { event.preventDefault(); event.stopPropagation(); if (!event.repeat) open(); return; }
    if (!box) return;
    const act = { Escape: () => (box.input.value ? (box.input.value = '', draw()) : close()), ArrowDown: () => pick(at + 1 >= shown.length ? 0 : at + 1), ArrowUp: () => pick(at ? at - 1 : shown.length - 1), Enter: () => run(at, event.ctrlKey), Tab: () => {} }[event.key];
    if (act) { event.preventDefault(); act(); }
    event.stopPropagation();
  }
  const heard = () => open(); // js/pane.js heard it from a store or community page
  document.addEventListener('keydown', keys, true);
  window.addEventListener('pane-launch', heard);

  // a button for it, first in the row at the top right
  const press = el('button', 'pane-launch-button');
  press.type = 'button'; press.title = 'Search everything (Ctrl+K)'; press.setAttribute('aria-label', press.title);
  press.append(icon(LOOK));
  press.addEventListener('click', open);
  function place() {
    const row = document.querySelector('.vhl-71y9Fbg-');
    if (setting('Quick launcher', 'yes') === 'no') { press.remove(); return; }
    if (row && (press.parentElement !== row || row.firstElementChild !== press)) { if (press.parentElement !== row || !row.firstElementChild?.matches('.pane-music-spot, .pane-friends-spot')) row.prepend(press); }
  }
  const timer = setInterval(() => attempt(place), 1500);
  attempt(place);

  window.__paneLaunch = { open, close, things, score, plain, stop() { clearInterval(timer); close(true); press.remove(); document.removeEventListener('keydown', keys, true); window.removeEventListener('pane-launch', heard); } };
})();
