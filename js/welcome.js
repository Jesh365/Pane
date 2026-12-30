// Pane — the big window's part in the welcome (js/opening.js draws it): keeping covered until then, and sliding into place as the view opens out.
// It can also play the welcome inside the window, for the button in the theme's settings, and where a clear window can't be made.
(() => {
  if (window.localStorage?.getItem('pane-mend') && import.meta.url.startsWith('http')) { const { url } = import.meta; import(new URL('mended.js', url).href).then((mended) => mended.run(url)); return; } // js/mend.js
  const steam = window.opener ?? window;
  const root = document.documentElement;
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const option = (name) => attempt(() => steam.PLUGIN_LIST.core.conditionals.Pane[name]);
  const still = () => option('Animations') === 'no' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lift = () => { root.dataset.paneHello = ''; }; // takes the plain dark sheet in css/main.css away
  const opening = () => steam.__paneOpening;
  const SPRING = 'cubic-bezier(.25, 1.3, .4, 1)', SMOOTH = 'cubic-bezier(.2, .8, .2, 1)';
  const libraryThere = () => attempt(() => steam.appStore.allApps.length, 0) > 0 && !!document.querySelector('.uht8-6ZJUF0- .-RwMs73Mz64-, .td8i5i5b0Hw-, .AG1LMhd36Ls-');

  let playing = null;
  async function play() {
    playing?.();
    const picture = opening().build(document, opening().hello()), { sheet } = picture;
    let over = false, skip;
    const skipped = new Promise((done) => { skip = () => done(true); });
    const key = (event) => { event.preventDefault(); event.stopPropagation(); skip(); };
    const end = () => { if (over) return; over = true; picture.stop(); window.removeEventListener('keydown', key, true); sheet.remove(); playing = null; };
    playing = end;
    window.addEventListener('keydown', key, true);
    sheet.addEventListener('pointerdown', () => skip());
    document.body.append(sheet);
    lift();
    opening().inStep(document);
    attempt(() => steam.__paneMusic.sound('hello'));
    setTimeout(() => sheet.classList.add('known'), 800);
    const last_resort = setTimeout(end, 14000);
    try {
      const shown = (async () => { await wait(2400); for (let i = 0; i < 40 && !libraryThere(); i++) await wait(150); return false; })();
      const early = await Promise.race([shown, skipped]);
      if (over) return;
      sheet.classList.add('ready');
      if (!early) await wait(400);
      const time = early ? 380 : 900;
      attempt(() => steam.__paneMusic.sound('open'));
      opening().openHole(picture, time);
      arrive(time);
      await wait(time + 40);
    } catch (error) { console.warn('[Pane]', error); }
    clearTimeout(last_resort);
    end();
  }

  // everything comes in from its own side
  function arrive(time) {
    const slide = (what, from, delay = 0) => {
      const node = document.querySelector(what);
      if (node?.offsetWidth) node.animate([{ translate: from }, { translate: '0 0' }], { duration: time * .95, delay: time * .22 + delay, easing: 'cubic-bezier(.2, .95, .25, 1)', fill: 'backwards' });
    };
    slide('.uht8-6ZJUF0-', '-90px 0');
    slide('.pane-friends', '90px 0');
    slide('.AvYYV-KXj-0-', '0 -56px', 60);
    const far = Math.hypot(innerWidth, innerHeight) / 2 + 160;
    const covers = [...document.querySelectorAll('.td8i5i5b0Hw- .gk1GWMw9Zas-')].filter((node) => { const box = node.getBoundingClientRect(); return box.width && box.top < innerHeight && box.right > 0 && box.left < innerWidth; }).slice(0, 40);
    for (const node of covers) { // the nearest to the middle first
      const box = node.getBoundingClientRect(), away = Math.hypot(box.left + box.width / 2 - innerWidth / 2, box.top + box.height / 2 - innerHeight / 2) / far;
      node.animate([{ scale: .7, translate: '0 40px', opacity: 0 }, { scale: 1, translate: '0 0', opacity: 1 }], { duration: 620, delay: time * (.12 + away * .55), easing: SPRING, fill: 'backwards' });
    }
    const title = document.querySelector('.pane-home');
    if (title) title.animate([{ opacity: 0, translate: '0 30px' }, { opacity: 1, translate: '0 0' }], { duration: 620, delay: time * .35, easing: SMOOTH, fill: 'backwards' });
  }
  // and goes back out to it, when Steam closes
  let gone = [];
  function depart(time) {
    const slide = (what, to) => { const node = document.querySelector(what); if (node?.offsetWidth) gone.push(node.animate([{ translate: '0 0' }, { translate: to }], { duration: time, easing: 'cubic-bezier(.6, 0, .9, .4)', fill: 'both' })); };
    slide('.uht8-6ZJUF0-', '-110px 0');
    slide('.pane-friends', '110px 0');
    slide('.AvYYV-KXj-0-', '0 -60px');
  }
  const back = () => { for (const one of gone.splice(0)) one.cancel(); };

  // ---------- When ----------

  if (opening()?.busy) root.dataset.paneWait = ''; else lift(); // it says when. If it never does, the sheet goes by itself

  const changed = ({ detail }) => { if (detail.changed.includes('Play the welcome now') && detail.before['Play the welcome now'] !== undefined) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); play().catch(lift); } };
  steam.addEventListener('pane-settings', changed);
  window.addEventListener('pagehide', () => { steam.removeEventListener('pane-settings', changed); playing?.(); });
  window.__paneWelcome = { play, lift, arrive, depart, back, libraryThere };
})();
