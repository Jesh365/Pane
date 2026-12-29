// Pane — the rest of Steam's pages: news, charts, the points shop, your calendar, Steam Replay, the workshop, the market, and the pages in your
// own menu. css/places.css has the looks. This names the page, clears what would show where it starts, and helps you around the calendar.
(() => {
  const inStore = location.hostname === 'store.steampowered.com', path = location.pathname;
  if ((!inStore && location.hostname !== 'steamcommunity.com') || window !== top || window.__panePlaces) return;
  window.__panePlaces = true;
  const mine = path.match(/^\/(?:id|profiles)\/[^/]+\/(\w+)/)?.[1];
  const place = inStore ? path.match(/^\/(?:[a-z]{2}\/)?(news|points|charts|personalcalendar|replay)\b/)?.[1]
    : mine ? ({ home: 'activity', friends: 'people', groups: 'people', following: 'people', followedgames: 'people', badges: 'badges', gamecards: 'badges', inventory: 'inventory' }[mine] ?? 'mine')
      : path.match(/^\/(workshop|market)\b/)?.[1];
  if (!place) return;

  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = text; return node; };
  const words = (node) => node?.textContent.replace(/\s+/g, ' ').trim() ?? '';
  const mark = (node, name) => { if (node && node.dataset.pane !== name) node.dataset.pane = name; };
  let root = null;
  // the store's menu holds its pages down. Without it, the top of a page would be under the tabs
  const low = place === 'news' || (!inStore && place !== 'workshop');
  const name = () => { root = document.documentElement; root.classList.add('pane-place', `pane-at-${place}`, ...(low ? ['pane-low'] : [])); };
  if (document.documentElement) name();

  // Steam paints whole pages a colour of their own. Here that colour would start where the page does, partway across the window
  function clear() {
    if (place === 'replay') return; // that one is a show, and keeps its own stage
    const wide = (root.clientWidth - 2 * (window.__paneOver ?? 0)) * .93;
    let level = [...document.body.children];
    for (let depth = 0; level.length && depth < 26; depth++) {
      const next = [];
      for (const node of level) {
        if (node.matches('.pane-lift, svg, script, style') || node.closest('[data-pane="menu"]')) continue;
        const box = getComputedStyle(node);
        if (box.display === 'contents') { next.push(...node.children); continue; }
        if (node.offsetWidth < 700) continue;
        // some of it is drawn before or after a narrower box, reaching past it to the edges
        if (!('paneEnds' in node.dataset) && node.offsetHeight > 24) for (const end of ['::before', '::after']) {
          const drawn = getComputedStyle(node, end);
          if (drawn.content !== 'none' && parseFloat(drawn.width) > wide && drawn.position === 'absolute' && !drawn.backgroundImage.includes('url(')) node.dataset.paneEnds = '';
        }
        if (node.offsetWidth < wide) { next.push(...node.children); continue; }
        if (node.tagName === 'IMG') { if (node.offsetHeight > 120) mark(node, 'backdrop'); continue; }
        if (!('paneBare' in node.dataset) && node.offsetHeight > 24 && !box.backgroundImage.includes('url(')
          && (box.backgroundColor !== 'rgba(0, 0, 0, 0)' || box.backgroundImage !== 'none')) node.dataset.paneBare = '';
        next.push(...node.children);
      }
      level = next;
    }
  }

  // ---------- Charts ----------

  function charts() {
    const link = document.querySelector('a[href*="/charts/topsell"], a[href*="/charts/mostplayed"]');
    let list = link;
    while (list && list !== document.body && getComputedStyle(list).position !== 'sticky') list = list.parentElement;
    const shell = document.querySelector('.SteamChartsShell');
    if (!shell || !list || list === document.body) return;
    mark(list, 'charts-list'); mark(shell, 'charts');
    // headings Steam wrote in capitals
    for (const node of shell.querySelectorAll('h1, h2, h3, div, span, b, a')) if (!node.childElementCount && node.textContent.length > 3 && /\p{Lu}{2}/u.test(node.textContent) && !/\p{Ll}/u.test(node.textContent) && !node.closest('a[href*="/app/"] div:first-child, .recharts-wrapper')) node.toggleAttribute('data-calm', true);
    for (const one of list.querySelectorAll('a')) one.toggleAttribute('data-on', new URL(one.href).pathname.replace(/\/$/, '') === location.pathname.replace(/\/$/, ''));
    // the list keeps to the side of the charts, not of the window
    let side = list;
    while (side && getComputedStyle(side).position !== 'absolute') side = side.parentElement;
    const title = shell.querySelector('h1');
    if (!side || !title) return;
    const home = side.offsetParent?.getBoundingClientRect().left ?? 0, left = Math.max(0, Math.round(title.getBoundingClientRect().left - home - list.offsetWidth - 34));
    if (side.style.left !== `${left}px`) side.style.left = `${left}px`;
  }

  // ---------- Steam Replay ----------
  // Its pictures fill the page. What sits in the middle of them is marked, to line up with the tabs like every other page (css/places.css)

  function show() {
    const menu = document.querySelector('[data-pane="menu"]'), wide = root.clientWidth;
    const look = (node, depth) => {
      for (const one of node.children) {
        if (one === menu || one.dataset?.pane || /^(SCRIPT|STYLE|svg|FOOTER)$/.test(one.tagName) || one.contains(menu)) { if (menu && one !== menu && one.contains?.(menu)) look(one, depth); continue; }
        const box = getComputedStyle(one);
        if (box.display === 'contents') { look(one, depth); continue; }
        if (!one.offsetHeight || /absolute|fixed|sticky/.test(box.position)) continue;
        const { left, width } = one.getBoundingClientRect(), middle = width < wide - 60 && width > 60 && Math.abs(left + width / 2 - wide / 2) < 4;
        const says = [...one.childNodes].some((child) => child.nodeType === 3 && child.data.trim());
        if (middle || (says && width >= wide - 60)) mark(one, 'show');
        else if (depth < 16) look(one, depth + 1);
      }
    };
    look(document.body, 0);
  }

  // ---------- The market ----------

  const market = () => {
    dots();
    for (const node of document.querySelectorAll('[class*="-"]')) { // its cards: rounded, across the middle of the page
      if (node.dataset.pane || node.offsetWidth < 760 || node.offsetHeight < 50 || node.offsetHeight > 700) continue;
      const box = getComputedStyle(node);
      if (parseFloat(box.borderRadius) >= 8 && box.backgroundColor !== 'rgba(0, 0, 0, 0)') mark(node, 'card');
    }
  };
  const dots = () => { for (const node of document.querySelectorAll('div:empty')) if (node.offsetWidth && getComputedStyle(node).position === 'absolute' && ((node.offsetWidth < 18 && node.offsetHeight < 18) || (node.offsetWidth > 500 && getComputedStyle(node).backgroundImage.startsWith('radial')))) node.dataset.pane = 'dot'; }; // its confetti, and the green glow behind its name

  // ---------- Your calendar ----------
  // What's coming first, then what's new. A row of months to jump to, and a box to find a game in it

  const GAME = '.CapsuleImageCtn, a[href*="/app/"]'; // the pictures are there a moment before their links
  const games = (node) => node.querySelectorAll('.CapsuleImageCtn').length || node.querySelectorAll('a[href*="/app/"]').length;
  let bar = null, stops = [], finder = null, found = null;
  const DAY = /^(?:\d{1,2}\.?\s+(?:de\s+)?(\p{L}+)|(\p{L}+)\s+\d{1,2})$/u;
  function calendar() {
    const heads = [...document.querySelectorAll('div, h1, h2, h3')].filter((node) => !node.childElementCount && node.textContent.length > 2 && node.textContent.length < 60
      && node.parentElement.firstElementChild === node && node.parentElement.childElementCount > 1 && node.parentElement.offsetWidth > 600 && parseFloat(getComputedStyle(node).fontSize) >= 18
      && node.parentElement.querySelector(GAME));
    if (!heads.length) return;
    const body = heads[0].parentElement.parentElement, sections = heads.filter((node) => node.parentElement.parentElement === body).map((node) => ({ head: node, box: node.parentElement }));
    mark(body, 'cal');
    for (const part of body.children) if (part.querySelector('input') && !part.querySelector(GAME)) mark(part, 'cal-options');
    const top = [...body.children].find((part) => !part.dataset.pane && part !== bar && !sections.some((s) => s.box === part) && part.offsetHeight && !part.querySelector(GAME));
    mark(top, 'cal-title');
    const next = [];
    for (const section of sections) {
      mark(section.box, 'cal-part');
      const weeks = [...section.box.children].filter((row) => row.childElementCount > 3 && [...row.children].every((cell) => DAY.test(words(cell.firstElementChild))));
      if (weeks.length) { section.weeks = weeks; next.unshift(section); } else next.push(section);
    }
    // the newest first: this week, then the month
    const old = next.filter((s) => !s.weeks).sort((a, b) => games(a.box) - games(b.box)), order = [...next.filter((s) => s.weeks), ...old];
    stops = [];
    order.forEach((section, i) => {
      section.box.style.order = String(i + 4);
      if (!section.weeks) { stops.push({ to: section.box, name: words(section.head).replace(/^Released in the (.)/, (_, first) => first.toUpperCase()), count: games(section.box) }); return; }
      const months = new Map();
      for (const week of section.weeks) {
        mark(week, 'cal-week');
        week.toggleAttribute('data-empty', !week.querySelector(GAME));
        for (const cell of week.children) {
          const month = words(cell.firstElementChild).match(DAY).slice(1).find(Boolean), many = games(cell);
          mark(cell, 'cal-day'); cell.toggleAttribute('data-empty', !many);
          if (!many) cell.title = 'Nothing out this day'; else if (cell.title) cell.removeAttribute('title');
          cell.toggleAttribute('data-today', cell.className !== week.children[cell === week.firstElementChild ? 1 : 0].className && /^rgb\(/.test(getComputedStyle(cell.firstElementChild).backgroundColor));
          const now = months.get(month) ?? { to: week, name: month, count: 0 };
          // a month starts at its first week that isn't mostly the month before
          if (cell === week.firstElementChild && !now.settled) { now.to = week; now.settled = true; }
          now.count += many; months.set(month, now);
        }
      }
      stops.push(...[...months.values()].filter((month) => month.count));
    });
    // Steam sends the page drawn, then brings it to life. Anything added in between would stop it: your filters wouldn't be read, or work
    if (!Object.keys(heads[0]).some((key) => key.startsWith('__reactFiber'))) { setTimeout(keepUp, 120); return; }
    drawBar(body);
  }
  function drawBar(body) {
    const state = JSON.stringify(stops.map((s) => [s.name, s.count]));
    if (!bar) {
      bar = el('nav', 'pane-cal'); bar.setAttribute('aria-label', 'Calendar');
      finder = el('input', 'pane-cal-find'); finder.type = 'search'; finder.placeholder = 'Find a game'; finder.setAttribute('aria-label', 'Find a game in your calendar'); finder.dataset.panePlain = '';
      found = el('span', 'pane-cal-found');
      finder.addEventListener('input', find);
      finder.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') { finder.value = ''; find(); }
        if (event.key === 'Enter') { const hits = [...document.querySelectorAll('[data-pane-hit]')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top); (hits.find((one) => one.getBoundingClientRect().top > innerHeight * .75) ?? hits[0])?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      });
      addEventListener('scroll', () => { if (!following) following = requestAnimationFrame(follow); }, { passive: true });
    }
    if (bar.parentElement !== body) body.append(bar); // at the end, where Steam's own page won't trip over it. css puts it at the top
    if (bar.dataset.state !== state) {
      bar.dataset.state = state;
      const row = el('div', 'pane-cal-stops');
      for (const stop of stops) {
        const button = el('button', '', stop.name); button.type = 'button';
        button.append(el('i', '', String(stop.count)));
        button.addEventListener('click', () => { const to = stops.find((one) => one.name === stop.name)?.to; if (to) scrollTo({ top: to.getBoundingClientRect().top + scrollY - 172, behavior: 'smooth' }); });
        row.append(button);
      }
      const typed = document.activeElement === finder;
      bar.replaceChildren(row, found, finder);
      if (typed) finder.focus({ preventScroll: true });
    }
    find(); follow();
  }
  let following = 0;
  function follow() {
    following = 0;
    let now = stops[0]?.name;
    for (const stop of [...stops].sort((a, b) => a.to.getBoundingClientRect().top - b.to.getBoundingClientRect().top)) if (stop.to.getBoundingClientRect().top < 260) now = stop.name;
    if (scrollY > 200 && innerHeight + scrollY > root.scrollHeight - 40) now = stops.at(-1)?.name;
    for (const button of bar?.querySelectorAll('button') ?? []) button.toggleAttribute('data-on', button.firstChild.data === now);
  }
  function find() {
    const plain = (text) => text.normalize('NFKD').replace(/[^\p{L}\p{N} ]/gu, '').toLowerCase(), word = plain(finder.value.trim());
    root.toggleAttribute('data-pane-finding', !!word);
    let hits = 0;
    for (const link of document.querySelectorAll('[data-pane="cal-part"] a[href*="/app/"]')) {
      const hit = !!word && plain(link.querySelector('img')?.alt || decodeURIComponent(link.pathname.split('/')[3] ?? '').replaceAll('_', ' ')).includes(word);
      link.toggleAttribute('data-pane-hit', hit); hits += hit;
    }
    const says = !word ? '' : hits ? `${hits} ${hits === 1 ? 'game' : 'games'}` : 'Not in your calendar';
    if (found.textContent !== says) found.textContent = says;
  }

  // ---------- Start ----------

  const work = { charts, market, personalcalendar: calendar, replay: show }[place];
  const safely = (job) => { try { job?.(); } catch (error) { console.error('[Pane]', error); } };
  let waiting = 0;
  const keepUp = () => { waiting = 0; if (document.hidden) return; name(); safely(clear); safely(work); };
  const soon = () => { waiting ||= setTimeout(keepUp, performance.now() < 5000 ? 30 : 160); }; // quick while the page arrives, so you don't see it change
  function start() {
    if (!root) name();
    keepUp();
    new MutationObserver((changes) => { if (changes.some(({ target }) => !bar?.contains(target))) soon(); }).observe(root, { childList: true, subtree: true }); // some of these pages replace their whole body once they've loaded
    for (const wait of [600, 1800, 4000]) setTimeout(keepUp, wait);
    addEventListener('resize', () => soon());
    document.addEventListener('visibilitychange', () => soon());
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
