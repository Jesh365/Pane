// Pane — the first time you use the theme: four quick choices, each one shown behind the card as you make it.
(() => {
  if (window.localStorage?.getItem('pane-mend') && import.meta.url.startsWith('http')) { const { url } = import.meta; import(new URL('mended.js', url).href).then((mended) => mended.run(url)); return; } // js/mend.js
  window.__paneSetup?.stop();
  const steam = window.opener ?? window, KEY = 'pane-setup';
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const setting = (name, fallback) => attempt(() => steam.__paneSettings.get(name, fallback), fallback);
  const set = (name, value) => attempt(() => steam.__paneConfig.put(name, value));
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = text; return node; };
  const button = (cls, text, press) => { const node = el('button', cls, text); node.type = 'button'; node.addEventListener('click', press); return node; };

  function choices(name, options, start, cls = '') { // [[value, title, about]]
    const box = el('div', `pane-pick ${cls}`), now = () => setting(name, start);
    box.setAttribute('role', 'radiogroup');
    const draw = () => box.replaceChildren(...options.map(([value, title, about, paint]) => {
      const one = button(value === now() ? 'on' : '', '', () => { set(name, value); setTimeout(draw, 30); });
      one.setAttribute('role', 'radio'); one.setAttribute('aria-checked', value === now());
      if (paint) { const dot = el('i'); dot.style.background = paint; one.append(dot); }
      const text = el('span'); text.append(el('b', '', title)); if (about) text.append(el('small', '', about));
      one.append(text);
      return one;
    }));
    draw();
    return box;
  }
  function flip(name, title, about, start = 'yes') {
    const row = button('pane-flip', '', () => { set(name, setting(name, start) === 'yes' ? 'no' : 'yes'); setTimeout(draw, 30); }), text = el('span');
    const draw = () => { const on = setting(name, start) === 'yes'; row.classList.toggle('on', on); row.setAttribute('aria-checked', on); };
    row.setAttribute('role', 'switch');
    text.append(el('b', '', title), el('small', '', about));
    row.append(text, el('i'));
    draw();
    return row;
  }
  const paintOf = (name) => {
    if (name === 'From your games') return 'linear-gradient(120deg, #27506e, #5a3a72 45%, #8a4a3c 80%)';
    const one = attempt(() => steam.__paneColour.THEMES[name]);
    return one?.dye ? `linear-gradient(130deg, rgb(${one.dye.map((n) => Math.min(255, n * 2.1)).join(' ')}), rgb(${one.dye.map((n) => Math.round(n * .8)).join(' ')}))` : '';
  };
  const STEPS = [
    ['Welcome to Pane', 'Steam takes its colours from the game you\'re playing. Or pick one that always stays.', () => [choices('Colour theme', ['From your games', 'Graphite', 'Midnight', 'Ocean', 'Forest', 'Plum', 'Rose', 'Ember', 'Gold'].map((name) => [name, name, '', paintOf(name)]), 'From your games', 'swatches')]],
    ['Your friends', 'They stay on the right of the window. Click one to chat beside the page.', () => [choices('Friends list', [['Names', 'Names', 'Everyone, with what they\'re playing'], ['Avatars only', 'Only pictures', 'A slim column, with more room for the page'], ['Hidden', 'Hidden', 'A button at the top opens Steam\'s own list']], 'Names')]],
    ['Sound and movement', 'All of this can be changed later.', () => [flip('Start-up and closing sounds', 'Start-up sounds', 'A short sound when Steam opens and closes'), flip('Living artwork', 'Living artwork', 'Game artwork drifts and glows behind the page'), flip('Evening colours', 'Evening colours', 'A little warmer and dimmer at night')]],
    ['How fast is this PC?', 'Automatic watches how smoothly Steam draws, and turns the blur down if it has to.', () => [choices('Performance', [['Automatic', 'Automatic', 'Best for most'], ['Full', 'Everything on', 'Blur and movement, always'], ['Light', 'Light', 'No blur. For laptops and older PCs']], 'Automatic')]],
  ];

  let box = null;
  function finish() {
    attempt(() => localStorage.setItem(KEY, '1'));
    if (!box) return;
    const old = box;
    box = null;
    old.classList.add('off');
    setTimeout(() => old.remove(), 240);
  }
  function open() {
    box?.remove();
    let at = 0;
    box = el('div', 'pane-setup');
    const card = el('section');
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', 'Set up Pane');
    box.append(card);
    const draw = () => {
      const [title, about, parts] = STEPS[at], last = at === STEPS.length - 1, dots = el('div', 'dots'), foot = el('footer'), page = el('div', 'page');
      STEPS.forEach((_, i) => dots.append(el('i', i === at ? 'on' : '')));
      page.append(el('h2', '', title), el('p', '', about), ...parts());
      if (last) { const tip = el('p', 'tip'); tip.append('Press ', el('kbd', '', 'Ctrl K'), ' any time to find a game, a friend, a setting or a page.'); page.append(tip); }
      const next = button('main', last ? 'Done' : 'Next', () => { if (last) finish(); else { at++; draw(); } });
      foot.append(at ? button('', 'Back', () => { at--; draw(); }) : button('', 'Skip', finish), dots, next);
      card.replaceChildren(page, foot);
      next.focus({ preventScroll: true });
    };
    draw();
    document.body.append(box);
  }
  const keys = (event) => { if (box && event.key === 'Escape') { event.stopPropagation(); finish(); } };
  document.addEventListener('keydown', keys, true);
  const changed = ({ detail }) => { if (detail.changed.includes('Set up Pane again') && detail.before['Set up Pane again'] !== undefined) open(); };
  steam.addEventListener('pane-settings', changed);

  // once the welcome has gone, with the library on show
  let tries = 0;
  const timer = attempt(() => localStorage.getItem(KEY)) ? 0 : setInterval(() => {
    if (document.hidden || document.querySelector('.pane-hello, .pane-launch, .pane-reel') || !('paneHello' in document.documentElement.dataset) || !document.querySelector('.td8i5i5b0Hw-') || !steam.__paneConfig?.put || ++tries < 3) return;
    clearInterval(timer);
    open();
  }, 1000);
  window.__paneSetup = { open, finish, stop() { clearInterval(timer); box?.remove(); document.removeEventListener('keydown', keys, true); steam.removeEventListener('pane-settings', changed); } };
  window.addEventListener('pagehide', () => window.__paneSetup?.stop());
})();
