// Pane — a game's page in the library, inside Steam's main window.
// Three jobs: hide the parts you switched off in the theme's settings, add the Nexus Mods and PCGamingWiki buttons,
// and show how much space the game takes on your disk. It sends nothing anywhere: a button only opens its page when you press it.
(() => {
  if (window.localStorage?.getItem('pane-mend') && import.meta.url.startsWith('http')) { const { url } = import.meta; import(new URL('mended.js', url).href).then((mended) => mended.run(url)); return; } // js/mend.js
  window.__paneGame?.stop();
  const steam = window.opener ?? window; // Steam keeps its data in the window that opened this one
  const root = document.documentElement;
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const settings = () => steam.__paneSettings;
  const on = (name) => attempt(() => settings().on(name), true);

  // ---------- What there is to switch off ----------
  // Steam's class names say little, so each part is found by its label, in whatever language Steam is in.

  const STATS = {
    'Cloud status': ['#AppDetails_SectionTitle_CloudStatus'],
    'Last played': ['#AppDetails_SectionTitle_LastPlayed', '#AppDetails_SectionTitle_LastLaunched'],
    'Play time': ['#AppDetails_SectionTitle_PlayTime', '#AppDetails_SectionTitle_UsageTime', '#AppDetails_SectionTitle_PlayTimeLeft'],
    'Achievement progress': ['#AppDetails_SectionTitle_Achievements'],
    'Size on disk': ['#AppDetails_SectionTitle_DiskSpaceRequired'],
  };
  const LINKS = {
    'Store page': ['#AppDetails_Links_Store'], 'DLC link': ['#AppDetails_Links_DLC'], 'Community hub': ['#AppDetails_Links_Community'],
    'Points shop': ['#AppDetails_Links_PointsShop'], 'Discussions': ['#AppDetails_Link_Discussions'], 'Guides': ['#AppDetails_Link_Guides'],
    'Workshop link': ['#AppDetails_Link_Workshop'], 'Market': ['#AppDetails_Link_Market'], 'Support': ['#AppDetails_Link_Support'],
  };
  const SECTIONS = {
    'Activity': ['#AppDetails_SectionTitle_Activity'],
    'Community content': ['#AppDetails_SectionTitle_Community'],
    'Friends who play': ['#AppDetails_SectionTitle_Friends', '#AppDetails_SectionTitle_Friends_Software'],
    'Achievements': ['#AppDetails_SectionTitle_Achievements'],
    'Notes': ['#AppDetails_SectionTitle_GameNotes'],
    'Trading cards': ['#AppDetails_SectionTitle_TradingCards'],
    'DLC': ['#AppDetails_SectionTitle_DLC'],
    'Workshop': ['#AppDetails_SectionTitle_Workshop'],
    'Screenshots': ['#AppDetails_SectionTitle_Screenshots', '#AppDetails_SectionTitle_Media'],
    'Your review': ['#AppDetails_Review_YourReview'],
    'Controller': ['#AppDetails_SectionTitle_Controller', '#AppDetails_SectionTitle_Hardware'],
    'Extras': ['#AppDetails_SectionTitle_AdditionalContent', '#AppDetails_SectionTitle_IncludedWith'],
  };
  const FIXED = { // these can be found without a label
    'Players online': '#playercount-badge',
    'How long to beat': '#hltb-for-millennium',
    'Post-game summary': '.bahuH5nU7yw-',
    'Featured news': '.gD19oc1L2Rg-.G-ZtQEPcmLk-',
  };

  const words = new Map();
  function say(token) {
    if (!words.has(token)) {
      const text = attempt(() => steam.LocalizationManager.LocalizeString(token), '');
      if (!text) return ''; // the words aren't loaded yet
      words.set(token, text.trim().toLowerCase());
    }
    return words.get(token);
  }
  const nameOf = (table, label) => {
    const text = label?.textContent.trim().toLowerCase();
    return text ? Object.keys(table).find((name) => table[name].some((token) => say(token) === text)) : undefined;
  };
  function mark(node, name) {
    if (name && node.dataset.panePart !== name) node.dataset.panePart = name;
    else if (!name && node.dataset.panePart) delete node.dataset.panePart;
  }

  const hidden = document.createElement('style');
  hidden.id = 'pane-parts';
  document.head.append(hidden);
  function hide() {
    const off = [...Object.keys(STATS), ...Object.keys(LINKS), ...Object.keys(SECTIONS), ...Object.keys(FIXED), 'Nexus Mods', 'PCGamingWiki'].filter((name) => !on(name));
    const rule = off.map((name) => (FIXED[name] ? FIXED[name] : `[data-pane-part="${name}"]`)).join(',');
    const css = rule ? `${rule} { display: none !important; }` : '';
    if (hidden.textContent !== css) hidden.textContent = css;
  }

  // ---------- Which game ----------

  const gameId = () => Number(attempt(() => steam.MainWindowBrowserManager.m_lastLocation.pathname, '').match(/^\/library\/app\/(\d+)/)?.[1]) || 0;
  const overview = (id) => attempt(() => steam.appStore.GetAppOverviewByAppID(id));
  const make = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  // ---------- Nexus Mods and PCGamingWiki ----------

  // Nexus Mods has no list by Steam number. These well-known games go straight to their page, the rest to its search
  const NEXUS = { 489830: 'skyrimspecialedition', 72850: 'skyrim', 377160: 'fallout4', 22380: 'newvegas', 22300: 'fallout3', 22320: 'morrowind', 22330: 'oblivion',
    1716740: 'starfield', 1091500: 'cyberpunk2077', 292030: 'witcher3', 1086940: 'baldursgate3', 413150: 'stardewvalley', 1174180: 'reddeadredemption2',
    1245620: 'eldenring', 374320: 'darksouls3', 582010: 'monsterhunterworld', 2246340: 'monsterhunterwilds', 990080: 'hogwartslegacy', 261550: 'mountandblade2bannerlord' };
  const isSteams = (app) => !!app && !(app.app_type === 1073741824 || attempt(() => app.BIsShortcut(), false));
  const plainName = (app) => app.display_name.replace(/[™®©]/g, '').replace(/\s+/g, ' ').trim();
  const PLACES = {
    'Nexus Mods': (app) => (isSteams(app) && NEXUS[app.appid]) ? `https://www.nexusmods.com/${NEXUS[app.appid]}`
      : `https://www.nexusmods.com/games?keyword=${encodeURIComponent(plainName(app))}`,
    'PCGamingWiki': (app) => (isSteams(app) ? `https://www.pcgamingwiki.com/api/appid.php?appid=${app.appid}`
      : `https://www.pcgamingwiki.com/w/index.php?search=${encodeURIComponent(plainName(app))}`),
  };
  function open(place) {
    const app = overview(gameId());
    if (!app) return;
    const url = PLACES[place](app);
    if (attempt(() => settings().get('Open these in'), 'Your browser') === 'Steam') attempt(() => steam.MainWindowBrowserManager.ShowURL(url));
    else attempt(() => steam.SteamClient.System.OpenInSystemBrowser(url));
  }
  function drawLinks() {
    for (const row of document.querySelectorAll('._7f4Zwi0wQiQ-')) {
      for (const item of row.querySelectorAll(':scope > .uvXRQ054wNo-:not(.pane-link)')) mark(item, nameOf(LINKS, item.querySelector('.ZoCZEWLduxk-')));
      for (const place of Object.keys(PLACES)) {
        if (row.querySelector(`:scope > [data-pane-part="${place}"]`)) continue;
        const item = make('div', 'uvXRQ054wNo- pane-link');
        item.dataset.panePart = place;
        const link = make('div', 'BkYwzsc5k-w- Focusable'), box = make('div', '_3SZtknmYAk4-');
        link.setAttribute('role', 'link');
        link.tabIndex = 0;
        link.title = place === 'Nexus Mods' ? 'Mods for this game on Nexus Mods' : 'Fixes and settings for this game on PCGamingWiki';
        link.addEventListener('click', () => open(place));
        link.addEventListener('keydown', (event) => { if (event.key === 'Enter') open(place); });
        box.append(make('span', 'ZoCZEWLduxk-', place));
        link.append(box);
        item.append(link);
        row.append(item);
      }
    }
  }

  // ---------- Size on disk ----------

  let sizes = new Map(), readAt = -Infinity, reading = false;
  async function readSizes() {
    if (reading || performance.now() - readAt < 20000) return;
    reading = true;
    const folders = await Promise.resolve(attempt(() => steam.SteamClient.InstallFolder.GetInstallFolders())).catch(() => null);
    reading = false;
    readAt = performance.now();
    if (!folders) return;
    sizes = new Map(folders.flatMap((folder) => (folder.vecApps ?? []).map((app) => [app.nAppID, { bytes: Number(app.nUsedSize) || 0, drive: folder.strUserLabel || folder.strDriveName || '' }])));
    soon();
  }
  function amount(bytes) {
    const steps = ['bytes', 'KB', 'MB', 'GB', 'TB'];
    let i = 0;
    while (bytes >= 1024 && i < steps.length - 1) { bytes /= 1024; i++; }
    return `${bytes.toLocaleString(undefined, { maximumFractionDigits: i < 3 || bytes >= 100 ? 0 : 1 })} ${steps[i]}`;
  }
  const DRIVE = 'M5.500 5h13l3 9v4.500a1.500 1.500 0 01-1.500 1.500H4a1.500 1.500 0 01-1.500-1.500V14zM2.500 14h19M17.500 17h.01';
  function drawSize(id) {
    const size = sizes.get(id);
    for (const stats of document.querySelectorAll('.DX26wbzR1iU-')) {
      const theirs = stats.querySelector('[data-size-on-disk-root]'); // the Size on Disk plugin, when it gets to draw its own
      if (theirs) mark(theirs, 'Size on disk');
      const has = theirs && theirs.textContent.trim();
      let mine = stats.querySelector(':scope > .pane-size');
      if (!size?.bytes || has) { mine?.remove(); continue; }
      if (!mine) {
        mine = make('div', 'pcJlQbCSw0s- lMK7gi3by4c- pane-size Panel');
        mine.dataset.panePart = 'Size on disk';
        const icon = make('div', 'mm2G4jPX0l0- _27C9eHxUmTE-');
        icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${DRIVE}"/></svg>`;
        const right = make('div', 'gQw-04bIsx0-');
        right.append(make('div', 'uTs6uvkNsJc-', 'Size on disk'), make('div', '_2a1N51LfkC0-'));
        mine.append(icon, right);
        mine.addEventListener('click', () => attempt(() => steam.SteamClient.Apps.OpenAppSettingsDialog(gameId(), 'localfiles')));
        stats.append(mine);
      }
      const text = amount(size.bytes), value = mine.querySelector('._2a1N51LfkC0-');
      if (value.textContent !== text) value.textContent = text;
      const tip = size.drive ? `On ${size.drive}. Click for its files` : 'Click for its files';
      if (mine.title !== tip) mine.title = tip;
    }
  }

  // ---------- Where each part sits ----------
  // Steam owns these parts, so they stay where they are in the page. Once you've arranged them (js/config.js), they're only drawn somewhere else.

  const PAGE = '.HXrEg6CEJKI-', SIDES = '.kfyQ13Ys17s-, ._55I3oyLe33U-, .LcjeGTqjtIs-';
  const GAP = 32, SPLITS = { left: 2 / 3, even: .5, right: 1 / 3 };
  const wanted = () => { try { return JSON.parse(steam.localStorage.getItem('pane-layout')); } catch { return null; } };
  const seenSizes = new WeakSet();
  let watcher = null, arranging = 0;
  const again = () => { arranging ||= requestAnimationFrame(() => { arranging = 0; attempt(arrange); }); };
  function partName(wrap) {
    const known = wrap.matches('[data-pane-part]') ? wrap : wrap.querySelector('.pPDrGEY0Zu4-[data-pane-part]');
    if (known) return known.dataset.panePart;
    return Object.keys(FIXED).slice(2).find((name) => wrap.matches(FIXED[name]) || wrap.querySelector(FIXED[name])) ?? '';
  }
  function arrange() {
    const box = document.querySelector(PAGE), layout = wanted();
    if (!box) return;
    const wraps = [...box.querySelectorAll(':scope > *')].filter((side) => side.matches(SIDES)).flatMap((side) => [...side.children]);
    // the strip that chooses what news shows is no use once the news is switched off
    for (const wrap of wraps) wrap.toggleAttribute('data-pane-void', !on('Featured news') && !on('Activity') && !!wrap.querySelector('.gD19oc1L2Rg-') && !wrap.querySelector('[data-pane-part]'));
    if (!layout) {
      if (!box.dataset.paneArranged) return;
      delete box.dataset.paneArranged; box.style.removeProperty('height');
      for (const wrap of wraps) for (const name of ['left', 'top', 'width']) wrap.style.removeProperty(name);
      return;
    }
    watcher ??= new ResizeObserver(again);
    if (!seenSizes.has(box)) { seenSizes.add(box); watcher.observe(box); }
    box.dataset.paneArranged = 'yes';
    root.removeAttribute('data-pane-wide');
    const zones = { top: [], left: [], right: [] };
    wraps.forEach((wrap, i) => {
      if (!seenSizes.has(wrap)) { seenSizes.add(wrap); watcher.observe(wrap); }
      const name = partName(wrap), zone = Object.keys(zones).find((one) => layout[one]?.includes(name)) ?? (wrap.parentElement.matches('.LcjeGTqjtIs-') ? 'right' : 'left');
      zones[zone].push({ wrap, at: layout[zone]?.includes(name) ? layout[zone].indexOf(name) : 100 + i });
    });
    const filled = (zone) => zones[zone].some(({ wrap }) => wrap.offsetHeight > 2);
    const wide = box.clientWidth, both = filled('left') && filled('right') && wide > 720, share = Math.round((wide - GAP) * (SPLITS[layout.split] ?? SPLITS.left));
    const places = { top: [0, wide], left: [0, both ? share : wide], right: both ? [share + GAP, wide - GAP - share] : [0, wide] };
    const put = (node, name, value) => { const text = `${value}px`; if (node.style.getPropertyValue(name) !== text) node.style.setProperty(name, text); };
    for (const zone of Object.keys(zones)) for (const { wrap } of zones[zone]) { put(wrap, 'left', places[zone][0]); put(wrap, 'width', places[zone][1]); }
    const heights = new Map(wraps.map((wrap) => [wrap, wrap.offsetHeight])); // all the widths first, then all the heights
    const stack = (zone, from) => { let y = from; for (const { wrap } of zones[zone].sort((a, b) => a.at - b.at)) { put(wrap, 'top', y); y += heights.get(wrap); } return y; };
    const under = stack('top', 0), left = stack('left', under), right = stack('right', both ? under : left);
    put(box, 'height', Math.max(left, right));
  }

  // ---------- Keep it up to date ----------

  let last = 0;
  function look() {
    hide();
    const id = gameId();
    if (!id) { last = 0; return; }
    if (id !== last) { last = id; readAt = -Infinity; }
    readSizes();
    for (const stats of document.querySelectorAll('.DX26wbzR1iU-')) {
      for (const item of stats.children) if (!item.matches('.pane-size, [data-size-on-disk-root]')) mark(item, nameOf(STATS, item.querySelector('.uTs6uvkNsJc-')));
    }
    drawSize(id);
    drawLinks();
    for (const section of document.querySelectorAll('.pPDrGEY0Zu4-')) {
      const name = nameOf(SECTIONS, section.querySelector(':scope > * .JGvla4ojsWc-'));
      if (name || section.dataset.panePart) mark(section, name);
    }
    if (wanted()) { attempt(arrange); return; }
    attempt(arrange);
    // nothing left on the right: the left side takes the whole width
    const side = document.querySelector('.LcjeGTqjtIs-');
    root.toggleAttribute('data-pane-wide', !!side && side.getBoundingClientRect().height < 8);
  }

  let queued = 0;
  // at once, then at most ten times a second while Steam is still filling the page in
  let lookedAt = 0;
  const soon = () => { queued ||= setTimeout(() => { queued = 0; requestAnimationFrame(() => { lookedAt = performance.now(); attempt(look); }); }, Math.max(0, 100 - (performance.now() - lookedAt))); };
  const observer = new MutationObserver((changes) => {
    if (!queued && gameId() && changes.some(({ addedNodes, target }) => addedNodes.length && !target.closest?.('.uht8-6ZJUF0-, .pane-friends, .pane-chat, .pane-stage'))) soon();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  const timer = setInterval(() => { if (!document.hidden) attempt(look); }, 2000);
  const changed = () => attempt(look);
  attempt(() => steam.addEventListener('pane-settings', changed));
  attempt(() => steam.addEventListener('pane-layout', changed));
  attempt(look);

  window.__paneGame = {
    look, PLACES, amount,
    stop() {
      observer.disconnect();
      clearInterval(timer);
      clearTimeout(queued);
      attempt(() => steam.removeEventListener('pane-settings', changed));
      attempt(() => steam.removeEventListener('pane-layout', changed));
      watcher?.disconnect(); cancelAnimationFrame(arranging);
      hidden.remove();
      document.querySelectorAll('.pane-link, .pane-size').forEach((node) => node.remove());
      document.querySelectorAll('[data-pane-part]').forEach((node) => delete node.dataset.panePart);
      root.removeAttribute('data-pane-wide');
    },
  };
})();
