// Pane — looks after the theme itself. Runs in Steam's hidden page, once.
//   Evening: the colours get a little warmer and dimmer at night.
//   Performance: on a slower PC the blur and the moving artwork step back.
//   Steam updates: if Steam has renamed its parts, js/mend.js finds them again. If it can't, that style sheet steps aside, so you
//   get Steam's own look there and never half of ours.
(() => {
  window.__paneCare?.stop();
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const setting = (name, fallback) => attempt(() => window.__paneSettings.get(name, fallback), fallback);
  const popups = () => attempt(() => [...window.g_PopupManager.GetPopups()], []);
  const docs = () => popups().map((popup) => attempt(() => popup.window.document)).filter(Boolean);
  const main = () => attempt(() => popups().find((popup) => /^SP Desktop_/.test(popup.m_strName)).window);

  // ---------- Evening ----------

  // from nothing at half past seven to all of it at ten, and away again between six and half past seven in the morning
  function dusk(time = new Date()) {
    const hour = time.getHours() + time.getMinutes() / 60;
    if (hour >= 19.5) return Math.min(1, (hour - 19.5) / 2.5);
    if (hour < 6) return 1;
    return hour < 7.5 ? (7.5 - hour) / 1.5 : 0;
  }
  const evening = () => (setting('Evening colours', 'yes') === 'no' ? 0 : Math.round(dusk() * 20) / 20);

  // ---------- Performance ----------

  const KEEP = 'pane-slow', WEEK = 7 * 86400000;
  let slow = Date.now() - Number(attempt(() => localStorage.getItem(KEEP), 0)) < WEEK, misses = 0;
  const light = () => { const choice = setting('Performance', 'Automatic'); return choice === 'Light' || (choice === 'Automatic' && slow); };
  // how long the window takes to draw, for a second or so, while you're using it. Three bad ones in a row settle it for a week
  function measure() {
    const view = main();
    if (!view || slow || setting('Performance', 'Automatic') !== 'Automatic' || view.document.hidden || !view.document.hasFocus() || attempt(() => window.SteamUIStore.RunningApps.length, 0)) return;
    const gaps = [];
    let last = 0;
    const tick = (now) => {
      if (last) gaps.push(now - last);
      last = now;
      if (gaps.length < 70 && !view.document.hidden) { view.requestAnimationFrame(tick); return; }
      if (gaps.length < 70) return;
      gaps.sort((a, b) => a - b);
      misses = gaps[35] > 45 ? misses + 1 : 0; // fewer than 22 pictures a second
      if (misses < 3) return;
      slow = true;
      attempt(() => localStorage.setItem(KEEP, String(Date.now())));
      tellAll();
    };
    view.requestAnimationFrame(tick);
  }

  // ---------- Telling every window ----------

  let said = '';
  function tell(doc) {
    const { dataset, style } = doc.documentElement, warm = evening();
    if (warm) { dataset.paneEvening = ''; style.setProperty('--pane-evening', warm); } else { delete dataset.paneEvening; style.removeProperty('--pane-evening'); }
    if (light()) dataset.paneLight = ''; else delete dataset.paneLight;
  }
  function tellAll() {
    const now = `${evening()} ${light()} ${setting('Sale countdown', 'yes')}`;
    docs().forEach((doc) => attempt(() => tell(doc)));
    if (now === said) return;
    said = now;
    attempt(() => main().dispatchEvent(new Event('pane-art'))); // js/pane.js passes it on to Steam's web pages
  }

  // ---------- After a Steam update ----------
  // js/parts.js lists the names each sheet needs, as they were when this version was made

  const gone = new Set();
  let looking = 0;
  function check(steamCss) { // js/everywhere.js has read Steam's own sheets. More of them can still be on their way
    clearTimeout(looking);
    const all = window.__paneParts?.main, has = all && new Set(steamCss.match(/\.-?[_a-zA-Z][\w-]*/g)); // everything renamed? Then there's nothing to wait for
    looking = setTimeout(() => compare(steamCss).catch(() => {}), steamCss.length > 900000 && all?.filter((name) => !has.has(`.${name}`)).length > all?.length * .8 ? 1500 : 8000);
  }
  async function compare(steamCss) {
    const parts = window.__paneParts;
    if (!parts || steamCss.length < 900000) return;
    const has = new Set(steamCss.match(/\.-?[_a-zA-Z][\w-]*/g)), before = gone.size, mend = window.__paneMend, is = (name) => has.has(`.${name}`) || has.has(`.${mend?.name(name)}`);
    const lostNow = Object.values(parts).flat().filter((name) => !is(name));
    const badly = parts.main.filter((name) => !is(name)).length > parts.main.length * .35;
    if ((lostNow.length || Object.keys(mend?.names ?? {}).length) && await mend?.repair(steamCss, lostNow)) {
      if (badly && mend.again()) return; // Steam's window opens again, with everything in its place
    }
    for (const [sheet, names] of Object.entries(parts)) {
      const lost = names.filter((name) => !is(name)).length / names.length;
      if (lost > .35) gone.add(sheet); else gone.delete(sheet); // a part of Steam you haven't opened yet comes back when you do
    }
    if (gone.size || before) stepAside();
  }
  const NAMES = { main: 'the main window', more: 'the main window', windows: "Steam's other windows", friends: 'chats', overlay: 'the in-game overlay', everywhere: 'menus', toasts: 'pop-ups' };
  function stepAside() {
    for (const doc of docs()) for (const link of doc.querySelectorAll('link[rel="stylesheet"][href*="/themes/"]')) {
      const sheet = link.href.match(/\/css\/(\w+)\.css/)?.[1];
      if (window.__paneParts[sheet] && link.disabled !== gone.has(sheet)) link.disabled = gone.has(sheet);
    }
    if (gone.has('main')) attempt(() => { const view = main(); for (const one of ['__paneLiving', '__paneMore', '__paneLaunch', '__paneSetup', '__pane']) attempt(() => view[one]?.stop()); });
    if (['main', 'windows', 'everywhere'].some((sheet) => gone.has(sheet))) note();
  }
  function note() { // once for each version of Steam
    const view = main(), what = [...new Set([...gone].map((sheet) => NAMES[sheet] ?? sheet))].join(', '), key = `pane-changed-${what}-${attempt(() => window.__paneSettings.version, '')}`;
    if (!view || attempt(() => localStorage.getItem(key))) return;
    const doc = view.document, card = doc.createElement('div'), close = doc.createElement('button');
    card.style.cssText = 'position:fixed;right:24px;bottom:56px;z-index:99999;max-width:330px;padding:16px 18px;border-radius:18px;background:#1b1a1f;color:#f6f6fb;font:13px/19px "Motiva Sans",Arial,sans-serif;box-shadow:0 14px 44px rgba(0,0,0,.5),inset 0 0 0 1px rgba(255,255,255,.14)';
    card.textContent = `Steam has changed since this version of Pane was made. Until Pane is updated, Steam's own look is showing in: ${what}.`;
    close.textContent = 'Got it';
    close.style.cssText = 'display:block;margin-top:12px;padding:7px 16px;border:0;border-radius:99px;background:#f6f6fb;color:#17161f;font:600 13px "Motiva Sans",Arial,sans-serif;cursor:pointer';
    close.onclick = () => { attempt(() => localStorage.setItem(key, '1')); card.remove(); };
    card.append(close);
    doc.body.append(card);
  }

  // ---------- Start ----------

  tellAll();
  const created = attempt(() => window.g_PopupManager.AddPopupCreatedCallback((popup) => attempt(() => { tell(popup.window.document); if (gone.size) setTimeout(stepAside, 0); })));
  const timers = [setInterval(tellAll, 60000), setInterval(measure, 20000)];
  const changed = (event) => { if (event.detail?.changed?.includes('Performance')) { slow = false; misses = 0; attempt(() => localStorage.removeItem(KEEP)); } tellAll(); };
  window.addEventListener('pane-settings', changed);

  window.__paneCare = {
    evening, light, dusk, check, gone, tellAll,
    web: () => ({ evening: evening(), light: light() ? 1 : 0, sale: setting('Sale countdown', 'yes') === 'no' ? 0 : 1 }),
    stop() { timers.forEach(clearInterval); window.removeEventListener('pane-settings', changed); attempt(() => (created?.Unregister ?? created?.unregister)?.call(created)); },
  };
})();
