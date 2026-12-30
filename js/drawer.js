// Pane — names, when a column is folded away. Point at a game or a friend and a small drawer slides out from the column's edge.
// It follows you from one to the next, and slides back in when you leave.
(() => {
  if (window.localStorage?.getItem('pane-mend') && import.meta.url.startsWith('http')) { const { url } = import.meta; import(new URL('mended.js', url).href).then((mended) => mended.run(url)); return; } // js/mend.js
  window.__paneDrawer?.stop();
  const steam = window.opener ?? window, root = document.documentElement;
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = text; return node; };
  const GAMES = '.uht8-6ZJUF0- :is(.-RwMs73Mz64-, .MSDmMwRUhl8-)', FRIENDS = '.pane-people button';

  function about(node, side) {
    if (side === 'right') {
      const [name, line] = [...node.querySelectorAll('.pane-who > span')].map((one) => one.textContent);
      if (!name) return { name: node.dataset.said ?? '' }; // a heading: Show offline
      if (node.matches('.pane-group')) return { name, line: 'Group chat' };
      const state = node.dataset.state, online = { online: 'Online', away: 'Away' }[state];
      return { name, line: state === 'offline' ? (line ? `Last online ${line}` : 'Offline') : line || online || '' };
    }
    const words = node.textContent.trim();
    if (node.matches('.MSDmMwRUhl8-')) { const [, name, count] = words.match(/^(.*?)\s*\(([\d/]+)\)$/) ?? [null, words]; return { name, line: count ? `${count} ${count === '1' ? 'game' : 'games'}` : '' }; }
    const app = attempt(() => window.__pane.gameAt(node)), minutes = app?.minutes_playtime_forever ?? 0;
    return { name: words, line: !app ? '' : !minutes ? 'Never played' : minutes < 60 ? `${minutes} min` : `${(minutes / 60).toFixed(minutes < 600 ? 1 : 0).replace('.0', '')} hours` };
  }

  // ---------- The drawer ----------

  const make = (side) => {
    const sheet = el('div', `pane-drawer ${side}`), name = el('b'), line = el('small');
    sheet.setAttribute('aria-hidden', 'true');
    sheet.append(name, line);
    return { sheet, name, line, open: false };
  };
  const drawers = { left: make('left'), right: make('right') };
  let on = null, timer = 0, webOpen = false;
  // the store's place stays behind with no size when you leave it
  const page = () => (document.querySelector('.AG1LMhd36Ls-')?.offsetWidth && root.dataset.paneSite === 'steam' ? attempt(() => steam.MainWindowBrowserManager.m_browser) : null);
  function web(message) { // a store page is drawn over the window, so it draws the friends' drawer itself (js/pages.js)
    attempt(() => (page() ?? steam.MainWindowBrowserManager.m_browser).PostMessage('Pane.Drawer', JSON.stringify(message)));
    webOpen = !!message.name;
  }
  function show(node, side) {
    const { name, line = '' } = about(node, side);
    if (!name) return;
    const box = node.querySelector('.pane-face, .GGW11AtKLLk-')?.getBoundingClientRect() ?? node.getBoundingClientRect(), middle = box.top + box.height / 2;
    if (side === 'right' && page()) { web({ name, line, y: Math.round(middle * devicePixelRatio) }); return; }
    const d = drawers[side], column = document.querySelector(side === 'left' ? '.uht8-6ZJUF0-' : '.pane-friends').getBoundingClientRect();
    if (!d.sheet.isConnected) document.body.append(d.sheet);
    d.sheet.classList.toggle('jump', !d.open); // it starts at the right height, and only glides once it's out
    d.name.textContent = name; d.line.textContent = line; d.line.hidden = !line;
    d.sheet.style[side] = `${Math.round(side === 'left' ? column.right : innerWidth - column.left) + 7}px`;
    d.sheet.style.transform = `translateY(${Math.round(middle - d.sheet.offsetHeight / 2)}px)`;
    d.sheet.offsetWidth; // so the first place counts before it moves
    d.sheet.classList.remove('jump');
    d.open = true;
    d.sheet.classList.add('out');
  }
  function shut() {
    clearTimeout(timer);
    on = null;
    for (const d of Object.values(drawers)) { d.open = false; d.sheet.classList.remove('out'); }
    if (webOpen) web({});
  }

  const sideOf = (node) => (node.matches(FRIENDS) ? 'right' : 'left');
  const folded = (side) => (side === 'left' ? root.dataset.paneGames === 'slim' : root.dataset.paneFriends === 'slim');
  const pointed = (event) => {
    const node = event.target.closest?.(`${GAMES}, ${FRIENDS}`);
    clearTimeout(timer);
    if (!node || !folded(sideOf(node))) { if (on) timer = setTimeout(shut, 90); return; }
    if (node === on) return; // still on the same one
    const side = sideOf(node);
    if (on && sideOf(on) !== side) shut();
    if (node.title) { node.dataset.said = node.title; node.setAttribute('aria-label', node.title); node.removeAttribute('title'); } // or Windows would show it as well
    on = node;
    attempt(() => show(node, side));
  };
  const away = () => { if (on) shut(); };
  const scrolled = (event) => { if (event.target.closest?.('.uht8-6ZJUF0-, .pane-friends')) away(); };
  document.addEventListener('pointerover', pointed, { passive: true });
  document.addEventListener('scroll', scrolled, { passive: true, capture: true });
  document.addEventListener('contextmenu', away, true);
  document.documentElement.addEventListener('mouseleave', away);
  window.addEventListener('blur', away);

  window.__paneDrawer = { show, shut, stop() { shut(); for (const d of Object.values(drawers)) d.sheet.remove(); document.removeEventListener('pointerover', pointed); document.removeEventListener('scroll', scrolled, { capture: true }); document.removeEventListener('contextmenu', away, true); document.documentElement.removeEventListener('mouseleave', away); window.removeEventListener('blur', away); } };
})();
