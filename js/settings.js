// Pane — the theme's settings, as Millennium keeps them. Runs in Steam's hidden page, once.
// Millennium only reads a theme's settings when Steam starts. This watches them, so a change shows while you make it.
(() => {
  window.__paneSettings?.stop();
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const [, theme = '', folder = 'Pane'] = document.currentScript?.src.match(/^(.*\/themes\/([^/]+)\/)/) ?? document.currentScript?.src.match(/^(.*\/)js\//) ?? [];
  const name = decodeURIComponent(folder);
  const millennium = () => window.PLUGIN_LIST?.core;

  const read = () => ({ ...attempt(() => millennium().conditionals[name], {}) });
  // Millennium writes the colours you pick as one style rule
  const readColours = () => Object.fromEntries([...String(attempt(() => millennium().RootColors, '')).matchAll(/(--pane-[\w-]+)\s*:\s*([^;}]+)/g)].map(([, key, value]) => [key, value.trim()]));

  let now = read(), colours = readColours();
  const docs = () => [document, ...attempt(() => [...window.g_PopupManager.GetPopups()].map((popup) => attempt(() => popup.window.document)).filter(Boolean), [])];

  // some choices are a small style sheet of their own: take the old one out and put the new one in, in every window
  function sheetFor(setting, value) {
    const sheet = attempt(() => millennium().activeTheme.data.Conditions[setting].values[value].TargetCss);
    return sheet?.affects?.some((which) => /Steam\$|HhHG/.test(which)) ? sheet.src : null;
  }
  function swap(setting, before, after) {
    const out = sheetFor(setting, before), add = sheetFor(setting, after);
    if (out === add || !theme) return;
    if ([out, add].some((src) => src?.includes('windows-plain'))) return; // the whole look of the other windows: after a restart
    const engine = window.__paneEverywhere;
    if (engine?.choose) { engine.choose(out && theme + out, add && theme + add); return; }
    for (const doc of docs().filter((doc) => /^Steam$/.test(doc.title))) {
      for (const link of doc.querySelectorAll('link[rel="stylesheet"]')) if (out && link.href.startsWith(theme + out)) link.remove();
      if (add) doc.head.append(Object.assign(doc.createElement('link'), { rel: 'stylesheet', href: theme + add }));
    }
  }

  // some choices are read by the style sheets themselves, in every window
  function tell(doc) {
    const { dataset, style } = doc.documentElement;
    const set = (name, on, value = '') => { if (on) dataset[name] = value; else delete dataset[name]; };
    set('paneStill', now['Animations'] === 'no');
    set('paneAccent', now['Colour from the artwork'] === 'yes');
    set('paneClock', now['Clock'] && now['Clock'] !== 'Large', (now['Clock'] ?? '').toLowerCase());
    set('paneNofriends', now['Friends list'] === 'Hidden');
    const icons = { Circles: 'circles', 'Installed are circles': 'installed', 'Installed are squares': 'uninstalled' }[now['Game icons']];
    set('paneIcons', !!icons, icons);
    set('paneRing', now['Ring round installed games'] !== 'no');
    set('paneFaces', now['Profile pictures'] === 'Rounded squares', 'square');
    set('paneRooms', now['Group chat pictures'] === 'Circles', 'circles');
    set('paneTiles', now['Dock icons'] === 'Plain', 'plain');
    const off = { arrows: 'Pop-out arrows', announcements: 'Announcements button', notifications: 'Notifications button', bigpicture: 'Big Picture button', bottom: 'Bottom bar', lastonline: 'Last online' };
    const gone = Object.keys(off).filter((key) => now[off[key]] === 'no');
    if (now["What's New"] !== 'yes') gone.push('whatsnew');
    if (now['Address bar'] !== 'yes') gone.push('address');
    dataset.paneOff = gone.join(' ');
    const { dye, accent, strength } = attempt(() => window.__paneColour.theme(), {}) ?? {};
    const colour = (name, value) => { if (value) style.setProperty(name, value); else style.removeProperty(name); };
    // a colour theme brings its own accent, unless you've picked one yourself
    const own = (key, fallback) => (colours[key] ?? fallback).toLowerCase() !== fallback;
    const lent = accent && strength > .15 && now['Colour from the artwork'] !== 'yes' ? accent : '';
    colour('--pane-play', !own('--pane-colour-1-play', '#f6f6fb') && lent);
    colour('--pane-bars', !own('--pane-colour-2-bars', '#f6f6fb') && lent);
    colour('--pane-accent-now', lent);
    const glow = (a) => dye && `rgba(${dye.map((n) => Math.round(n * 2)).join(', ')}, ${(a * strength).toFixed(2)})`;
    colour('--pane-glow-1', glow(.6)); colour('--pane-glow-2', glow(.42));
    for (const [key, name, unit] of [['Corner roundness', '--pane-round-percent', ''], ['Friends list width', '--pane-friends-width', 'px'], ['Artwork height', '--pane-art-height', ''], ['Logo size', '--pane-logo-size', '%']]) if (now[key] !== undefined) style.setProperty(name, now[key] + unit);
    set('paneTabs', now['Settings at the top'] && now['Settings at the top'] !== 'Names', (now['Settings at the top'] ?? '').toLowerCase());
    if (now['Dim the game'] !== undefined) style.setProperty('--pane-dim', now['Dim the game']);
    if (now['Dock size'] !== undefined) style.setProperty('--pane-dock', now['Dock size']);
  }
  const tellAll = () => docs().forEach((doc) => attempt(() => tell(doc)));
  const created = attempt(() => window.g_PopupManager.AddPopupCreatedCallback((popup) => attempt(() => tell(popup.window.document))));
  tellAll();

  function look() {
    const next = read(), nextColours = readColours();
    if (JSON.stringify([next, nextColours]) === JSON.stringify([now, colours])) return;
    const before = now, changed = Object.keys(next).filter((key) => next[key] !== before[key]);
    now = next; colours = nextColours;
    if (Object.keys(before).length) for (const key of changed) attempt(() => swap(key, before[key], next[key]));
    tellAll();
    // it's already on show, so there's nothing for Millennium to reload
    if (changed.length) attempt(() => { millennium().ConditionConfigHasChanged = false; });
    window.dispatchEvent(new CustomEvent('pane-settings', { detail: { changed, before } }));
  }
  const timer = setInterval(look, 600); // js/config.js asks at once

  window.__paneSettings = {
    theme, name, look, tellAll,
    get version() { return attempt(() => millennium().activeTheme.data.version, ''); },
    get: (key, fallback) => now[key] ?? fallback,
    on: (key, fallback = true) => (now[key] === undefined ? fallback : now[key] === 'yes'),
    number: (key, fallback) => { const n = Number(now[key]); return now[key] === undefined || !Number.isFinite(n) ? fallback : n; },
    colour: (key, fallback) => colours[key] ?? fallback,
    stop() { clearInterval(timer); attempt(() => (created?.Unregister ?? created?.unregister)?.call(created)); },
  };
})();
