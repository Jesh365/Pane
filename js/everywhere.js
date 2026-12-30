// Pane — the same glass in every Steam window: chats, menus, dialogs, pop-ups, the in-game overlay and Big Picture.
// Steam keeps its style sheets in one hidden page and copies them into each window it opens. This runs in that page, once.
// It swaps those sheets for glass ones (js/glass.js), gives the theme to windows Millennium misses, and tells every window
// which artwork is on show, so they all take the same colours. It sends nothing anywhere.
(() => {
  window.__paneEverywhere?.stop();
  const { convert, learn, soften } = window.__paneGlass ?? {};
  if (!convert) return;

  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const [, theme = '', version = ''] = document.currentScript?.src.match(/^(.*\/)js\/everywhere\.js(.*)$/) ?? [];
  const popups = () => attempt(() => [...window.g_PopupManager.GetPopups()], []);
  const docs = () => popups().map((popup) => attempt(() => popup.window.document)).filter(Boolean);
  const main = () => attempt(() => popups().find((popup) => /^SP Desktop_/.test(popup.m_strName)).window.document);

  // ---------- Steam's style sheets ----------

  const made = new Map(); // Steam's address -> ours
  const sheets = (doc) => [...doc.querySelectorAll('link[rel="stylesheet"]')];
  const isSteams = (link) => link.href.startsWith(location.origin) && !made.has(link.href);

  function replaceIn(doc) {
    const old = sheets(doc).filter((link) => made.has(link.href));
    for (const link of old) {
      const href = made.get(link.href);
      let ours = sheets(doc).find((other) => other.href === href);
      if (!ours) {
        ours = doc.createElement('link');
        for (const { name, value } of link.attributes) if (name !== 'href') ours.setAttribute(name, value);
        ours.href = href;
        ours.addEventListener('error', () => ours.remove(), { once: true });
        link.before(ours);
      }
      // Steam's own sheet only goes once ours is in place, so there's never a moment without styles
      const swap = () => (link.sheet ? link.remove() : link.addEventListener('load', () => setTimeout(() => link.remove(), 0), { once: true }));
      ours.sheet ? swap() : ours.addEventListener('load', swap, { once: true });
    }
    // our own sheets go after Steam's, wherever Steam put its copies
    const wanted = extras();
    const last = sheets(doc).filter((link) => link.href.startsWith('blob:') || link.href.startsWith(location.origin)).pop();
    let after = last;
    for (const href of wanted) {
      let link = sheets(doc).find((other) => other.href === href);
      if (link && (!after || link.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_PRECEDING)) { after = link; continue; }
      link ??= Object.assign(doc.createElement('link'), { rel: 'stylesheet', href });
      after ? after.after(link) : doc.head.prepend(link);
      after = link;
    }
  }
  const replaceEverywhere = () => { for (const doc of [document, ...docs()]) attempt(() => replaceIn(doc)); };

  // Steam copies every sheet of this page into each window it opens, so ours reach them all, even ones nobody has seen.
  // (It also throws out sheets that aren't on this page, which is why chats lost their theme.)
  const SHARED = ['everywhere', 'windows', 'config', 'preview', 'friends', 'toasts', 'overlay'].map((name) => `${theme}css/${name}.css${version}`);
  const chosenOptions = new Set(); // from the theme's settings, which Millennium only gives to the main window
  function extras() {
    if (!theme) return [];
    for (const doc of docs()) for (const link of sheets(doc)) if (link.href.startsWith(`${theme}css/options/`)) chosenOptions.add(link.href);
    return [...SHARED, ...chosenOptions];
  }

  let working = Promise.resolve(), ready = false, all = '';
  function takeSheets() {
    working = working.then(async () => {
      const links = sheets(document).filter(isSteams);
      if (links.length) {
        const found = await Promise.all(links.map(async (link) => {
          try { const answer = await fetch(link.href); return answer.ok ? { href: link.href, css: await answer.text() } : null; } catch { return null; }
        }));
        for (const sheet of found) if (sheet) learn(sheet.css);
        all += found.map((sheet) => sheet?.css ?? '').join('\n');
        attempt(() => window.__paneCare.check(all));
        for (const sheet of found) {
          if (!sheet?.css.includes('{')) continue;
          try { made.set(sheet.href, URL.createObjectURL(new Blob([convert(sheet.css, sheet.href)], { type: 'text/css' }))); } catch (error) { console.warn('[Pane]', error); }
        }
      }
      if (!ready || sheets(document).some((link) => made.has(link.href))) { ready = true; replaceEverywhere(); }
    }).catch((error) => console.warn('[Pane]', error));
  }

  // ---------- What kind of window is it? ----------

  const SEE_THROUGH = 256 | 4194304; // menus, tips and the in-game overlay itself: they show what's behind them
  function sort(popup) {
    const { document: doc } = popup.window;
    const is = (name) => doc.documentElement.classList.contains(name);
    const flags = popup.params?.eCreationFlags ?? 0;
    doc.documentElement.dataset.paneWindow = /^SP Desktop_/.test(popup.m_strName) ? 'main'
      : /^SP (BPM|DesktopLogin)/.test(popup.m_strName) ? 'other' // Big Picture, and signing in
      : /^notificationtoasts_/.test(doc.title || popup.m_strName) ? 'toast'
      : is('HoverPopup') ? 'clear'
      : is('friendsui-container') ? 'friends'
      : is('ModalDialogPopup') ? 'dialog'
      : flags & SEE_THROUGH ? 'clear' : 'other';
    // everything over a game belongs to that game's own browser
    if (popup.params?.target_browser?.m_unPID && doc.documentElement.dataset.paneWindow !== 'toast') doc.documentElement.dataset.paneOverlay = '';
    return doc;
  }
  // bright artwork is turned down so words stay readable, and what that takes out of its colours is put back
  function addTone(doc) {
    if (doc.getElementById('pane-tone')) return;
    const SVG = 'http://www.w3.org/2000/svg';
    const make = (tag, attributes, ...children) => {
      const node = doc.createElementNS(SVG, tag);
      for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
      node.append(...children);
      return node;
    };
    const curve = { type: 'table', tableValues: '.04 .09 .14 .19 .24' };
    doc.body.append(make('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' },
      make('filter', { id: 'pane-tone', 'color-interpolation-filters': 'sRGB' },
        make('feComponentTransfer', {}, make('feFuncR', curve), make('feFuncG', curve), make('feFuncB', curve)),
        make('feColorMatrix', { values: '1.551 -.501 -.05 0 0  -.149 1.2 -.05 0 0  -.149 -.501 1.65 0 0  0 0 0 1 0' }))));
  }
  // round corners for what the sheets leave square. Rows of settings are already joined up in css/windows.css
  const softened = new WeakSet();
  function keepSoft(doc) {
    if (softened.has(doc)) return;
    softened.add(doc);
    let waiting = 0;
    const look = () => { waiting = 0; attempt(() => soften(doc, 'svg, .kwxrGJQL5-4-, .title-area, .OrbQbwXDhqM-, .DialogSlider_Container, .SliderControlPanelGroup, video')); };
    const soon = () => { waiting ||= doc.defaultView.setTimeout(look, 80); };
    new doc.defaultView.MutationObserver(soon).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    soon();
  }
  // the lit-up choice slides to the one you pick: the tabs at the top of Steam, pages of settings, and either-or buttons.
  // This only says where the chosen one is. The sheets draw it there (main.css, everywhere.css)
  const LISTS = { '.TeJUR2Ktcfk-': '._1CKlUMeUypQ-', '.dJXaNmBy-Ag-': '.mSrabfQ3MsQ-', '.DialogToggleField_OptionPanel': '.DialogToggleField_Option.Active' };
  const gliding = new WeakSet();
  function glide(doc) {
    if (gliding.has(doc) || !doc.body) return;
    gliding.add(doc);
    const view = doc.defaultView, seen = new WeakSet();
    let queued = false;
    const place = (list, picked) => {
      if (!picked || !picked.offsetWidth) { delete list.dataset.paneGlide; return; }
      let x = 0, y = 0;
      for (let node = picked; node && node !== list; node = node.offsetParent) { x += node.offsetLeft; y += node.offsetTop; }
      for (const [name, value] of [['x', x], ['y', y], ['w', picked.offsetWidth], ['h', picked.offsetHeight]]) {
        const text = `${value}px`;
        if (list.style.getPropertyValue(`--glide-${name}`) !== text) list.style.setProperty(`--glide-${name}`, text);
      }
      if (list.dataset.paneGlide) return;
      list.dataset.paneGlide = 'here'; // the first time it's just there. From then on it moves
      void view.getComputedStyle(list, '::before').left;
      view.setTimeout(() => { if (list.dataset.paneGlide === 'here') list.dataset.paneGlide = 'moves'; }, 60);
    };
    const look = () => {
      queued = false;
      attempt(() => window.__paneSearch?.(doc, '.jMO7czlJARs- .S-tynbigxQA- input, .friendSearchInput, .DialogInput[placeholder]'));
      for (const [lists, chosen] of Object.entries(LISTS)) for (const list of doc.querySelectorAll(lists)) {
        list.style.position = 'relative'; // what the places are measured from
        attempt(() => place(list, list.querySelector('.pane-tab.on') ?? list.querySelector(chosen)));
        if (!seen.has(list)) { seen.add(list); sizes.observe(list); }
      }
      if (doc.documentElement.dataset.paneWindow === 'main') attempt(() => slideGame(doc));
    };
    const soon = () => { if (!queued) { queued = true; view.requestAnimationFrame(() => attempt(look)); } };
    const sizes = new view.ResizeObserver(soon);
    // pictures loading and covers scrolling past change nothing here
    const matters = ({ type, target, addedNodes }) => (type === 'attributes' ? /button|tab/i.test(target.tagName) || !!target.closest('.TeJUR2Ktcfk-, .dJXaNmBy-Ag-, .uht8-6ZJUF0-, .DialogToggleField_OptionPanel')
      : [...addedNodes].some((node) => node.nodeType === 1 && node.tagName !== 'IMG') && !target.closest('.gk1GWMw9Zas-, .pane-friends, .pane-chat, .pane-stage'));
    new view.MutationObserver((changes) => {
      if (queued || !changes.some(matters)) return;
      // the list has a new game lit up: at once, so the light never jumps there first
      if (changes.some(({ type, target }) => type === 'attributes' && target.closest('.uht8-6ZJUF0-, .TeJUR2Ktcfk-'))) { queued = true; view.queueMicrotask(() => attempt(look)); } else soon();
    }).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    soon();
  }
  // the same for the game list. Steam only draws the rows you can see, so the pill belongs to the row, and starts where the last one was
  let lastGame = null; // { name, y }: its place in the whole list, however far that's scrolled
  function slideGame(doc) {
    const rows = [...doc.querySelectorAll('.uht8-6ZJUF0- :is(.ODPRTCMa5g0-.-RwMs73Mz64-, .ODPRTCMa5g0- .-RwMs73Mz64-)')];
    for (const old of doc.querySelectorAll('[data-pane-pill]')) if (!rows.includes(old)) delete old.dataset.panePill;
    const was = lastGame;
    let next = null;
    for (const row of rows) {
      let list = row.parentElement;
      while (list && !(list.scrollHeight > list.clientHeight + 1 && /auto|scroll/.test(doc.defaultView.getComputedStyle(list).overflowY))) list = list.parentElement;
      const box = row.getBoundingClientRect(), frame = list?.getBoundingClientRect();
      const y = box.top + (list ? list.scrollTop - frame.top : 0), name = row.textContent;
      next ??= { name, y, doc };
      if ('panePill' in row.dataset && row.dataset.panePill === name) continue;
      row.dataset.panePill = name;
      if (!was || was.doc !== doc || was.name === name || rows.length > 3 || 'paneStill' in doc.documentElement.dataset || doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches) continue;
      const most = frame ? frame.height : 600, from = Math.max(-most, Math.min(most, was.y - y));
      if (Math.abs(from) < 1) continue;
      row.animate([{ transform: `translateY(${from}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.3, 1.2, .45, 1)', pseudoElement: '::before' });
    }
    if (next) lastGame = next;
  }
  // Steam makes a menu's window ahead of time, hides it, and shows the same one again and again. It has to drop down every time,
  // so it's rolled up while nobody can see it (css/everywhere.css), and let go in the first frame that's really on screen
  function unrolls(doc) {
    const { documentElement: html, defaultView: view } = doc;
    if (html.__paneUnrolls) return;
    html.__paneUnrolls = true;
    const letGo = () => view.requestAnimationFrame(() => { doc.hidden ? letGo() : delete html.dataset.paneShut; }); // frames only come when it's showing
    const change = () => { if (doc.hidden) html.dataset.paneShut = ''; if ('paneShut' in html.dataset) letGo(); };
    doc.addEventListener('visibilitychange', change);
    change();
    // and it folds away again: Steam's own wish to hide the window waits for that
    const windows = view.SteamClient?.Window, hide = windows?.HideWindow, front = windows?.BringToFront;
    if (typeof hide !== 'function' || typeof front !== 'function') return;
    let leaving = 0;
    const stay = () => { clearTimeout(leaving); leaving = 0; delete html.dataset.paneFold; };
    windows.BringToFront = function (...rest) { if (leaving) { stay(); } return front.apply(this, rest); };
    windows.HideWindow = function (...rest) {
      if (leaving) return;
      const go = () => { leaving = 0; attempt(() => hide.apply(this, rest)); delete html.dataset.paneFold; };
      if (doc.hidden || 'paneStill' in html.dataset || view.matchMedia('(prefers-reduced-motion: reduce)').matches) { go(); return; }
      html.dataset.paneFold = '';
      leaving = setTimeout(go, 150);
    };
  }

  // The menu of Steam's icon beside the clock. Steam opens it from the icon's edge, so near the end of the screen it flips over to the left.
  // Here it's in the middle under the icon, clear of the taskbar, and moves over only as far as it must
  let asked = null, usable = null;
  const trayWatch = attempt(() => window.SteamClient.Messaging.RegisterForMessages('JumpList', (name, what, data) => { if (what === 'Open') { asked = { ...JSON.parse(data), at: Date.now() }; window.SteamClient.Window.GetDefaultMonitorDimensions?.().then((d) => { usable = d; }).catch(() => {}); } }));
  attempt(() => window.SteamClient.Window.GetDefaultMonitorDimensions().then((d) => { usable = d; }).catch(() => {}));
  function underIcon(doc) {
    const windows = doc.defaultView.SteamClient?.Window, move = windows?.MoveTo, size = windows?.ResizeTo;
    if (typeof move !== 'function' || typeof size !== 'function' || windows.__paneTray) return;
    windows.__paneTray = true;
    let last = null;
    windows.MoveTo = function (...rest) { last = rest; return move.apply(this, rest); };
    windows.ResizeTo = function (w, h, ...rest) { // only this menu is put somewhere on the screen, and Steam always gives its place, then its size
      const done = size.call(this, w, h, ...rest);
      if (last && asked && w > 0) attempt(() => {
        const { position: { x, y }, monitorLeft: left, monitorRight: right, monitorTop: top } = asked, GAP = 8;
        const across = Math.max(left + GAP, Math.min(right - w - GAP, x - w / 2));
        let [, down] = last;
        if (usable && left === usable.nFullLeft && top === usable.nFullTop) {
          const each = (right - left) / usable.nFullWidth, start = top + (usable.nUsableTop - usable.nFullTop) * each, end = start + usable.nUsableHeight * each;
          if (y < start) down = start + GAP; else if (y > end) down = end - h - GAP;
        }
        doc.documentElement.toggleAttribute('data-pane-up', down < y - h / 2);
        move.call(this, Math.round(across), Math.round(down), ...last.slice(2));
      });
      return done;
    };
  }

  function dress(popup) {
    const doc = sort(popup);
    if (/^contextmenu_/i.test(popup.m_strName)) { attempt(() => unrolls(doc)); attempt(() => underIcon(doc)); }
    replaceIn(doc);
    share(doc);
    if (doc.documentElement.dataset.paneWindow !== 'toast') attempt(() => glide(doc));
    const kind = doc.documentElement.dataset.paneWindow;
    if (kind === 'main') return;
    addTone(doc);
    if (kind === 'dialog' || kind === 'other') keepSoft(doc);
    if (/^(dialog|toast)$/.test(kind) && !doc.querySelector('script[src*="/js/windows.js"]')) { // Properties and pop-ups have their own picture
      doc.head.append(Object.assign(doc.createElement('script'), { type: 'module', src: `${theme}js/windows.js${version}` }));
    }
  }

  // ---------- The artwork on show ----------
  // Everything takes its colours from the main window's artwork. Without a main window (Big Picture), from the last game played.

  const now = { art: '', solid: '', accent: '', tiny: '', ratio: 0, ...attempt(() => JSON.parse(localStorage.getItem('pane-last')), {}) }; // last time's, until this time's is ready
  function share(doc) {
    const style = doc.documentElement.style;
    for (const [name, value] of [['--pane-shared', now.art], ['--pane-solid', now.solid], ['--pane-accent', now.accent], ['--pane-soft-art', now.tiny && `url("${now.tiny}")`]]) {
      value ? style.setProperty(name, value) : style.removeProperty(name);
    }
    if (!('paneOverlay' in doc.documentElement.dataset)) return;
    for (const [name, value] of [['--pane-game-art', playing.art], ['--pane-game-accent', playing.accent]]) {
      value ? style.setProperty(name, value) : style.removeProperty(name);
    }
  }
  // the overlay is lit by the game you're in, whatever the main window is showing
  const playing = { id: 0, art: '', accent: '' };
  async function followGame() {
    const id = attempt(() => window.SteamUIStore.MainRunningAppID, 0) || attempt(() => window.SteamUIStore.RunningApps[0].appid, 0);
    if (!id || (id === playing.id && playing.art)) return;
    if (id !== playing.id) Object.assign(playing, { id, art: '', accent: '' });
    const app = attempt(() => window.appStore.GetAppOverviewByAppID(id));
    attempt(() => window.appDetailsStore.RequestAppDetails?.(id));
    const found = app && attempt(() => window.appDetailsStore.GetHeroImage(app).strHeroURL);
    if (!found) return;
    const url = new URL(found, location.href).href;
    const mixed = await mix(url).catch(() => null);
    if (playing.id !== id) return;
    Object.assign(playing, { art: `url("${url}")`, accent: mixed?.accent ?? '' });
    for (const doc of docs()) attempt(() => share(doc));
  }
  const { mix } = window.__paneColour;
  function lastPlayedArt() {
    let best = null;
    for (const app of attempt(() => window.appStore.allApps, [])) {
      if (app.rt_last_time_played && (app.app_type & 1 || app.app_type === 1073741824) && !(best?.rt_last_time_played > app.rt_last_time_played)) best = app;
    }
    if (best) attempt(() => window.appDetailsStore.RequestAppDetails?.(best.appid));
    const url = best && attempt(() => window.appDetailsStore.GetHeroImage(best).strHeroURL);
    return url ? `url("${new URL(url, location.href).href}")` : '';
  }
  // the theme's own settings can put a picture, or nothing at all, behind the glass
  function chosen() {
    const window_ = main();
    if (!window_) return now.art || lastPlayedArt();
    const picked = attempt(() => window.__paneSettings.get('Backdrop'));
    if (picked === 'Plain') return '';
    if (picked === 'A picture') return `url("${theme}images/picture.jpg")`;
    return window_.documentElement.style.getPropertyValue('--pane-art') || now.art;
  }
  let madeWith = '';
  async function follow() {
    const art = chosen(), colours = window.__paneColour.key();
    if ((art === now.art && colours === madeWith) || (!art && !main())) return;
    now.art = art;
    madeWith = colours;
    const url = art.match(/url\("(.+)"\)/)?.[1];
    const next = url ? await mix(url).catch(() => null) : { solid: window.__paneColour.plain().solid, tiny: '', accent: '' }; // can't read it: keep the colours there were
    if (now.art !== art || madeWith !== colours) return;
    Object.assign(now, next ?? {});
    attempt(() => localStorage.setItem('pane-last', JSON.stringify(now)));
    for (const doc of docs()) attempt(() => share(doc));
    attempt(() => main().defaultView.dispatchEvent(new Event('pane-art'))); // js/pane.js passes it on to Steam's web pages
  }

  // ---------- Start ----------

  const watch = new MutationObserver(takeSheets);
  watch.observe(document.head, { childList: true });
  takeSheets();
  const created = attempt(() => window.g_PopupManager.AddPopupCreatedCallback((popup) => attempt(() => dress(popup))));
  const timer = setInterval(() => { follow().catch(() => {}); followGame().catch(() => {}); }, 1500); // js/pane.js says when it changes. This is for windows without it
  const soonFollow = () => follow().catch(() => {});
  window.addEventListener('pane-settings', soonFollow);
  follow().catch(() => {});
  popups().forEach((popup) => attempt(() => dress(popup)));

  window.__paneEverywhere = {
    made, now, playing, dress, sort, follow: soonFollow,
    choose(out, add) { // a setting changed: one small sheet goes, another comes
      if (out) {
        for (const href of [...chosenOptions]) if (href.startsWith(out)) chosenOptions.delete(href);
        for (const doc of [document, ...docs()]) attempt(() => sheets(doc).forEach((link) => { if (link.href.startsWith(out)) link.remove(); }));
      }
      if (add) chosenOptions.add(add);
      replaceEverywhere();
    },
    stop() { // and put Steam's own sheets back
      attempt(() => (trayWatch.unregister ?? trayWatch.Unregister).call(trayWatch));
      watch.disconnect(); clearInterval(timer); window.removeEventListener('pane-settings', soonFollow); attempt(() => (created.Unregister ?? created.unregister).call(created));
      const from = new Map([...made].map(([theirs, ours]) => [ours, theirs]));
      for (const doc of [document, ...docs()]) for (const link of sheets(doc)) if (from.has(link.href)) link.href = from.get(link.href);
    },
  };
})();
