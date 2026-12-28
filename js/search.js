// Pane — search boxes, everywhere: a round button that springs open when you point at it or tab to it, and stays open while there's something in it.
// Nothing around it moves: the box keeps its place, and only the part you can see grows.
(() => {
  if (globalThis.__paneSearch) return;
  const ICON = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#e9eaf2" stroke-width="2" stroke-linecap="round"><path d="M17.500 11a6.500 6.500 0 11-13 0 6.500 6.500 0 0113 0zM16 16l4 4"/></svg>')}")`;
  const OPEN = ':is(:hover, :focus-within, [data-full])';
  const CSS = `
[data-pane-search] { --shut: inset(0 calc(100% - var(--pane-search-h)) 0 0 round 999px); clip-path: inset(0 8px 0 0 round 999px); transition: clip-path .5s cubic-bezier(.3, 1.55, .5, 1), background-color .2s ease !important; }
[data-pane-search="right"] { --shut: inset(0 0 0 calc(100% - var(--pane-search-h)) round 999px); clip-path: inset(0 0 0 8px round 999px); }
[data-pane-search]:not(${OPEN}) { clip-path: var(--shut); transition: clip-path .34s cubic-bezier(.3, .9, .3, 1) .22s, background-color .2s ease .22s !important; }
[data-pane-search][data-bare] { background-color: rgba(255, 255, 255, .14) !important; }
[data-pane-search]:not(input)::before { content: "" !important; position: absolute !important; z-index: 9; left: 0; right: auto; top: 0; bottom: auto; width: var(--pane-search-h); height: var(--pane-search-h); margin: 0; padding: 0; opacity: 0; background: ${ICON} center / 17px no-repeat; pointer-events: none; transition: opacity .16s ease, scale .4s cubic-bezier(.3, 1.55, .5, 1); scale: .5; }
[data-pane-search="right"]:not(input)::before { left: auto; right: 0; }
[data-pane-search]:not(input):not(${OPEN})::before { opacity: .85; scale: 1; transition-delay: .3s; }
[data-pane-search] > * { transition: opacity .2s ease .08s; }
[data-pane-search]:not(${OPEN}) > * { opacity: 0 !important; transition-delay: .2s; }
input[data-pane-search]:not(${OPEN}) { background: rgba(255, 255, 255, .14) ${ICON} left calc(var(--pane-search-h) / 2 - 8px) center / 17px no-repeat !important; color: transparent !important; }
input[data-pane-search="right"]:not(${OPEN}) { background-position: right calc(var(--pane-search-h) / 2 - 8px) center !important; }
input[data-pane-search]:not(${OPEN})::placeholder { opacity: 0 !important; }
@media (prefers-reduced-motion: reduce) { [data-pane-search], [data-pane-search]::before, [data-pane-search] > * { transition: none !important; } }`;

  const seen = new WeakSet();
  const looksLikeSearch = (input) => /search|filter/i.test([input.type, input.placeholder, input.name, input.id, input.className, input.getAttribute('aria-label'), input.title].join(' '));
  const hint = (input) => /^\s*(search|filter)\b.{0,30}$/i.test(input.value) && (input.value === input.title || input.value === input.defaultValue && (!input.name.match(/^(term|q|text)$/) || /^\s*search for (friends|people|players|products|games)\s*$/i.test(input.value))); // older pages write "Search" in the box itself

  function dress(doc, input) {
    if (seen.has(input) || 'panePlain' in input.dataset || !/^(text|search|)$/.test(input.getAttribute('type') ?? '') || !looksLikeSearch(input)) return;
    const view = doc.defaultView, size = input.getBoundingClientRect();
    if (!size.width) return; // not on show yet. Looked at again when the page changes
    seen.add(input);
    if (size.width < 90 || size.width > 520 || size.height > 56) return; // a page's main search stays as it is
    let box = input, own = size;
    while (box.parentElement && box.parentElement !== doc.body) { // the box around it, with its button
      const up = box.parentElement, room = up.getBoundingClientRect();
      if (room.width > size.width + 90 || room.height > Math.min(56, size.height + 24) || up.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="image"]), select, textarea').length > 1) break;
      box = up; own = room;
    }
    let around = box.parentElement;
    while (around?.parentElement && around.getBoundingClientRect().width < own.width * 1.6) around = around.parentElement;
    const place = around?.getBoundingClientRect() ?? own;
    const right = own.left + own.width / 2 > place.left + place.width / 2 + 4;
    if (right && parseFloat(view.getComputedStyle(input).paddingLeft) < 20) { // the curve on the left needs room
      input.style.setProperty('width', `${size.width}px`);
      input.style.setProperty('box-sizing', 'border-box', 'important');
      input.style.setProperty('padding-left', '20px', 'important');
    }
    box.style.setProperty('--pane-search-h', `${Math.round(own.height)}px`);
    const style = view.getComputedStyle(box);
    if (box !== input && style.position === 'static') box.style.position = 'relative';
    if (/, 0\)$|^transparent$/.test(style.backgroundColor)) box.dataset.bare = '';
    const full = () => box.toggleAttribute('data-full', !!input.value.trim() && !hint(input));
    for (const name of ['input', 'change', 'blur', 'keyup']) input.addEventListener(name, full);
    full();
    box.dataset.paneSearch = right ? 'right' : 'left';
  }
  const watched = new WeakSet();
  globalThis.__paneSearch = (doc, where = 'input') => {
    if (watched.has(doc) || !doc.body) return;
    watched.add(doc);
    const view = doc.defaultView;
    try { const sheet = new view.CSSStyleSheet(); sheet.replaceSync(CSS); doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet]; } catch { return; }
    let waiting = false;
    const look = () => { waiting = false; for (const input of doc.querySelectorAll(where)) try { dress(doc, input); } catch (error) { console.warn('[Pane]', error); } };
    const soon = () => { if (!waiting) { waiting = true; view.setTimeout(look, 120); } };
    new view.MutationObserver(soon).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    soon();
  };

  // on a web page it looks after itself, once the page is drawn
  if (!/^(store|help)\.steampowered\.com$|^steamcommunity\.com$/.test(location.hostname)) return;
  const begin = () => setTimeout(() => {
    const setting = location.hostname === 'steamcommunity.com' ? '--pane-community' : '--pane-shop';
    if (getComputedStyle(document.documentElement).getPropertyValue(setting).trim() !== 'off') globalThis.__paneSearch(document);
  }, 300);
  if (document.readyState === 'complete') begin(); else addEventListener('load', begin, { once: true });
})();
