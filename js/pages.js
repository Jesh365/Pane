// Pane — every page Steam shows from the web: store, community, support, news and your account.
// It turns the page's own style sheets into glass (js/glass.js) and puts the window's artwork behind it.
// It only changes how pages look. It never runs where you pay: Millennium keeps scripts off checkout, which gets css/checkout.css instead.
(() => {
  const root = document.documentElement;
  if (window.__panePages) return;
  window.__panePages = true;
  const glass = globalThis.__paneGlass;
  const own = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  const show = () => root.classList.add('pane-on');
  const inCommunity = location.hostname === 'steamcommunity.com';
  if (!glass || own(inCommunity ? '--pane-community' : '--pane-shop') === 'off') { show(); return; } // "Steam's own" is chosen in the theme's settings
  const framed = window !== top;

  // ---------- Style sheets ----------

  const mine = (url) => /^https:\/\/millennium\./.test(url);
  const cache = (async () => {
    try {
      const store = await caches.open('pane-sheets');
      const old = await store.keys();
      if (old.length > 90) for (const request of old) store.delete(request); // Steam renames its sheets when they change
      return store;
    } catch { return null; }
  })();
  async function read(url) {
    const store = await cache;
    const saved = await store?.match(url).catch(() => null);
    if (saved) return saved.text();
    const { hostname, pathname, search } = new URL(url);
    // Steam's own site serves the same sheets as its download servers, and lets its pages read them
    const places = /steamstatic\.com$/.test(hostname) && pathname.startsWith('/public/') ? [location.origin + pathname + search, url] : [url];
    if (/\/applications\//.test(pathname)) places.reverse();
    for (const place of places) {
      try {
        const answer = await fetch(place, { credentials: 'omit' });
        if (!answer.ok || !/css/.test(answer.headers.get('content-type') ?? '')) continue;
        store?.put(url, answer.clone()).catch(() => {});
        return await answer.text();
      } catch { /* try the next place */ }
    }
    return null;
  }

  const taken = new WeakSet();
  const sheets = () => [...document.querySelectorAll('link[rel~="stylesheet"][href]')].filter((link) => !taken.has(link) && !mine(link.href) && /^https?:/.test(link.href));
  function place(link, css) {
    const style = document.createElement('style');
    if (link.media) style.media = link.media;
    style.dataset.paneFrom = link.href.replace(/\?.*$/, '');
    style.textContent = css;
    link.after(style);
    if (link.sheet) link.disabled = true;
    else link.addEventListener('load', () => { link.disabled = true; }, { once: true });
  }
  // Turning Steam's sheets into glass takes a moment, so the result is kept: the next page with the same sheets just picks it up
  const STAMP = `2.0-${glass.convert.toString().length}`;
  let chain = STAMP;
  const unread = []; // sheets from the store of finished ones: what they'd have taught js/glass.js is only read if it's needed
  const digest = async (text) => [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text)))].map((n) => n.toString(16).padStart(2, '0')).join('');
  const finished = (async () => { try { const store = await caches.open('pane-glass'); const old = await store.keys(); if (old.length > 60) for (const one of old) store.delete(one); return store; } catch { return null; } })();
  let turn = Promise.resolve();
  function takeSheets() {
    const links = sheets();
    for (const link of links) taken.add(link);
    if (!links.length) return turn;
    const job = turn.then(async () => {
      chain = `${chain} ${links.map((link) => link.href).join(' ')}`;
      const store = await finished, name = `https://pane.invalid/${await digest(chain)}`;
      const saved = await store?.match(name).then((r) => r?.json()).catch(() => null);
      if (saved?.length === links.length) {
        unread.push(...links.map((link) => link.href));
        saved.forEach((css, i) => { if (css && links[i].isConnected) place(links[i], css); });
        return;
      }
      const before = await Promise.all(unread.splice(0).map(read));
      for (const css of before) if (css) glass.learn(css);
      const found = await Promise.all(links.map((link) => read(link.href)));
      for (const css of found) if (css) glass.learn(css);
      const made = found.map((css, i) => { try { return css && glass.convert(css, links[i].href); } catch (error) { console.warn('[Pane]', error); return null; } });
      made.forEach((css, i) => { if (css && links[i].isConnected) place(links[i], css); });
      if (made.every(Boolean)) store?.put(name, new Response(JSON.stringify(made))).catch(() => {});
    });
    turn = job.catch((error) => console.warn('[Pane]', error));
    return turn;
  }

  // ---------- Wallpaper ----------
  // Some pages carry a picture of Steam's own behind everything. Those go; artwork from a game or a sale stays.

  function wallpapers() {
    const wide = (innerWidth - 2 * (window.__paneOver ?? 0)) * .9;
    let level = [document.body];
    for (let depth = 0; depth < 9 && level.length; depth++) {
      const next = [];
      for (const node of level) {
        if (node.offsetWidth < wide || node.offsetHeight < 480) continue;
        if (!node.dataset.paneSeen) {
          const picture = getComputedStyle(node).backgroundImage;
          if (/url\("https:\/\/[^"]*\/(public|images|ssr)\/[^"]*"\)/.test(picture) && !/clan|store_item_assets|\/apps\//.test(picture)) node.style.setProperty('background-image', 'none', 'important');
          node.dataset.paneSeen = '1';
        }
        next.push(...node.children);
      }
      level = next;
    }
  }

  // ---------- Discounts ----------
  // -25% is a small green pill everywhere, whichever part of Steam wrote it

  const seen = new WeakSet();
  function discounts(within = document.body) {
    const walk = document.createTreeWalker(within, NodeFilter.SHOW_TEXT);
    for (let text; (text = walk.nextNode());) {
      if (text.length > 6 || seen.has(text)) continue;
      seen.add(text);
      const node = text.parentElement;
      // some parts of Steam write it in pieces: "-", "25", "%". With two side by side, the first is the old one, crossed out, and stays plain
      if (!node.childElementCount && /^-\d{1,3}%$/.test(node.textContent.trim()) && !node.closest('.discount_pct, .pane-cut, [data-pane="cut"]')
        && !/^-\d{1,3}%$/.test(node.nextElementSibling?.textContent.trim() ?? '')) node.dataset.pane = 'cut';
    }
  }

  // ---------- Artwork ----------

  const view = () => window.SteamClient?.BrowserView;
  const remember = { get: () => { try { return JSON.parse(localStorage.getItem('pane-art')); } catch { return null; } }, set: (value) => { try { localStorage.setItem('pane-art', JSON.stringify(value)); } catch { /* no room */ } } };
  function paint(art) {
    if (/^data:image\/png;base64,[\w+/=]+$/.test(art?.tiny ?? '')) {
      root.style.setProperty('--pane-window', `url("${art.tiny}")`);
      root.style.setProperty('--pane-ratio', art.ratio > 0 ? art.ratio : .323);
    }
    if (/^rgb\([\d, ]+\)$/.test(art?.solid ?? '')) root.style.setProperty('--pane-solid', art.solid);
    if (Array.isArray(art?.at) && art.at.length === 4 && art.at.every(Number.isFinite)) { // where this page sits in Steam's window
      art.at.forEach((n, i) => root.style.setProperty(`--pane-${'xywh'[i]}`, `${n / devicePixelRatio}px`));
    }
    if (art?.tiny) dyeStrip(art);
    centre();
  }
  // The page is centred on Steam's window, like the tabs above it, not on what's left beside the friends list. In a narrow
  // window there's no room to spare for that, so it moves over less, or not at all.
  function centre() {
    const px = (name) => parseFloat(root.style.getPropertyValue(name)), x = px('--pane-x'), w = px('--pane-w');
    let over = 0;
    if (w > 0 && innerWidth <= w - x + 2 && innerWidth > w * .5) over = Math.max(0, Math.min(w / 2 - x - root.clientWidth / 2, (root.clientWidth - 1280) / 2));
    if (/^\/replay\b/.test(location.pathname)) { // its pictures fill the whole width. The menu and what you read still line up with the tabs
      root.style.setProperty('--pane-show', `${Math.round(Math.min(over, Math.max(0, (root.clientWidth - 1920) / 2)))}px`);
      root.style.setProperty('--pane-show-menu', `${Math.round(over)}px`);
      over = 0;
    }
    over = Math.round(over * devicePixelRatio) / devicePixelRatio; // whole dots on the screen, so edges stay sharp
    if (over === (window.__paneOver ?? 0)) return;
    window.__paneOver = over; // the other scripts take it off the page's width
    root.classList.toggle('pane-centred', over > 0);
    root.style.setProperty('--pane-over', `${over}px`);
  }

  // Chrome shows a plain colour, never a picture, in the strip a page's scroll bar runs in. This is the picture's own colour just there.
  function dyeStrip({ tiny, ratio, at }) {
    const image = new Image();
    image.onload = () => {
      const [x, y, w, h] = Array.isArray(at) ? at.map((n) => n / devicePixelRatio) : [0, 80, innerWidth, innerHeight];
      const wide = (w + 200) * 2.4, left = (w + 200) * -.7 - 100, top = (h + 200) * .5 - 100 - (w + 200) * 1.2 * ratio; // as in css/pages.css
      const pen = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d');
      pen.drawImage(image, 0, 0);
      const within = (n, most) => Math.max(0, Math.min(most - 1, Math.round(n)));
      const column = within((x + innerWidth - left) / wide * image.width, image.width);
      const from = within((y - top) / (wide * ratio) * image.height, image.height), to = within((y + innerHeight - top) / (wide * ratio) * image.height, image.height);
      const { data } = pen.getImageData(column, from, 1, to - from + 1), sum = [0, 0, 0];
      for (let i = 0; i < data.length; i++) if (i % 4 < 3) sum[i % 4] += data[i];
      root.style.setProperty('--pane-strip', `rgb(${sum.map((n) => Math.round(n * 4 / data.length)).join(', ')})`);
    };
    image.src = tiny;
  }
  function askForArt() {
    paint(remember.get()); // what it was last time, until the window answers
    const hear = (name, data) => {
      if (name !== 'Pane.Art') return;
      try { const art = JSON.parse(data); remember.set(art); paint(art); } catch { /* not ours */ }
    };
    try {
      if (view()?.RegisterForMessageFromParent) {
        const listeners = window.g_BrowserViewMessageListeners; // Steam's pages share one list
        if (listeners) listeners.add(hear);
        else {
          const all = (window.g_BrowserViewMessageListeners = new Set([hear]));
          view().RegisterForMessageFromParent((...message) => { for (const one of all) { try { one(...message); } catch (error) { console.error(error); } } });
        }
        const hello = () => view().PostMessageToParent?.('Pane.Page', JSON.stringify({ page: location.origin + location.pathname, size: [innerWidth, innerHeight].map((n) => Math.round(n * devicePixelRatio)) }));
        hello();
        // the window may not be listening yet, and a page you go back to still has the colours it had
        for (const wait of [350, 1200, 3500]) setTimeout(hello, wait);
        addEventListener('pageshow', (event) => { if (event.persisted) hello(); });
        let waiting = 0;
        addEventListener('resize', () => { centre(); clearTimeout(waiting); waiting = setTimeout(hello, 120); });
      }
    } catch { /* not inside Steam */ }
  }

  // Bright artwork is turned down so text stays readable, and what turning it down takes out of its colours is put back
  function addCurves() {
    const curve = (id, values) => `<filter id="${id}" color-interpolation-filters="sRGB"><feComponentTransfer>${['R', 'G', 'B'].map((c) => `<feFunc${c} type="table" tableValues="${values}"/>`).join('')}</feComponentTransfer><feColorMatrix values="1.551 -.501 -.05 0 0 -.149 1.2 -.05 0 0 -.149 -.501 1.65 0 0 0 0 0 1 0"/></filter>`;
    document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" aria-hidden="true" style="position:absolute">${curve('pane-tone', '.04 .09 .14 .19 .24')}${curve('pane-row-tone', '.05 .13 .21 .29 .37')}</svg>`);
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

  // ---------- Start ----------

  root.classList.add('pane-glass');
  root.classList.toggle('pane-framed', framed);
  if (!framed) {
    askForArt(); addCurves();
    const tell = (on) => { try { view()?.PostMessageToParent?.('Pane.Page', JSON.stringify({ page: location.origin + location.pathname, sound: on })); } catch { /* not inside Steam */ } };
    hearVideos(document, tell);
    addEventListener('pagehide', () => tell(false));
  }
  if (!framed) { const settled = () => centre(); addEventListener('load', settled, { once: true }); document.addEventListener('DOMContentLoaded', settled, { once: true }); } // the scroll bar's there by now
  const ready = takeSheets();
  Promise.race([ready, new Promise((resolve) => { setTimeout(resolve, 1800); })]).finally(show);
  let queued = false, tidy = 0;
  // only what's new is looked at. Now and then, when nothing else is going on, the whole page is, for whatever was hidden before
  const fresh = new Set();
  let whole = 0;
  const everything = () => { whole = 0; if (document.hidden) return; if (!framed) wallpapers(); discounts(); glass.soften(document); };
  const later = () => { whole ||= setTimeout(() => (window.requestIdleCallback ?? setTimeout)(everything, { timeout: 2500 }), 2500); };
  const keepUp = () => {
    const parts = [...fresh].filter((node) => node.isConnected); fresh.clear();
    if (parts.length > 60) { everything(); return; }
    for (const part of parts) if (!parts.some((other) => other !== part && other.contains(part))) { discounts(part); glass.soften(document, undefined, part); }
    later();
  };
  ready.finally(everything);
  addEventListener('click', () => setTimeout(everything, 260), { passive: true });
  new MutationObserver((changes) => {
    let styled = false;
    for (const { addedNodes } of changes) for (const node of addedNodes) {
      if (node.nodeType !== 1) continue;
      if (/^(LINK|STYLE)$/.test(node.tagName) || node.querySelector?.('link')) styled = true;
      if (!/^(LINK|STYLE|SCRIPT|SOURCE|TRACK|META)$/.test(node.tagName) && root.contains(node) && !node.closest('svg, .pane-lift')) fresh.add(node);
    }
    if (fresh.size) tidy ||= setTimeout(() => { tidy = 0; keepUp(); }, 250);
    if (queued || !styled) return;
    queued = true;
    queueMicrotask(() => { queued = false; takeSheets(); });
  }).observe(root, { childList: true, subtree: true });
})();
