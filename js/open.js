// Pane — moving between Steam's web pages. A game you click opens out of its picture, whole: the finished page grows from it in one go.
// Back and forward slide the page over, and the next game in your queue slides up from the right. Any other link is a quick dissolve instead of a flash.
// It's all done by the graphics card on two still pictures of the pages, so a busy page can't make it stutter. The click itself is left alone.
(() => {
  if (!/^(store|help)\.steampowered\.com$|^steamcommunity\.com$/.test(location.hostname) || window !== top || window.__paneOpen) return;
  window.__paneOpen = true;
  const root = document.documentElement, KEY = 'pane-open', EASE = 'cubic-bezier(.22, .9, .24, 1)';
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const own = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  const inStore = location.hostname === 'store.steampowered.com';
  const plain = () => own(location.hostname === 'steamcommunity.com' ? '--pane-community' : '--pane-shop') === 'off';
  const calm = () => plain() || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const off = () => own('--pane-games-open') === 'off' || calm();
  const appIn = (address) => attempt(() => { const url = new URL(address, location.href); return url.hostname === 'store.steampowered.com' ? Number(url.pathname.match(/^\/app\/(\d+)/)?.[1]) || 0 : 0; }, 0);
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));

  // ---------- Getting ready while you're still pointing at it ----------

  const STORE = 'https://shared.fastly.steamstatic.com/store_item_assets/', asked = new Set();
  async function prepare(id) { // the artwork is on its way before you click, and js/web.js finds its address here
    if (!id || asked.has(id)) return;
    asked.add(id);
    Object.assign(new Image(), { crossOrigin: 'anonymous' }).src = `${STORE}steam/apps/${id}/logo.png?look`; // the same address js/web.js uses
    attempt(() => window.SteamClient.BrowserView.PostMessageToParent('Pane.Page', JSON.stringify({ page: location.origin + location.pathname, appid: id }))); // Steam's window looks up its logo, and js/web.js fetches it
    const query = { ids: [{ appid: id }], context: { language: 'english', country_code: 'US' }, data_request: { include_assets: true } };
    const answer = await fetch(`https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(query))}`, { credentials: 'omit' }).then((r) => r.json()).catch(() => null);
    const assets = answer?.response?.store_items?.[0]?.assets;
    if (!assets?.asset_url_format) return;
    const at = (name) => assets[name] && STORE + assets.asset_url_format.replace('${FILENAME}', assets[name]);
    const big = at('library_hero_2x') ?? at('library_hero');
    if (!big) return;
    attempt(() => sessionStorage.setItem(`pane-hero-${id}`, JSON.stringify([big, at('library_hero') ?? big])));
    new Image().src = big;
  }
  const linkAt = (event) => { const link = event.target.closest?.('a[href]'); return link && link.target !== '_blank' && !link.hasAttribute('download') ? link : null; };
  let near = 0, last = null;
  if (inStore) {
    addEventListener('pointerover', (event) => {
      const link = linkAt(event);
      if (link === last) return;
      last = link; clearTimeout(near);
      const id = link ? appIn(link.href) : 0;
      if (id && id !== appIn(location.href)) near = setTimeout(() => { if (!off()) prepare(id); }, 110);
    }, { passive: true });
    addEventListener('pointerdown', (event) => { // the page itself starts loading as the button goes down
      const link = !event.button && linkAt(event), id = link ? appIn(link.href) : 0;
      if (!id || id === appIn(location.href) || !HTMLScriptElement.supports?.('speculationrules')) return;
      prepare(id);
      const rules = Object.assign(document.createElement('script'), { type: 'speculationrules', textContent: JSON.stringify({ prefetch: [{ source: 'list', urls: [link.href], eagerness: 'immediate' }] }) });
      attempt(() => document.head.append(rules));
      setTimeout(() => rules.remove(), 6000);
    }, { passive: true, capture: true });
  }

  // ---------- The click ----------

  let going = null;
  function pictureIn(link) {
    const around = link.closest('[data-ds-appid], .tab_item, .search_result_row, .recommendation, .store_capsule') ?? link;
    for (const place of [link, around]) {
      let best = null, most = 1400;
      for (const node of place.querySelectorAll('img, video, [style*="background"]')) {
        const box = node.getBoundingClientRect(), seen = Math.min(box.bottom, innerHeight) - Math.max(box.top, 0);
        const source = node.currentSrc || node.src || node.poster || getComputedStyle(node).backgroundImage.match(/url\("?(.+?)"?\)/)?.[1] || '';
        if (seen < 10 || box.width * box.height <= most || (node.tagName === 'VIDEO' && !node.poster) || (source && !/steamstatic\.com|steamcdn/.test(source))) continue;
        most = box.width * box.height; best = { box, source: node.tagName === 'VIDEO' ? node.poster : source };
      }
      if (best) return best;
    }
    return { box: link.getBoundingClientRect(), source: '' };
  }
  function lift(link, id) { // the picture lifts off the page while the next one loads
    clear();
    const { box, source } = pictureIn(link);
    if (!box.width) return;
    const sheet = Object.assign(document.createElement('div'), { className: 'pane-lift' }), shade = document.createElement('i');
    sheet.setAttribute('aria-hidden', 'true');
    sheet.append(shade);
    shade.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease', fill: 'forwards' });
    if (source) {
      const card = document.createElement('b');
      Object.assign(card.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, backgroundImage: `url("${source}")` });
      card.append(document.createElement('s'));
      sheet.append(card);
      card.animate([{ transform: 'none' }, { transform: 'scale(1.045)' }], { duration: 420, easing: 'cubic-bezier(.3, 1.5, .5, 1)', fill: 'forwards' });
    }
    root.append(sheet);
    attempt(() => sessionStorage.setItem(KEY, JSON.stringify({ id, at: Date.now(), box: [box.left, box.top, box.width, box.height] })));
    going = { sheet, late: setTimeout(clear, 9000) }; // the page never came
  }
  function clear() { if (!going) return; clearTimeout(going.late); going.sheet.remove(); going = null; }
  addEventListener('click', (event) => {
    if (!inStore || event.defaultPrevented || event.button || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
    const link = linkAt(event), id = link ? appIn(link.href) : 0;
    if (!id || id === appIn(location.href) || event.target.closest('button, input, select, [role="button"]')) return;
    if (!off()) attempt(() => lift(link, id));
  });
  // Your discovery queue: its arrow sends a form, not a link. The button nods along until the next game is here
  const QUEUE = 'pane-queue';
  addEventListener('click', (event) => {
    const next = !event.button && event.target.closest?.('.btn_next_in_queue');
    if (!next || calm() || own('--pane-slide') === 'off') return;
    attempt(() => sessionStorage.setItem(QUEUE, String(Date.now())));
    next.getAnimations().forEach((one) => one.cancel());
    const nod = next.animate([{ translate: '0 0' }, { translate: '9px 0', easing: 'ease-in-out' }, { translate: '0 0' }], { duration: 620, iterations: 14, easing: 'cubic-bezier(.3, 1.4, .5, 1)' });
    addEventListener('pageshow', () => nod.cancel(), { once: true });
  }, true);
  function queued() {
    const at = Number(attempt(() => sessionStorage.getItem(QUEUE), 0));
    attempt(() => sessionStorage.removeItem(QUEUE));
    return at && Date.now() - at < 12000 && window.navigation?.activation?.navigationType !== 'traverse' && !calm();
  }
  addEventListener('pagehide', () => { if (going) clearTimeout(going.late); });
  addEventListener('pageshow', (event) => { if (event.persisted) clear(); }); // you came back to it

  // ---------- The page it opens ----------
  // css/pages.css keeps the last page in view, still, until this says the new one is ready

  const NEW = '::view-transition-new(root)', OLD = '::view-transition-old(root)', CARD = '::view-transition-old(pane-card)';
  const held = () => document.getAnimations().filter((one) => one.effect?.pseudoElement?.startsWith('::view-transition'));
  const move = (part, frames, options) => attempt(() => root.animate(frames, { fill: 'both', easing: EASE, ...options, pseudoElement: part }));
  function opened() {
    const note = attempt(() => JSON.parse(sessionStorage.getItem(KEY)));
    attempt(() => sessionStorage.removeItem(KEY));
    return note && Date.now() - note.at < 9000 && note.id === appIn(location.href) && !off() ? note : null;
  }
  function travelled() { // 1 forward, -1 back
    const { navigationType, entry, from } = window.navigation?.activation ?? {};
    return navigationType === 'traverse' && from && own('--pane-slide') !== 'off' && !calm() ? Math.sign(entry.index - from.index) : 0;
  }
  let revealing = false;
  async function reveal(quick) {
    if (revealing) return;
    revealing = true;
    let holding = held();
    for (let i = 0; i < 24 && !holding.length; i++) { await wait(16); holding = held(); } // the pictures of the last page aren't up yet, or there are none
    const note = opened(), way = travelled(), line = queued();
    if (!holding.length) { revealing = false; return; }
    const began = performance.now(), game = !!appIn(location.href);
    while (!quick && performance.now() - began < 2200) { // dressed, and with its artwork up: then it can go in one go
      if (root.classList.contains('pane-on') && document.readyState !== 'loading' && (!game || own('--pane-art') || !root.classList.contains('pane-app')) && performance.now() - began > 30) break;
      await wait(16);
    }
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    let last = null;
    if (note) {
      const [x, y, w, h] = note.box, size = Math.max(w / innerWidth, h / innerHeight), time = 640;
      const start = `translate3d(${x + w / 2 - innerWidth / 2}px, ${y + h / 2 - innerHeight / 2}px, 0) scale(${size.toFixed(4)})`;
      last = move(NEW, [{ transform: start }, { transform: 'none' }], { duration: time });
      move(NEW, [{ opacity: 0 }, { opacity: 1 }], { duration: time * .34, easing: 'ease-out' });
      move(NEW, [{ clipPath: 'inset(0 round 90px)' }, { clipPath: 'inset(0 round 0px)' }], { duration: time });
      move(CARD, [{ transform: 'none', opacity: 1 }, { transform: `scale(${Math.min(5, .8 / size).toFixed(3)})`, opacity: 0 }], { duration: time * .5 });
      move(OLD, [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.05)', opacity: 0 }], { duration: time });
    } else if (line) { // both pages step back a little, move along together, and the new one steps up to you
      const time = 780, glide = 'cubic-bezier(.62, .02, .2, 1)', back = 'scale(.9)', round = 'inset(0 round 34px)';
      last = move(NEW, [
        { transform: `translate3d(96%, 0, 0) ${back}`, clipPath: round, offset: 0 }, { transform: `translate3d(96%, 0, 0) ${back}`, clipPath: round, offset: .16, easing: glide },
        { transform: `translate3d(0, 0, 0) ${back}`, clipPath: round, offset: .8, easing: 'cubic-bezier(.3, 0, .1, 1)' }, { transform: 'translate3d(0, 0, 0) scale(1)', clipPath: 'inset(0 round 0px)', offset: 1 }], { duration: time, easing: 'linear' });
      move(OLD, [
        { transform: 'translate3d(0, 0, 0) scale(1)', clipPath: 'inset(0 round 0px)', opacity: 1, offset: 0, easing: 'ease-out' }, { transform: `translate3d(0, 0, 0) ${back}`, clipPath: round, opacity: 1, offset: .16, easing: glide },
        { transform: `translate3d(-96%, 0, 0) ${back}`, clipPath: round, opacity: 1, offset: .8 }, { transform: `translate3d(-96%, 0, 0) ${back}`, clipPath: round, opacity: 0, offset: 1 }], { duration: time, easing: 'linear' });
    } else if (way) {
      const time = 440, ease = 'cubic-bezier(.3, .7, .1, 1)';
      last = move(NEW, [{ transform: `translate3d(${way > 0 ? 100 : -26}%, 0, 0)`, opacity: way > 0 ? 1 : .2 }, { transform: 'none', opacity: 1 }], { duration: time, easing: ease });
      move(OLD, [{ transform: 'none', opacity: 1 }, { transform: `translate3d(${way > 0 ? -26 : 100}%, 0, 0)`, opacity: way > 0 ? 0 : 1 }], { duration: time, easing: ease });
      root.dataset.paneWay = way > 0 ? 'on' : 'back';
    } else {
      last = move(NEW, [{ opacity: 0 }, { opacity: 1 }], { duration: 190, easing: 'ease' });
    }
    for (const one of holding) attempt(() => one.cancel());
    await last?.finished.catch(() => {});
    for (const one of held()) attempt(() => one.cancel()); // lets go of the pictures
    delete root.dataset.paneWay;
    revealing = false;
  }
  addEventListener('pagereveal', (event) => { if (event.viewTransition) event.viewTransition.ready.catch(() => {}).then(() => reveal(performance.getEntriesByType('navigation')[0]?.type !== 'navigate' && document.readyState === 'complete')); });
  reveal();
})();
