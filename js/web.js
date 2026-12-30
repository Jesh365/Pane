// Pane — Steam's web pages: the store menu and search box, the front page, search, the wishlist, a game's store page and hub, and profiles.
// It only changes how pages look. Buttons are Steam's own, or press Steam's own, so Steam still does the buying and everything else.
// The only thing it asks for is games' artwork, from Steam. Pages can run this before they exist, so it waits for them.
(() => {
  const inStore = location.hostname === 'store.steampowered.com';
  if ((!inStore && location.hostname !== 'steamcommunity.com') || window !== top || window.__paneWeb) return;
  window.__paneWeb = true;

  const path = location.pathname;
  const appid = Number(path.match(/^\/app\/(\d+)/)?.[1]) || 0;
  const onWishlist = inStore && /^\/wishlist\b/.test(path);
  const onFront = inStore && path === '/';
  const onSearch = inStore && /^\/search\/?$/.test(path);
  const onBasket = inStore && /^\/cart\b/.test(path);
  const onCommons = !inStore && path === '/';
  const onProfile = !inStore && /^\/(id|profiles)\/[^/]+\/?$/.test(path);
  let root = null; // the page itself, once it exists
  const undo = []; // how to go back to Steam's own layout

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const words = (node) => node?.textContent.replace(/\s+/g, ' ').trim() ?? '';
  const label = (node) => words(node).replace(/\s*[:：]$/, '');
  const mark = (node, name) => { if (node && node.dataset.pane !== name) node.dataset.pane = name; };
  const paint = (node) => { const s = getComputedStyle(node); return s.backgroundImage !== 'none' ? s.backgroundImage : s.backgroundColor; };
  const load = (url) => new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(url);
    image.onerror = () => resolve(null);
    image.src = url;
  });
  // some games have a plain grey picture, or an empty one, where their logo should be: then their name is better.
  // This gives back the picture itself, ready to go on the page, so it's only fetched once
  const copy = (url) => `${url}${url.includes('?') ? '&' : '?'}look`; // an address of its own: one that's kept may come without leave to look at it
  const fetched = (url, open) => new Promise((resolve) => {
    const image = new Image();
    if (open) image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image); image.onerror = () => resolve(null);
    image.src = open ? copy(url) : url;
  });
  async function logoFrom(url) {
    const image = await fetched(url, true);
    if (!image) return fetched(url, false); // can't look at it: trust it, if it's there
    try {
      const canvas = Object.assign(document.createElement('canvas'), { width: 48, height: 48 }), brush = canvas.getContext('2d', { willReadFrequently: true });
      brush.drawImage(image, 0, 0, 48, 48);
      const { data } = brush.getImageData(0, 0, 48, 48);
      const low = [255, 255, 255, 255], high = [0, 0, 0, 0];
      for (let i = 0; i < data.length; i++) { const k = i % 4; if (data[i] < low[k]) low[k] = data[i]; if (data[i] > high[k]) high[k] = data[i]; }
      return high[3] > 30 && [0, 1, 2, 3].some((k) => high[k] - low[k] > 24) ? image : null;
    } catch { return image; }
  }
  function stat(name, value) {
    if (!name || !value || !value.textContent.trim()) return null;
    const box = el('div', 'pane-stat');
    box.append(el('span', '', name), value);
    return box;
  }

  // ---------- Artwork ----------

  const STORE = 'https://shared.fastly.steamstatic.com/store_item_assets/';
  const fromSteam = (text) => { try { const url = new URL(text); return url.protocol === 'https:' && /(^|\.)steamstatic\.com$/.test(url.hostname); } catch { return false; } };

  // Newer games keep their artwork at an address only Steam's catalogue knows
  async function catalogue(ids) {
    const found = {};
    try {
      const query = { ids: ids.map((id) => ({ appid: Number(id) })), context: { language: 'english', country_code: 'US' }, data_request: { include_assets: true } };
      const answer = await fetch(`https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(query))}`, { credentials: 'omit' });
      for (const item of (await answer.json()).response.store_items) if (item.assets?.asset_url_format) found[item.appid] = item.assets;
    } catch { /* fall back to the usual addresses */ }
    // where one of a game's pictures is, or nothing if it has none
    return (id, picture) => found[id]?.[picture] && `${STORE}${found[id].asset_url_format.replace('${FILENAME}', found[id][picture])}`;
  }
  const usualHero = (id) => `${STORE}steam/apps/${id}/library_hero.jpg`;
  async function firstThatLoads(urls) {
    for (const url of urls) if (url && await load(url)) return url;
    return null;
  }

  function useArt(sharp, small = sharp) {
    root.style.setProperty('--pane-art', `url("${sharp}")`);
    root.style.setProperty('--pane-art-small', `url("${small}")`);
    tell({ art: small }); // Steam's window puts it behind the title bar and friends list
  }

  // the artwork, and the logo (or the name, for games without one), at the top of a game's page
  function gameHero(name, cls = 'pane-hero') {
    const hero = el('section', cls);
    const title = el('div', 'pane-title', name);
    title.setAttribute('aria-hidden', 'true'); // Steam's own heading is still there for screen readers
    hero.append(title);
    // The name waits until it's clear there's no logo coming, so it doesn't show for a moment and then change
    title.classList.add('pane-wait-logo');
    const showName = () => title.classList.remove('pane-wait-logo');
    let done = false;
    showLogo = async (url) => {
      if (!url || done) return false;
      const image = await logoFrom(url);
      if (!image || done || !title.isConnected && !hero.contains(title)) return false;
      done = true;
      image.className = 'pane-logo'; image.alt = '';
      await image.decode().catch(() => {});
      title.replaceWith(image);
      image.animate?.([{ opacity: 0, scale: .97 }, { opacity: 1, scale: 1 }], { duration: 320, easing: 'cubic-bezier(.2, .8, .3, 1)' });
      return true;
    };
    const asked = [showLogo(`${STORE}steam/apps/${appid}/logo.png`), new Promise((answer) => { noLogo = answer; setTimeout(answer, 2600); })]; // the second is for Steam's window to answer
    tell({ appid }); // Steam's window answers with the logo, if the game is in your library
    (async () => {
      const known = (() => { try { return JSON.parse(sessionStorage.getItem(`pane-hero-${appid}`)); } catch { return null; } })(); // js/open.js looked it up while you pointed at the game
      const catalogued = catalogue([appid]);
      Promise.all([...asked, catalogued.then((at) => showLogo(at(appid, 'logo') ?? at(appid, 'library_logo')))]).catch(() => {}).then(showName);
      setTimeout(showName, 4000);
      if (known?.every(fromSteam) && await load(known[0])) { useArt(known[0], known[1]); return; }
      const picture = await catalogued;
      const small = picture(appid, 'library_hero');
      const art = await firstThatLoads([picture(appid, 'library_hero_2x'), small, usualHero(appid), picture(appid, 'raw_page_background'), picture(appid, 'header')]);
      if (art) useArt(art, small || art);
    })();
    return hero;
  }

  // ---------- Talking to Steam's window (js/pane.js) ----------

  let showLogo = () => {}, noLogo = () => {};
  const view = () => window.SteamClient?.BrowserView;
  function tell(message) { try { view()?.PostMessageToParent?.('Pane.Page', JSON.stringify({ page: location.origin + path, ...message })); } catch { /* not inside Steam */ } }
  function listen() {
    // it knows the logos of games in your library, including ones the store keeps hidden
    const hear = (name, data) => {
      if (name !== 'Pane.Logo') return;
      try {
        const message = JSON.parse(data);
        if (message.appid !== appid) { if (fromSteam(message.url)) logoFrom(message.url); return; } // for a game you're pointing at (js/open.js): it's here by the time you click
        if (fromSteam(message.url)) Promise.resolve(showLogo(message.url)).then(() => noLogo()); else noLogo();
      } catch { /* not ours */ }
    };
    try {
      if (!view()?.RegisterForMessageFromParent) return;
      const listeners = window.g_BrowserViewMessageListeners; // Steam's pages share one list
      if (listeners) { listeners.add(hear); return; }
      const all = (window.g_BrowserViewMessageListeners = new Set([hear]));
      view().RegisterForMessageFromParent((...message) => { for (const one of all) { try { one(...message); } catch (error) { console.error(error); } } });
    } catch { /* not inside Steam */ }
  }

  // ---------- Store: the menu (Browse, Recommendations, search) ----------

  // with no room for the names, Steam puts one Menu button there and the wishlist beside it
  function narrow() {
    const strip = document.querySelector('[data-pane="menu"][data-pane-float]'), row = strip?.querySelector(':scope > [data-pane="menu-row"]');
    if (row) strip.toggleAttribute('data-pane-narrow', [...row.querySelectorAll('button')].filter((one) => !one.closest('[data-pane="menu-find"]')).length < 3);
  }
  function menu() {
    if (document.querySelector('[data-pane="menu"]')) return;
    for (const input of document.querySelectorAll('form input')) {
      const box = input.getBoundingClientRect();
      if (box.width < 100 || Math.min(box.top + scrollY, Math.abs(box.top)) > 260) continue; // it follows you down the page
      let strip = input;
      while (strip && strip.offsetWidth < (document.documentElement.clientWidth - 2 * (window.__paneOver ?? 0)) * .95) strip = strip.parentElement;
      if (!strip || strip.offsetHeight < 30 || strip.offsetHeight > 90) continue;
      mark(strip, 'menu');
      mark(strip.nextElementSibling, 'menu-shade');
      const form = input.closest('form');
      mark(form, 'menu-search');
      // the row of names becomes a pill that floats over the page, like the tabs above it. The search box inside it grows when you need it
      const row = [...strip.children].find((child) => child.contains(form));
      if (row && row !== form && row.querySelectorAll('button').length > 3 && form.parentElement !== row) {
        input.dataset.panePlain = ''; // js/search.js leaves this one to us
        const find = form.parentElement;
        mark(row, 'menu-row'); mark(find, 'menu-find');
        strip.dataset.paneFloat = '';
        for (let up = strip.parentElement, i = 0; up && i < 5; up = up.parentElement, i++) if (/sticky|fixed/.test(getComputedStyle(up).position)) { up.dataset.paneOver = ''; break; } // above the fade at the top (css/pages.css)
        // Steam folds the names into one Menu button unless their box is wide. So the box is wide, and what's after it is drawn back over the empty part
        const names = [...find.parentElement.children].find((child) => child !== find && child.querySelector('button')), group = find.parentElement;
        if (names && group !== row) {
          const most = names.querySelectorAll('button').length;
          mark(group, 'menu-group');
          const fitNames = async () => {
            group.toggleAttribute('data-wide', innerWidth > 930);
            if (innerWidth <= 930) return;
            for (let i = 0; i < 25; i++) { await new Promise((done) => setTimeout(done, 40)); if (names.querySelectorAll('button').length >= Math.max(4, most)) break; }
            const width = [...names.querySelectorAll('button')].reduce((sum, button) => sum + button.offsetWidth + 1, 0);
            if (width) group.style.setProperty('--names', `${width}px`);
          };
          fitNames(); document.fonts?.ready.then(fitNames); setTimeout(fitNames, 1500);
          let resized = 0;
          addEventListener('resize', () => { clearTimeout(resized); resized = setTimeout(fitNames, 200); });
        }
        const full = () => find.toggleAttribute('data-full', !!input.value.trim());
        for (const name of ['input', 'change', 'blur']) input.addEventListener(name, full);
        full();
      }
      return;
    }
  }

  // Its drop-downs open when you point at a name, and close when you leave. Clicking the name keeps that one open
  function hovering() {
    let on = null, opened = null, timer = 0;
    const isOpen = (button) => button?.isConnected && button.getAttribute('aria-expanded') === 'true';
    const later = (step, time) => { clearTimeout(timer); timer = setTimeout(() => { if (!switchedOff()) step(); }, time); };
    const close = () => { if (isOpen(opened)) opened.click(); opened = null; };
    const show = (button) => {
      const sheet = document.querySelector('[data-pane-float]:not([data-pane-narrow]) > :nth-child(2)'); // one's open already: it changes to this one, with a smaller bounce
      button.click();
      opened = button;
      const style = getComputedStyle(document.documentElement);
      if (!sheet || style.getPropertyValue('--pane-drop-time') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      requestAnimationFrame(() => { if (sheet.isConnected) sheet.animate([{ transform: 'translateY(-5px) scaleY(.9)' }, { transform: 'none' }], { duration: 560, easing: style.getPropertyValue('--pane-bounce').trim() || 'ease-out' }); });
    };
    const away = () => { if (on === 'away') return; on = 'away'; clearTimeout(timer); if (opened) later(close, 280); };
    document.addEventListener('mousemove', ({ target }) => { // not mouseover: a page can load with the pointer already here
      const strip = target.closest?.('[data-pane="menu"][data-pane-float]');
      if (!strip) return away();
      const row = target.closest('[data-pane="menu-row"]');
      if (row && target.closest('[data-pane="menu-find"], a')) return away();
      const button = row && target.closest('button[aria-expanded]');
      const now = button || (row ? 'row' : 'sheet');
      if (now === on) return;
      on = now;
      clearTimeout(timer);
      if (button && !isOpen(button)) later(() => show(button), 110);
    }, { passive: true });
    document.documentElement.addEventListener('mouseleave', away);
    addEventListener('click', (event) => {
      if (!event.isTrusted) return;
      clearTimeout(timer);
      const button = event.target.closest?.('[data-pane="menu-row"] button[aria-expanded]');
      if (button && button === opened && isOpen(button)) { event.preventDefault(); event.stopImmediatePropagation(); } // it's open already: a click would shut it
      if (button) opened = null;
    }, true);
  }

  // ---------- Store: rows whose banner melts away under the text ----------
  // the wishlist's look, for search suggestions, search results and the lists on the front page

  const softened = new Map();
  function soft(url) { // a tiny blurred copy, made once for each picture
    if (!softened.has(url)) softened.set(url, (async () => {
      const image = new Image();
      image.crossOrigin = 'anonymous'; image.decoding = 'async'; image.src = url;
      await image.decode();
      const width = 56, height = Math.max(8, Math.round(width * image.naturalHeight / image.naturalWidth)), g = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d');
      g.filter = 'blur(3px) saturate(1.5) brightness(.62)';
      g.drawImage(image, -6, -6, width + 12, height + 12); g.drawImage(image, 0, 0, width, height);
      return `url("${g.canvas.toDataURL('image/png')}")`;
    })().catch(() => `linear-gradient(rgba(16, 16, 22, .5), rgba(16, 16, 22, .5)), url("${url}")`));
    return softened.get(url);
  }
  const softenRow = (row, url) => soft(url).then((picture) => { if (row.dataset.paneArt === url) row.style.setProperty('--pane-soft', picture); });
  function melt(row, image) {
    const art = image && (image.currentSrc || image.src);
    if (!art || row.dataset.paneArt === art || !art.includes('/store_item_assets/')) return; // not loaded yet, or not a game
    row.dataset.paneArt = art;
    row.style.setProperty('--pane-art', `url("${art}")`);
    softenRow(row, art);
    mark(row, 'melt');
  }
  const ROWS = '.search_result_row, .tab_row_item, .tab_item';
  function rows() {
    for (const row of document.querySelectorAll(ROWS)) melt(row, row.querySelector('.search_capsule img, .tab_row_capsule, .tab_item_cap_img'));
  }

  // games inside the menu's own drop-downs, like Recommended for you
  function picks() {
    for (const image of document.querySelectorAll('[data-pane="menu"] a img[src*="/store_item_assets/"]')) {
      const row = image.closest('a');
      if (!image.offsetWidth || row.offsetWidth < image.offsetWidth * 2 || row.offsetHeight > 100) continue; // a picture on its own, not a row
      melt(row, image);
      mark(image.parentElement, 'melt-art');
      for (const node of row.querySelectorAll('div, span')) { // as in js/pages.js, but at once: the menu has only just opened
        if (!node.childElementCount && /^-\d{1,3}%$/.test(node.textContent.trim()) && !/^-\d{1,3}%$/.test(node.nextElementSibling?.textContent.trim() ?? '')) mark(node, 'cut');
      }
    }
  }

  // the menu's picture cards, like Your Personal Calendar and Top Sellers, with the button and the "new" tag on them
  function cards() {
    for (const card of document.querySelectorAll('[data-pane="menu"] a:not([data-pane])')) {
      const { offsetWidth: width, offsetHeight: height } = card;
      if (width < 150 || height < 50 || height > 260) continue;
      mark(card, 'menu-card');
      for (const node of card.querySelectorAll('div, span')) {
        const high = node.offsetHeight;
        if (!high || high > 48 || node.offsetWidth > width * .8) continue;
        const style = getComputedStyle(node);
        if (style.position === 'absolute' && high < 24 && node.textContent.trim()) mark(node, 'menu-tag');
        else if (high > 25 && style.borderTopLeftRadius !== '0px') mark(node, 'menu-button');
      }
    }
  }

  // the panel under the search box: found by its Advanced Search link, because its class names are scrambled
  function searchBox() {
    const more = document.querySelector('a[href*="advancedsearch"]');
    const panel = more?.parentElement;
    if (!panel || panel.offsetWidth > 900) return;
    mark(panel, 'drop');
    mark(more, 'drop-more');
    for (const link of panel.querySelectorAll('a')) {
      const image = link.querySelector('img');
      if (link === more || !image) continue;
      if (image.src.includes('/store_item_assets/')) {
        melt(link, image);
        mark(image.parentElement, 'melt-art');
      } else mark(link, 'drop-genre');
    }
    sortByColour(panel);
  }

  // the page takes the colours of the sale banner, or of the first game on it
  function storePage() {
    const banner = document.querySelector('.page_background_holder');
    const art = (banner && getComputedStyle(banner).backgroundImage.match(/url\("?(.+?)"?\)/)?.[1])
      ?? document.querySelector('.hero_capsule_img, .store_main_capsule img, .main_capsule img, .search_result_row .search_capsule img')?.src;
    if (art && fromSteam(art)) useArt(art);
    root.classList.add('pane-store');
    root.classList.toggle('pane-front', onFront);
    rows();
    undo.push(() => {
      root.classList.remove('pane-store', 'pane-front');
      for (const row of document.querySelectorAll(ROWS)) { delete row.dataset.pane; delete row.dataset.paneArt; }
    });
  }

  // ---------- Store: the wishlist ----------

  // js/pages.js has already recoloured everything. This finds what should be a pill, by its size and colour
  let checked = new WeakMap(); // each piece is only looked at again if Steam changes its class, so scrolling stays smooth
  function sortByColour(within) {
    for (const node of within.querySelectorAll('button, a, input, div, span')) {
      if (/^(wish|melt|drop)/.test(node.dataset.pane ?? '') || checked.get(node) === node.className) continue;
      checked.set(node, node.className);
      const style = getComputedStyle(node), height = node.offsetHeight;
      if (height < 14 || height > 48 || node.offsetWidth > 900 || (style.backgroundColor === 'rgba(0, 0, 0, 0)' && !style.backgroundImage.includes('gradient'))) continue;
      if (node.dataset.pane !== 'cut') mark(node, 'pill');
    }
  }

  function wishlist() {
    let list = null;
    for (const image of document.querySelectorAll('a[href*="/app/"] img[src*="/store_item_assets/"]')) {
      let row = image.closest('[data-pane="wish"]');
      if (!row) {
        row = image.parentElement;
        while (row && !(row.offsetWidth > 700 && getComputedStyle(row).display === 'grid')) row = row.parentElement;
        if (!row || row.offsetHeight > 420) continue; // not a wishlist row
        mark(row, 'wish');
        mark(image.closest('a'), 'wish-art');
        mark(row.firstElementChild, 'wish-rank');
      }
      if (row.dataset.paneArt !== image.src) { // rows are reused as you scroll
        row.dataset.paneArt = image.src;
        row.style.setProperty('--pane-art', `url("${image.src}")`);
        softenRow(row, image.src);
      }
      list ??= row.closest('section');
    }
    if (list) mark(list, 'wishes');
    sortByColour(list ?? document.querySelector('section') ?? document.body);
  }

  // ---------- When a sale ends ----------
  // Steam's catalogue knows. It's asked about the games on show, and nothing about you

  const ends = new Map(); // game -> when its discount ends, in seconds, or 0
  async function askEnds(ids) {
    const fresh = [...new Set(ids)].filter((id) => !ends.has(id)).slice(0, 60);
    if (!fresh.length) return;
    for (const id of fresh) ends.set(id, 0);
    try {
      const query = { ids: fresh.map((id) => ({ appid: Number(id) })), context: { language: 'english', country_code: 'US' }, data_request: { include_all_purchase_options: true } };
      const answer = await fetch(`https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(query))}`, { credentials: 'omit' });
      for (const item of (await answer.json()).response.store_items) ends.set(String(item.appid), Number(item.best_purchase_option?.active_discounts?.[0]?.discount_end_date) || 0);
    } catch { /* then it isn't shown */ }
  }
  function left(id) {
    const minutes = Math.floor(((ends.get(String(id)) || 0) - Date.now() / 1000) / 60);
    if (minutes < 1 || minutes > 60 * 24 * 60 || root.classList.contains('pane-nosale')) return '';
    if (minutes < 60) return `Ends in ${minutes} min`;
    if (minutes < 48 * 60) return `Ends in ${Math.floor(minutes / 60)} ${minutes < 120 ? 'hour' : 'hours'}`;
    return `Ends in ${Math.floor(minutes / 1440)} days`;
  }
  function countdowns() {
    const rows = [...document.querySelectorAll('[data-pane="wish"]')].map((row) => ({ row, id: row.querySelector('a[href*="/app/"]')?.href.match(/\/app\/(\d+)/)?.[1] })).filter(({ id }) => id);
    const draw = () => {
      for (const { row, id } of rows) {
        const cut = [...row.querySelectorAll('div, span')].find((node) => !node.childElementCount && /^-\d+%$/.test(node.textContent.trim()));
        const text = cut ? left(id) : '';
        let tag = row.querySelector(':scope > .pane-ends-tag');
        if (!text) { tag?.remove(); continue; }
        if (!tag) { tag = el('span', 'pane-ends-tag'); row.append(tag); }
        if (tag.textContent !== text) tag.textContent = text;
        const price = (cut.closest('[role="link"]') ?? cut.parentElement).getBoundingClientRect(), box = row.getBoundingClientRect(), bottom = `${Math.round(box.bottom - price.top + 5)}px`;
        if (tag.style.bottom !== bottom) tag.style.bottom = bottom;
      }
    };
    draw();
    askEnds(rows.map(({ id }) => id)).then(draw);
  }

  // ---------- Store: a game's page ----------

  // the button for the game itself, not a subscription, bundle or bigger edition
  function mainOffer(name) {
    // you own it: Play. The same row can also offer to install Steam itself, which is never what you want here.
    const owned = document.querySelector('.already_owned_actions a[href^="steam:"]');
    if (owned) return { press: owned };
    if (document.querySelector('.game_area_already_owned')) return null;
    const offers = [...document.querySelectorAll('#game_area_purchase .game_area_purchase_game')]
      .map((box) => ({ box, title: words(box.querySelector('.title, h1, h2')), press: box.querySelector('.btn_addtocart:not(.btn_packageinfo) a, .btn_addtocart:not(.btn_packageinfo) button, #freeGameBtn') }))
      .filter(({ box, press }) => press && !box.classList.contains('game_area_purchase_game_dropdown_subscription') && !box.closest('.demo_above_purchase, .playtest_adult_content, #demoGameBtn'));
    const named = offers.filter((offer) => offer.title.endsWith(name)).sort((a, b) => a.title.length - b.title.length);
    return named[0] ?? offers[0] ?? null;
  }

  function priceOf(box) {
    const price = el('div', 'pane-price');
    const now = box?.querySelector('.discount_final_price');
    if (now) {
      const cut = el('span', 'pane-cut', words(box.querySelector('.discount_pct')));
      const both = el('span');
      both.append(el('s', '', words(box.querySelector('.discount_original_price'))), el('b', '', words(now)));
      price.append(cut, both);
    } else {
      const text = words(box?.querySelector('.game_purchase_price'));
      if (!text) return null;
      price.append(el('b', '', text));
    }
    return price;
  }

  function buildBar(name) {
    const bar = el('section', 'pane-buy page_content');
    // show a detail in the bar, and hide the original in the summary so it isn't there twice
    const move = (original, copy) => { if (!copy) return; bar.append(copy); original.classList.add('pane-dup'); };
    const offer = mainOffer(name);
    if (offer) {
      const button = el('button', 'pane-main', words(offer.press));
      button.type = 'button';
      if (offer.title) button.title = offer.title;
      button.addEventListener('click', () => offer.press.click());
      bar.append(button);
      const price = priceOf(offer.box);
      if (price) bar.append(price);
      if (price?.querySelector('.pane-cut') && appid) askEnds([String(appid)]).then(() => { const text = left(appid); if (text) { const box = stat('Offer', el('div', '', text)); box.classList.add('pane-ends'); price.after(box); setInterval(() => { box.lastElementChild.textContent = left(appid) || 'Ended'; }, 60000); } });
    }
    const played = document.querySelector('.hours_played');
    if (played) move(played, stat('Play time', el('div', '', words(played))));
    if (offer && !offer.box) for (const node of document.querySelectorAll('.game_area_already_owned, .already_owned_actions')) node.classList.add('pane-dup'); // Play says as much
    const reviews = [...document.querySelectorAll('#userReviews .user_reviews_summary_row')].at(-1);
    const verdict = reviews?.querySelector('.game_review_summary');
    if (verdict) {
      const link = el('a');
      link.href = '#app_reviews_hash';
      link.append(verdict.cloneNode(true), ` ${words(reviews.querySelector('.summary .responsive_hidden'))}`);
      move(reviews, stat(label(reviews.querySelector('.subtitle')), link));
    }
    const released = document.querySelector('.release_date');
    move(released, stat(label(released?.querySelector('.subtitle')), el('div', '', words(released?.querySelector('.date')))));
    const maker = document.querySelector('#developers_list');
    if (maker) {
      const names = el('div');
      names.append(...[...maker.childNodes].map((node) => node.cloneNode(true)));
      move(maker.parentElement, stat(label(maker.parentElement.querySelector('.subtitle')), names));
    }
    const boxes = document.querySelectorAll('#game_area_purchase .game_area_purchase_game').length;
    if (boxes > 1 && offer?.box) {
      const all = el('button', 'pane-all', `All ${boxes} options`);
      all.type = 'button';
      all.addEventListener('click', () => document.querySelector('#game_area_purchase').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }));
      bar.append(all);
    }
    return bar.childElementCount ? bar : null;
  }

  // Some boxes have scrambled class names, so they are recognised by the colours Steam gives them
  function tidy() {
    for (const node of document.querySelectorAll('.game_page_background :is(div, a, button)')) {
      if (node.closest('.pane-buy, .pane-hero, .gamehighlight_desktopcarousel')) continue;
      const style = getComputedStyle(node);
      if (style.backgroundColor === 'rgb(26, 159, 255)') node.classList.add('pane-press');
      else if (node.offsetHeight > 40 && node.offsetWidth > 200 && /^(linear-gradient\(90deg, rgba\(0, 0, 0, 0\.[25]\)|radial-gradient\(6[0-9.]+% )/.test(style.backgroundImage)) node.classList.add('pane-sheet');
    }
  }

  // the bar under the trailers and screenshots has scrambled names: it's the short thing after the row that scrolls
  function rail() {
    if (document.querySelector('[data-pane="rail"]')) return;
    for (const strip of document.querySelectorAll('.gamehighlight_desktopcarousel div')) {
      const bar = strip.nextElementSibling;
      if (!bar || bar.childElementCount !== 3 || !/auto|scroll|hidden/.test(getComputedStyle(strip).overflowX) || bar.offsetHeight > 30 || !strip.querySelector('img')) continue;
      const [left, track, right] = bar.children;
      if (track.childElementCount !== 1 || !left.querySelector('svg') || !right.querySelector('svg')) continue;
      mark(strip, 'rail-strip'); mark(bar, 'rail'); mark(left, 'rail-arrow'); mark(right, 'rail-arrow'); mark(track, 'rail-track'); mark(track.firstElementChild, 'rail-handle');
      return;
    }
  }

  function gamePage() {
    const content = document.querySelector('.game_page_background .page_content_ctn');
    const name = words(document.querySelector('#appHubAppName'));
    if (!content || !name || !document.querySelector('.page_title_area')) return; // not an ordinary game page: leave it alone
    const bar = buildBar(name);
    const hero = gameHero(name, 'pane-hero page_content');
    content.prepend(hero, ...(bar ? [bar] : []));
    root.classList.add('pane-app');
    for (const wait of [0, 1500, 4000, 9000]) setTimeout(tidy, wait); // Steam fills some boxes in late
    undo.push(() => { hero.remove(); bar?.remove(); root.classList.remove('pane-app'); });
  }

  // ---------- Store: the basket ----------
  // It takes the artwork of the first game in it. Steam's own buttons do the rest, and nothing here runs where you pay

  let basketOf = 0;
  function basket() {
    root.classList.add('pane-cart');
    // Steam puts that game's store background behind the list, cut off at the sides
    const wall = [...document.querySelectorAll('#StoreTemplate section > div, #StoreTemplate section > div > div')].find((node) => /storepagebackground\/app\/\d+/.test(getComputedStyle(node).backgroundImage) || node.dataset.pane === 'wall');
    if (!wall) return;
    const id = Number(getComputedStyle(wall).backgroundImage.match(/storepagebackground\/app\/(\d+)/)?.[1]);
    mark(wall, 'wall');
    if (!id || id === basketOf) return;
    basketOf = id;
    safely(async () => {
      const picture = await catalogue([id]), small = picture(id, 'library_hero');
      const art = await firstThatLoads([picture(id, 'library_hero_2x'), small, usualHero(id), picture(id, 'header')]);
      if (art && basketOf === id) { useArt(art, small || art); root.classList.add('pane-cart-art'); }
    });
  }

  // ---------- Community: the front page ----------
  // Its artwork is the game behind the most popular post, so it's its own page and not the last game you played

  async function commons() {
    const header = document.querySelector('.community_home_header');
    if (!header) return;
    const homes = [], move = (node, to) => { if (!node) return; const spot = document.createComment(''); node.before(spot); homes.push([spot, node]); to.append(node); };
    const hero = el('section', 'pane-hero'), name = el('div', 'pane-commons-name');
    name.append(el('h1', 'pane-title', words(header.querySelector('.community_home_title')) || 'Community'));
    const about = el('div', 'pane-commons-about', words(header.querySelector('.community_home_subtitle')));
    name.append(about);
    const finders = el('div', 'pane-finders');
    for (const box of header.querySelectorAll('.community_home_search_content')) {
      const input = box.querySelector('input:not([type="submit"]):not([type="image"]):not([type="hidden"])'), title = words(box.querySelector('.community_home_search_title'));
      if (!input) continue;
      input.dataset.panePlain = ''; // always open here (js/search.js)
      for (const node of [box, ...box.querySelectorAll('[data-pane-search]')]) { delete node.dataset.paneSearch; delete node.dataset.bare; }
      if (title) { input.placeholder = title; input.setAttribute('aria-label', title); }
      move(box, finders);
    }
    hero.append(name, finders);

    // your hubs: what you've played and looked at lately, once each
    const hubs = new Map();
    for (const row of header.querySelectorAll('.appHubShortcut')) {
      const link = row.querySelector('a[href*="/app/"]'), id = link?.href.match(/\/app\/(\d+)/)?.[1];
      if (id && !hubs.has(id)) hubs.set(id, { id, href: link.href, title: words(row.querySelector('.appHubShortcut_Title')) || words(link), news: [...row.querySelector('.new_items_num')?.childNodes ?? []].filter((node) => node.nodeType === 3).map((node) => node.data.trim()).filter(Boolean).join(' ') });
    }
    const list = [...hubs.values()].slice(0, 5), shelf = el('nav', 'pane-shelf');
    for (const hub of list) {
      const card = el('a', 'pane-hubcard'), art = el('i'), text = el('span');
      card.href = hub.href; hub.art = art;
      text.append(el('b', '', hub.title), el('small', '', hub.news));
      card.append(art, text);
      shelf.append(card);
    }
    header.before(hero);
    header.after(...(list.length ? [shelf] : []));
    const tabs = document.querySelector('.community_home_tabs .apphub_sectionTabs');
    if (tabs) move(document.querySelector('.community_home_sort_buttons'), tabs);
    root.classList.add('pane-hub', 'pane-commons');
    undo.push(() => {
      for (const [spot, node] of homes.reverse()) spot.replaceWith(node);
      hero.remove(); shelf.remove(); root.classList.remove('pane-hub', 'pane-commons');
    });

    // posts can arrive after the page does
    const posts = () => [...new Set([...document.querySelectorAll('.apphub_Card a[href*="/app/"]')].map((link) => link.href.match(/\/app\/(\d+)/)?.[1]).filter(Boolean))].slice(0, 5);
    for (let i = 0; i < 24 && !posts().length; i++) await new Promise((done) => setTimeout(done, 250));
    const top = posts(), picture = await catalogue([...new Set([...top, ...list.map((hub) => hub.id)])]);
    for (const { id, art } of list) safely(async () => { const url = await firstThatLoads([picture(id, 'header'), `${STORE}steam/apps/${id}/header.jpg`]); if (url) art.style.backgroundImage = `url("${url}")`; else art.classList.add('none'); });
    for (const id of new Set([...top, ...list.map((hub) => hub.id)])) {
      const small = picture(id, 'library_hero'), art = await firstThatLoads([picture(id, 'library_hero_2x'), small, usualHero(id)]);
      if (!art) continue;
      useArt(art, small || art);
      const from = [...document.querySelectorAll('.apphub_Card a[href*="/app/"]')].find((link) => link.href.includes(`/app/${id}`)), title = words(from);
      if (title) { const link = el('a', '', title); link.href = `/app/${id}`; about.replaceChildren('Popular right now: ', link); }
      break;
    }
  }

  // ---------- Community: a game's hub ----------

  function hub() {
    const header = document.querySelector('.apphub_HomeHeaderContent');
    const name = words(document.querySelector('.apphub_AppName'));
    if (!header || !name) return;
    const hero = gameHero(name);
    header.before(hero);
    root.classList.add('pane-hub');
    root.classList.toggle('pane-inner', !/^\/app\/\d+\/?$/.test(path)); // discussions, guides...: less artwork, sooner to the content
    undo.push(() => { hero.remove(); root.classList.remove('pane-hub', 'pane-inner'); });
  }

  // ---------- Community: a profile ----------

  // its own background if it has one, otherwise the artwork of the last game played, otherwise the colours of its picture
  async function profileArt(page, picture, lastGame) {
    const video = page.querySelector('.profile_animated_background video');
    const still = getComputedStyle(page).backgroundImage.match(/url\("?(.+?)"?\)/)?.[1];
    if (video) { root.classList.add('pane-moving'); if (video.poster) useArt(video.poster); return; }
    if (still && !still.includes('/public/')) { root.style.setProperty('--pane-art-size', '112% auto'); useArt(still); return; } // crops the black fades at its sides
    const hero = lastGame && await firstThatLoads([picture(lastGame, 'library_hero_2x'), picture(lastGame, 'library_hero'), usualHero(lastGame)]);
    if (hero) { useArt(hero); return; }
    root.classList.add('pane-bare');
    const image = page.querySelector('.profile_header .playerAvatarAutoSizeInner > img, .profile_header .playerAvatarAutoSizeInner > picture img');
    const face = image && (image.currentSrc || image.src || image.srcset.trim().split(/[\s,]/)[0]);
    if (!face) return;
    root.style.setProperty('--pane-art-small', `url("${face}")`);
    tell({ art: face });
  }

  async function profile() {
    const page = document.querySelector('.profile_page');
    const header = document.querySelector('.profile_header_content');
    if (!page || !header) return;
    const games = [...document.querySelectorAll('.recent_game')].map((row) => ({ row, id: row.querySelector('a[href*="/app/"]')?.href.match(/\/app\/(\d+)/)?.[1] })).filter((game) => game.id);

    // the bar: what you can do here, then level, badge and recent play. Steam's own buttons are moved into it, so they still work
    const bar = el('section', 'pane-bar');
    const actions = header.querySelector('.profile_header_actions');
    if (actions) bar.append(actions);
    const badges = header.querySelector('.profile_header_badgeinfo_badge_area');
    if (badges) bar.append(...badges.children);
    const hours = words(document.querySelector('.recentgame_recentplaytime')).match(/^([\d.,]+)\s+(\S+)\s+(.+)$/); // "15.7 hours past 2 weeks"
    if (hours) bar.append(stat(hours[3][0].toUpperCase() + hours[3].slice(1), el('div', '', `${hours[1]} ${hours[2]}`)) ?? '');
    const last = games[0]?.row.querySelector('.game_name a');
    if (last) bar.append(stat('Last played', last.cloneNode(true)) ?? '');

    // Games, Screenshots, Reviews...: a row of links under it
    const links = el('nav', 'pane-links');
    for (const link of document.querySelectorAll('.profile_item_links .profile_count_link a')) {
      const copy = el('a', '', words(link.querySelector('.count_link_label')));
      copy.href = link.href;
      const total = words(link.querySelector('.profile_count_link_total'));
      if (total) copy.append(' ', el('b', '', total));
      links.append(copy);
    }
    const homes = [[header.querySelector('.profile_header_badgeinfo'), [actions]], [badges, badges ? [...bar.querySelectorAll(':scope > :is(.persona_level_btn, .profile_header_badge)')] : []]];
    header.after(bar, links);
    root.classList.add('pane-profile');
    root.classList.toggle('pane-linked', links.childElementCount > 0);
    undo.push(() => { // put Steam's own buttons back where they were
      for (const [home, nodes] of homes) if (home) home.append(...nodes.filter(Boolean));
      bar.remove();
      links.remove();
      root.classList.remove('pane-profile', 'pane-linked', 'pane-moving', 'pane-bare');
    });

    const picture = games.length ? await catalogue(games.map((game) => game.id)) : () => null;
    safely(() => profileArt(page, picture, games[0]?.id));
    for (const { row, id } of games) safely(async () => {
      const hero = await firstThatLoads([picture(id, 'library_hero'), usualHero(id)]);
      const art = hero ?? row.querySelector('img.game_capsule')?.src;
      if (!art) return;
      row.style.setProperty('--pane-row-art', `url("${art}")`);
      row.classList.add('pane-row');
      row.classList.toggle('pane-row-plain', !hero); // only a banner with the name on it: use its colours, not its lettering
    });
    undo.push(() => { for (const { row } of games) row.classList.remove('pane-row', 'pane-row-plain'); });
  }

  // ---------- Start ----------

  const safely = (fn) => { try { const job = fn(); job?.catch?.((error) => console.warn('[Pane]', error)); } catch (error) { console.warn('[Pane]', error); } };
  const switchedOff = () => getComputedStyle(root).getPropertyValue(inStore ? '--pane-shop' : '--pane-community').trim() === 'off'; // the theme's settings
  const layout = inStore ? (appid ? gamePage : onFront || onSearch ? storePage : null) : appid ? hub : onProfile ? profile : onCommons ? commons : null;

  let waiting = false, lastTime = 0;
  // the card beside a game you point at grows as its friends and tags arrive: near the bottom it moves up, so nothing drops off the edge
  let fitting = 0;
  function fitCard() {
    for (const card of document.querySelectorAll('#global_hover, body > .hover')) {
      const box = card.getBoundingClientRect(), moved = parseFloat(card.style.marginTop) || 0;
      if (!box.height) { if (moved) card.style.marginTop = ''; continue; }
      const over = box.bottom - moved + 14 - innerHeight;
      const up = over > 0 ? -Math.round(Math.min(over, Math.max(0, box.top - moved - 90))) : 0;
      if (up !== moved) card.style.marginTop = up ? `${up}px` : '';
    }
  }
  function watchCard() {
    clearInterval(fitting);
    let left = 14;
    fitting = setInterval(() => { safely(fitCard); if (!--left) clearInterval(fitting); }, 120);
  }

  function keepUp() { // parts of the store that Steam fills in, and refills, as you go
    waiting = false;
    lastTime = performance.now();
    if (switchedOff() || document.hidden) return;
    safely(menu);
    safely(narrow);
    safely(searchBox);
    safely(picks);
    safely(cards);
    safely(rows);
    if (appid) safely(rail);
    if (onWishlist) { safely(wishlist); safely(countdowns); }
    if (onBasket) safely(basket);
  }

  function start() {
    root = document.documentElement;
    const onScroll = () => root.classList.toggle('pane-scrolled', scrollY > 40);
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    if (inStore) {
      keepUp();
      safely(hovering);
      addEventListener('load', () => { checked = new WeakMap(); keepUp(); }, { once: true }); // styles can arrive late
      const soon = () => { if (!waiting) { waiting = true; setTimeout(keepUp, Math.max(50, 180 - (performance.now() - lastTime))); } }; // straight away, but not over and over while something moves
      document.addEventListener('mouseover', (event) => { if (event.target.closest?.('a, [data-ds-appid]')) watchCard(); }, { passive: true });
      new MutationObserver(soon).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
    }
    undo.push(() => { for (const node of document.querySelectorAll('[data-pane]')) { delete node.dataset.pane; delete node.dataset.paneFloat; delete node.dataset.paneNarrow; } document.querySelector('[data-pane-over]')?.removeAttribute('data-pane-over'); });
    setTimeout(() => { if (switchedOff()) for (const step of undo.splice(0)) safely(step); }, 1000); // settings can arrive a moment after the page
    if (!layout || switchedOff()) return;
    listen();
    safely(layout);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
