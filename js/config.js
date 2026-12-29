// Pane — the window where you change settings: Pane's own, another theme's, or a plugin's. js/tabs.js opens it.
// It shows whatever a theme lists in its skin.json, and saves through Millennium, so Millennium's own page shows the same.
(() => {
  const React = window.SP_REACT, M = window.MILLENNIUM_API;
  if (!React || !M) return;
  const h = React.createElement, { useState, useEffect, useRef } = React;
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const core = () => window.PLUGIN_LIST?.core;
  const ask = (route) => (...args) => M.ffi('core', route)(...args);
  const backend = { themes: ask('Core_FindAllThemes'), plugins: ask('Core_FindAllPlugins'), set: ask('Core_ChangeCondition'), colours: ask('Core_GetThemeColorOptions'), setColour: ask('Core_ChangeColor'), root: ask('Core_GetRootColors') };
  const mine = () => window.__paneSettings?.name ?? 'Pane';
  const panels = () => window.MILLENNIUM_SIDEBAR_NAVIGATION_PANELS ?? {};
  const docs = () => attempt(() => [...window.g_PopupManager.GetPopups()].map((p) => attempt(() => p.window.document)).filter(Boolean), []);

  const svg = (d, size = 18) => h('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': true }, h('path', { d }));
  const ICONS = {
    Colours: 'M12 3a9 9 0 100 18c1.400 0 2-.9 2-1.800 0-1.300-1.100-1.500-1.100-2.700 0-.9.8-1.500 1.700-1.500H17a4 4 0 004-4C21 6.500 17 3 12 3zM7.500 11.500h.01M10 7.500h.01M14.500 7.500h.01',
    Look: 'M4 5h16v14H4zM4 9.500h16M9 9.500V19', Motion: 'M4 8h9M4 12h13M4 16h7M17 6l3 3-3 3',
    'Game page': 'M7 8h10a4.500 4.500 0 014.400 5.500l-.6 2.700a2.300 2.300 0 01-4.100.8L15 14.800H9L7.300 17a2.300 2.300 0 01-4.100-.8l-.6-2.700A4.500 4.500 0 017 8zM8 10.500v2M7 11.500h2M16 11.500h.01',
    'Friends and chat': 'M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM2.500 20c0-3.600 2.900-5.500 6.500-5.500s6.500 1.900 6.500 5.500M16 4.500a3.300 3.300 0 010 6.200M18 14.800c2 .7 3.500 2.300 3.500 5.200',
    'Store and windows': 'M4 9l1.500-5h13L20 9M4 9h16v11H4zM4 9a2.700 2.700 0 005.300 0 2.700 2.700 0 005.400 0A2.700 2.700 0 0020 9M10 20v-5h4v5',
    'Page layout': 'M4 4h16v5H4zM4 12h9v8H4zM16 12h4v8h-4z', Music: 'M9 17.500V6l10-2.200v11.200M9 17.500a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0zM19 15a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0z',
    Achievements: 'M7 4h10v5a5 5 0 01-10 0zM7 5.500H4c0 3 1 4.500 3.200 4.500M17 5.500h3c0 3-1 4.500-3.200 4.500M12 14v3.500M8.500 20h7',
    'In-game overlay': 'M3 5h18v12H3zM9 21h6M12 17v4M8 9h8M8 12.500h5',
  };
  const DEFAULT_ICON = 'M4 7h9M17 7h3M4 17h3M11 17h9M17 7a2 2 0 11-4 0 2 2 0 014 0zM11 17a2 2 0 11-4 0 2 2 0 014 0z';
  const RESET = 'M4.500 4.500v5h5M5.200 9.300a7.500 7.500 0 11-.6 4.700', SEARCH = 'M17.500 11a6.500 6.500 0 11-13 0 6.500 6.500 0 0113 0zM16 16l4 4', DOWN = 'M7 10l5 5 5-5', TICK = 'M5 12.500l4.500 4.500L19 7.500';
  // Pane's colours sit with the settings they belong to
  const BELONG = { '--pane-colour-0-theme': ['Colours', 'Theme'], '--pane-colour-1-play': ['Colours', 'Buttons and bars'], '--pane-colour-2-bars': ['Colours', 'Buttons and bars'] };
  const PRESS = { 'Play the welcome now': 'Play', 'Show me one now': 'Show me', 'Set up Pane again': 'Start', 'Show me a game starting': 'Show me' }; // flipping these does something straight away
  const NEEDS = { // these do nothing until another setting says so
    'Colour strength': (v) => v('Colour theme') !== 'From your games', 'Your own colour': (v) => v('Colour theme') === 'Your own colour',
    'Backdrop brightness': (v) => v('Backdrop') !== 'Plain', 'Friends list width': (v) => v('Friends list') === 'Names',
    'Group chats': (v) => v('Friends list') !== 'Hidden', 'Group chat pictures': (v) => v('Friends list') !== 'Hidden' && v('Group chats') === 'yes', 'Offline friends': (v) => v('Friends list') !== 'Hidden', 'Last online': (v) => v('Friends list') !== 'Hidden' && v('Offline friends') === 'yes',
    'Games open out': (v) => v('Animations') === 'yes', 'Slide between pages': (v) => v('Animations') === 'yes', 'Music effects': (v) => v('Music button') === 'yes' && v('Animations') === 'yes', 'Stop the music in games': (v) => v('Music button') === 'yes', 'Fade for trailers': (v) => v('Music button') === 'yes',
    'Living artwork': (v) => v('Animations') === 'yes', ...Object.fromEntries(['Artwork movement', 'Follow the mouse', 'In the air', 'Your Steam backgrounds'].map((name) => [name, (v) => v('Animations') === 'yes' && v('Living artwork') === 'yes'])), 'How much in the air': (v) => v('Animations') === 'yes' && v('Living artwork') === 'yes' && v('In the air') !== 'Nothing',
    'Steam comes back after': (v) => v('Minimise Steam for games') === 'yes', 'Show me a game starting': (v) => v('Artwork as games start') === 'yes',
    'Their volume': (v) => v('Start-up and closing sounds') === 'yes',
    ...Object.fromEntries(['Show me one now', 'Position', 'Size', 'Gap from the edge', 'Time on screen', 'Opening', 'Background', 'Description', 'Show how rare it is', 'Colour by rarity', 'Sound', 'Sound volume'].map((name) => [name, (v) => v('Achievement pop-up') === 'Pane'])),
  };

  // ---------- Saving ----------

  function live(theme, name, item, value) { // show it now; it's saved a moment later
    const store = attempt(() => core().conditionals[theme]);
    if (store) store[name] = value;
    if (item.slider?.cssVariable) for (const doc of docs()) {
      const id = `millennium-slider-${item.slider.cssVariable}`;
      const style = doc.getElementById(id) ?? doc.head.appendChild(Object.assign(doc.createElement('style'), { id }));
      style.textContent = `:root { ${item.slider.cssVariable}: ${value}${item.slider.unit ?? ''}; }`;
    }
    if (theme === mine()) window.__paneSettings.look();
  }
  const saving = new Map();
  function save(theme, name, value, wait = 0) {
    clearTimeout(saving.get(name));
    saving.set(name, setTimeout(() => { saving.delete(name); backend.set(theme, value, name).catch((error) => console.warn('[Pane]', error)); }, wait));
  }
  async function saveColour(theme, colour, hex) {
    const text = await backend.setColour(theme, colour.color, hex, colour.type);
    const all = await backend.root();
    if (core() && typeof all === 'string') core().RootColors = all;
    for (const doc of docs()) { const style = doc.getElementById('RootColors'); if (style) style.textContent = style.textContent.replace(new RegExp(`${colour.color}:.*?;`, 'g'), `${colour.color}: ${text};`); }
    if (theme === mine()) window.__paneSettings.look();
  }

  // ---------- Controls ----------

  function Toggle({ value, onChange, label }) {
    return h('button', { type: 'button', role: 'switch', 'aria-checked': value, 'aria-label': label, className: `pc-switch${value ? ' on' : ''}`, onClick: () => onChange(!value) }, h('i'));
  }
  function Segments({ values, value, onChange, label }) {
    const at = Math.max(0, values.indexOf(value));
    const box = useRef(null), [pill, set] = useState(null);
    useEffect(() => { const node = box.current?.querySelectorAll('button')[at]; if (node) set({ left: node.offsetLeft, width: node.offsetWidth }); }, [at, values.join()]);
    return h('div', { ref: box, className: 'pc-segments', role: 'radiogroup', 'aria-label': label }, pill && h('i', { style: pill }),
      values.map((one, i) => h('button', { key: one, type: 'button', role: 'radio', 'aria-checked': i === at, className: i === at ? 'on' : '', onClick: () => onChange(one) }, one)));
  }
  function Choice({ values, value, onChange, label }) {
    const [open, set] = useState(false), box = useRef(null);
    useEffect(() => {
      if (!open) return undefined;
      const doc = box.current.ownerDocument, shut = (event) => { if (event.type === 'keydown' ? event.key === 'Escape' : !box.current?.contains(event.target)) set(false); };
      doc.addEventListener('pointerdown', shut, true); doc.addEventListener('keydown', shut, true);
      const list = box.current.querySelector('.pc-list'), page = box.current.closest('.pc-page');
      if (list && page && list.getBoundingClientRect().bottom > page.getBoundingClientRect().bottom - 8) list.classList.add('up');
      return () => { doc.removeEventListener('pointerdown', shut, true); doc.removeEventListener('keydown', shut, true); };
    }, [open]);
    return h('div', { ref: box, className: 'pc-choice' },
      h('button', { type: 'button', className: 'pc-pick', 'aria-haspopup': 'listbox', 'aria-expanded': open, 'aria-label': `${label}: ${value}`, onClick: () => set(!open) }, value, svg(DOWN, 16)),
      open && h('div', { className: 'pc-list', role: 'listbox' }, values.map((one) => h('button', { key: one, type: 'button', role: 'option', 'aria-selected': one === value, onClick: () => { onChange(one); set(false); } }, h('span', null, one), one === value && svg(TICK, 16)))));
  }
  function Slider({ item, value, onChange, label }) {
    const { min = 0, max = 100, step = 1, unit = '' } = item.slider, now = Number(value);
    const read = (event) => onChange(event.target.value);
    return h('label', { className: 'pc-slider' }, h('input', { type: 'range', min, max, step, value: now, 'aria-label': label, style: { '--at': `${(now - min) / (max - min) * 100}%` }, onChange: read, onInput: read }), h('output', null, `${now}${/^(%|px)$/.test(unit) || !unit ? unit : ` ${unit}`}`));
  }
  function Swatches({ values, value, onChange, own }) {
    const themes = window.__paneColour?.THEMES ?? {};
    const paint = (name) => {
      const one = themes[name];
      if (name === 'From your games') return { background: 'linear-gradient(120deg, #27506e, #5a3a72 45%, #8a4a3c 80%)' };
      if (one === 'own') return { background: `linear-gradient(130deg, ${own}, color-mix(in srgb, ${own} 35%, #101015))` };
      return one ? { background: `linear-gradient(130deg, rgb(${one.dye.map((n) => Math.min(255, n * 2.1)).join(' ')}), rgb(${one.dye.map((n) => Math.round(n * .8)).join(' ')}))` } : {};
    };
    return h('div', { className: 'pc-swatches', role: 'radiogroup', 'aria-label': 'Colour theme' }, values.map((name) => h('button', { key: name, type: 'button', role: 'radio', 'aria-checked': name === value, className: name === value ? 'on' : '', onClick: () => onChange(name) },
      h('i', { style: paint(name) }, themes[name]?.accent && h('b', { style: { background: themes[name].accent } }), name === value && svg(TICK, 18)), h('span', null, name))));
  }

  // ---------- A row ----------

  function Row({ name, about, changed, reset, wide, off, children }) {
    return h('div', { 'data-setting': name, className: `pc-row${wide ? ' wide' : ''}${off ? ' off' : ''}`, inert: off ? '' : undefined },
      h('div', { className: 'pc-words' }, h('b', null, name), about && h('span', null, about)),
      h('div', { className: 'pc-control' }, h('button', { type: 'button', className: `pc-reset${changed ? ' on' : ''}`, title: 'Put back as it was', 'aria-label': `Reset ${name}`, tabIndex: changed ? 0 : -1, onClick: reset }, svg(RESET, 16)), children));
  }

  // ---------- A theme ----------

  function useTheme(theme) {
    const [, draw] = useState(0), [colours, setColours] = useState([]), kept = useRef({});
    const { native, data } = theme;
    useEffect(() => { let here = true; if (data.RootColors) backend.colours(native).then((list) => { if (here) setColours(Array.isArray(list) ? list : []); }).catch(() => {}); return () => { here = false; }; }, [native]);
    const entries = Object.entries(data.Conditions ?? {});
    const first = (item) => String(item.default ?? (item.slider ? item.slider.min ?? 0 : Object.keys(item.values ?? {})[0] ?? ''));
    const value = (name) => { const item = data.Conditions?.[name]; return String(kept.current[name] ?? attempt(() => core().conditionals[native][name]) ?? (item ? first(item) : '')); };
    const set = (name, next, wait) => { kept.current[name] = next; live(native, name, data.Conditions[name], next); save(native, name, next, wait); draw((n) => n + 1); };
    const timers = useRef({});
    const setColour = (colour, hex) => {
      setColours((list) => list.map((one) => (one.color === colour.color ? { ...one, hex } : one)));
      clearTimeout(timers.current[colour.color]);
      timers.current[colour.color] = setTimeout(() => saveColour(native, colour, hex).catch((error) => console.warn('[Pane]', error)), 140);
    };
    return { native, data, entries, colours, first, value, set, setColour };
  }
  const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

  function Setting({ t, name, item }) {
    const now = t.value(name), start = t.first(item), values = Object.keys(item.values ?? {}), ours = t.native === mine();
    const set = (next) => t.set(name, next, item.slider ? 260 : 0);
    const off = ours && NEEDS[name] && !NEEDS[name](t.value);
    const common = { name, about: item.description, off };
    if (ours && PRESS[name]) return h(Row, { ...common, changed: false }, h('button', { type: 'button', className: 'pc-button', onClick: () => set(now === 'yes' ? 'no' : 'yes') }, PRESS[name]));
    const row = { ...common, changed: !same(now, start), reset: () => t.set(name, start) };
    if (ours && name === 'Colour theme') return h(Row, { ...row, wide: true }, h(Swatches, { values, value: now, onChange: set, own: t.colours.find((c) => c.color === '--pane-colour-0-theme')?.hex ?? '#5a6edc' }));
    if (item.slider) return h(Row, row, h(Slider, { item, value: now, onChange: set, label: name }));
    if (values.length && values.every((v) => v === 'yes' || v === 'no')) return h(Row, row, h(Toggle, { value: now === 'yes', onChange: (on) => set(on ? 'yes' : 'no'), label: name }));
    const short = values.length < 4 && values.join('').length < 26;
    return h(Row, row, h(short ? Segments : Choice, { values, value: now, onChange: set, label: name }));
  }
  function Colour({ t, colour }) {
    const name = colour.name ?? colour.color, off = t.native === mine() && NEEDS[name] && !NEEDS[name](t.value);
    return h(Row, { name, about: colour.description, off, changed: !same(colour.hex, colour.defaultColor), reset: () => t.setColour(colour, colour.defaultColor) },
      h('label', { className: 'pc-colour', style: { '--c': colour.hex } }, h('input', { type: 'color', value: String(colour.hex).slice(0, 7), 'aria-label': name, onChange: (event) => t.setColour(colour, event.target.value) }), h('span', null, String(colour.hex).slice(0, 7))));
  }

  function pagesOf(t) { // [{ title, sections: [{ title, rows }] }]
    const pages = [], ours = t.native === mine();
    const page = (title) => pages.find((p) => p.title === title) ?? pages[pages.push({ title, sections: [] }) - 1];
    const section = (p, title) => p.sections.find((s) => s.title === title) ?? p.sections[p.sections.push({ title, rows: [] }) - 1];
    for (const [name, item] of t.entries) section(page(item.tab || 'Settings'), item.section ?? '').rows.push({ key: name, name, about: item.description ?? '', item });
    for (const colour of t.colours) {
      const [where, under] = (ours && BELONG[colour.color]) || (ours ? ['Achievements', 'Colours'] : ['Colours', '']);
      const to = section(page(where), under), row = { key: colour.color, name: colour.name ?? colour.color, about: colour.description ?? '', colour };
      if (colour.color === '--pane-colour-0-theme') to.rows.splice(1, 0, row); else to.rows.push(row);
    }
    return pages;
  }
  const RowOf = ({ t, row }) => (row.item ? h(Setting, { t, name: row.name, item: row.item }) : h(Colour, { t, colour: row.colour }));
  const changedIn = (t, page) => page.sections.flatMap((s) => s.rows).filter((row) => (row.item ? !(t.native === mine() && PRESS[row.name]) && !same(t.value(row.name), t.first(row.item)) : !same(row.colour.hex, row.colour.defaultColor)));

  function ThemeEditor({ theme, rail }) {
    const t = useTheme(theme), pages = pagesOf(t);
    const ours = theme.native === mine(), [at, go] = useState(null), [find, setFind] = useState(''), box = useRef(null);
    if (ours) { const i = pages.findIndex((p) => p.title === 'Game page'); if (i >= 0) pages.splice(i + 1, 0, { title: 'Page layout', arrange: true, sections: [] }); }
    const page = pages.find((p) => p.title === at) ?? pages[0];
    const [focus, setFocus] = useState(''), [show, setShow] = useState(() => attempt(() => localStorage.getItem('pane-preview')) !== 'off'), P = ours ? window.__panePreview : null;
    useEffect(() => { setFocus(''); }, [page?.title]);
    const point = (event) => { const name = event.target.closest?.('[data-setting]')?.dataset.setting; if (name) setFocus(name); };
    const toggle = () => { setShow(!show); attempt(() => localStorage.setItem('pane-preview', show ? 'off' : 'on')); };
    useEffect(() => { box.current?.scrollTo(0, 0); }, [page?.title, find]);
    const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const found = words.length ? pages.map((p) => ({ title: p.title, sections: [{ title: '', rows: p.sections.flatMap((s) => s.rows).filter((row) => words.every((w) => `${row.name} ${row.about} ${p.title}`.toLowerCase().includes(w))) }] })).filter((p) => p.sections[0].rows.length) : null;
    const changed = page && !found ? changedIn(t, page) : [];
    const resetAll = () => { for (const row of changed) if (row.item) t.set(row.name, t.first(row.item)); else t.setColour(row.colour, row.colour.defaultColor); };
    const draw = (sections) => sections.map((s) => h('section', { key: s.title }, s.title && h('h3', null, s.title), h('div', { className: 'pc-sheet' }, s.rows.map((row) => h(RowOf, { key: row.key, t, row })))));
    return h(React.Fragment, null,
      h('nav', { className: 'pc-rail' }, rail,
        h('label', { className: 'pc-find' }, svg(SEARCH, 16), h('input', { type: 'text', value: find, placeholder: 'Find a setting', 'aria-label': 'Find a setting', 'data-pane-plain': '', onChange: (event) => setFind(event.target.value) }), find && h('button', { type: 'button', 'aria-label': 'Clear', onClick: () => setFind('') }, svg('M7 7l10 10M17 7L7 17', 14))),
        h('div', { className: 'pc-pages' }, pages.map((p) => h('button', { key: p.title, type: 'button', className: p === page && !found ? 'on' : '', 'aria-current': p === page && !found ? 'page' : undefined, onClick: () => { setFind(''); go(p.title); } }, svg(ICONS[p.title] ?? DEFAULT_ICON), h('span', null, p.title))))),
      h('main', { ref: box, className: 'pc-page', onPointerOver: point, onFocus: point }, h('div', { key: found ? 'found' : page?.title, className: 'pc-in' },
        found ? (found.length ? found.map((p) => h(React.Fragment, { key: p.title }, h('h2', { className: 'small' }, p.title), draw(p.sections))) : h('p', { className: 'pc-none' }, `Nothing matches "${find}".`))
          : page ? h(React.Fragment, null, h('header', null, h('h2', null, page.title), changed.length > 0 && h('button', { type: 'button', className: 'pc-button quiet', onClick: resetAll }, svg(RESET, 15), 'Reset this page')), page.arrange ? h(React.Fragment, null, h('p', { className: 'pc-lead' }, "What's under the artwork on a game's page. Drag each part to where you want it, and watch the real page change. A part only shows on games that have it."), h(Arrange, { t })) : draw(page.sections))
            : h('p', { className: 'pc-none' }, 'This theme has nothing to change.'))),
      P && (() => {
        const about = found ? (found.find((p) => p.sections[0].rows.some((row) => row.name === focus)) ?? found[0])?.title ?? page.title : page.title;
        const row = pages.flatMap((p) => p.sections).flatMap((s) => s.rows).find((one) => one.name === focus), now = row?.item && !PRESS[focus] ? t.value(focus) : '';
        return h('aside', { className: `pc-side${show ? '' : ' shut'}` }, h('header', null, h('h3', null, 'Preview'), h('button', { type: 'button', className: 'pc-button quiet', 'aria-expanded': show, onClick: toggle }, show ? 'Hide' : 'Show')),
          show && h(React.Fragment, null, h(Careful, { key: about }, h(P.Preview, { page: about, value: t.value, colours: t.colours, focus, layout: readLayout() })),
            h('p', { className: 'pc-tell' }, focus ? h(React.Fragment, null, h('b', null, focus), now && h('span', null, now === 'yes' ? 'On' : now === 'no' ? 'Off' : `${now}${/^(%|px)$/.test(row.item.slider?.unit) ? row.item.slider.unit : row.item.slider?.unit === 's' ? ' seconds' : ''}`)) : about === 'Page layout' ? 'Drag a part and see where it goes.' : "Point at a setting to see what it's about.")));
      })());
  }

  // ---------- Arranging a game's page ----------
  // The page in small, with a tile for each part. js/game.js puts the real ones in the same places

  const PARTS = {
    'Post-game summary': 'M5 4h14v16H5zM9 9h6M9 13h6', 'Featured news': 'M4 5h16v14H4zM8 9h8M8 13h4', Activity: 'M3 12h4l3-7 4 14 3-7h4', 'Community content': 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5',
    'Friends who play': ICONS['Friends and chat'], Achievements: ICONS.Achievements, Notes: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h4', 'Trading cards': 'M8 3h11v15H8zM8 6H5v15h11v-3', DLC: 'M12 4v11M7.500 11l4.500 4.500 4.500-4.500M4 20h16',
    Workshop: 'M14 6a4 4 0 015 5l-9 9-4-4 9-9M5 5l4 4', Screenshots: 'M4 7h4l1.500-2.500h5L16 7h4v12H4zM15.500 13a3.500 3.500 0 11-7 0 3.500 3.500 0 017 0z', 'Your review': 'M12 4l2.400 5 5.600.7-4.100 3.800 1.100 5.500-5-2.800L7 19l1.100-5.500L4 9.700 9.600 9z', Controller: ICONS['Game page'], Extras: 'M12 4v16M4 12h16',
  };
  const START = { top: [], left: ['Post-game summary', 'Featured news', 'Activity', 'Community content'], right: ['Friends who play', 'Achievements', 'Notes', 'Trading cards', 'DLC', 'Workshop', 'Screenshots', 'Your review', 'Controller', 'Extras'], split: 'left' };
  const ZONES = ['top', 'left', 'right', 'off'], ZONE_NAMES = { top: 'Across the page', left: 'Left', right: 'Right', off: 'Hidden' };
  const copy = (layout) => ({ ...layout, top: [...layout.top], left: [...layout.left], right: [...layout.right] });
  function readLayout() {
    const kept = attempt(() => JSON.parse(localStorage.getItem('pane-layout')));
    if (!kept || !['top', 'left', 'right'].every((zone) => Array.isArray(kept[zone]))) return copy(START);
    const next = { split: kept.split, top: [], left: [], right: [] }, done = new Set();
    for (const zone of ['top', 'left', 'right']) for (const name of kept[zone]) if (PARTS[name] && !done.has(name)) { done.add(name); next[zone].push(name); }
    for (const zone of ['left', 'right']) for (const name of START[zone]) if (!done.has(name)) next[zone].push(name);
    return next;
  }
  const likeStart = (layout) => layout.split === START.split && ['top', 'left', 'right'].every((zone) => layout[zone].join() === START[zone].join());
  function keepLayout(layout) {
    attempt(() => (likeStart(layout) ? localStorage.removeItem('pane-layout') : localStorage.setItem('pane-layout', JSON.stringify(layout))));
    window.dispatchEvent(new Event('pane-layout'));
  }
  function Arrange({ t }) {
    const [layout, setLayout] = useState(readLayout), [held, setHeld] = useState(null), box = useRef(null), was = useRef(new Map());
    const now = useRef(null); now.current = layout;
    const hidden = (name) => t.value(name) === 'no';
    const show = (name, on) => { if (hidden(name) === on) t.set(name, on ? 'yes' : 'no'); };
    const listOf = (zone, from = layout) => (zone === 'off' ? Object.keys(PARTS).filter(hidden) : from[zone].filter((name) => !hidden(name)));
    const zoneOf = (name) => (hidden(name) ? 'off' : ['top', 'left', 'right'].find((zone) => now.current[zone].includes(name)));
    // everything that moved slides to its new place
    React.useLayoutEffect(() => {
      const next = new Map(), calm = box.current.ownerDocument.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches;
      for (const tile of box.current.querySelectorAll('[data-part]')) {
        const at = { x: tile.offsetLeft, y: tile.offsetTop, zone: tile.parentElement.getBoundingClientRect(), node: tile }, r = tile.getBoundingClientRect(), old = was.current.get(tile.dataset.part);
        next.set(tile.dataset.part, { x: r.left, y: r.top });
        if (old && !calm && (Math.abs(old.x - r.left) > 1 || Math.abs(old.y - r.top) > 1) && Math.abs(old.y - r.top) < 700) tile.animate([{ transform: `translate(${old.x - r.left}px, ${old.y - r.top}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2, .9, .3, 1)' });
        void at;
      }
      was.current = next;
    });
    function place(name, zone, index) { // among the ones you can see; hidden ones keep their place
      const next = copy(now.current);
      if (zone === 'off') { show(name, false); return; }
      for (const one of ['top', 'left', 'right']) next[one] = next[one].filter((n) => n !== name);
      const seen = next[zone].filter((n) => !hidden(n)), before = seen[index];
      next[zone].splice(before === undefined ? next[zone].length : next[zone].indexOf(before), 0, name);
      show(name, true);
      if (JSON.stringify(next) !== JSON.stringify(now.current)) { now.current = next; setLayout(next); }
    }
    function grab(event, name) {
      if (event.button) return;
      event.preventDefault();
      const tile = event.currentTarget, doc = tile.ownerDocument, view = doc.defaultView, start = tile.getBoundingClientRect(), dx = event.clientX - start.left, dy = event.clientY - start.top;
      tile.focus();
      const ghost = tile.cloneNode(true);
      ghost.classList.add('ghost'); ghost.removeAttribute('data-part');
      Object.assign(ghost.style, { width: `${start.width}px`, left: `${start.left}px`, top: `${start.top}px` });
      box.current.append(ghost);
      setHeld(name);
      let x = event.clientX, y = event.clientY, frame = 0, last = '';
      const look = () => {
        frame = 0;
        ghost.style.transform = `translate(${x - dx - start.left}px, ${y - dy - start.top}px) rotate(1.5deg) scale(1.03)`;
        const page = box.current.closest('.pc-page'), edge = page.getBoundingClientRect();
        if (y > edge.bottom - 50) page.scrollTop += 9; else if (y < edge.top + 50) page.scrollTop -= 9;
        const zones = [...box.current.querySelectorAll('[data-zone]')];
        const zone = zones.find((one) => { const r = one.getBoundingClientRect(); return x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8; });
        if (!zone) return;
        const tiles = [...zone.querySelectorAll('[data-part]')].filter((one) => one.dataset.part !== name);
        const index = tiles.filter((one) => { const r = one.getBoundingClientRect(); return r.bottom < y || (r.top < y && (r.width > zone.clientWidth * .7 ? r.top + r.height / 2 < y : r.left + r.width / 2 < x)); }).length;
        const to = `${zone.dataset.zone} ${index}`;
        if (to !== last) { last = to; place(name, zone.dataset.zone, index); }
      };
      const move = (e) => { x = e.clientX; y = e.clientY; frame ||= view.requestAnimationFrame(look); };
      const drop = () => {
        for (const [type, fn] of [['pointermove', move], ['pointerup', drop], ['pointercancel', drop]]) doc.removeEventListener(type, fn, true);
        view.cancelAnimationFrame(frame);
        setHeld(null); keepLayout(now.current);
        const end = box.current?.querySelector(`[data-part="${name}"]`)?.getBoundingClientRect();
        if (!end) { ghost.remove(); return; }
        ghost.animate([{ transform: ghost.style.transform || 'none' }, { transform: `translate(${end.left - start.left}px, ${end.top - start.top}px)`, width: `${end.width}px` }], { duration: 190, easing: 'cubic-bezier(.2, .9, .3, 1)' }).finished.catch(() => {}).then(() => ghost.remove());
      };
      for (const [type, fn] of [['pointermove', move], ['pointerup', drop], ['pointercancel', drop]]) doc.addEventListener(type, fn, true);
    }
    function keys(event, name) {
      const zone = zoneOf(name), list = listOf(zone, now.current), at = list.indexOf(name), step = { ArrowUp: -1, ArrowDown: 1 }[event.key], side = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!step && !side) return;
      event.preventDefault();
      if (step) { if (zone !== 'off' && list[at + step] !== undefined) place(name, zone, at + step); } else { const to = ZONES[ZONES.indexOf(zone) + side]; if (to) place(name, to, Math.min(at, listOf(to, now.current).length)); }
      keepLayout(now.current);
      const doc = event.currentTarget.ownerDocument; setTimeout(() => doc.querySelector(`[data-part="${name}"]`)?.focus(), 30);
    }
    const zone = (id) => h('div', { key: id, className: `pc-zone ${id}`, 'data-zone': id }, h('h4', null, ZONE_NAMES[id]),
      h('div', { className: 'pc-tiles' }, listOf(id).map((name) => h('button', { key: name, type: 'button', className: `pc-tile${held === name ? ' held' : ''}`, 'data-part': name, 'aria-label': `${name}, ${ZONE_NAMES[id]}. Use the arrow keys to move it`, onPointerDown: (event) => grab(event, name), onKeyDown: (event) => keys(event, name) }, svg(PARTS[name], 16), h('span', null, name))),
        !listOf(id).length && h('p', null, id === 'off' ? 'Drag a part here to hide it' : 'Drag a part here')));
    const split = (value) => { const next = { ...copy(now.current), split: value }; setLayout(next); keepLayout(next); };
    const SPLIT = { left: 'Wide left', even: 'Even', right: 'Wide right' };
    return h('div', { ref: box, className: 'pc-arrange' },
      h('div', { className: 'pc-row flat' }, h('div', { className: 'pc-words' }, h('b', null, 'Columns'), h('span', null, 'How the left and right share the width.')), h('div', { className: 'pc-control' }, h(Segments, { values: Object.values(SPLIT), value: SPLIT[layout.split] ?? SPLIT.left, onChange: (word) => split(Object.keys(SPLIT).find((key) => SPLIT[key] === word)), label: 'Columns' }))),
      h('div', { className: 'pc-mini', 'data-split': layout.split }, h('div', { className: 'pc-hero', 'aria-hidden': true }, h('i'), h('b')), zone('top'), h('div', { className: 'pc-columns' }, zone('left'), zone('right'))),
      zone('off'),
      !likeStart(layout) && h('button', { type: 'button', className: 'pc-button quiet', onClick: () => { const next = copy(START); setLayout(next); keepLayout(next); } }, svg(RESET, 15), "Put them back in Steam's order"));
  }

  // ---------- The window ----------

  class Careful extends React.Component {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    componentDidCatch(error) { console.warn('[Pane]', error); }
    render() { return this.state.failed ? h('p', { className: 'pc-none' }, "This couldn't be shown here. For a plugin, close this and use its own page.") : this.props.children; }
  }
  function Config({ start }) {
    const [all, setAll] = useState(null), [target, setTarget] = useState(start ?? null), [open, setOpen] = useState(false), box = useRef(null);
    useEffect(() => { setTarget(start ?? null); }, [start]);
    useEffect(() => {
      let here = true;
      Promise.all([backend.themes().catch(() => []), backend.plugins().catch(() => [])]).then(([themes, plugins]) => {
        if (!here) return;
        const able = (themes ?? []).filter((one) => one?.data?.Conditions || one?.data?.RootColors).map((one) => ({ kind: 'theme', id: one.native, name: one.data.name ?? one.native, theme: one }));
        const add = (plugins ?? []).filter((one) => one.enabled && panels()[one.data.name]).map((one) => ({ kind: 'plugin', id: one.data.name, name: one.data.common_name ?? one.data.name }));
        able.sort((a, b) => (b.id === mine()) - (a.id === mine()) || a.name.localeCompare(b.name));
        setAll([...able, ...add]);
      });
      return () => { here = false; };
    }, []);
    useEffect(() => {
      if (!open) return undefined;
      const doc = box.current.ownerDocument, shut = (event) => { if (!event.target.closest('.pc-who')) setOpen(false); };
      doc.addEventListener('pointerdown', shut, true);
      return () => doc.removeEventListener('pointerdown', shut, true);
    }, [open]);
    if (!all) return h('div', { ref: box, className: 'pc' });
    const fits = (one) => target && (target.plugin ? one.kind === 'plugin' && one.id === target.plugin : one.kind === 'theme' && (one.id === target.theme || one.name === target.theme));
    const now = all.find(fits) ?? all[0];
    if (!now) return h('div', { ref: box, className: 'pc' }, h('p', { className: 'pc-none' }, 'None of your themes or plugins have settings.'));
    const pick = (one) => { setTarget(one.kind === 'plugin' ? { plugin: one.id } : { theme: one.id }); setOpen(false); };
    const group = (title, kind) => { const list = all.filter((one) => one.kind === kind); return list.length > 0 && h(React.Fragment, { key: kind }, h('h4', null, title), list.map((one) => h('button', { key: one.id, type: 'button', className: one === now ? 'on' : '', onClick: () => pick(one) }, h('span', null, one.name), one === now && svg(TICK, 16)))); };
    const rail = h('div', { className: `pc-who${open ? ' open' : ''}` },
      h('button', { type: 'button', 'aria-expanded': open, title: 'Settings for another theme or plugin', onClick: () => setOpen(!open) }, h('span', null, h('b', null, now.name), h('small', null, now.kind === 'plugin' ? 'Plugin' : now.id === mine() ? 'Your theme' : 'Theme')), svg(DOWN, 18)),
      open && h('div', { className: 'pc-whos' }, group('Themes', 'theme'), group('Plugins', 'plugin')));
    if (now.kind === 'theme') return h('div', { ref: box, className: 'pc' }, h(ThemeEditor, { key: now.id, theme: now.theme, rail }));
    return h('div', { ref: box, className: 'pc' },
      h('nav', { className: 'pc-rail' }, rail, h('div', { className: 'pc-pages' }, all.filter((one) => one.kind === 'plugin').map((one) => h('button', { key: one.id, type: 'button', className: one === now ? 'on' : '', onClick: () => pick(one) }, svg('M9 3v5M15 3v5M6.500 8h11v3.500a5.500 5.500 0 01-11 0zM12 17v4'), h('span', null, one.name))))),
      h('main', { className: 'pc-page' }, h('div', { key: now.id, className: 'pc-in pc-plugin MillenniumDesktopSidebar_EditorContent' }, h('header', null, h('h2', null, now.name)), h(Careful, { key: now.id }, attempt(() => panels()[now.id].content) ?? h('p', { className: 'pc-none' }, 'This plugin has nothing to change.')))));
  }

  // ---------- Finding a page in Steam's own settings ----------

  const FIND = {
    Account: 'account email friend code vac add funds privacy profile details', Friends: 'friends chat font size notifications sounds nickname animated avatars', Family: 'family view share library parental kids pin', Security: 'steam guard password qr sign out phone',
    Notifications: 'notifications toast sounds sale wishlist achievements', Interface: 'language start up startup run steam when computer starts tray start page scaling dpi smooth scrolling gpu hardware acceleration time zone beta updates status bar big picture',
    Store: 'store preferences mature content languages platforms', Library: 'library low bandwidth performance mode community content icons game list 3d artwork ready to play', Downloads: 'download region schedule limit speed bandwidth updates cache clear shader local network transfer auto update',
    Storage: 'storage drive disk move games library folder space ssd', Cloud: 'cloud saves sync screenshots', InGame: 'overlay shortcut fps counter performance monitor screenshot key toolbar steam input vr', Accessibility: 'accessibility contrast reduce motion text size screen reader colour filter',
    Controller: 'controller gamepad calibrate xbox playstation layout rumble deadzone', GameRecording: 'recording clips record background replay video', Voice: 'microphone voice input output device push to talk volume', RemotePlay: 'remote play stream link pair', Broadcast: 'broadcast stream privacy', Music: 'music player volume soundtrack',
  };
  function Finder({ pages, go }) {
    const [text, set] = useState('');
    const word = (token) => attempt(() => window.LocalizationManager.LocalizeString(token), '');
    const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = words.length ? pages.filter((one) => one !== 'separator' && one.visible !== false && one.route && typeof one.title === 'string').map((one) => {
      const key = Object.keys(FIND).find((name) => word(`#Settings_Page_${name}`) === one.title), known = (FIND[key] ?? '').split(' ');
      const title = one.title.toLowerCase(), fits = words.every((w) => title.includes(w) || known.some((k) => k.startsWith(w)));
      return fits && { one, first: words.some((w) => title.startsWith(w)) };
    }).filter(Boolean).sort((a, b) => b.first - a.first).slice(0, 6) : [];
    const open = (one) => { go(one.route); set(''); };
    return h('div', { className: 'pane-finder' }, h('label', { className: 'pc-find' }, svg(SEARCH, 16), h('input', { type: 'text', value: text, placeholder: 'Find a setting', 'aria-label': 'Find a setting', 'data-pane-plain': '', onChange: (event) => set(event.target.value), onKeyDown: (event) => { if (event.key === 'Enter' && list[0]) open(list[0].one); if (event.key === 'Escape') set(''); } })),
      words.length > 0 && h('div', { className: 'pane-found' }, list.length ? list.map(({ one }) => h('button', { key: one.route, type: 'button', onClick: () => open(one) }, one.title)) : h('p', null, 'No page for that')));
  }

  // which themes have anything to change, so the ones that don't get no button
  const has = {};
  backend.themes().then((list) => { for (const one of list ?? []) has[one.native] = !!(one.data?.Conditions || one.data?.RootColors); }).catch(() => {});
  // js/setup.js and js/launch.js change settings the same way this window does
  const conditions = () => attempt(() => core().activeTheme.data.Conditions, {});
  const put = (name, value) => { const item = conditions()[name]; if (item) { live(mine(), name, item, value); save(mine(), name, value); } };
  window.__paneConfig = { conditions, put, Config, Finder, able: (kind, id) => (kind === 'plugin' ? !!panels()[id] : has[id] !== false) };
})();
