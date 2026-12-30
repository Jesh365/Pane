// Pane — artwork for Steam's smaller windows: Settings, a game's Properties, dialogs, pop-ups, and friends and group chats.
// Those windows can't see through to the main one, so each gets its own copy to blur.
// It reads what Steam already has in memory, and loads artwork from Steam. It sends nothing anywhere.
(() => {
  if (window.localStorage?.getItem('pane-mend') && import.meta.url.startsWith('http')) { const { url } = import.meta; import(new URL('mended.js', url).href).then((mended) => mended.run(url)); return; } // js/mend.js
  window.__paneWindow?.stop();

  const steam = window.opener ?? window; // Steam keeps its data in the window that opened this one
  const root = document.documentElement;
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };

  // ---------- Tone: bright art is turned down so words stay readable, and what that takes out of its colours is put back ----------

  const SVG = 'http://www.w3.org/2000/svg';
  const make = (tag, attributes, ...children) => {
    const node = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    node.append(...children);
    return node;
  };
  const curve = { type: 'table', tableValues: '.04 .09 .14 .19 .24' };
  const tone = make('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' },
    make('filter', { id: 'pane-tone', 'color-interpolation-filters': 'sRGB' },
      make('feComponentTransfer', {}, make('feFuncR', curve), make('feFuncG', curve), make('feFuncB', curve)),
      make('feColorMatrix', { values: '1.551 -.501 -.05 0 0  -.149 1.2 -.05 0 0  -.149 -.501 1.65 0 0  0 0 0 1 0' })));

  // ---------- Artwork ----------

  let wanted = '', watch = null, following = 0;

  function show(url) {
    if (!url) return;
    const full = attempt(() => new URL(url, location.href).href.replace(/"/g, '%22'));
    if (!full || full === wanted) return;
    wanted = full;
    const image = new Image();
    image.onload = () => { if (full !== wanted) return; root.style.setProperty('--pane-art', `url("${full}")`); attempt(() => steam.__paneColour.mix(full).then(({ tiny }) => { if (full === wanted) root.style.setProperty('--pane-own-soft', `url("${tiny}")`); }).catch(() => {})); };
    image.src = full;
  }

  function follow(app) {
    if (!app || app.appid === following) return;
    following = app.appid;
    attempt(() => watch?.unregister());
    // called now, and again when Steam finishes loading the game's details
    watch = attempt(() => steam.appDetailsStore.RegisterForAppData(app.appid, () => {
      if (following === app.appid) show(attempt(() => steam.appDetailsStore.GetHeroImage(app).strHeroURL));
    }));
  }

  function lastPlayed() {
    let best = null;
    for (const app of attempt(() => steam.appStore.allApps, [])) {
      if (!(app.app_type & 1) && app.app_type !== 1073741824) continue; // games, and games added from outside Steam
      if (app.rt_last_time_played && (!best || app.rt_last_time_played > best.rt_last_time_played)) best = app;
    }
    return best;
  }

  // ---------- Which window is this? ----------

  // a Properties window lists its pages as tabs, and each tab is named after an address with the game's number in it
  function gameOfProperties() {
    const tab = document.querySelector('._2udqjZxUYZ8- [role="tab"][id*="/properties"]');
    const id = Number(tab?.id.match(/\/(\d+)\/properties/)?.[1]);
    return id ? attempt(() => steam.appStore.GetAppOverviewByAppID(id)) : null;
  }

  function look() {
    if (!document.body) return;
    if (!document.getElementById('pane-tone')) document.body.append(tone);
    if (document.title.startsWith('notificationtoasts_')) {
      // a pop-up takes its colour from its own picture: the friend's, the game's, or the achievement's
      show(document.querySelector('.XA47jRZ-kl4- img')?.currentSrc);
      return;
    }
    const game = gameOfProperties();
    if (game) root.dataset.paneGame = game.appid;
    follow(game ?? (following ? null : lastPlayed()));
  }

  let queued = 0;
  const observer = new MutationObserver(() => { queued ||= requestAnimationFrame(() => { queued = 0; attempt(look); }); });
  observer.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
  document.addEventListener('load', look, true); // pictures
  attempt(look);

  window.__paneWindow = {
    stop() {
      observer.disconnect();
      cancelAnimationFrame(queued);
      document.removeEventListener('load', look, true);
      attempt(() => watch?.unregister());
      tone.remove();
      delete root.dataset.paneGame;
      root.style.removeProperty('--pane-art');
    },
  };
})();
