// Pane — repairs itself after a Steam update. Runs in Steam's hidden page, once.
// Steam's parts have made-up names, and an update can change all of them at once (it did in November 2026). A part still looks the
// way it did, and sits between the same neighbours, so that's how this finds it again: js/shapes.json says what each part looked
// like when this version of Pane was made. It's only read when a name is missing. It sends nothing anywhere.
(() => {
  window.__paneMend?.stop();
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const HERE = document.currentScript?.src || 'https://millennium.host/v1/themes/Pane/js/mend.js', KEEP = 'pane-mend', SEEN = 'pane-mend-seen';
  const popups = () => attempt(() => [...window.g_PopupManager.GetPopups()], []);
  const saved = () => attempt(() => JSON.parse(localStorage.getItem(KEEP)));
  const running = saved()?.names ?? {}; // what the scripts of this session were read with
  let names = running;

  // ---------- What a part looks like ----------

  const CLASS = /\.(-?[A-Za-z_](?:[\w-]|\\.)*)/g, NEAR = 6;
  // some of Steam's names are plain words (DialogButton) and stay the same. js/shapes.json lists those, and any other is made up
  const plain = (name) => !/^_?[\w-]{11}-$/.test(name); // how they're told apart when that list is made
  const hash = (text) => { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
  const clean = (key, value) => (key === 'animation-name' ? value.replace(/[^,\s]+/g, '~') : value.replace(/url\([^)]*\)/g, 'url'));
  // all of Steam runs in this page, so this never holds it up for more than a moment
  let since = 0;
  const breathe = async () => { if (performance.now() - since < 10) return; await new Promise((done) => setTimeout(done, 4)); since = performance.now(); };

  async function describe(css, words) {
    const list = words && new Set(words.split(' ')), madeUp = (name) => (list ? !list.has(name) : !plain(name));
    const sheet = new CSSStyleSheet();
    await sheet.replace(css);
    const order = [], features = new Map();
    const add = (name, list) => { if (!features.has(name)) { features.set(name, new Set()); order.push(name); } const set = features.get(name); for (const one of list) set.add(hash(one)); };
    const walk = async (rules, around) => {
      for (const rule of rules) {
        await breathe();
        if (rule.selectorText === undefined) { if (rule.cssRules && !(rule instanceof CSSKeyframesRule)) await walk(rule.cssRules, `${around}|${rule.conditionText ?? ''}`); continue; }
        const lines = [...rule.style].map((key) => `${key}:${clean(key, rule.style.getPropertyValue(key))}`);
        for (const part of rule.selectorText.split(/,(?![^(]*\))/)) {
          for (const name of new Set([...part.matchAll(CLASS)].map((found) => found[1]).filter(madeUp))) {
            const shape = part.trim().replace(CLASS, (all, other) => (other === name ? '@' : madeUp(other) ? '~' : all));
            add(name, [`s ${around} ${shape}`, ...lines.flatMap((line) => [`d ${around} ${shape} ${line}`, `p ${shape.endsWith('@')} ${line}`])]);
          }
        }
        if (rule.cssRules?.length) await walk(rule.cssRules, `${around}|${rule.selectorText.replace(CLASS, (all, other) => (madeUp(other) ? '~' : all))}`);
      }
    };
    await walk(sheet.cssRules, '');
    return { order, features, print: new Map(order.map((name) => [name, hash([...features.get(name)].sort().join())])) };
  }
  const worthIn = (about) => {
    const holders = new Map();
    about.order.forEach((name, i) => { for (const one of about.features.get(name)) { if (!holders.has(one)) holders.set(one, []); holders.get(one).push(i); } });
    return { holders, worth: (one) => Math.log((about.order.length + 1) / ((holders.get(one)?.length ?? 0) + 1)) };
  };
  // makes js/shapes.json: for each name Pane uses, what it looks like and who's beside it. Then every name there was
  function pack(css, about, used) {
    const at = new Map(about.order.map((name, i) => [name, i])), parts = {};
    for (const name of used) {
      const i = at.get(name);
      if (i === undefined) continue;
      const near = [];
      for (let k = -NEAR; k <= NEAR; k++) near.push(k ? about.print.get(about.order[i + k]) ?? '' : '');
      parts[name] = [[...about.features.get(name)].join(' '), near.join(' ')];
    }
    return { parts, known: about.order.map(hash).join(' '), words: [...new Set([...css.matchAll(CLASS)].map((found) => found[1]))].filter(plain).join(' ') };
  }

  // the new name of every part in `wanted`. Only names that weren't there before can be one
  async function find({ parts, known }, about, wanted) {
    const old = new Set(known.split(' ')), fresh = about.order.map((name) => !old.has(hash(name))), { holders, worth } = worthIn(about), n = about.order.length;
    const places = new Map(), whole = [];
    for (let i = 0; i < n; i++) {
      const name = about.order[i], print = about.print.get(name);
      if (!places.has(print)) places.set(print, []);
      places.get(print).push(i);
      whole.push([...about.features.get(name)].reduce((sum, one) => sum + worth(one), 0));
      await breathe();
    }
    const all = [];
    for (const name of wanted) {
      await breathe();
      const [features, near] = parts[name], score = new Map(), beside = new Map();
      let mine = 0;
      for (const one of features.split(' ')) {
        const weight = worth(one), list = holders.get(one) ?? [];
        mine += weight;
        if (list.length < 1500) for (const i of list) if (fresh[i]) score.set(i, (score.get(i) ?? 0) + weight);
      }
      near.split(' ').forEach((print, k) => {
        const where = places.get(print);
        if (!print || !where || where.length > 40) return;
        for (const j of where) for (let off = -2; off <= 2; off++) {
          const i = j - (k - NEAR) + off;
          if (!fresh[i]) continue;
          const seen = beside.get(i) ?? {};
          seen[k] = Math.max(seen[k] ?? 0, (1 - Math.abs(off) * .2) / Math.sqrt(where.length));
          beside.set(i, seen);
        }
      });
      const list = [];
      for (const i of new Set([...score.keys(), ...beside.keys()])) {
        const same = 2 * (score.get(i) ?? 0) / (mine + whole[i] || 1), side = Math.min(1, Object.values(beside.get(i) ?? {}).reduce((a, b) => a + b, 0) / 4);
        list.push({ i, same, side, score: same + side * .6 });
      }
      all.push([name, list.sort((a, b) => b.score - a.score).slice(0, 6)]);
    }
    // the surest go first, and nobody gets a name twice
    const lead = ([, list]) => (list[0]?.score ?? 0) - (list[1]?.score ?? 0), taken = new Set(), found = {}, unsure = [];
    for (const [name, list] of all.sort((a, b) => lead(b) - lead(a))) {
      const free = list.filter(({ i }) => !taken.has(i)), [best, next] = free;
      // looking alike is enough. With only the neighbours to go by, there must be no other candidate
      if (best && (best.same >= .3 || (best.side >= .9 && best.score - (next?.score ?? 0) >= .05))) { taken.add(best.i); found[name] = about.order[best.i]; } else unsure.push(name);
    }
    return { found, unsure };
  }

  // ---------- Mending ----------

  const has = (css) => new Set(css.match(/\.-?[_a-zA-Z][\w-]*/g)?.map((name) => name.slice(1)));
  const stamp = () => String(attempt(() => window.CLSTAMP, ''));
  let busy = false;
  // js/care.js asks this when names are missing, or to see whether an earlier repair is still needed: a newer Pane may know the
  // names itself. Says whether anything changed
  async function repair(css, lost) {
    if (busy) return false;
    const key = `${stamp()} ${attempt(() => window.__paneSettings.version, '')} ${hash([...lost].sort().join())}`;
    if (attempt(() => localStorage.getItem(SEEN)) === key) return false;
    busy = true;
    try {
      const answer = await fetch(new URL('shapes.json', HERE).href);
      if (!answer.ok) return false;
      const shapes = await answer.json(), there = has(css), missing = Object.keys(shapes.parts).filter((name) => !there.has(name));
      const { found, unsure } = missing.length ? await find(shapes, await describe(css, shapes.words), missing) : { found: {}, unsure: [] };
      attempt(() => localStorage.setItem(SEEN, key));
      const sure = Object.fromEntries(Object.entries(found).sort()), changed = JSON.stringify(sure) !== JSON.stringify(Object.fromEntries(Object.entries(names).sort()));
      window.__paneMend.last = { missing: missing.length, found: Object.keys(sure).length, unsure };
      if (!changed) return false;
      names = sure;
      attempt(() => (Object.keys(sure).length ? localStorage.setItem(KEEP, JSON.stringify({ stamp: stamp(), names: sure })) : (localStorage.removeItem(KEEP), localStorage.removeItem('pane-mend-again'))));
      texts.clear();
      dressAll(true);
      return true;
    } catch (error) { console.warn('[Pane]', error); return false; } finally { busy = false; }
  }
  // the styles are right straight away. The scripts already ran with the old names, so Steam's window opens once more, by itself
  function again() {
    if (JSON.stringify(names) === JSON.stringify(running) || attempt(() => window.SteamUIStore.RunningApps.length, 0)) return false;
    const key = 'pane-mend-again', mark = hash(JSON.stringify(names));
    if (attempt(() => localStorage.getItem(key)) === mark || !window.SteamClient?.Browser?.RestartJSContext) return false; // never twice for the same thing
    attempt(() => localStorage.setItem(key, mark));
    window.SteamClient.Browser.RestartJSContext();
    return true;
  }

  // ---------- Styles with the new names, beside the ones they stand in for ----------

  const texts = new Map(), OURS = 'link[rel="stylesheet"][href*="/themes/"][href*="/css/"]', watched = new WeakSet(), watchers = new Set();
  const NAME = /(?<![\w-])-?[A-Za-z_][\w-]{7,}(?![\w-])/g;
  const text = (href) => {
    if (!texts.has(href)) texts.set(href, fetch(href).then((answer) => (answer.ok ? answer.text() : '')).then((css) => css
      .replace(NAME, (name) => (Object.hasOwn(names, name) ? names[name] : name))
      .replace(/url\(\s*(["']?)(?![a-z]+:|#|\/\/)([^"')]+)\1\s*\)/gi, (all, quote, path) => `url("${new URL(path, href).href}")`), () => ''));
    return texts.get(href);
  };
  async function dress(doc, afresh) {
    const wanted = Object.keys(names).length ? [...doc.querySelectorAll(OURS)] : [];
    for (const style of doc.querySelectorAll('style[data-pane-mended]')) if (afresh || !wanted.some((link) => link.href === style.dataset.paneMended)) style.remove();
    await Promise.all(wanted.map(async (link) => {
      const css = await text(link.href);
      if (!link.isConnected || !css) return;
      let style = [...doc.querySelectorAll('style[data-pane-mended]')].find((one) => one.dataset.paneMended === link.href);
      if (!style) { style = doc.createElement('style'); style.dataset.paneMended = link.href; style.textContent = css; }
      if (link.nextSibling !== style) link.after(style);
      if (style.sheet && style.sheet.disabled !== link.disabled) style.sheet.disabled = link.disabled;
    }));
  }
  function dressAll(afresh) {
    for (const doc of [document, ...popups().map((popup) => attempt(() => popup.window.document)).filter(Boolean)]) {
      attempt(() => dress(doc, afresh));
      if (watched.has(doc) || !doc.head || !Object.keys(names).length) continue;
      watched.add(doc);
      let queued = false;
      const watcher = new doc.defaultView.MutationObserver(() => { if (queued) return; queued = true; Promise.resolve().then(() => { queued = false; attempt(() => dress(doc)); }); });
      watcher.observe(doc.head, { childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'disabled'] });
      watchers.add(watcher);
    }
  }
  const created = attempt(() => window.g_PopupManager.AddPopupCreatedCallback(() => { if (Object.keys(names).length) dressAll(); }));

  window.__paneMend = {
    repair, again, describe, pack, find, last: null, dress: dressAll,
    get names() { return names; }, name: (one) => names[one] ?? one,
    stop() { watchers.forEach((watcher) => watcher.disconnect()); attempt(() => (created?.Unregister ?? created?.unregister)?.call(created)); },
  };
  if (Object.keys(names).length) dressAll();
})();
