// Pane — Settings and Millennium as real tabs beside Store and Library, and windows of their own for any tab.
// This runs in Steam's hidden page. It uses Steam's own parts, found by what's in them, through Millennium's API.
// If Steam changes and a part can't be found, js/pane.js puts plain buttons there instead.
(() => {
  window.__paneTabs?.stop?.();
  const M = window.MILLENNIUM_API, React = window.SP_REACT, factory = window.SP_JSX_FACTORY;
  if (!M?.routerHook || !M.forEachExport || !React || !factory?.jsx) return;
  const h = React.createElement;
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const history = () => window.MainWindowBrowserManager?.m_history;
  const path = () => attempt(() => history().location.pathname, '');
  const settings = () => window.__paneSettings;

  // ---------- Steam's parts ----------

  const sourceOf = (f) => Function.prototype.toString.call(f).replace(/`([^`\\$]*)`/g, '"$1"');
  const WANTED = {
    Settings: (s) => s.length < 1200 && s.includes('fnSetNavigateToPage') && s.includes('initialRoute') && s.includes('#Settings_Title'),
    usePages: (s) => s.includes('GetAppUsesP2PVoice') && s.includes('#Settings_Page_'),
    Tab: (s) => s.length < 900 && s.includes('bSuperNavBehavior:!0') && s.includes('rootRoute'),
    Menu: (s) => s.length < 6000 && s.includes('menuContent') && s.includes('refPopupMenu') && s.includes('bSuperNavBehavior') && s.includes('disabledItemClass') && s.includes('onShow'),
    TabRow: (s) => s.length < 500 && /^function [\w$]+\([\w$]+\)\{let [\w$]+=[\w$]+\(\);return\(0,[\w$]+\.jsxs\)\("div",\{className:[\w$]+,children:\[(\(0,[\w$]+\.jsx\)\([\w$]+,\{\}\),){6}/.test(s),
    Window: (s) => s.length < 4000 && s.includes('"PopupWindow_"') && s.includes('titleBarClassName') && s.includes('onDismiss'),
    Router: (s) => s.length < 400 && s.includes('"SteamMemoryRouter"'),
    Navigators: (s) => s.length < 300 && s.includes('webNavigationsUseSteamURL') && s.includes('buildNavigator'),
    LastPlace: (s) => s.length < 420 && s.includes('useRef') && s.includes('bActive') && s.includes('Provider') && s.includes('location:'),
  };
  const parts = {};
  M.forEachExport((value) => {
    const f = typeof value === 'function' ? value : typeof value?.type === 'function' ? value.type : typeof value?.render === 'function' ? value.render : null;
    if (!f) return;
    const s = sourceOf(f);
    for (const [name, fits] of Object.entries(WANTED)) if (!parts[name] && fits(s)) parts[name] = value;
  });
  const missing = Object.keys(WANTED).filter((name) => !parts[name]);

  // ---------- Settings, inside Steam ----------

  const SETTINGS = '/pane/settings', MODS = '/millennium/settings';
  let page = '/settings/account', turnTo = null, ownWindow = false;

  function SettingsPage() {
    React.useEffect(() => () => { turnTo = null; }, []);
    const Finder = window.__paneConfig?.Finder;
    return h('div', { className: 'pane-settings-page' }, Finder && h(Careful, null, h(Finding, { Finder })), h(parts.Settings, { initialRoute: page, hideTopBar: true, closeModal: () => {}, fnSetNavigateToPage: (go) => { turnTo = go; }, className: 'MillenniumSettings ModalDialogPopup' }));
  }
  const Finding = ({ Finder }) => h(Finder, { pages: parts.usePages(), go: openSettings });
  function openSettings(route) {
    if (route) page = route;
    if (route && turnTo) turnTo(route);
    if (!path().startsWith(SETTINGS)) history().push(SETTINGS);
  }
  // wherever Steam would open its Settings window (its menu, a link, a game's page), it opens the tab instead
  function Redirect({ route, close }) {
    React.useEffect(() => {
      close();
      openSettings(route);
      attempt(() => window.g_PopupManager.GetPopups().find?.((p) => /^SP Desktop_/.test(p.m_strName))?.window.SteamClient.Window.BringToFront());
    }, []);
    return null;
  }

  // ---------- The tabs ----------

  const word = (token, plain) => attempt(() => { const text = window.LocalizationManager.LocalizeString(token); return text && !text.startsWith('#') ? text : plain; }, plain);
  const icon = (d) => h('svg', { viewBox: '0 0 24 24', 'aria-hidden': true }, h('path', { d }));
  const GEAR = 'M10.300 3h3.400l.5 2.600 1.700 1 2.500-.9 1.700 3-2 1.700v2l2 1.700-1.700 3-2.500-.9-1.700 1-.5 2.600h-3.400l-.5-2.600-1.700-1-2.500.9-1.700-3 2-1.700v-2l-2-1.700 1.700-3 2.500.9 1.700-1zM15 11.900a3 3 0 11-6 0 3 3 0 016 0z';
  const SLIDERS = 'M4 7h9M17 7h3M4 17h3M11 17h9M17 7a2 2 0 11-4 0 2 2 0 014 0zM11 17a2 2 0 11-4 0 2 2 0 014 0z';
  const label = (d, name) => h('span', { className: 'pane-tab-label', title: name }, icon(d), h('span', null, name));

  class Careful extends React.Component { // one part failing never takes the row with it
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    componentDidCatch(error) { console.warn('[Pane]', error); }
    render() { return this.state.failed ? this.props.instead ?? null : this.props.children; }
  }
  function SettingsTab() {
    const pages = parts.usePages();
    const menuItems = [];
    for (const one of pages) {
      if (one === 'separator') { if (menuItems.length && menuItems.at(-1).name !== 'Separator') menuItems.push({ name: 'Separator' }); }
      else if (one.visible !== false && one.route && typeof one.title === 'string') menuItems.push({ name: one.title, onClick: () => openSettings(one.route) });
    }
    while (menuItems.at(-1)?.name === 'Separator') menuItems.pop();
    return h(parts.Tab, { title: 'Settings Supernav', name: withOut(label(GEAR, word('#Menu_Settings', 'Settings')), 'settings'), rootRoute: SETTINGS, menuItems, onClick: () => openSettings() });
  }
  const MOD_PAGES = [['General', 'general'], null, ['Themes', 'themes'], ['Quick CSS', 'quickcss'], ['Plugins', 'plugins'], null, ['Updates', 'updates'], ['Logs', 'logs']];
  function openMods(name) {
    if (!name) { if (!path().startsWith(MODS)) history().push(MODS); return; }
    // Millennium's page chooses its section itself, so press the one with that name
    if (!path().startsWith(MODS)) history().push(`${MODS}/${name}`);
    let tries = 0;
    const press = setInterval(() => {
      const tab = mainDocument()?.querySelector(`.MillenniumSettings [id$="${MODS}/${name}"], .MillenniumSettings [id$="settings/${name}"]`);
      if (tab) tab.click();
      if (tab || ++tries > 25) clearInterval(press);
    }, 60);
  }
  const mainDocument = () => { for (const p of window.g_PopupManager.GetPopups()) if (/^SP Desktop_/.test(p.m_strName)) return p.window.document; return null; };
  function ModsTab() {
    const menuItems = [...MOD_PAGES.map((one) => (one ? { name: one[0], onClick: () => openMods(one[1]) } : { name: 'Separator' })), { name: 'Separator' }, { name: 'Theme and plugin settings', onClick: () => configure() }];
    return h(parts.Tab, { title: 'Millennium Supernav', name: withOut(label(SLIDERS, 'Millennium'), 'mods'), rootRoute: MODS, menuItems, onClick: () => openMods() });
  }
  const OUT = 'M9.500 2.500h4v4M13.300 2.700L7.800 8.200M12 9.500v2.300A1.700 1.700 0 0110.300 13.500H4.200a1.700 1.700 0 01-1.700-1.700V5.700A1.700 1.700 0 014.200 4H6.500';
  const TABS = { 'Store Supernav': 'store', 'Library Supernav': 'library', 'Community Supernav': 'community', 'Profile Supernav': 'me' };
  const quiet = (event) => event.stopPropagation(); // it's inside the tab, which would open too
  function withOut(name, id) {
    const text = typeof name === 'string' && name.startsWith('#') ? word(name, name.replace(/^#Menu_/, '')) : name;
    const go = (event) => { event.stopPropagation(); event.preventDefault(); popOutTab(id); };
    return h('span', { className: 'pane-tab-name' }, text, h('span', { className: 'pane-tab-out', role: 'button', title: 'Open in its own window', 'aria-label': 'Open in its own window', onClick: go, onMouseDown: quiet, onMouseUp: quiet, onPointerDown: quiet, onDoubleClick: quiet }, h('svg', { viewBox: '0 0 16 16', 'aria-hidden': true }, h('path', { d: OUT }))));
  }

  // ---------- Music (js/music.js) ----------

  const music = () => window.__paneMusic;
  function useMusic() {
    const [, set] = React.useState(0);
    React.useEffect(() => music()?.listen(() => set((n) => n + 1)), []);
    return music();
  }
  const NOTE = 'M9 17.500V6l10-2.200v11.200M9 17.500a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0zM19 15a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0z';
  const bars = h('i', { className: 'pane-bars', 'aria-hidden': true }, h('b'), h('b'), h('b'));
  function MusicMenu() {
    const m = useMusic();
    if (!m) return null;
    const { on, track, volume, held, loading, auto } = m.state;
    const level = (event) => m.setVolume(Number(event.target.value) / 100);
    return h('div', { className: 'pane-music' },
      h('div', { className: 'pane-music-now' },
        h('button', { type: 'button', className: 'pane-music-play', title: on ? 'Stop' : 'Play', 'aria-label': on ? 'Stop the music' : 'Play music', onClick: () => m.toggle() }, icon(on ? 'M8.500 6v12M15.500 6v12' : 'M8 5.500v13l10.500-6.500z')),
        h('div', null, h('b', null, m.TRACKS[track].name), h('span', null, held ? 'Waiting for your game to finish' : loading ? 'Loading' : on && m.ducked ? 'Down for the trailer' : on ? 'Playing' : 'Off'))),
      m.TRACKS.map((one, i) => h('button', { key: one.id, type: 'button', className: `pane-music-track${on && i === track ? ' on' : ''}`, 'aria-pressed': on && i === track, onClick: () => m.play(i) }, h('div', null, h('b', null, one.name), h('span', null, one.about)), on && i === track ? bars : null)),
      h('button', { type: 'button', className: `pane-music-auto${auto ? ' on' : ''}`, role: 'switch', 'aria-checked': !!auto, onClick: () => m.setAuto(!auto) }, h('div', null, h('b', null, 'Auto change'), h('span', null, auto ? 'Changes every few minutes' : 'Keeps playing the same one')), h('i', { 'aria-hidden': true })),
      h('label', { className: 'pane-music-level' }, icon('M5 9.500v5h3l4 3.500v-12L8 9.500zM15.500 9.500a3.500 3.500 0 010 5M17.800 7a7 7 0 010 10'),
        h('input', { type: 'range', min: 0, max: 100, step: 1, value: Math.round(volume * 100), 'aria-label': 'Volume', style: { '--at': `${Math.round(volume * 100)}%` }, onChange: level, onInput: level })));
  }
  function MusicButton() {
    const m = useMusic();
    const [spot, setSpot] = React.useState(null);
    const allowed = settings()?.on('Music button') !== false;
    React.useEffect(() => { // Steam's row of buttons at the top right. This goes in front of the announcements
      if (!allowed) { setSpot(null); return undefined; }
      const place = () => {
        const row = mainDocument()?.querySelector('.vhl-71y9Fbg-');
        if (!row) return;
        let mine = row.querySelector(':scope > .pane-music-spot');
        if (!mine) { mine = row.ownerDocument.createElement('div'); mine.className = 'pane-music-spot'; row.prepend(mine); }
        setSpot((old) => (old === mine ? old : mine));
      };
      place();
      const timer = setInterval(place, 1500);
      return () => clearInterval(timer);
    }, [allowed]);
    const pill = React.useRef(null);
    const { on = false, held = false, track = 0, loading = false } = m?.state ?? {};
    const [, again] = React.useState(0);
    React.useEffect(() => { const changed = () => again((n) => n + 1); window.addEventListener('pane-settings', changed); return () => window.removeEventListener('pane-settings', changed); }, []);
    const where = settings()?.get('Music effects', 'Round the button');
    const airy = on && !held && !loading && where !== 'Off' && !('paneStill' in (spot?.ownerDocument.documentElement.dataset ?? {}));
    React.useEffect(() => (airy && pill.current ? window.__paneEffects?.start(pill.current, m.TRACKS[track].id, m.level, where === 'Across the top bar') : undefined), [airy, track, spot, where]);
    if (!m || !spot || !window.SP_REACTDOM?.createPortal) return null;
    const name = on ? 'Music is on. Click to stop' : 'Music is off. Click to play';
    return window.SP_REACTDOM.createPortal(h(parts.Menu, { title: 'Music', className: 'pane-music-tab', popupClass: 'pane-music-popup', bSuperNavBehavior: true, menuItems: [], menuContent: h(MusicMenu), menuOptions: { bGrowToElementWidth: false, bOverlapHorizontal: true }, onClick: () => m.toggle() },
      h('span', { ref: pill, className: `pane-music-button${on ? ' on' : ''}${held ? ' held' : ''}`, role: 'button', 'aria-pressed': on, 'aria-label': name }, on && !held ? bars : h('svg', { viewBox: '0 0 24 24', 'aria-hidden': true }, h('path', { d: NOTE }), h('path', { className: 'pane-slash', d: 'M4 4l16 16' })))), spot);
  }
  // ---------- Friends button, for when the friends list is hidden ----------

  const PEOPLE = ['M9 11.500a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM2.500 19.500c0-3.300 2.900-5.500 6.500-5.500s6.500 2.200 6.500 5.500', 'M15.500 4.800a3.500 3.500 0 010 6.400M18 14.400c2.100.8 3.500 2.600 3.500 5.100'];
  function waitingMessages() {
    const app = window.g_FriendsUIApp;
    const friends = attempt(() => app.FriendStore.all_friends.reduce((sum, f) => sum + attempt(() => app.ChatStore.GetFriendChat(f.accountid, false).unread_message_count, 0), 0), 0);
    return friends + attempt(() => [...app.ChatStore.currentChatRoomGroups].filter((one) => attempt(() => one.HasUnreadMention)).length, 0);
  }
  function FriendsButton() {
    const [spot, setSpot] = React.useState(null), [count, setCount] = React.useState(0), [, again] = React.useState(0);
    React.useEffect(() => { const changed = () => again((n) => n + 1); window.addEventListener('pane-settings', changed); return () => window.removeEventListener('pane-settings', changed); }, []);
    const wanted = settings()?.get('Friends list', 'Names') === 'Hidden';
    React.useEffect(() => {
      if (!wanted) { setSpot(null); return undefined; }
      const place = () => {
        const row = mainDocument()?.querySelector('.vhl-71y9Fbg-');
        if (!row) return;
        let mine = row.querySelector(':scope > .pane-friends-spot');
        if (!mine) { mine = row.ownerDocument.createElement('div'); mine.className = 'pane-friends-spot'; }
        const beside = row.querySelector(':scope > .pane-music-spot'); // straight after the music button, or first without one
        if (beside ? beside.nextElementSibling !== mine : row.firstElementChild !== mine) { if (beside) beside.after(mine); else row.prepend(mine); }
        setSpot((old) => (old === mine ? old : mine));
        setCount(waitingMessages());
      };
      place();
      const timer = setInterval(place, 1500);
      return () => clearInterval(timer);
    }, [wanted]);
    if (!spot || !window.SP_REACTDOM?.createPortal) return null;
    const name = count ? `Friends, ${count} new ${count === 1 ? 'message' : 'messages'}` : 'Friends';
    return window.SP_REACTDOM.createPortal(h('button', { type: 'button', className: 'pane-friends-button', title: name, 'aria-label': name, onClick: () => window.SteamClient.URL.ExecuteSteamURL('steam://open/friends') },
      h('svg', { viewBox: '0 0 24 24', 'aria-hidden': true }, PEOPLE.map((d) => h('path', { key: d, d }))), count > 0 && h('b', null, count > 99 ? '99+' : count)), spot);
  }
  // ---------- Windows of their own ----------

  let opened = [], redraw = () => {};
  // the button on a tab: the page you're on if it's that tab, or the tab's first page
  const HOMES = { store: 'https://store.steampowered.com/', community: 'https://steamcommunity.com/', me: 'https://steamcommunity.com/my/' };
  function current() {
    const where = path();
    if (where.startsWith(SETTINGS)) return 'settings';
    if (where.startsWith(MODS)) return 'mods';
    if (/^\/(library|downloads)/.test(where)) return 'library';
    return attempt(() => window.MainWindowBrowserManager.GetLastActiveTab(), 'web');
  }
  const pageNow = () => attempt(() => { const b = window.MainWindowBrowserManager; return [b.DisplayURL, b.m_URL, b.m_URLRequested].find((u) => /^https?:/.test(u)); });
  function popOutTab(id) {
    const here = current();
    if (id === here || id === 'settings') return popOut(id);
    if (id === 'mods') return show('Millennium', 'mods');
    if (id === 'library') return show('Steam Library', 'library', '/library/home');
    const url = pageNow(), fits = here === id && url;
    window.MainWindowBrowserManager.TabbedBrowserStore.AddWebPageRequest(fits || HOMES[id], true);
  }
  function popOut(id) {
    const where = path();
    if (id === 'settings' && !where.startsWith(SETTINGS)) { ownWindow = true; SteamClient.URL.ExecuteSteamURL(`steam:/${page}`); return; }
    if (where.startsWith(SETTINGS)) {
      ownWindow = true;
      SteamClient.URL.ExecuteSteamURL(`steam:/${page}`);
      history().goBack?.();
    } else if (where.startsWith(MODS)) { show('Millennium', 'mods'); history().goBack?.(); }
    else if (/^\/(library|downloads)/.test(where)) show('Steam Library', 'library', where);
    else {
      const url = pageNow();
      if (url) window.MainWindowBrowserManager.TabbedBrowserStore.AddWebPageRequest(url, true);
    }
  }
  // settings for a theme or a plugin: one window, which changes to whatever you ask for
  function configure(target) {
    if (!window.__paneConfig) { attempt(() => M.openQuickAccess(target)); return; }
    const there = opened.find((one) => one.kind === 'config');
    if (there) { opened = opened.map((one) => (one === there ? { ...one, from: target } : one)); redraw(); attempt(() => [...window.g_PopupManager.GetPopups()].find((p) => /pane_config/.test(p.m_strName)).window.SteamClient.Window.BringToFront()); return; }
    show('Settings for themes and plugins', 'config', target, attempt(() => { const { availWidth, availHeight } = mainDocument().defaultView.screen; return { width: Math.min(1440, Math.round(availWidth * .92)), height: Math.min(820, Math.round(availHeight * .9)) }; }, { width: 1000, height: 740 }));
  }
  function show(title, kind, from, size) { opened = [...opened, { title, kind, from, ...size, key: Date.now() }]; redraw(); }

  function showPicture(url, title, width = 0, height = 0) {
    const room = attempt(() => mainDocument().defaultView.screen, window.screen), most = [room.availWidth * .8, room.availHeight * .8];
    const fit = width && height ? Math.min(1, most[0] / width, most[1] / height) : 0;
    show(title, 'picture', url, fit ? { width: Math.max(420, Math.round(width * fit)), height: Math.max(320, Math.round(height * fit) + 44) } : { width: 960, height: 720 });
  }

  // a picture from a chat. Click it for its real size
  function Picture({ url, name }) {
    const [full, set] = React.useState(false);
    return h('div', { className: `pane-picture-view${full ? ' full' : ''}`, onClick: () => set(!full) }, h('img', { src: url, alt: name }));
  }

  // the library's pages expect Millennium's own provider around them, as in the main window
  function provided(child) {
    const around = attempt(() => React.Children.toArray(M.routerHook.buildDesktopRouterElement(null).props.children)[0]);
    return around?.props?.millenniumRouterState ? React.cloneElement(around, {}, child) : child;
  }
  function LibraryWindow({ from }) {
    const kept = React.useMemo(() => ({ navigator: attempt(() => window.tempNavStore.GetNavigator()) }), []);
    React.useEffect(() => { // Steam goes by whoever came last. That should stay the main window
      if (kept.navigator) attempt(() => { window.tempNavStore.SetNavigator(kept.navigator); window.SteamUIStore.WindowStore.MainWindowInstance.SetNavigator(kept.navigator); });
    }, []);
    const box = React.useRef(null);
    React.useEffect(() => { // dressed like the main window
      const doc = box.current?.ownerDocument, main = mainDocument();
      if (!doc || !main) return;
      for (const link of main.querySelectorAll('link[rel="stylesheet"][href*="/Pane/"], style[id*="illennium" i], #pane-parts')) doc.head.append(doc.importNode(link, true));
      Object.assign(doc.documentElement.dataset, { paneHello: '', paneLibrary: '' });
      for (const name of ['pane-accent', 'pane-art']) { const value = main.defaultView.getComputedStyle(main.documentElement).getPropertyValue(`--${name}`); if (value) doc.documentElement.style.setProperty(`--${name}`, value); }
    }, []);
    const library = M.routerHook.routes?.find((r) => r?.props && 'cm' in r.props && 'bShowDesktopUIContent' in r.props);
    return h('div', { ref: box, className: 'pane-library' }, h(parts.Router, { initialEntries: [from], initialIndex: 0 }, h(parts.Navigators, null, h(parts.LastPlace, null, provided(library)))));
  }
  function ModsWindow() {
    const routes = (M.routerHook.routes ?? []).flat(2);
    const route = routes.find((r) => r?.props?.path === MODS);
    return route ? h(React.Fragment, null, route.props.children) : null;
  }
  function Windows() {
    const [, set] = React.useState(0);
    React.useEffect(() => { redraw = () => set((n) => n + 1); return () => { redraw = () => {}; }; }, []);
    return opened.map(({ key, title, kind, from, width, height }) => h(Careful, { key }, h(parts.Window, {
      strName: `pane_${kind}`, strTitle: title, popupWidth: width ?? { library: 1280, mods: 980 }[kind], popupHeight: height ?? 780, minWidth: 420, minHeight: 320, resizable: true, modal: false,
      onDismiss: () => { opened = opened.filter((o) => o.key !== key); redraw(); },
      children: h('div', { className: `pane-own-window pane-own-${kind}` }, kind === 'library' ? h(LibraryWindow, { from }) : kind === 'mods' ? h(ModsWindow) : kind === 'config' ? h(window.__paneConfig.Config, { start: from }) : h(Picture, { url: from, name: title })),
    })));
  }

  // ---------- Putting them in ----------

  const original = { jsx: factory.jsx, jsxs: factory.jsxs };
  const wrapped = new Map();
  const patched = {};
  const useTabs = !missing.some((name) => ['Settings', 'usePages', 'Tab', 'TabRow'].includes(name));
  function Row(props) {
    const row = parts.TabRow(props);
    const extra = [h('i', { key: 'line', className: 'pane-tab-line' }), h(Careful, { key: 'settings' }, h(SettingsTab)), h(Careful, { key: 'mods' }, h(ModsTab)), h(Careful, { key: 'music' }, h(MusicButton)), h(Careful, { key: 'friends' }, h(FriendsButton))];
    return React.cloneElement(row, { className: `${row.props.className} pane-tabs` }, ...React.Children.toArray(row.props.children), ...extra);
  }
  // Millennium's lists: a button for each theme's or plugin's settings, and the same from its menu
  const Configure = ({ target }) => h('button', { type: 'button', className: 'pane-configure', onClick: () => configure(target) }, 'Settings');
  const targetOf = (props) => {
    const plugin = props['data-plugin-name'], theme = props['data-theme-folder-name-on-disk'];
    return plugin ? window.__paneConfig?.able('plugin', plugin) && { plugin } : theme && window.__paneConfig.able('theme', theme) && { theme };
  };
  const pointedAt = () => { const row = pointedAt.row; return row && (row.dataset.pluginName ? { plugin: row.dataset.pluginName } : { theme: row.dataset.themeFolderNameOnDisk }); };
  const notice = (event) => { const row = event.target.closest?.('[data-plugin-name], [data-theme-folder-name-on-disk]'); if (row) pointedAt.row = row; };
  const watching = new WeakSet();
  const watchRows = () => { const doc = mainDocument(); if (doc && !watching.has(doc)) { watching.add(doc); doc.addEventListener('pointerdown', notice, true); } };
  const configureWord = () => attempt(() => window.PLUGIN_LIST.core.locale?.strConfigure) ?? 'Configure';
  if (useTabs) {
    for (const key of ['jsx', 'jsxs']) {
      patched[key] = (type, props, ...rest) => {
        const list = props?.className;
        if (list === 'MillenniumPlugins_PluginField' || list === 'MillenniumThemes_ThemeItem') {
          watchRows();
          const target = window.__paneConfig && targetOf(props);
          if (target) return original.jsxs(type, { ...props, children: [h(Configure, { key: 'pane', target }), ...React.Children.toArray(props.children)] }, ...rest);
        } else if (props?.onSelected && !props.disabled && props.children === configureWord() && window.__paneConfig && pointedAt.row?.isConnected) props = { ...props, onSelected: () => configure(pointedAt()) };
        if (type === parts.TabRow) type = Row;
        else if (type === parts.Menu && / Root Menu$/.test(props?.title ?? '')) props = { ...props, bSuperNavBehavior: true }; // Steam, View, Friends, Games and Help open when you point at them, like the tabs
        else if (type === parts.Tab && TABS[props?.title]) props = { ...props, name: withOut(props.name, TABS[props.title]) };
        else if (props?.children?.type === parts.Settings && props.onDismiss && props.strTitle) { // Steam's Settings window
          if (ownWindow) { if (!wrapped.has(props.onDismiss)) wrapped.set(props.onDismiss, () => { ownWindow = false; props.onDismiss(); }); return original[key](type, { ...props, onDismiss: wrapped.get(props.onDismiss) }, ...rest); }
          if (mainDocument()) return original.jsx(Redirect, { route: props.children.props.initialRoute, close: props.onDismiss });
        }
        return original[key](type, props, ...rest);
      };
      factory[key] = patched[key];
    }
    M.routerHook.addRoute(SETTINGS, SettingsPage, { exact: false });
    M.routerHook.addGlobalComponent('PaneWindows', Windows);
    attempt(() => window.MILLENNIUM_STEAM_FORCE_RERENDER());
  }

  window.__paneTabs = {
    on: useTabs, missing, parts, popOut, openSettings, openMods, configure, closeAll() { opened = []; redraw(); }, show, showPicture,
    stop() {
      for (const key of ['jsx', 'jsxs']) if (factory[key] === patched[key]) factory[key] = original[key];
      attempt(() => M.routerHook.removeRoute(SETTINGS));
      attempt(() => M.routerHook.removeGlobalComponent('PaneWindows'));
      attempt(() => window.MILLENNIUM_STEAM_FORCE_RERENDER());
    },
  };
})();
